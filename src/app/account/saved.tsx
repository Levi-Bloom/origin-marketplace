import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { ListingCard } from '@/components/ListingCard';
import { EmptyState, IconButton, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import type { ListingSearchRow } from '@/lib/database.types';
import { DEFAULT_FILTERS } from '@/lib/filters';
import { useLocation } from '@/lib/location';
import { supabase } from '@/lib/supabase';
import { fonts, spacing, useTheme } from '@/lib/theme';
import { searchListings } from '@/lib/useListingSearch';

export default function Saved() {
  const t = useTheme();
  const { session } = useAuth();
  const { place } = useLocation();
  const [rows, setRows] = useState<ListingSearchRow[]>([]);
  const [loaded, setLoaded] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!session) return;
      let active = true;
      (async () => {
        const { data: saved } = await supabase.from('saved_listings').select('listing_id').eq('user_id', session.user.id);
        const ids = new Set((saved ?? []).map((s) => s.listing_id));
        // Reuse search for card data (cover, distance, badges); only active listings come back.
        const { data } = ids.size ? await searchListings({ ...DEFAULT_FILTERS, radiusMiles: null, sort: 'newest' }, place) : { data: [] };
        if (!active) return;
        setRows((data ?? []).filter((r) => ids.has(r.id)));
        setLoaded(true);
      })();
      return () => {
        active = false;
      };
    }, [session, place]),
  );

  return (
    <Screen>
      <View style={[styles.top, { borderBottomColor: t.border }]}>
        <IconButton icon="chevron-back" label="Back" onPress={() => router.back()} />
        <Text accessibilityRole="header" style={[styles.title, { color: t.text }]}>
          Saved listings
        </Text>
      </View>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.id}
        numColumns={2}
        columnWrapperStyle={styles.column}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => <ListingCard item={item} />}
        ListEmptyComponent={loaded ? <EmptyState icon="heart-outline" title="Nothing saved yet" message="Tap the heart on a listing to keep it here." /> : undefined}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingBottom: 6, borderBottomWidth: 1 },
  title: { fontFamily: fonts.headingBold, fontSize: 18 },
  list: { padding: spacing.md, gap: 12, flexGrow: 1 },
  column: { gap: 12 },
});
