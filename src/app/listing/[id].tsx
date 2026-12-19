import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar, Badge, Body, Button, Card, EmptyState, IconButton, Loading, PhotoPlaceholder, Screen, SectionTitle } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { startConversation } from '@/lib/conversations';
import type { Enums, Tables } from '@/lib/database.types';
import { formatAge, formatDistance, formatMoney, listedAgo, lotTotal, placeText, PRICE_UNIT, SEX_LABELS, SPECIES_LABELS } from '@/lib/format';
import { milesBetween } from '@/lib/geo';
import { useLocation } from '@/lib/location';
import { docUrl, photoUrl } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { fonts, spacing, useTheme } from '@/lib/theme';

type Seller = Pick<Tables<'profiles'>, 'id' | 'display_name' | 'farm_name' | 'city' | 'state' | 'verified'>;
type Doc = Pick<Tables<'listing_docs'>, 'id' | 'doc_type' | 'storage_path' | 'created_at'>;

const DOC_LABELS: Record<Enums<'listing_doc_type'>, string> = {
  health_certificate: 'Vet health certificate (CVI)',
  registration: 'Registration papers',
  test_results: 'Test results',
  other: 'Other document',
};

export default function ListingDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { session } = useAuth();
  const { place } = useLocation();
  const me = session?.user.id;

  const [listing, setListing] = useState<Tables<'listings'> | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [seller, setSeller] = useState<Seller | null>(null);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState<'message' | 'status' | null>(null);

  const load = useCallback(async () => {
    const { data: l } = await supabase.from('listings').select('*').eq('id', id).maybeSingle();
    if (!l) return { l: null };
    const [ph, dc, sp, sv] = await Promise.all([
      supabase.from('listing_photos').select('storage_path').eq('listing_id', id).order('sort_order'),
      supabase.from('listing_docs').select('id, doc_type, storage_path, created_at').eq('listing_id', id),
      supabase.from('profiles').select('id, display_name, farm_name, city, state, verified').eq('id', l.seller_id).maybeSingle(),
      me ? supabase.from('saved_listings').select('listing_id').eq('listing_id', id).eq('user_id', me).maybeSingle() : null,
    ]);
    return { l, ph: ph.data ?? [], dc: dc.data ?? [], sp: sp.data, sv: !!sv?.data };
  }, [id, me]);

  useEffect(() => {
    let active = true;
    load().then((r) => {
      if (!active) return;
      setListing(r.l);
      if (r.l) {
        setPhotos((r.ph ?? []).map((p) => photoUrl(p.storage_path)).filter((u): u is string => !!u));
        setDocs(r.dc ?? []);
        setSeller(r.sp ?? null);
        setSaved(!!r.sv);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [load]);

  if (loading) return <Screen><Loading /></Screen>;
  if (!listing) {
    return (
      <Screen>
        <IconButton icon="chevron-back" label="Back" onPress={() => router.back()} />
        <EmptyState icon="alert-circle-outline" title="Listing not found" message="It may have been sold or removed." />
      </Screen>
    );
  }

  const mine = listing.seller_id === me;
  const total = lotTotal(listing.price_cents, listing.price_type, listing.head_count);
  const distance =
    place && listing.latitude != null && listing.longitude != null
      ? formatDistance(milesBetween(place, { latitude: listing.latitude, longitude: listing.longitude }))
      : null;
  const where = [placeText(listing.city, listing.state), distance ? `${distance} away` : null, listedAgo(listing.created_at)]
    .filter(Boolean)
    .join(' · ');
  const hasCert = docs.some((d) => d.doc_type === 'health_certificate');
  const sellerName = seller?.farm_name || seller?.display_name || 'Origin member';
  const sexLabel = listing.sex === 'female' && listing.species === 'cattle' ? 'Heifers / cows' : SEX_LABELS[listing.sex];

  const facts: [string, string | null][] = [
    ['Species', SPECIES_LABELS[listing.species]],
    ['Breed', listing.breed],
    ['Age', formatAge(listing.age_months)],
    ['Avg. weight', listing.weight_lbs ? `~${Number(listing.weight_lbs).toLocaleString()} lb` : null],
    ['Sex', sexLabel],
    ['Head', String(listing.head_count)],
  ];

  async function toggleSave() {
    if (!me) return;
    const next = !saved;
    setSaved(next);
    const { error } = next
      ? await supabase.from('saved_listings').insert({ user_id: me, listing_id: listing!.id })
      : await supabase.from('saved_listings').delete().eq('user_id', me).eq('listing_id', listing!.id);
    if (error) setSaved(!next);
  }

  async function message() {
    if (!me) return;
    setBusy('message');
    try {
      const conversationId = await startConversation(listing!.id, listing!.seller_id, me);
      router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
    } catch (e) {
      Alert.alert('Could not start a conversation', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function setStatus(status: Enums<'listing_status'>) {
    setBusy('status');
    const { data, error } = await supabase.from('listings').update({ status }).eq('id', listing!.id).select('*').single();
    setBusy(null);
    if (error) Alert.alert('Could not update the listing', error.message);
    else setListing(data);
  }

  async function openDoc(doc: Doc) {
    const url = await docUrl(doc.storage_path);
    if (url) Linking.openURL(url);
    else Alert.alert('Could not open the document');
  }

  return (
    <Screen edges={[]}>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.lg }}>
        <View>
          {photos.length ? (
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
              accessibilityLabel={`${photos.length} photos`}
            >
              {photos.map((uri) => (
                <Image key={uri} source={{ uri }} style={{ width, height: 320 }} contentFit="cover" transition={150} />
              ))}
            </ScrollView>
          ) : (
            <PhotoPlaceholder style={{ width, height: 320 }} label="No photos yet" />
          )}
          <View style={[styles.heroActions, { top: insets.top + 8 }]}>
            <IconButton icon="chevron-back" label="Back" onPress={() => router.back()} filled />
            <View style={styles.heroRight}>
              <IconButton
                icon="share-outline"
                label="Share listing"
                filled
                onPress={() => Share.share({ message: `${listing.title} — ${formatMoney(listing.price_cents)} ${PRICE_UNIT[listing.price_type]} on Origin Marketplace` })}
              />
              {!mine ? (
                <IconButton
                  icon={saved ? 'heart' : 'heart-outline'}
                  color={saved ? '#C0392B' : undefined}
                  label={saved ? 'Remove from saved' : 'Save listing'}
                  filled
                  onPress={toggleSave}
                />
              ) : null}
            </View>
          </View>
          {photos.length > 1 ? (
            <View style={[styles.counter, { backgroundColor: t.overlay }]}>
              <Text style={styles.counterText}>
                {page + 1} / {photos.length}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.content}>
          <View style={styles.titleBlock}>
            <View style={styles.badges}>
              {mine ? <Badge label={listing.status === 'active' ? 'Your listing · Active' : `Your listing · ${listing.status}`} /> : null}
              {hasCert ? <Badge label="Health cert" tone="success" icon="checkmark" /> : null}
              {seller?.verified ? <Badge label="Verified seller" /> : null}
            </View>
            <Text accessibilityRole="header" style={[styles.title, { color: t.text }]}>
              {listing.title}
            </Text>
            <Body muted size={14}>
              {where}
            </Body>
          </View>

          <Card style={styles.priceCard}>
            <Text style={[styles.priceLine, { color: t.muted }]}>
              <Text style={[styles.price, { color: t.primary }]}>{formatMoney(listing.price_cents)}</Text> {PRICE_UNIT[listing.price_type]}
            </Text>
            {total != null && listing.head_count > 1 ? (
              <Body size={14}>
                {listing.head_count} head · <Text style={{ fontFamily: fonts.bodyBold }}>{formatMoney(total)}</Text> for the lot
              </Body>
            ) : null}
            <View style={[styles.protect, { borderTopColor: t.divider }]}>
              <Ionicons name="shield-checkmark-outline" size={16} color={t.primary} />
              <Body size={13} style={{ color: t.mutedStrong }}>
                Payment held until you pick up the animals
              </Body>
            </View>
          </Card>

          <View style={[styles.facts, { backgroundColor: t.border, borderColor: t.border }]}>
            {facts
              .filter(([, v]) => v)
              .map(([label, value]) => (
                <View key={label} style={[styles.fact, { backgroundColor: t.surface }]}>
                  <Text style={[styles.factLabel, { color: t.muted }]}>{label}</Text>
                  <Text style={[styles.factValue, { color: t.text }]}>{value}</Text>
                </View>
              ))}
          </View>

          {docs.length || listing.official_ids.length ? (
            <View>
              <SectionTitle>Health and papers</SectionTitle>
              {docs.map((d) => (
                <Pressable key={d.id} accessibilityRole="link" onPress={() => openDoc(d)} style={[styles.docRow, { borderBottomColor: t.border }]}>
                  <Ionicons name="checkmark-circle-outline" size={22} color={t.primary} />
                  <View style={styles.flex}>
                    <Text style={[styles.docTitle, { color: t.text }]}>{DOC_LABELS[d.doc_type]}</Text>
                    <Body muted size={13}>
                      Uploaded {new Date(d.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · tap to view
                    </Body>
                  </View>
                </Pressable>
              ))}
              {listing.official_ids.length ? (
                <View style={[styles.docRow, { borderBottomColor: t.border }]}>
                  <Ionicons name="checkmark-circle-outline" size={22} color={t.primary} />
                  <View style={styles.flex}>
                    <Text style={[styles.docTitle, { color: t.text }]}>Official ID tags</Text>
                    <Body muted size={13}>
                      {listing.official_ids.length} recorded: {listing.official_ids.slice(0, 3).join(', ')}
                      {listing.official_ids.length > 3 ? '…' : ''}
                    </Body>
                  </View>
                </View>
              ) : null}
            </View>
          ) : null}

          <View style={[styles.info, { backgroundColor: t.infoBg }]}>
            <Ionicons name="information-circle-outline" size={18} color={t.infoText} />
            <Body size={14} style={{ flex: 1, color: t.infoText }}>
              Buying from out of state? Most livestock crossing state lines needs official ID and a vet health certificate.
            </Body>
          </View>

          {listing.description ? (
            <View>
              <SectionTitle>About this listing</SectionTitle>
              <Body style={{ color: t.neutralText }}>{listing.description}</Body>
            </View>
          ) : null}

          <Card style={styles.seller}>
            <Avatar name={sellerName} />
            <View style={styles.flex}>
              <Text style={[styles.sellerName, { color: t.text }]}>{sellerName}</Text>
              <Body muted size={13}>
                {[seller?.verified ? 'Verified seller' : 'Seller', placeText(seller?.city ?? null, seller?.state ?? null)].filter(Boolean).join(' · ')}
              </Body>
            </View>
          </Card>
          {!mine ? (
            <Text
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/report', params: { listing_id: listing.id } })}
              style={[styles.report, { color: t.muted }]}
            >
              Report this listing
            </Text>
          ) : null}
        </View>
      </ScrollView>

      <View style={[styles.bar, { backgroundColor: t.surface, borderTopColor: t.border, paddingBottom: Math.max(insets.bottom, 12) }]}>
        {mine ? (
          listing.status === 'sold' || listing.status === 'removed' ? (
            <Button label="Relist" onPress={() => setStatus('active')} loading={busy === 'status'} style={styles.flex} />
          ) : (
            <>
              <Button label="Remove" variant="danger" onPress={() => setStatus('removed')} disabled={!!busy} style={styles.flex} />
              <Button label="Mark as sold" onPress={() => setStatus('sold')} loading={busy === 'status'} style={styles.wide} />
            </>
          )
        ) : listing.status === 'active' ? (
          <>
            <Button label="Message" icon="chatbubble-outline" variant="secondary" onPress={message} loading={busy === 'message'} style={styles.flex} />
            <Button
              label={total != null ? `Buy · ${formatMoney(total)}` : 'Buy'}
              onPress={() => router.push({ pathname: '/checkout/[id]', params: { id: listing.id } })}
              style={styles.wide}
            />
          </>
        ) : (
          <Body muted style={{ flex: 1, textAlign: 'center' }}>
            This listing is {listing.status === 'pending' ? 'pending a sale' : 'no longer available'}.
          </Body>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  wide: { flex: 1.4 },
  heroActions: { position: 'absolute', left: spacing.md, right: spacing.md, flexDirection: 'row', justifyContent: 'space-between' },
  heroRight: { flexDirection: 'row', gap: 10 },
  counter: { position: 'absolute', right: spacing.md, bottom: 14, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  counterText: { color: '#FFFFFF', fontFamily: fonts.bodySemibold, fontSize: 13 },
  content: { padding: spacing.md, paddingTop: 20, gap: 20 },
  titleBlock: { gap: 8 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  title: { fontFamily: fonts.heading, fontSize: 26, lineHeight: 30, letterSpacing: -0.4 },
  priceCard: { padding: spacing.md, gap: 10 },
  priceLine: { fontFamily: fonts.body, fontSize: 15 },
  price: { fontFamily: fonts.heading, fontSize: 30 },
  protect: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 10, borderTopWidth: 1 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 1, borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  fact: { width: '49.8%', flexGrow: 1, paddingHorizontal: 14, paddingVertical: 12 },
  factLabel: { fontFamily: fonts.body, fontSize: 13 },
  factValue: { marginTop: 2, fontFamily: fonts.bodySemibold, fontSize: 16 },
  docRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 10, borderBottomWidth: 1 },
  docTitle: { fontFamily: fonts.bodySemibold, fontSize: 15 },
  info: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 12 },
  seller: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  sellerName: { fontFamily: fonts.bodySemibold, fontSize: 16 },
  report: { alignSelf: 'center', padding: 12, fontFamily: fonts.bodySemibold, fontSize: 14, textDecorationLine: 'underline' },
  bar: { flexDirection: 'row', gap: 10, paddingHorizontal: spacing.md, paddingTop: 12, borderTopWidth: 1 },
});
