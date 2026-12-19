import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Chip, Field, IconButton, Segmented } from '@/components/ui';
import { DEFAULT_FILTERS, useFilters, type Filters } from '@/lib/filters';
import { SPECIES } from '@/lib/format';
import { placeLabel, useLocation } from '@/lib/location';
import { fonts, spacing, useTheme } from '@/lib/theme';
import { countListings } from '@/lib/useListingSearch';

const DISTANCES: { value: number; label: string }[] = [
  { value: 25, label: '25 mi' },
  { value: 50, label: '50 mi' },
  { value: 100, label: '100 mi' },
  { value: 250, label: '250 mi' },
  { value: 0, label: 'Any' },
];

export default function FiltersSheet() {
  const t = useTheme();
  const { filters, setFilters } = useFilters();
  const { place } = useLocation();
  const [draft, setDraft] = useState<Filters>(filters);
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const id = setTimeout(() => {
      countListings(draft, place).then((n) => active && setCount(n));
    }, 250);
    return () => {
      active = false;
      clearTimeout(id);
    };
  }, [draft, place]);

  const set = (patch: Partial<Filters>) => setDraft((d) => ({ ...d, ...patch }));
  const toggleSpecies = (id: Filters['species'][number]) =>
    set({ species: draft.species.includes(id) ? draft.species.filter((s) => s !== id) : [...draft.species, id] });

  function apply() {
    setFilters(draft);
    router.back();
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.sheet, { backgroundColor: t.surface }]}>
      <View style={styles.top}>
        <IconButton icon="close" label="Close filters" onPress={() => router.back()} />
        <Text accessibilityRole="header" style={[styles.title, { color: t.text }]}>
          Filters
        </Text>
        <Text
          accessibilityRole="button"
          onPress={() => setDraft({ ...DEFAULT_FILTERS, query: draft.query, sort: draft.sort })}
          style={[styles.reset, { color: t.primary }]}
        >
          Reset
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.group}>
          <Text style={[styles.legend, { color: t.text }]}>Distance from {placeLabel(place)}</Text>
          <Segmented options={DISTANCES} value={draft.radiusMiles ?? 0} onChange={(v) => set({ radiusMiles: v || null })} />
          {!place ? <Text style={[styles.note, { color: t.muted }]}>Turn on location for distance search.</Text> : null}
        </View>

        <View style={styles.group}>
          <Text style={[styles.legend, { color: t.text }]}>Species</Text>
          <View style={styles.wrap}>
            {SPECIES.map((s) => (
              <Chip key={s.id} label={s.label} selected={draft.species.includes(s.id)} onPress={() => toggleSpecies(s.id)} />
            ))}
          </View>
        </View>

        <View style={styles.group}>
          <Text style={[styles.legend, { color: t.text }]}>Price</Text>
          <View style={styles.priceRow}>
            <View style={styles.flex}>
              <Field label="Min" value={draft.minDollars} onChangeText={(v) => set({ minDollars: v })} placeholder="$0" keyboardType="decimal-pad" />
            </View>
            <View style={styles.flex}>
              <Field label="Max" value={draft.maxDollars} onChangeText={(v) => set({ maxDollars: v })} placeholder="Any" keyboardType="decimal-pad" />
            </View>
          </View>
        </View>

        <View>
          <Text style={[styles.legend, { color: t.text }]}>Health and papers</Text>
          <Toggle
            label="Health certificate uploaded"
            sub="Needed for most sales across state lines"
            value={draft.healthCert}
            onChange={(v) => set({ healthCert: v })}
          />
          <Toggle label="Registered animals only" sub="Breed association papers" value={draft.registered} onChange={(v) => set({ registered: v })} />
          <Toggle label="Verified sellers only" sub="Phone and identity checked" value={draft.verified} onChange={(v) => set({ verified: v })} />
        </View>
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: t.border }]}>
        <Button label={count == null ? 'Show listings' : `Show ${count} listing${count === 1 ? '' : 's'}`} onPress={apply} />
      </View>
    </SafeAreaView>
  );
}

function Toggle({ label, sub, value, onChange }: { label: string; sub: string; value: boolean; onChange: (v: boolean) => void }) {
  const t = useTheme();
  return (
    <View style={[styles.toggle, { borderBottomColor: t.divider }]}>
      <View style={styles.flex}>
        <Text style={[styles.toggleLabel, { color: t.text }]}>{label}</Text>
        <Text style={[styles.note, { color: t.muted }]}>{sub}</Text>
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: t.primary, false: t.inputBorder }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  sheet: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6, paddingTop: 4 },
  title: { fontFamily: fonts.headingBold, fontSize: 18 },
  reset: { fontFamily: fonts.bodySemibold, fontSize: 15, padding: 12 },
  body: { padding: spacing.md, gap: 22 },
  group: { gap: 10 },
  legend: { fontFamily: fonts.headingBold, fontSize: 16, marginBottom: 2 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  priceRow: { flexDirection: 'row', gap: 10 },
  note: { fontFamily: fonts.body, fontSize: 13, marginTop: 2 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8, borderBottomWidth: 1 },
  toggleLabel: { fontFamily: fonts.bodySemibold, fontSize: 15 },
  footer: { padding: spacing.md, paddingBottom: spacing.sm, borderTopWidth: 1 },
});
