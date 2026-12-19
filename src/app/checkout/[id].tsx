import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Body, Button, Card, ErrorText, IconButton, Loading, PhotoPlaceholder, Screen } from '@/components/ui';
import { callFunction } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { startConversation } from '@/lib/conversations';
import type { Tables } from '@/lib/database.types';
import { formatMoney, lotTotal, placeText, PRICE_UNIT } from '@/lib/format';
import { paymentsAvailable, paymentsUnavailableReason, usePayment } from '@/lib/payments';
import { photoUrl } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { fonts, spacing, useTheme } from '@/lib/theme';

type Info = { listing: Tables<'listings'>; cover: string | null; seller: string; sellerCanBePaid: boolean };
type Checkout = { order_id: string; client_secret: string; amount_cents: number };

export default function CheckoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const { pay } = usePayment();
  const [info, setInfo] = useState<Info | null>(null);
  const [busy, setBusy] = useState<'pay' | 'message' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: listing } = await supabase.from('listings').select('*').eq('id', id).single();
      if (!listing || !active) return;
      const [ph, sp] = await Promise.all([
        supabase.from('listing_photos').select('storage_path').eq('listing_id', id).order('sort_order').limit(1),
        supabase.from('profiles').select('display_name, farm_name, payouts_enabled').eq('id', listing.seller_id).maybeSingle(),
      ]);
      if (!active) return;
      setInfo({
        listing,
        cover: photoUrl(ph.data?.[0]?.storage_path),
        seller: sp.data?.farm_name || sp.data?.display_name || 'the seller',
        sellerCanBePaid: !!sp.data?.payouts_enabled,
      });
    })();
    return () => {
      active = false;
    };
  }, [id]);

  if (!info) return <Screen><Loading /></Screen>;
  const { listing, cover, seller, sellerCanBePaid } = info;
  const total = lotTotal(listing.price_cents, listing.price_type, listing.head_count);
  const byWeight = listing.price_type === 'per_lb';

  // Why the buyer can't pay in the app right now, if they can't.
  const blocker = !paymentsAvailable
    ? paymentsUnavailableReason
    : byWeight
      ? 'This listing is priced by weight, so the total isn\u2019t known yet. Agree the total with the seller in Messages.'
      : !sellerCanBePaid
        ? `${seller} hasn\u2019t set up in-app payouts yet. Arrange payment with them in Messages.`
        : listing.status !== 'active'
          ? 'This listing is no longer for sale.'
          : null;

  async function messageSeller() {
    if (!session) return;
    setBusy('message');
    try {
      const conversationId = await startConversation(listing.id, listing.seller_id, session.user.id);
      router.replace({ pathname: '/chat/[id]', params: { id: conversationId } });
    } catch (e) {
      Alert.alert('Could not start a conversation', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function payNow() {
    setBusy('pay');
    setError(null);
    const res = await callFunction<Checkout>('create-checkout', { listing_id: listing.id });
    if (!res.ok) {
      setBusy(null);
      return setError(res.error);
    }
    const result = await pay(res.data.client_secret);
    setBusy(null);
    if (result.status === 'paid') {
      router.replace({ pathname: '/order/[id]', params: { id: res.data.order_id, justPaid: '1' } });
    } else if (result.status === 'failed') {
      setError(result.message);
    }
  }

  const steps = [
    'You pay now. Origin holds the money; the seller doesn\u2019t get it yet.',
    'Pick up the animals and check them over. Set the date in Messages.',
    'Confirm pickup and the seller is paid. Something wrong? Report it within 72 hours.',
  ];

  return (
    <Screen>
      <View style={[styles.top, { borderBottomColor: t.border }]}>
        <IconButton icon="chevron-back" label="Back to listing" onPress={() => router.back()} />
        <Text accessibilityRole="header" style={[styles.topTitle, { color: t.text }]}>
          Checkout
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <Card style={styles.summary}>
          {cover ? <Image source={{ uri: cover }} style={styles.thumb} contentFit="cover" /> : <PhotoPlaceholder style={styles.thumb} label="" />}
          <View style={styles.flex}>
            <Text style={[styles.itemTitle, { color: t.text }]} numberOfLines={2}>
              {listing.title}
            </Text>
            <Body muted size={13}>
              {[seller, placeText(listing.city, listing.state)].filter(Boolean).join(' · ')}
            </Body>
          </View>
        </Card>

        <Card style={styles.section}>
          <Text style={[styles.sectionTitle, { color: t.text }]}>Order summary</Text>
          <View style={styles.line}>
            <Body style={{ color: t.mutedStrong, flex: 1 }}>
              {listing.price_type === 'each'
                ? `${listing.head_count} head × ${formatMoney(listing.price_cents)}`
                : listing.price_type === 'lot'
                  ? `Whole lot · ${listing.head_count} head`
                  : `${formatMoney(listing.price_cents)} ${PRICE_UNIT.per_lb} · weighed at pickup`}
            </Body>
            <Body>{total != null ? formatMoney(total) : 'TBD'}</Body>
          </View>
          <View style={styles.line}>
            <Body style={{ color: t.mutedStrong }}>Platform fee</Body>
            <Body style={{ color: t.mutedStrong }}>Paid by seller</Body>
          </View>
          <View style={[styles.line, styles.totalLine, { borderTopColor: t.divider }]}>
            <Text style={[styles.totalLabel, { color: t.text }]}>Total</Text>
            <Text style={[styles.total, { color: t.primary }]}>{total != null ? formatMoney(total) : 'By weight'}</Text>
          </View>
        </Card>

        <Card style={styles.section}>
          <Text style={[styles.sectionTitle, { color: t.text }]}>How your payment is protected</Text>
          {steps.map((s, i) => (
            <View key={s} style={styles.step}>
              <View style={[styles.stepNum, { backgroundColor: t.successBg }]}>
                <Text style={[styles.stepNumText, { color: t.successText }]}>{i + 1}</Text>
              </View>
              <Body size={14} style={styles.flex}>
                {s}
              </Body>
            </View>
          ))}
        </Card>

        {blocker ? (
          <View style={[styles.notice, { backgroundColor: t.infoBg }]}>
            <Ionicons name="information-circle-outline" size={18} color={t.infoText} />
            <Body size={14} style={{ flex: 1, color: t.infoText }}>
              {blocker}
            </Body>
          </View>
        ) : null}
        <ErrorText>{error}</ErrorText>
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: t.surface, borderTopColor: t.border, paddingBottom: Math.max(insets.bottom, 12) }]}>
        {blocker ? (
          <Button label={`Message ${seller}`} icon="chatbubble-outline" onPress={messageSeller} loading={busy === 'message'} />
        ) : (
          <Button label={`Pay ${formatMoney(total ?? 0)}`} icon="lock-closed" onPress={payNow} loading={busy === 'pay'} />
        )}
        <Body muted size={12} style={{ textAlign: 'center' }}>
          By buying you agree to the Origin Marketplace terms. Payments are processed by Stripe.
        </Body>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingBottom: 6, borderBottomWidth: 1 },
  topTitle: { fontFamily: fonts.headingBold, fontSize: 18 },
  body: { padding: spacing.md, gap: spacing.md },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  thumb: { width: 64, height: 64, borderRadius: 10 },
  itemTitle: { fontFamily: fonts.headingBold, fontSize: 16 },
  section: { padding: spacing.md, gap: 10 },
  sectionTitle: { fontFamily: fonts.headingBold, fontSize: 17, marginBottom: 2 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  totalLine: { paddingTop: 10, borderTopWidth: 1, alignItems: 'center' },
  totalLabel: { fontFamily: fonts.bodyBold, fontSize: 15 },
  total: { fontFamily: fonts.heading, fontSize: 20 },
  step: { flexDirection: 'row', gap: 12 },
  stepNum: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { fontFamily: fonts.bodyBold, fontSize: 13 },
  notice: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 12 },
  footer: { paddingHorizontal: spacing.md, paddingTop: 12, gap: 8, borderTopWidth: 1 },
});
