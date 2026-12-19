import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Body, Button, Chip, ErrorText, Field, IconButton } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { fonts, spacing, useTheme } from '@/lib/theme';

const REASONS = ['Animals don\u2019t match the listing', 'Looks like a scam', 'Missing or fake health papers', 'Animal welfare concern', 'Rude or threatening', 'Something else'];

/** Report a listing (listing_id) or a person (user_id). */
export default function Report() {
  const t = useTheme();
  const { listing_id, user_id } = useLocalSearchParams<{ listing_id?: string; user_id?: string }>();
  const { session } = useAuth();
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit() {
    if (!session || !reason) return;
    setBusy(true);
    setError(null);
    const { error } = await supabase.from('reports').insert({
      reporter_id: session.user.id,
      listing_id: listing_id ?? null,
      reported_user_id: user_id ?? null,
      reason: [reason, details.trim()].filter(Boolean).join(': ').slice(0, 2000),
    });
    setBusy(false);
    if (error) setError(error.message);
    else setDone(true);
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.sheet, { backgroundColor: t.surface }]}>
      <View style={styles.top}>
        <IconButton icon="close" label="Close" onPress={() => router.back()} />
        <Text accessibilityRole="header" style={[styles.title, { color: t.text }]}>
          {listing_id ? 'Report listing' : 'Report member'}
        </Text>
        <View style={{ width: 44 }} />
      </View>
      {done ? (
        <View style={styles.body}>
          <Text style={[styles.doneTitle, { color: t.text }]}>Thanks for telling us</Text>
          <Body muted>Our team reviews every report. If someone is in danger, call 911.</Body>
          <Button label="Close" onPress={() => router.back()} />
        </View>
      ) : (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <Body muted>What&apos;s wrong? The seller won&apos;t see who reported it.</Body>
            <View style={styles.wrap}>
              {REASONS.map((r) => (
                <Chip key={r} label={r} selected={reason === r} onPress={() => setReason(r)} />
              ))}
            </View>
            <Field label="Details (optional)" value={details} onChangeText={setDetails} multiline placeholder="Anything that helps us look into it" maxLength={1500} />
            <ErrorText>{error}</ErrorText>
            <Button label="Send report" onPress={submit} loading={busy} disabled={!reason} />
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6, paddingTop: 4 },
  title: { fontFamily: fonts.headingBold, fontSize: 18 },
  body: { padding: spacing.md, gap: spacing.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  doneTitle: { fontFamily: fonts.headingBold, fontSize: 22 },
});
