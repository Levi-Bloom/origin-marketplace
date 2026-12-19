import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ScreenHeader } from '@/components/ScreenHeader';
import { Body, Button, Card, EmptyState, ErrorText, Screen, Segmented } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { confirmAction } from '@/lib/confirm';
import type { AdminDisputeRow, AdminReportRow } from '@/lib/database.types';
import { formatMoney, shortTime } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { fonts, spacing, useTheme } from '@/lib/theme';

type Tab = 'reports' | 'disputes';

export default function Admin() {
  const t = useTheme();
  const { session } = useAuth();
  const [tab, setTab] = useState<Tab>('reports');
  const [reports, setReports] = useState<AdminReportRow[]>([]);
  const [disputes, setDisputes] = useState<AdminDisputeRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const fetchQueues = useCallback(async () => {
    const [r, d] = await Promise.all([supabase.rpc('admin_reports'), supabase.rpc('admin_disputes')]);
    return { r, d };
  }, []);

  const apply = useCallback(({ r, d }: Awaited<ReturnType<typeof fetchQueues>>) => {
    setReports(r.data ?? []);
    setDisputes(d.data ?? []);
    setError(r.error?.message ?? d.error?.message ?? null);
    setLoaded(true);
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      fetchQueues().then((res) => active && apply(res));
      return () => {
        active = false;
      };
    }, [fetchQueues, apply]),
  );

  async function resolve(report: AdminReportRow, removeListing: boolean) {
    setBusy(report.id);
    setError(null);
    if (removeListing && report.listing_id) {
      const { error } = await supabase.from('listings').update({ status: 'removed' }).eq('id', report.listing_id);
      if (error) {
        setBusy(null);
        return setError(error.message);
      }
    }
    const { error } = await supabase
      .from('reports')
      .update({
        status: removeListing ? 'resolved' : 'dismissed',
        resolved_at: new Date().toISOString(),
        resolved_by: session?.user.id ?? null,
        resolution_note: removeListing ? 'Listing removed' : 'No action needed',
      })
      .eq('id', report.id);
    setBusy(null);
    if (error) return setError(error.message);
    setReports((cur) => cur.filter((x) => x.id !== report.id));
  }

  return (
    <Screen>
      <ScreenHeader title="Admin" />
      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={t.primary}
            onRefresh={async () => {
              setRefreshing(true);
              apply(await fetchQueues());
              setRefreshing(false);
            }}
          />
        }
      >
        <Segmented
          options={[
            { value: 'reports', label: `Reports (${reports.length})` },
            { value: 'disputes', label: `Disputes (${disputes.length})` },
          ]}
          value={tab}
          onChange={setTab}
        />
        <ErrorText>{error}</ErrorText>

        {tab === 'reports'
          ? reports.map((r) => (
              <Card key={r.id} style={styles.card}>
                <Text style={[styles.cardTitle, { color: t.text }]}>{r.listing_title ? `Listing: ${r.listing_title}` : `Member: ${r.reported_name}`}</Text>
                <Body size={14}>{r.reason}</Body>
                <Body muted size={13}>
                  Reported by {r.reporter_name} · {shortTime(r.created_at)}
                  {r.listing_status && r.listing_status !== 'active' ? ` · listing ${r.listing_status}` : ''}
                </Body>
                <View style={styles.row}>
                  {r.listing_id ? (
                    <Button label="View" variant="secondary" onPress={() => router.push({ pathname: '/listing/[id]', params: { id: r.listing_id! } })} style={styles.flex} />
                  ) : null}
                  <Button label="Dismiss" variant="secondary" onPress={() => resolve(r, false)} disabled={busy === r.id} style={styles.flex} />
                  {r.listing_id && r.listing_status !== 'removed' ? (
                    <Button
                      label="Remove"
                      variant="danger"
                      loading={busy === r.id}
                      onPress={() => confirmAction('Remove this listing?', 'It disappears from Browse. The seller can see it was removed.', () => resolve(r, true), true)}
                      style={styles.flex}
                    />
                  ) : null}
                </View>
              </Card>
            ))
          : disputes.map((d) => (
              <Card key={d.id} style={styles.card}>
                <Text style={[styles.cardTitle, { color: t.text }]}>{d.listing_title}</Text>
                <Body size={14}>“{d.dispute_reason}”</Body>
                <Body muted size={13}>
                  {d.buyer_name} bought from {d.seller_name} · {formatMoney(d.amount_cents)}
                  {d.disputed_at ? ` · ${shortTime(d.disputed_at)}` : ''}
                </Body>
                <Button label="Review and decide" variant="secondary" onPress={() => router.push({ pathname: '/order/[id]', params: { id: d.id } })} />
              </Card>
            ))}

        {loaded && !error && (tab === 'reports' ? reports.length === 0 : disputes.length === 0) ? (
          <EmptyState icon="checkmark-done-outline" title="All clear" message={tab === 'reports' ? 'No open reports.' : 'No disputed orders.'} />
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  body: { padding: spacing.md, gap: spacing.md, flexGrow: 1 },
  card: { padding: spacing.md, gap: 8 },
  cardTitle: { fontFamily: fonts.bodyBold, fontSize: 15 },
  row: { flexDirection: 'row', gap: 8, marginTop: 4 },
});
