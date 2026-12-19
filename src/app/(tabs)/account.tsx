import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar, Badge, Body, Button, Card, PhotoPlaceholder, Row, Screen, SectionTitle, Title } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import type { Tables } from '@/lib/database.types';
import { formatMoney, placeText, PRICE_UNIT } from '@/lib/format';
import { photoUrl } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { fonts, spacing, useTheme } from '@/lib/theme';

type MyListing = Pick<Tables<'listings'>, 'id' | 'title' | 'price_cents' | 'price_type' | 'status'> & { cover: string | null };

const STATUS: Record<Tables<'listings'>['status'], { label: string; tone: 'success' | 'neutral' }> = {
  active: { label: 'Active', tone: 'success' },
  draft: { label: 'Draft', tone: 'neutral' },
  pending: { label: 'Pending', tone: 'neutral' },
  sold: { label: 'Sold', tone: 'neutral' },
  removed: { label: 'Removed', tone: 'neutral' },
};

export default function Account() {
  const t = useTheme();
  const { session } = useAuth();
  const [profile, setProfile] = useState<Tables<'profiles'> | null>(null);
  const [listings, setListings] = useState<MyListing[]>([]);
  const [savedCount, setSavedCount] = useState(0);
  const [orderCount, setOrderCount] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!session) return;
      let active = true;
      (async () => {
        const [p, l, s, o, adm] = await Promise.all([
          supabase.rpc('get_my_profile'),
          supabase
            .from('listings')
            .select('id, title, price_cents, price_type, status')
            .eq('seller_id', session.user.id)
            .neq('status', 'removed')
            .order('created_at', { ascending: false })
            .limit(20),
          supabase.from('saved_listings').select('listing_id', { count: 'exact', head: true }).eq('user_id', session.user.id),
          supabase.rpc('my_orders'),
          supabase.rpc('is_admin'),
        ]);
        const ids = (l.data ?? []).map((x) => x.id);
        const photos = ids.length
          ? (await supabase.from('listing_photos').select('listing_id, storage_path, sort_order').in('listing_id', ids).order('sort_order')).data ?? []
          : [];
        if (!active) return;
        setProfile(p.data?.[0] ?? null);
        setListings((l.data ?? []).map((x) => ({ ...x, cover: photoUrl(photos.find((ph) => ph.listing_id === x.id)?.storage_path) })));
        setSavedCount(s.count ?? 0);
        setOrderCount((o.data ?? []).filter((x) => x.status === 'paid' || x.status === 'picked_up' || x.status === 'disputed').length);
        setIsAdmin(!!adm.data);
      })();
      return () => {
        active = false;
      };
    }, [session]),
  );

  const name = profile?.display_name || session?.user.email || 'You';
  const subtitle = [profile?.farm_name, placeText(profile?.city ?? null, profile?.state ?? null)].filter(Boolean).join(' · ');

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.body}>
        <Title>Account</Title>

        <Card style={styles.profile}>
          <Avatar name={profile?.display_name || profile?.farm_name || name} size={56} />
          <View style={styles.flex}>
            <Text style={[styles.name, { color: t.text }]} numberOfLines={1}>
              {name}
            </Text>
            {subtitle ? <Body muted size={14}>{subtitle}</Body> : <Body muted size={14}>Add your farm and town</Body>}
            {profile?.verified ? (
              <View style={{ marginTop: 6 }}>
                <Badge label="Verified seller" tone="success" icon="checkmark" />
              </View>
            ) : null}
          </View>
          <Pressable onPress={() => router.push("/account/edit")} accessibilityRole="link" hitSlop={10}>
              <Text style={[styles.link, { color: t.primary }]}>Edit</Text>
            </Pressable>
        </Card>

        <View>
          <View style={styles.sectionHead}>
            <SectionTitle>My listings</SectionTitle>
            <Pressable onPress={() => router.push("/sell")} accessibilityRole="link" hitSlop={10}>
                <Text style={[styles.link, { color: t.primary }]}>+ New</Text>
              </Pressable>
          </View>
          <Card>
            {listings.length ? (
              listings.map((l, i) => (
                <Pressable key={l.id} onPress={() => router.push({ pathname: '/listing/[id]', params: { id: l.id } })} accessibilityRole="link" style={[styles.listing, i < listings.length - 1 && { borderBottomWidth: 1, borderBottomColor: t.divider }]}>
                    {l.cover ? <Image source={{ uri: l.cover }} style={styles.thumb} contentFit="cover" /> : <PhotoPlaceholder style={styles.thumb} label="" />}
                    <View style={styles.flex}>
                      <Text numberOfLines={1} style={[styles.listingTitle, { color: t.text }]}>
                        {l.title}
                      </Text>
                      <Body muted size={13}>
                        {formatMoney(l.price_cents)} {PRICE_UNIT[l.price_type]}
                      </Body>
                    </View>
                    <Badge label={STATUS[l.status].label} tone={STATUS[l.status].tone} />
                  </Pressable>
              ))
            ) : (
              <Row title="No listings yet" subtitle="List animals for sale from the Sell tab" icon="add-circle-outline" onPress={() => router.push('/sell')} last />
            )}
          </Card>
        </View>

        <View>
          <SectionTitle>Buying and selling</SectionTitle>
          <Card>
            <Row icon="heart-outline" title="Saved listings" subtitle={`${savedCount} saved`} onPress={() => router.push('/account/saved')} />
            <Row icon="bag-outline" title="Orders" subtitle={orderCount ? `${orderCount} in progress` : 'Purchases and sales'} onPress={() => router.push('/account/orders')} />
            <Row
              icon="card-outline"
              title="Payouts"
              subtitle={profile?.payouts_enabled ? 'On · paid to your bank' : 'Set up to get paid in the app'}
              onPress={() => router.push('/account/payouts')}
              last
            />
          </Card>
        </View>

        <View>
          <SectionTitle>Settings</SectionTitle>
          <Card>
            <Row icon="person-outline" title="Profile details" subtitle="Name, farm, phone and town" onPress={() => router.push('/account/edit')} />
            {Platform.OS !== 'web' ? (
              <Row icon="notifications-outline" title="Notifications" subtitle="Messages, sales and payouts" onPress={() => Linking.openSettings()} />
            ) : null}
            <Row
              icon="shield-checkmark-outline"
              title="Verification"
              subtitle={profile?.verified ? 'Verified' : 'Confirm your phone to get the badge'}
              onPress={() => router.push('/account/verify')}
              last={!isAdmin}
            />
            {isAdmin ? <Row icon="construct-outline" title="Admin" subtitle="Reports and disputes" onPress={() => router.push('/account/admin')} last /> : null}
          </Card>
        </View>

        <Button label="Sign out" variant="danger" onPress={() => supabase.auth.signOut()} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  body: { padding: spacing.md, paddingTop: spacing.sm, gap: 22 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: spacing.md },
  name: { fontFamily: fonts.bodyBold, fontSize: 17 },
  link: { fontFamily: fonts.bodySemibold, fontSize: 14, paddingVertical: 8 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  listing: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  thumb: { width: 52, height: 52, borderRadius: 10 },
  listingTitle: { fontFamily: fonts.bodySemibold, fontSize: 15 },
});
