import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { Avatar, EmptyState, ErrorText, PhotoPlaceholder, Screen, Title } from '@/components/ui';
import type { ConversationSummaryRow } from '@/lib/database.types';
import { shortTime } from '@/lib/format';
import { photoUrl } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { fonts, spacing, useTheme } from '@/lib/theme';

type Tab = 'all' | 'buying' | 'selling';
const TABS: { value: Tab; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'buying', label: 'Buying' },
  { value: 'selling', label: 'Selling' },
];

export default function Messages() {
  const t = useTheme();
  const [rows, setRows] = useState<ConversationSummaryRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('all');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('my_conversations');
    setError(error?.message ?? null);
    setRows(data ?? []);
    setLoaded(true);
  }, []);

  // Reload whenever the tab comes back into view so unread counts stay fresh.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      supabase.rpc('my_conversations').then(({ data, error }) => {
        if (!active) return;
        setError(error?.message ?? null);
        setRows(data ?? []);
        setLoaded(true);
      });
      return () => {
        active = false;
      };
    }, []),
  );

  const shown = rows.filter((r) => (tab === 'all' ? true : tab === 'selling' ? r.i_am_seller : !r.i_am_seller));

  return (
    <Screen>
      <View style={styles.header}>
        <Title>Messages</Title>
        <View style={[styles.tabs, { backgroundColor: t.neutralBg }]} accessibilityRole="tablist">
          {TABS.map((o) => {
            const on = o.value === tab;
            return (
              <Pressable
                key={o.value}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => setTab(o.value)}
                style={[styles.tab, on && [styles.tabOn, { backgroundColor: t.surface }]]}
              >
                <Text style={[styles.tabLabel, { color: t.text }]}>{o.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <ErrorText>{error}</ErrorText>
      </View>

      <FlatList
        data={shown}
        keyExtractor={(r) => r.conversation_id}
        style={[styles.list, { backgroundColor: t.surface, borderTopColor: t.border }]}
        contentContainerStyle={{ flexGrow: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={t.primary}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
        renderItem={({ item }) => <ConversationRow item={item} />}
        ListEmptyComponent={
          loaded ? (
            <EmptyState
              icon="chatbubbles-outline"
              title="No messages yet"
              message={tab === 'selling' ? 'Buyers who message you about your listings show up here.' : 'Message a seller from any listing to ask questions or set up pickup.'}
            />
          ) : undefined
        }
      />
    </Screen>
  );
}

function ConversationRow({ item }: { item: ConversationSummaryRow }) {
  const t = useTheme();
  const unread = item.unread_count > 0;
  const cover = photoUrl(item.cover_path);
  const preview = item.last_body ?? (item.last_has_image ? 'Sent a photo' : 'No messages yet');
  return (
    <Pressable onPress={() => router.push({ pathname: '/chat/[id]', params: { id: item.conversation_id } })}
        accessibilityRole="link"
        accessibilityLabel={`${item.other_name}, about ${item.listing_title}. ${unread ? `${item.unread_count} unread. ` : ''}${preview}`}
        style={({ pressed }) => [styles.row, { borderBottomColor: t.divider, opacity: pressed ? 0.75 : 1 }]}
      >
        <Avatar name={item.other_name} />
        <View style={styles.flex}>
          <View style={styles.rowTop}>
            <Text numberOfLines={1} style={[styles.name, { color: t.text }]}>
              {item.other_name}
            </Text>
            <Text style={[styles.time, { color: t.muted }]}>{shortTime(item.last_message_at)}</Text>
          </View>
          <Text numberOfLines={1} style={[styles.listing, { color: t.mutedStrong }]}>
            {item.listing_title}
          </Text>
          <View style={styles.rowTop}>
            <Text numberOfLines={1} style={[styles.preview, { color: unread ? t.text : t.muted, fontFamily: unread ? fonts.bodyBold : fonts.body }]}>
              {item.last_from_me ? `You: ${preview}` : preview}
            </Text>
            {unread ? <View style={[styles.dot, { backgroundColor: t.primary }]} /> : null}
          </View>
        </View>
        {cover ? <Image source={{ uri: cover }} style={styles.thumb} contentFit="cover" /> : <PhotoPlaceholder style={styles.thumb} label="" />}
      </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 2 },
  header: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: 12, gap: 12 },
  tabs: { flexDirection: 'row', padding: 4, borderRadius: 12 },
  tab: { flex: 1, height: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  tabOn: { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  tabLabel: { fontFamily: fonts.bodySemibold, fontSize: 14 },
  list: { flex: 1, borderTopWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: spacing.md, paddingVertical: 14, borderBottomWidth: 1 },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 15 },
  time: { fontFamily: fonts.body, fontSize: 12 },
  listing: { fontFamily: fonts.body, fontSize: 13 },
  preview: { flex: 1, fontSize: 14 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  thumb: { width: 48, height: 48, borderRadius: 10 },
});
