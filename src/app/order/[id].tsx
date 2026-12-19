import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Badge, Body, Button, Card, ErrorText, Field, IconButton, Loading, PhotoPlaceholder, Screen } from '@/components/ui';
import { callFunction } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { confirmAction } from '@/lib/confirm';
import { startConversation } from '@/lib/conversations';
import type { Tables } from '@/lib/database.types';
import { formatMoney } from '@/lib/format';
import { formatWhen, ORDER_STATUS } from '@/lib/orders';
import { photoUrl } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { fonts, spacing, useTheme } from '@/lib/theme';

type Order = Tables<'orders'>;
type Action = 'mark_picked_up' | 'cancel' | 'confirm' | 'dispute' | 'resolve_refund' | 'resolve_release';

export default function OrderScreen() {
  const { id, justPaid } = useLocalSearchParams<{ id: string; justPaid?: string }>();
  const t = useTheme();
  const { session } = useAuth();
  const me = session?.user.id;
  const [order, setOrder] = useState<Order | null>(null);
  const [title, setTitle] = useState('');
  const [cover, setCover] = useState<string | null>(null);
  const [otherName, setOtherName] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [busy, setBusy] = useState<Action | 'message' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState('');

  const fetchAll = useCallback(async () => {
    const { data: o } = await supabase.from('orders').select('*').eq('id', id).maybeSingle();
    if (!o) return null;
    const other = o.seller_id === me ? o.buyer_id : o.seller_id;
    const [l, ph, p, adm] = await Promise.all([
      supabase.from('listings').select('title').eq('id', o.listing_id).maybeSingle(),
      supabase.from('listing_photos').select('storage_path').eq('listing_id', o.listing_id).order('sort_order').limit(1),
      supabase.from('profiles').select('display_name, farm_name').eq('id', other).maybeSingle(),
      supabase.rpc('is_admin'),
    ]);
    return {
      o,
      title: l.data?.title ?? 'Listing removed',
      cover: photoUrl(ph.data?.[0]?.storage_path),
      other: p.data?.farm_name || p.data?.display_name || 'Origin member',
      admin: !!adm.data,
    };
  }, [id, me]);

  const apply = useCallback((r: Awaited<ReturnType<typeof fetchAll>>) => {
    if (!r) return;
    setOrder(r.o);
    setTitle(r.title);
    setCover(r.cover);
    setOtherName(r.other);
    setIsAdmin(r.admin);
  }, []);

  useEffect(() => {
    let active = true;
    fetchAll().then((r) => active && apply(r));
    // The webhook may still be confirming a payment that just went through; check again shortly.
    const timer = justPaid ? setTimeout(() => fetchAll().then((r) => active && apply(r)), 3000) : undefined;
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [fetchAll, apply, justPaid]);

  if (!order) return <Screen><Loading /></Screen>;
  const iAmSeller = order.seller_id === me;
  const iAmBuyer = order.buyer_id === me;
  const status = ORDER_STATUS[order.status];
  const payout = order.amount_cents - order.fee_cents;

  async function run(action: Action, extra?: Record<string, unknown>) {
    setBusy(action);
    setError(null);
    const res = await callFunction<{ order: Order }>('order-action', { order_id: order!.id, action, ...extra });
    setBusy(null);
    if (!res.ok) return setError(res.error);
    setOrder(res.data.order);
    setReporting(false);
  }

  function confirmThen(titleText: string, message: string, action: Action, destructive = false) {
    confirmAction(titleText, message, () => run(action), destructive);
  }

  async function message() {
    if (!me) return;
    setBusy('message');
    try {
      const conversationId = await startConversation(order!.listing_id, order!.seller_id, order!.buyer_id === me ? me : order!.buyer_id);
      router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  const timeline: { label: string; when: string | null; done: boolean }[] = [
    { label: 'Paid', when: formatWhen(order.paid_at), done: !!order.paid_at },
    { label: 'Picked up', when: formatWhen(order.picked_up_at), done: !!order.picked_up_at },
    { label: iAmSeller ? 'Paid out to you' : 'Seller paid', when: formatWhen(order.released_at), done: !!order.released_at },
  ];

  const windowOpen = order.release_after ? new Date(order.release_after) > new Date() : true;

  return (
    <Screen>
      <View style={[styles.top, { borderBottomColor: t.border }]}>
        <IconButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/account/orders'))} />
        <Text accessibilityRole="header" style={[styles.topTitle, { color: t.text }]}>
          {iAmSeller ? 'Sale' : 'Purchase'}
        </Text>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {justPaid && order.status === 'awaiting_payment' ? (
            <View style={[styles.notice, { backgroundColor: t.successBg }]}>
              <Ionicons name="time-outline" size={18} color={t.successText} />
              <Body size={14} style={{ flex: 1, color: t.successText }}>
                Payment received. Confirming with the bank…
              </Body>
            </View>
          ) : null}

          <Card style={styles.summary}>
            {cover ? <Image source={{ uri: cover }} style={styles.thumb} contentFit="cover" /> : <PhotoPlaceholder style={styles.thumb} label="" />}
            <View style={styles.flex}>
              <Text style={[styles.itemTitle, { color: t.text }]} numberOfLines={2}>
                {title}
              </Text>
              <Body muted size={13}>
                {iAmSeller ? `Buyer: ${otherName}` : `Seller: ${otherName}`}
              </Body>
              <View style={{ marginTop: 6 }}>
                <Badge label={status.label} tone={status.tone} />
              </View>
            </View>
          </Card>

          <Card style={styles.section}>
            {timeline.map((s) => (
              <View key={s.label} style={styles.stepRow}>
                <Ionicons name={s.done ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={s.done ? t.primary : t.inputBorder} />
                <View style={styles.flex}>
                  <Text style={[styles.stepLabel, { color: s.done ? t.text : t.muted }]}>{s.label}</Text>
                  {s.when ? <Body muted size={13}>{s.when}</Body> : null}
                </View>
              </View>
            ))}
            {order.status === 'picked_up' && order.release_after ? (
              <Body size={13} style={{ color: t.mutedStrong }}>
                {iAmSeller
                  ? `You'll be paid ${formatWhen(order.release_after)} unless the buyer reports a problem.`
                  : `The seller will be paid ${formatWhen(order.release_after)} unless you report a problem.`}
              </Body>
            ) : null}
            {order.status === 'disputed' ? (
              <Body size={13} style={{ color: t.mutedStrong }}>
                Problem reported: “{order.dispute_reason}”. Payment is on hold while Origin reviews it.
              </Body>
            ) : null}
          </Card>

          <Card style={styles.section}>
            <View style={styles.line}>
              <Body style={{ color: t.mutedStrong }}>{iAmSeller ? 'Sale price' : 'You paid'}</Body>
              <Body>{formatMoney(order.amount_cents)}</Body>
            </View>
            {iAmSeller ? (
              <>
                <View style={styles.line}>
                  <Body style={{ color: t.mutedStrong }}>Platform fee</Body>
                  <Body style={{ color: t.mutedStrong }}>−{formatMoney(order.fee_cents)}</Body>
                </View>
                <View style={[styles.line, styles.totalLine, { borderTopColor: t.divider }]}>
                  <Text style={[styles.totalLabel, { color: t.text }]}>Your payout</Text>
                  <Text style={[styles.total, { color: t.primary }]}>{formatMoney(payout)}</Text>
                </View>
              </>
            ) : null}
          </Card>

          {reporting ? (
            <Card style={styles.section}>
              <Field
                label="What went wrong?"
                value={reason}
                onChangeText={setReason}
                placeholder="e.g. Two of the heifers were lame on arrival"
                multiline
                autoFocus
              />
              <View style={styles.row}>
                <Button label="Cancel" variant="secondary" onPress={() => setReporting(false)} style={styles.flex} />
                <Button label="Report problem" variant="danger" onPress={() => run('dispute', { reason })} loading={busy === 'dispute'} disabled={reason.trim().length < 5} style={styles.flex} />
              </View>
            </Card>
          ) : null}

          <ErrorText>{error}</ErrorText>

          <View style={styles.actions}>
            {iAmBuyer && (order.status === 'paid' || order.status === 'picked_up') && !reporting ? (
              <>
                <Button
                  label="Animals received — pay the seller"
                  onPress={() => confirmThen('Pay the seller?', 'Only confirm once you have the animals and they are as described. This can\u2019t be undone.', 'confirm')}
                  loading={busy === 'confirm'}
                />
                {windowOpen ? <Button label="Report a problem" variant="secondary" onPress={() => setReporting(true)} /> : null}
              </>
            ) : null}
            {iAmSeller && order.status === 'paid' ? (
              <>
                <Button
                  label="Mark as picked up"
                  onPress={() => confirmThen('Animals picked up?', 'The buyer then has 72 hours to report a problem before you\u2019re paid.', 'mark_picked_up')}
                  loading={busy === 'mark_picked_up'}
                />
                <Button
                  label="Cancel sale and refund"
                  variant="danger"
                  onPress={() => confirmThen('Cancel this sale?', 'The buyer gets a full refund and your listing goes back on sale.', 'cancel', true)}
                  loading={busy === 'cancel'}
                />
              </>
            ) : null}
            {isAdmin && order.status === 'disputed' ? (
              <>
                <Button label="Admin: refund buyer" variant="danger" onPress={() => confirmThen('Refund the buyer?', 'Full refund; the listing goes back on sale.', 'resolve_refund', true)} loading={busy === 'resolve_refund'} />
                <Button label="Admin: pay the seller" onPress={() => confirmThen('Release to the seller?', 'Sends the payout minus the fee.', 'resolve_release')} loading={busy === 'resolve_release'} />
              </>
            ) : null}
            {iAmBuyer || iAmSeller ? (
              <Button label={`Message ${otherName}`} icon="chatbubble-outline" variant="secondary" onPress={message} loading={busy === 'message'} />
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', gap: 10 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingBottom: 6, borderBottomWidth: 1 },
  topTitle: { fontFamily: fonts.headingBold, fontSize: 18 },
  body: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  notice: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 12 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  thumb: { width: 64, height: 64, borderRadius: 10 },
  itemTitle: { fontFamily: fonts.headingBold, fontSize: 16 },
  section: { padding: spacing.md, gap: 12 },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  stepLabel: { fontFamily: fonts.bodySemibold, fontSize: 15 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  totalLine: { paddingTop: 10, borderTopWidth: 1, alignItems: 'center' },
  totalLabel: { fontFamily: fonts.bodyBold, fontSize: 15 },
  total: { fontFamily: fonts.heading, fontSize: 20 },
  actions: { gap: 10 },
});
