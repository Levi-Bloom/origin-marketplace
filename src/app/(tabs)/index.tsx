import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ListingCard } from '@/components/ListingCard';
import { BrandTitle, Chip, EmptyState, ErrorText, Screen, Title, Watermark } from '@/components/ui';
import type { SearchSort } from '@/lib/database.types';
import { useFilters } from '@/lib/filters';
import { SPECIES } from '@/lib/format';
import { placeLabel, useLocation } from '@/lib/location';
import { fonts, spacing, useTheme } from '@/lib/theme';
import { useListingSearch } from '@/lib/useListingSearch';

const CHIP_SPECIES = SPECIES.filter((s) => ['cattle', 'goats', 'sheep', 'swine', 'horses', 'poultry'].includes(s.id));

const SORTS: { value: SearchSort; label: string }[] = [
  { value: 'nearest', label: 'Nearest first' },
  { value: 'newest', label: 'Newest first' },
  { value: 'price_low', label: 'Lowest price' },
  { value: 'price_high', label: 'Highest price' },
];

export default function Browse() {
  const t = useTheme();
  const { filters, setFilters, activeCount } = useFilters();
  const { place, status, refresh: locate } = useLocation();
  const { rows, error, loaded, total, refresh } = useListingSearch(filters, place);
  const [refreshing, setRefreshing] = useState(false);

  const only = filters.species.length === 1 ? filters.species[0] : null;
  const sortIndex = SORTS.findIndex((s) => s.value === filters.sort);
  const sortLabel = SORTS[sortIndex]?.label ?? SORTS[0].label;

  async function onRefresh() {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }

  const locationText =
    place && filters.radiusMiles
      ? `Within ${filters.radiusMiles} mi of ${placeLabel(place)}`
      : place
        ? `Any distance from ${placeLabel(place)}`
        : status === 'loading'
          ? 'Finding your location…'
          : 'Turn on location to see nearby animals';

  return (
    <Screen>
      <Watermark top={16} />
      <View style={styles.header}>
        <BrandTitle />
        <Title>Livestock near you</Title>
        <Pressable
          accessibilityRole="button"
          accessibilityHint={place ? 'Change the search distance' : 'Use your location'}
          onPress={() => (place ? router.push('/filters') : locate())}
          style={styles.location}
          hitSlop={6}
        >
          <Ionicons name="location-outline" size={16} color={t.primary} />
          <Text style={[styles.locationText, { color: t.mutedStrong }]}>{locationText}</Text>
          <Ionicons name="chevron-down" size={14} color={t.mutedStrong} />
        </Pressable>

        <View style={styles.searchRow}>
          <View style={[styles.search, { backgroundColor: t.surface, borderColor: t.inputBorder }]}>
            <Ionicons name="search" size={18} color={t.muted} />
            <TextInput
              accessibilityLabel="Search listings"
              value={filters.query}
              onChangeText={(query) => setFilters((f) => ({ ...f, query }))}
              placeholder="Search breeds, e.g. Angus"
              placeholderTextColor="#6A7068"
              returnKeyType="search"
              autoCorrect={false}
              style={[styles.searchInput, { color: t.text }]}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={activeCount ? `Filters, ${activeCount} applied` : 'Filters'}
            onPress={() => router.push('/filters')}
            style={[styles.filterButton, { backgroundColor: t.surface, borderColor: t.inputBorder }]}
          >
            <Ionicons name="options-outline" size={22} color={t.text} />
            {activeCount ? (
              <View style={[styles.filterBadge, { backgroundColor: t.primary }]}>
                <Text style={[styles.filterBadgeText, { color: t.onPrimary }]}>{activeCount}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipScroll}>
          <Chip label="All" selected={filters.species.length === 0} onPress={() => setFilters((f) => ({ ...f, species: [] }))} />
          {CHIP_SPECIES.map((s) => (
            <Chip
              key={s.id}
              label={s.label}
              selected={only === s.id}
              onPress={() => setFilters((f) => ({ ...f, species: only === s.id ? [] : [s.id] }))}
            />
          ))}
        </ScrollView>

        <View style={styles.resultsRow}>
          <Text style={[styles.count, { color: t.mutedStrong }]}>
            <Text style={{ fontFamily: fonts.bodyBold, color: t.text }}>{loaded ? total : '–'}</Text> listings
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Sort: ${sortLabel}. Tap to change.`}
            onPress={() => setFilters((f) => ({ ...f, sort: SORTS[(sortIndex + 1) % SORTS.length].value }))}
            style={styles.sort}
            hitSlop={8}
          >
            <Text style={[styles.sortText, { color: t.text }]}>{sortLabel}</Text>
            <Ionicons name="swap-vertical" size={14} color={t.text} />
          </Pressable>
        </View>
        <ErrorText>{error}</ErrorText>
      </View>

      <FlatList
        data={rows}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperStyle={styles.column}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={t.primary} />}
        renderItem={({ item }) => <ListingCard item={item} />}
        ListEmptyComponent={
          loaded && !error ? (
            <EmptyState
              icon="search-outline"
              title="No listings match"
              message="Try a wider distance, another species or fewer filters."
            />
          ) : undefined
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.sm, gap: 10 },
  location: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 28, marginTop: -4 },
  locationText: { fontFamily: fonts.bodyMedium, fontSize: 14 },
  searchRow: { flexDirection: 'row', gap: spacing.sm },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, height: 48, paddingHorizontal: 14, borderWidth: 1, borderRadius: 12 },
  searchInput: { flex: 1, minWidth: 0, height: '100%', fontFamily: fonts.body, fontSize: 16 },
  filterButton: { width: 48, height: 48, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  filterBadge: { position: 'absolute', top: -6, right: -6, minWidth: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  filterBadgeText: { fontFamily: fonts.bodyBold, fontSize: 12 },
  chipScroll: { marginHorizontal: -spacing.md, flexGrow: 0 },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.md },
  resultsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  count: { fontFamily: fonts.body, fontSize: 14 },
  sort: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32 },
  sortText: { fontFamily: fonts.bodySemibold, fontSize: 14 },
  list: { paddingHorizontal: spacing.md, paddingBottom: spacing.lg, paddingTop: 4, gap: 12, flexGrow: 1 },
  column: { gap: 12 },
});
