import Ionicons from '@expo/vector-icons/Ionicons';
import * as DocumentPicker from 'expo-document-picker';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Body, Button, Card, Chip, ErrorText, Field, Screen, Segmented } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import type { Enums } from '@/lib/database.types';
import { dollarsToCents } from '@/lib/filters';
import { formatMoney, lotTotal, SPECIES } from '@/lib/format';
import { placeLabel, useLocation, type Place } from '@/lib/location';
import { compressPhoto, DOC_BUCKET, fileExtension, PHOTO_BUCKET, uploadFile } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { fonts, spacing, useTheme } from '@/lib/theme';

const MAX_PHOTOS = 10;
const STEP_TITLES = ['Add photos', 'Describe the animals', 'Health and papers', 'Price and publish'];

type PickedDoc = { type: Enums<'listing_doc_type'>; uri: string; name: string; mime: string };

const DOC_SLOTS: { type: Enums<'listing_doc_type'>; title: string; sub: string }[] = [
  { type: 'health_certificate', title: 'Vet health certificate (CVI)', sub: 'PDF or photo from your vet' },
  { type: 'registration', title: 'Registration papers', sub: 'Breed association, if registered' },
  { type: 'test_results', title: 'Test results', sub: 'Pregnancy check, brucellosis, TB' },
];

const SEXES: { value: Enums<'animal_sex'>; label: string }[] = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'castrated', label: 'Castrated' },
  { value: 'mixed', label: 'Mixed' },
];

const PRICE_TYPES: { value: Enums<'price_type'>; label: string }[] = [
  { value: 'each', label: 'Each' },
  { value: 'per_lb', label: 'Per lb' },
  { value: 'lot', label: 'Whole lot' },
];

const EMPTY = {
  photos: [] as string[],
  title: '',
  species: null as Enums<'species'> | null,
  breed: '',
  sex: 'female' as Enums<'animal_sex'>,
  headCount: '1',
  ageMonths: '',
  weightLbs: '',
  description: '',
  docs: [] as PickedDoc[],
  officialIds: '',
  priceType: 'each' as Enums<'price_type'>,
  price: '',
  city: '',
  state: '',
};

function int(v: string): number | null {
  const n = parseInt(v.replace(/[^0-9]/g, ''), 10);
  return Number.isFinite(n) ? n : null;
}

