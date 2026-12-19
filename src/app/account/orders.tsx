import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { ScreenHeader } from '@/components/ScreenHeader';
import { Badge, Body, EmptyState, ErrorText, PhotoPlaceholder, Screen, Segmented } from '@/components/ui';
import type { OrderSummaryRow } from '@/lib/database.types';
import { formatMoney, shortTime } from '@/lib/format';
import { ORDER_STATUS } from '@/lib/orders';
import { photoUrl } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { fonts, spacing, useTheme } from '@/lib/theme';

type Tab = 'buying' | 'selling';

export default function Orders() {
  const t = useTheme();
  const [rows, setRows] = useState<OrderSummaryRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('buying');
  const [refreshing, setRefreshing] = useState(false);

  const fetchOrders = () => supabase.rpc('my_orders');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      fetchOrders().then(({ data, error }) => {
        if (!active) return;
        setRows(data ?? []);
        setError(error?.message ?? null);
        setLoaded(true);
        // Open on the side that has something in it.
        if (data?.length && !data.some((r) => !r.i_am_seller)) setTab('selling');
      });
      return () => {
        active = false;
      };
    }, []),
  );

  const shown = rows.filter((r) => (tab === 'selling' ? r.i_am_seller : !r.i_am_seller));

  return (
    <Screen>
      <ScreenHeader title="Orders" />
      <View style={styles.tabs}>
        <Segmented
          options={[
            { value: 'buying', label: 'Buying' },
            { value: 'selling', label: 'Selling' },
          ]}
          value={tab}
          onChange={setTab}
        />
        <ErrorText>{error}</ErrorText>
      </View>
      <FlatList
        data={shown}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={t.primary}
            onRefresh={async () => {
              setRefreshing(true);
              const { data } = await fetchOrders();
              setRows(data ?? []);
              setRefreshing(false);
            }}
          />
        }
        renderItem={({ item }) => {
          const cover = photoUrl(item.cover_path);
          const s = ORDER_STATUS[item.status];
          return (
            <Pressable
              accessibilityRole="link"
              onPress={() => router.push({ pathname: '/order/[id]', params: { id: item.id } })}
              style={({ pressed }) => [styles.row, { backgroundColor: t.surface, borderColor: t.border, opacity: pressed ? 0.8 : 1 }]}
            >
              {cover ? <Image source={{ uri: cover }} style={styles.thumb} contentFit="cover" /> : <PhotoPlaceholder style={styles.thumb} label="" />}
              <View style={styles.flex}>
                <Text numberOfLines={1} style={[styles.title, { color: t.text }]}>
                  {item.listing_title}
                </Text>
                <Body muted size={13}>
                  {item.i_am_seller ? `To ${item.other_name}` : `From ${item.other_name}`} · {shortTime(item.created_at)}
                </Body>
                <View style={styles.meta}>
                  <Text style={[styles.amount, { color: t.text }]}>{formatMoney(item.i_am_seller ? item.amount_cents - item.fee_cents : item.amount_cents)}</Text>
                  <Badge label={s.label} tone={s.tone} />
                </View>
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          loaded ? (
            <EmptyState
              icon="bag-outline"
              title={tab === 'buying' ? 'No purchases yet' : 'No sales yet'}
              message={tab === 'buying' ? 'Animals you pay for in the app show up here.' : 'When a buyer pays for one of your listings, it shows up here.'}
            />
          ) : undefined
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 2 },
  tabs: { padding: spacing.md, paddingBottom: 4, gap: 8 },
  list: { padding: spacing.md, gap: 10, flexGrow: 1 },
  row: { flexDirection: 'row', gap: 12, padding: 12, borderWidth: 1, borderRadius: 14, alignItems: 'center' },
  thumb: { width: 60, height: 60, borderRadius: 10 },
  title: { fontFamily: fonts.bodySemibold, fontSize: 15 },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, gap: 8 },
  amount: { fontFamily: fonts.bodyBold, fontSize: 15 },
});
