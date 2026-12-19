import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ListingSearchRow } from '@/lib/database.types';
import { formatAge, formatDistance, formatMoney, PRICE_UNIT } from '@/lib/format';
import { photoUrl } from '@/lib/storage';
import { fonts, useTheme } from '@/lib/theme';

import { Badge, PhotoPlaceholder } from './ui';

export function ListingCard({ item }: { item: ListingSearchRow }) {
  const t = useTheme();
  const cover = photoUrl(item.cover_path);
  const meta = [item.breed, formatAge(item.age_months)].filter(Boolean).join(' · ');
  const where = [formatDistance(item.distance_miles), item.city].filter(Boolean).join(' · ');
  const unit = item.price_type === 'lot' ? '' : PRICE_UNIT[item.price_type];

  return (
    <Pressable onPress={() => router.push({ pathname: '/listing/[id]', params: { id: item.id } })}
        accessibilityRole="link"
        accessibilityLabel={`${item.title}, ${formatMoney(item.price_cents)} ${unit}`}
        style={({ pressed }) => [styles.card, { backgroundColor: t.surface, borderColor: t.border, opacity: pressed ? 0.9 : 1 }]}
      >
        {cover ? (
          <Image source={{ uri: cover }} style={styles.photo} contentFit="cover" transition={150} />
        ) : (
          <PhotoPlaceholder style={styles.photo} />
        )}
        <View style={styles.body}>
          <Text numberOfLines={2} style={[styles.title, { color: t.text }]}>
            {item.title}
          </Text>
          {meta ? (
            <Text numberOfLines={1} style={[styles.meta, { color: t.muted }]}>
              {meta}
            </Text>
          ) : null}
          <Text style={[styles.price, { color: t.primary }]}>
            {formatMoney(item.price_cents)}
            {unit ? <Text style={[styles.unit, { color: t.muted }]}> {unit}</Text> : null}
          </Text>
          {where ? (
            <Text numberOfLines={1} style={[styles.meta, { color: t.muted }]}>
              {where}
            </Text>
          ) : null}
          {item.has_health_cert ? (
            <Badge label="Health cert" tone="success" icon="checkmark" />
          ) : item.is_registered ? (
            <Badge label="Registered" />
          ) : null}
        </View>
      </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  photo: { width: '100%', aspectRatio: 1 },
  body: { flex: 1, padding: 10, paddingBottom: 12, gap: 3 },
  title: { fontFamily: fonts.headingBold, fontSize: 15, lineHeight: 19 },
  meta: { fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 16 },
  price: { marginTop: 2, fontFamily: fonts.heading, fontSize: 18 },
  unit: { fontFamily: fonts.bodyMedium, fontSize: 12 },
});