export default function Sell() {
  const t = useTheme();
  const { session } = useAuth();
  const { place, refresh: locate, status: locStatus } = useLocation();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(EMPTY);
  const [pinned, setPinned] = useState<Place | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState<string | null>(null);
  const [payoutsEnabled, setPayoutsEnabled] = useState(true);

  useEffect(() => {
    if (step !== 4) return;
    let active = true;
    supabase.rpc('get_my_profile').then(({ data }) => active && setPayoutsEnabled(!!data?.[0]?.payouts_enabled));
    return () => {
      active = false;
    };
  }, [step]);

  const set = (patch: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...patch }));
  const where = pinned ?? place;
  const city = form.city || where?.city || '';
  const state = form.state || where?.state || '';

  async function addPhotos(source: 'library' | 'camera') {
    const room = MAX_PHOTOS - form.photos.length;
    if (room <= 0) return;
    const picker =
      source === 'camera'
        ? (await ImagePicker.requestCameraPermissionsAsync()).granted
          ? ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
          : null
        : ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: room, orderedSelection: true, quality: 1 });
    if (!picker) return Alert.alert('Camera access is off', 'Turn it on in Settings to take photos here.');
    const result = await picker;
    if (result.canceled) return;
    set({ photos: [...form.photos, ...result.assets.map((a) => a.uri)].slice(0, MAX_PHOTOS) });
  }

  function makeCover(i: number) {
    const photos = [...form.photos];
    const [p] = photos.splice(i, 1);
    set({ photos: [p, ...photos] });
  }

  async function pickDoc(type: Enums<'listing_doc_type'>) {
    const result = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
    if (result.canceled) return;
    const a = result.assets[0];
    set({ docs: [...form.docs.filter((d) => d.type !== type), { type, uri: a.uri, name: a.name, mime: a.mimeType ?? 'application/pdf' }] });
  }

  function validate(s: number): string | null {
    if (s === 1 && form.photos.length === 0) return 'Add at least one photo.';
    if (s === 2) {
      if (form.title.trim().length < 3) return 'Give the listing a title.';
      if (!form.species) return 'Pick a species.';
      if (!int(form.headCount)) return 'Enter how many head.';
    }
    if (s === 4) {
      if (!dollarsToCents(form.price)) return 'Enter a price.';
      if (!city && !where) return 'Add the pickup town.';
    }
    return null;
  }

  function next() {
    const problem = validate(step);
    setError(problem);
    if (problem) return;
    if (step < 4) setStep(step + 1);
    else publish();
  }

  async function publish() {
    if (!session) return;
    const uid = session.user.id;
    setPublishing('Saving listing…');
    setError(null);
    let listingId: string | null = null;
    try {
      const { data: listing, error: insertError } = await supabase
        .from('listings')
        .insert({
          seller_id: uid,
          title: form.title.trim(),
          species: form.species!,
          breed: form.breed.trim() || null,
          sex: form.sex,
          head_count: int(form.headCount) ?? 1,
          age_months: int(form.ageMonths),
          weight_lbs: int(form.weightLbs),
          description: form.description.trim() || null,
          official_ids: form.officialIds.split(/\n|,/).map((s) => s.trim()).filter(Boolean),
          price_cents: dollarsToCents(form.price)!,
          price_type: form.priceType,
          city: city || null,
          state: state ? state.toUpperCase() : null,
          latitude: where?.latitude ?? null,
          longitude: where?.longitude ?? null,
          status: 'draft',
        })
        .select('id')
        .single();
      if (insertError) throw insertError;
      listingId = listing.id;

      for (let i = 0; i < form.photos.length; i++) {
        setPublishing(`Uploading photo ${i + 1} of ${form.photos.length}…`);
        const small = await compressPhoto(form.photos[i]);
        const path = `${uid}/${listing.id}/${i}-${Date.now()}.jpg`;
        await uploadFile(PHOTO_BUCKET, path, small, 'image/jpeg');
        const { error } = await supabase.from('listing_photos').insert({ listing_id: listing.id, storage_path: path, sort_order: i });
        if (error) throw error;
      }

      for (const doc of form.docs) {
        setPublishing('Uploading documents…');
        const path = `${uid}/${listing.id}/${doc.type}-${Date.now()}.${fileExtension(doc.name, 'pdf')}`;
        await uploadFile(DOC_BUCKET, path, doc.uri, doc.mime);
        const { error } = await supabase.from('listing_docs').insert({ listing_id: listing.id, doc_type: doc.type, storage_path: path });
        if (error) throw error;
      }

      setPublishing('Publishing…');
      const { error: publishError } = await supabase.from('listings').update({ status: 'active' }).eq('id', listing.id);
      if (publishError) throw publishError;

      setForm(EMPTY);
      setStep(1);
      router.push({ pathname: '/listing/[id]', params: { id: listing.id } });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setError(
        listingId
          ? `Your listing was saved as a draft, but something failed: ${message}. Find it in Account › My listings.`
          : message,
      );
    } finally {
      setPublishing(null);
    }
  }

  const priceCents = dollarsToCents(form.price);
  const total = priceCents ? lotTotal(priceCents, form.priceType, int(form.headCount) ?? 1) : null;

  return (
    <Screen>
      <View style={[styles.header, { borderBottomColor: t.border }]}>
        <View style={styles.headerRow}>
          <Text accessibilityRole="header" style={[styles.headerTitle, { color: t.text }]}>
            New listing
          </Text>
          <Text style={[styles.stepOf, { color: t.muted }]}>Step {step} of 4</Text>
        </View>
        <View style={styles.bars} accessible={false}>
          {[1, 2, 3, 4].map((n) => (
            <View key={n} style={[styles.bar, { backgroundColor: n <= step ? t.primary : t.inputBorder }]} />
          ))}
        </View>
        <Text style={[styles.stepTitle, { color: t.text }]}>{STEP_TITLES[step - 1]}</Text>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {step === 1 ? (
            <>
              <Body muted>Add up to 10 photos. Buyers look at the first one most, so make it a clear side-on shot in daylight.</Body>
              <View style={styles.grid}>
                {form.photos.map((uri, i) => (
                  <View key={uri} style={styles.tile}>
                    <Image source={{ uri }} style={styles.tileImage} contentFit="cover" />
                    {i === 0 ? (
                      <View style={[styles.coverTag, { backgroundColor: t.overlay }]}>
                        <Text style={styles.coverTagText}>Cover</Text>
                      </View>
                    ) : (
                      <Pressable accessibilityRole="button" accessibilityLabel={`Make photo ${i + 1} the cover`} onPress={() => makeCover(i)} style={[styles.coverTag, { backgroundColor: t.overlay }]}>
                        <Text style={styles.coverTagText}>Set cover</Text>
                      </Pressable>
                    )}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove photo ${i + 1}`}
                      onPress={() => set({ photos: form.photos.filter((_, j) => j !== i) })}
                      style={styles.remove}
                      hitSlop={8}
                    >
                      <Ionicons name="close-circle" size={24} color="#FFFFFF" />
                    </Pressable>
                  </View>
                ))}
                {form.photos.length < MAX_PHOTOS ? (
                  <Pressable accessibilityRole="button" onPress={() => addPhotos('library')} style={[styles.tile, styles.add, { borderColor: '#C3C9BD', backgroundColor: t.surface }]}>
                    <Ionicons name="images-outline" size={24} color={t.primary} />
                    <Text style={[styles.addText, { color: t.primary }]}>Library</Text>
                  </Pressable>
                ) : null}
                {form.photos.length < MAX_PHOTOS && Platform.OS !== 'web' ? (
                  <Pressable accessibilityRole="button" onPress={() => addPhotos('camera')} style={[styles.tile, styles.add, { borderColor: '#C3C9BD', backgroundColor: t.surface }]}>
                    <Ionicons name="camera-outline" size={24} color={t.primary} />
                    <Text style={[styles.addText, { color: t.primary }]}>Camera</Text>
                  </Pressable>
                ) : null}
              </View>
              <Body muted size={13}>
                {form.photos.length} of {MAX_PHOTOS} added
              </Body>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <Field label="Title" value={form.title} onChangeText={(v) => set({ title: v })} placeholder="e.g. 12 Angus heifers, bred" maxLength={120} />
              <View style={styles.group}>
                <Text style={[styles.label, { color: t.text }]}>Species</Text>
                <View style={styles.wrap}>
                  {SPECIES.map((s) => (
                    <Chip key={s.id} label={s.label} selected={form.species === s.id} onPress={() => set({ species: s.id })} />
                  ))}
                </View>
              </View>
              <Field label="Breed" value={form.breed} onChangeText={(v) => set({ breed: v })} placeholder="e.g. Black Angus" />
              <View style={styles.group}>
                <Text style={[styles.label, { color: t.text }]}>Sex</Text>
                <Segmented options={SEXES} value={form.sex} onChange={(v) => set({ sex: v })} />
              </View>
              <View style={styles.three}>
                <View style={styles.flex}>
                  <Field label="Head" value={form.headCount} onChangeText={(v) => set({ headCount: v })} keyboardType="number-pad" />
                </View>
                <View style={styles.flex}>
                  <Field label="Age (mo)" value={form.ageMonths} onChangeText={(v) => set({ ageMonths: v })} keyboardType="number-pad" />
                </View>
                <View style={styles.flex}>
                  <Field label="Avg. lb" value={form.weightLbs} onChangeText={(v) => set({ weightLbs: v })} keyboardType="number-pad" />
                </View>
              </View>
              <Field
                label="Description"
                value={form.description}
                onChangeText={(v) => set({ description: v })}
                placeholder="Temperament, feed, handling, load-out help…"
                multiline
              />
            </>
          ) : null}

          {step === 3 ? (
            <>
              <Body muted>Listings with a health certificate sell faster, and buyers from other states usually need one.</Body>
              {DOC_SLOTS.map((slot) => {
                const picked = form.docs.find((d) => d.type === slot.type);
                return (
                  <Card key={slot.type} style={styles.docRow}>
                    <Ionicons name="document-text-outline" size={22} color={t.mutedStrong} />
                    <View style={styles.flex}>
                      <Text style={[styles.docTitle, { color: t.text }]}>{slot.title}</Text>
                      <Body muted size={13} numberOfLines={1}>
                        {picked ? picked.name : slot.sub}
                      </Body>
                    </View>
                    {picked ? (
                      <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${slot.title}`} onPress={() => set({ docs: form.docs.filter((d) => d !== picked) })} hitSlop={8}>
                        <Text style={[styles.docAction, { color: t.successText }]}>Added ✓</Text>
                      </Pressable>
                    ) : (
                      <Button label="Upload" variant="secondary" onPress={() => pickDoc(slot.type)} style={styles.upload} />
                    )}
                  </Card>
                );
              })}
              <Field
                label="Official ID numbers"
                value={form.officialIds}
                onChangeText={(v) => set({ officialIds: v })}
                placeholder="One per line, e.g. 840 003 123 456 789"
                multiline
                autoCapitalize="characters"
              />
            </>
          ) : null}

          {step === 4 ? (
            <>
              <View style={styles.group}>
                <Text style={[styles.label, { color: t.text }]}>Priced</Text>
                <Segmented options={PRICE_TYPES} value={form.priceType} onChange={(v) => set({ priceType: v })} />
              </View>
              <Field
                label={`Price ${form.priceType === 'each' ? 'per head' : form.priceType === 'per_lb' ? 'per pound' : 'for the lot'}`}
                value={form.price}
                onChangeText={(v) => set({ price: v })}
                placeholder="$0"
                keyboardType="decimal-pad"
                style={styles.priceInput}
              />
              <Card style={styles.docRow}>
                <Ionicons name="location-outline" size={20} color={t.primary} />
                <View style={styles.flex}>
                  <Text style={[styles.docTitle, { color: t.text }]}>{city || state ? [city, state].filter(Boolean).join(', ') : placeLabel(where)}</Text>
                  <Body muted size={13}>
                    Pickup location · only the town is shown
                  </Body>
                </View>
                <Button
                  label={where ? 'Update' : 'Locate'}
                  variant="secondary"
                  loading={locStatus === 'loading'}
                  onPress={async () => setPinned(await locate())}
                  style={styles.upload}
                />
              </Card>
              {!where?.city ? (
                <View style={styles.three}>
                  <View style={{ flex: 2 }}>
                    <Field label="Town" value={form.city} onChangeText={(v) => set({ city: v })} autoComplete="postal-address-locality" />
                  </View>
                  <View style={styles.flex}>
                    <Field label="State" value={form.state} onChangeText={(v) => set({ state: v })} maxLength={2} autoCapitalize="characters" placeholder="TX" />
                  </View>
                </View>
              ) : null}
              <View style={[styles.payout, { backgroundColor: t.successBg }]}>
                <Text style={[styles.payoutTitle, { color: t.successText }]}>
                  {total ? `You'll receive ${formatMoney(total)} minus the platform fee` : "You'll receive the sale price minus the platform fee"}
                </Text>
                <Body size={14} style={{ color: t.successText }}>
                  Paid out once the buyer confirms pickup.
                </Body>
                {!payoutsEnabled ? (
                  <Text accessibilityRole="link" onPress={() => router.push('/account/payouts')} style={[styles.payoutLink, { color: t.successText }]}>
                    Set up payouts so buyers can pay you in the app ›
                  </Text>
                ) : null}
              </View>
            </>
          ) : null}

          <ErrorText>{error}</ErrorText>
        </ScrollView>
      </KeyboardAvoidingView>

      <View style={[styles.footer, { backgroundColor: t.surface, borderTopColor: t.border }]}>
        {step > 1 ? <Button label="Back" variant="secondary" onPress={() => { setError(null); setStep(step - 1); }} disabled={!!publishing} style={styles.flex} /> : null}
        <Button label={publishing ?? (step === 4 ? 'Publish listing' : 'Continue')} onPress={next} disabled={!!publishing} style={{ flex: 1.6 }} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  header: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: 12, gap: 10, borderBottomWidth: 1 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerTitle: { fontFamily: fonts.headingBold, fontSize: 18 },
  stepOf: { fontFamily: fonts.body, fontSize: 13 },
  bars: { flexDirection: 'row', gap: 6 },
  bar: { flex: 1, height: 4, borderRadius: 2 },
  stepTitle: { fontFamily: fonts.heading, fontSize: 22, letterSpacing: -0.3 },
  body: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '31.5%', aspectRatio: 1, borderRadius: 12, overflow: 'hidden' },
  tileImage: { width: '100%', height: '100%' },
  coverTag: { position: 'absolute', left: 6, top: 6, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  coverTagText: { color: '#FFFFFF', fontFamily: fonts.bodyBold, fontSize: 11 },
  remove: { position: 'absolute', right: 4, top: 4 },
  add: { borderWidth: 2, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 4 },
  addText: { fontFamily: fonts.bodySemibold, fontSize: 13 },
  group: { gap: 8 },
  label: { fontFamily: fonts.bodySemibold, fontSize: 14 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  three: { flexDirection: 'row', gap: 10 },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  docTitle: { fontFamily: fonts.bodySemibold, fontSize: 15 },
  docAction: { fontFamily: fonts.bodySemibold, fontSize: 13 },
  upload: { minHeight: 40, paddingHorizontal: 14 },
  priceInput: { fontFamily: fonts.heading, fontSize: 24, minHeight: 56 },
  payout: { padding: 14, borderRadius: 14, gap: 4 },
  payoutTitle: { fontFamily: fonts.bodyBold, fontSize: 14 },
  payoutLink: { marginTop: 6, fontFamily: fonts.bodySemibold, fontSize: 14, textDecorationLine: 'underline' },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: spacing.md, paddingVertical: 12, borderTopWidth: 1 },
});
