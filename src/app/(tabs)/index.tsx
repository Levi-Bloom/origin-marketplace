import { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { EmptyState, ErrorText, Screen, Title } from '@/components/ui';
import type { Tables } from '@/lib/database.types';
import { formatPrice, SPECIES_LABELS } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { radius, spacing, useTheme } from '@/lib/theme';

type ListingCard = Pick<
  Tables<'listings'>,
  'id' | 'title' | 'species' | 'breed' | 'head_count' | 'price_cents' | 'price_type' | 'city' | 'state'
>;

function fetchListings() {
  return supabase
    .from('listings')
    .select('id, title, species, breed, head_count, price_cents, price_type, city, state')
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(50);
}

export default function Browse() {
  const t = useTheme();
  const [listings, setListings] = useState<ListingCard[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((result: Awaited<ReturnType<typeof fetchListings>>) => {
    setError(result.error?.message ?? null);
    setListings(result.data ?? []);
    setLoaded(true);
  }, []);

  useEffect(() => {
    let active = true;
    fetchListings().then((result) => {
      if (active) apply(result);
    });
    return () => {
      active = false;
    };
  }, [apply]);

  async function refresh() {
    setRefreshing(true);
    apply(await fetchListings());
    setRefreshing(false);
  }

  return (
    <Screen>
      <FlatList
        data={listings}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.primary} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <Title>Browse</Title>
            <ErrorText>{error}</ErrorText>
          </View>
        }
        ListEmptyComponent={
          loaded && !error ? (
            <EmptyState title="No listings yet" message="Animals listed for sale will show up here." />
          ) : undefined
        }
        renderItem={({ item }) => (
          <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.border }]}>
            <Text style={[styles.cardTitle, { color: t.text }]} numberOfLines={1}>
              {item.title}
            </Text>
            <Text style={{ color: t.muted }}>
              {[SPECIES_LABELS[item.species], item.breed, `${item.head_count} head`].filter(Boolean).join(' · ')}
            </Text>
            <View style={styles.cardFooter}>
              <Text style={[styles.price, { color: t.primary }]}>{formatPrice(item.price_cents, item.price_type)}</Text>
              {item.city || item.state ? (
                <Text style={{ color: t.muted }}>{[item.city, item.state].filter(Boolean).join(', ')}</Text>
              ) : null}
            </View>
          </View>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.md, gap: spacing.md, flexGrow: 1 },
  header: { gap: spacing.sm, marginBottom: spacing.sm },
  card: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
  cardTitle: { fontSize: 17, fontWeight: '600' },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs },
  price: { fontSize: 17, fontWeight: '700' },
});
