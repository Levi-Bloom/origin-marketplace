import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar, Body, ErrorText, IconButton, Loading, PhotoPlaceholder, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import type { Tables } from '@/lib/database.types';
import { formatMoney, PRICE_UNIT } from '@/lib/format';
import { compressPhoto, MESSAGE_PHOTO_BUCKET, photoUrl, uploadFile } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { fonts, spacing, useTheme } from '@/lib/theme';

type Message = Tables<'messages'>;
type Context = {
  otherId: string;
  otherName: string;
  otherVerified: boolean;
  listing: Pick<Tables<'listings'>, 'id' | 'title' | 'price_cents' | 'price_type' | 'head_count'> | null;
  cover: string | null;
};

function time(iso: string) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const me = session?.user.id;
  const [ctx, setCtx] = useState<Context | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const markingRef = useRef(false);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);

  // Load the conversation, its listing and the other person.
  useEffect(() => {
    let active = true;
    (async () => {
      const { data: c } = await supabase.from('conversations').select('*').eq('id', id).maybeSingle();
      if (!c || !active) return;
      const otherId = c.buyer_id === me ? c.seller_id : c.buyer_id;
      const [l, p, ph, m] = await Promise.all([
        supabase.from('listings').select('id, title, price_cents, price_type, head_count').eq('id', c.listing_id).maybeSingle(),
        supabase.from('profiles').select('display_name, farm_name, verified').eq('id', otherId).maybeSingle(),
        supabase.from('listing_photos').select('storage_path').eq('listing_id', c.listing_id).order('sort_order').limit(1),
        supabase.from('messages').select('*').eq('conversation_id', id).order('created_at', { ascending: true }).limit(300),
      ]);
      if (!active) return;
      setCtx({
        otherId,
        otherName: p.data?.farm_name || p.data?.display_name || 'Origin member',
        otherVerified: !!p.data?.verified,
        listing: l.data ?? null,
        cover: photoUrl(ph.data?.[0]?.storage_path),
      });
      setMessages(m.data ?? []);
    })();
    return () => {
      active = false;
    };
  }, [id, me]);

  // New messages arrive live.
  useEffect(() => {
    const channel = supabase
      .channel(`chat:${id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${id}` }, (payload) => {
        const msg = payload.new as Message;
        setMessages((cur) => (cur.some((x) => x.id === msg.id) ? cur : [...cur, msg]));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [id]);

  // Mark the other person's messages as read while this screen is open.
  const unreadIds = useMemo(() => messages.filter((m) => m.sender_id !== me && !m.read_at).map((m) => m.id), [messages, me]);
  useEffect(() => {
    if (!unreadIds.length || markingRef.current) return;
    markingRef.current = true;
    const now = new Date().toISOString();
    supabase
      .from('messages')
      .update({ read_at: now })
      .in('id', unreadIds)
      .then(() => {
        markingRef.current = false;
        setMessages((cur) => cur.map((m) => (unreadIds.includes(m.id) ? { ...m, read_at: now } : m)));
      });
  }, [unreadIds]);

  // Chat photos are private: fetch short-lived links for any we haven't loaded yet.
  const missing = useMemo(() => messages.map((m) => m.image_path).filter((p): p is string => !!p && !photoUrls[p]), [messages, photoUrls]);
  useEffect(() => {
    if (!missing.length) return;
    let active = true;
    supabase.storage
      .from(MESSAGE_PHOTO_BUCKET)
      .createSignedUrls(missing, 60 * 60)
      .then(({ data }) => {
        if (!active || !data) return;
        const next: Record<string, string> = {};
        data.forEach((d) => {
          if (d.path && d.signedUrl) next[d.path] = d.signedUrl;
        });
        setPhotoUrls((cur) => ({ ...cur, ...next }));
      });
    return () => {
      active = false;
    };
  }, [missing]);

  async function sendPhoto() {
    if (!me) return;
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (picked.canceled) return;
    setUploading(true);
    setError(null);
    try {
      const small = await compressPhoto(picked.assets[0].uri, 1280);
      const path = `${id}/${me}/${Date.now()}.jpg`;
      await uploadFile(MESSAGE_PHOTO_BUCKET, path, small, 'image/jpeg');
      setPhotoUrls((cur) => ({ ...cur, [path]: small }));
      const { data, error } = await supabase.from('messages').insert({ conversation_id: id, sender_id: me, image_path: path }).select('*').single();
      if (error) throw error;
      setMessages((cur) => (cur.some((x) => x.id === data.id) ? cur : [...cur, data]));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setUploading(false);
    }
  }

  async function send() {
    const body = draft.trim();
    if (!body || !me) return;
    setSending(true);
    setError(null);
    const { data, error } = await supabase.from('messages').insert({ conversation_id: id, sender_id: me, body }).select('*').single();
    setSending(false);
    if (error) return setError(error.message);
    setDraft('');
    setMessages((cur) => (cur.some((x) => x.id === data.id) ? cur : [...cur, data]));
  }

  if (!ctx) return <Screen><Loading /></Screen>;
  const reversed = [...messages].reverse();

  return (
    <Screen>
      <View style={styles.header}>
        <IconButton icon="chevron-back" label="Back to messages" onPress={() => router.back()} />
        <Avatar name={ctx.otherName} size={40} />
        <View style={styles.flex}>
          <Text accessibilityRole="header" numberOfLines={1} style={[styles.name, { color: t.text }]}>
            {ctx.otherName}
          </Text>
          {ctx.otherVerified ? (
            <Body muted size={12}>
              Verified seller
            </Body>
          ) : null}
        </View>
        <IconButton icon="flag-outline" label={`Report ${ctx.otherName}`} onPress={() => router.push({ pathname: '/report', params: { user_id: ctx.otherId } })} />
      </View>

      {ctx.listing ? (
        <Pressable onPress={() => router.push({ pathname: '/listing/[id]', params: { id: ctx.listing!.id } })} accessibilityRole="link" style={[styles.context, { backgroundColor: t.surface, borderColor: t.border }]}>
            {ctx.cover ? <Image source={{ uri: ctx.cover }} style={styles.thumb} contentFit="cover" /> : <PhotoPlaceholder style={styles.thumb} label="" />}
            <View style={styles.flex}>
              <Text numberOfLines={1} style={[styles.contextTitle, { color: t.text }]}>
                {ctx.listing.title}
              </Text>
              <Body muted size={13}>
                {formatMoney(ctx.listing.price_cents)} {PRICE_UNIT[ctx.listing.price_type]} · {ctx.listing.head_count} head
              </Body>
            </View>
            <Ionicons name="chevron-forward" size={18} color={t.muted} />
          </Pressable>
      ) : null}

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <FlatList
          data={reversed}
          inverted
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.messages}
          renderItem={({ item }) => {
            const mine = item.sender_id === me;
            return (
              <View style={[styles.bubbleWrap, { alignItems: mine ? 'flex-end' : 'flex-start' }]}>
                <View
                  style={[
                    styles.bubble,
                    mine
                      ? { backgroundColor: t.primary, borderColor: t.primary, borderBottomRightRadius: 4 }
                      : { backgroundColor: t.surface, borderColor: t.border, borderBottomLeftRadius: 4 },
                  ]}
                >
                  {item.image_path ? (
                    <Pressable accessibilityRole="imagebutton" accessibilityLabel="Photo. Tap to enlarge." onPress={() => setViewing(photoUrls[item.image_path!] ?? null)}>
                      {photoUrls[item.image_path] ? (
                        <Image source={{ uri: photoUrls[item.image_path] }} style={styles.photo} contentFit="cover" />
                      ) : (
                        <View style={[styles.photo, styles.photoLoading]}>
                          <ActivityIndicator color={mine ? t.onPrimary : t.primary} />
                        </View>
                      )}
                    </Pressable>
                  ) : null}
                  {item.body ? <Text style={[styles.bubbleText, { color: mine ? t.onPrimary : t.text }]}>{item.body}</Text> : null}
                </View>
                <Text style={[styles.time, { color: t.muted }]}>
                  {time(item.created_at)}
                  {mine && item.read_at ? ' · Read' : ''}
                </Text>
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyChat}>
              <Body muted style={{ textAlign: 'center' }}>
                Say hello and ask about the animals, papers or a pickup day.
              </Body>
            </View>
          }
        />
        <ErrorText>{error}</ErrorText>
        <View style={[styles.composer, { backgroundColor: t.surface, borderTopColor: t.border, paddingBottom: Math.max(insets.bottom, 10) }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send a photo"
            onPress={sendPhoto}
            disabled={uploading}
            style={[styles.attach, { backgroundColor: t.neutralBg }]}
          >
            {uploading ? <ActivityIndicator color={t.text} /> : <Ionicons name="image-outline" size={22} color={t.text} />}
          </Pressable>
          <TextInput
            accessibilityLabel={`Message ${ctx.otherName}`}
            value={draft}
            onChangeText={setDraft}
            placeholder={`Message ${ctx.otherName}`}
            placeholderTextColor="#6A7068"
            multiline
            maxLength={4000}
            style={[styles.input, { backgroundColor: t.background, borderColor: t.inputBorder, color: t.text }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send"
            accessibilityState={{ disabled: !draft.trim() || sending }}
            disabled={!draft.trim() || sending}
            onPress={send}
            style={[styles.send, { backgroundColor: t.primary, opacity: !draft.trim() || sending ? 0.5 : 1 }]}
          >
            <Ionicons name="arrow-up" size={22} color={t.onPrimary} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      <Modal visible={!!viewing} transparent animationType="fade" onRequestClose={() => setViewing(null)}>
        <View style={styles.viewer}>
          {viewing ? <Image source={{ uri: viewing }} style={styles.viewerImage} contentFit="contain" /> : null}
          <View style={[styles.viewerClose, { top: insets.top + 8 }]}>
            <IconButton icon="close" label="Close photo" onPress={() => setViewing(null)} color="#FFFFFF" />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6, paddingBottom: 8 },
  name: { fontFamily: fonts.headingBold, fontSize: 17 },
  context: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: spacing.md, marginBottom: 4, padding: 8, borderWidth: 1, borderRadius: 12 },
  thumb: { width: 44, height: 44, borderRadius: 8 },
  contextTitle: { fontFamily: fonts.bodySemibold, fontSize: 14 },
  messages: { padding: spacing.md, gap: 8, flexGrow: 1 },
  bubbleWrap: { gap: 3 },
  bubble: { maxWidth: '80%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, borderWidth: 1 },
  bubbleText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
  time: { fontFamily: fonts.body, fontSize: 11 },
  emptyChat: { flex: 1, justifyContent: 'center', padding: spacing.xl, transform: [{ scaleY: -1 }] },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 10, borderTopWidth: 1 },
  input: { flex: 1, minHeight: 44, maxHeight: 120, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, borderWidth: 1, borderRadius: 22, fontFamily: fonts.body, fontSize: 16 },
  attach: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  photo: { width: 220, height: 220, borderRadius: 12, marginVertical: 2 },
  photoLoading: { alignItems: 'center', justifyContent: 'center' },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'center' },
  viewerImage: { width: '100%', height: '80%' },
  viewerClose: { position: 'absolute', right: 12 },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
