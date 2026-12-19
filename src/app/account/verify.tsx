import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native';

import { ScreenHeader } from '@/components/ScreenHeader';
import { Body, Button, Card, ErrorText, Field, Loading, Screen } from '@/components/ui';
import { toE164 } from '@/lib/phone';
import { supabase } from '@/lib/supabase';
import { fonts, spacing, useTheme } from '@/lib/theme';

export default function Verify() {
  const t = useTheme();
  const [verified, setVerified] = useState<boolean | null>(null);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.rpc('get_my_profile').then(({ data }) => {
      setVerified(!!data?.[0]?.verified);
      if (data?.[0]?.phone) setPhone(data[0].phone);
    });
  }, []);

  const e164 = toE164(phone);

  async function send() {
    if (!e164) return;
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.updateUser({ phone: e164 });
    setBusy(false);
    if (error) return setError(error.message);
    setSentTo(e164);
  }

  async function check() {
    if (!sentTo) return;
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.verifyOtp({ phone: sentTo, token: code.trim(), type: 'phone_change' });
    if (error) {
      setBusy(false);
      return setError(error.message);
    }
    // A database trigger marks the profile verified once the phone is confirmed.
    const { data } = await supabase.rpc('get_my_profile');
    setBusy(false);
    setVerified(!!data?.[0]?.verified);
  }

  if (verified === null) return <Screen><ScreenHeader title="Verification" /><Loading /></Screen>;

  return (
    <Screen>
      <ScreenHeader title="Verification" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Card style={styles.card}>
            <Ionicons name={verified ? 'shield-checkmark' : 'shield-outline'} size={32} color={verified ? t.primary : t.mutedStrong} />
            <Text style={[styles.title, { color: t.text }]}>{verified ? 'You\u2019re verified' : 'Become a verified seller'}</Text>
            <Body muted>
              {verified
                ? 'Buyers see a Verified seller badge on your listings and in Messages.'
                : 'Confirm your phone number with a text message. Buyers trust verified sellers more, and they can filter for them. Your number is never shown to anyone.'}
            </Body>
          </Card>

          {!verified && !sentTo ? (
            <>
              <Field label="Mobile number" value={phone} onChangeText={setPhone} placeholder="(806) 555-0100" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
              <ErrorText>{error}</ErrorText>
              <Button label="Text me a code" onPress={send} loading={busy} disabled={!e164} />
            </>
          ) : null}

          {!verified && sentTo ? (
            <>
              <Body muted>We texted a 6-digit code to {sentTo}.</Body>
              <Field
                label="Code"
                value={code}
                onChangeText={(v) => setCode(v.replace(/\D/g, ''))}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                maxLength={6}
                autoFocus
              />
              <ErrorText>{error}</ErrorText>
              <Button label="Verify" onPress={check} loading={busy} disabled={code.length < 6} />
              <Button label="Use a different number" variant="secondary" onPress={() => { setSentTo(null); setCode(''); }} />
            </>
          ) : null}

          {verified ? <Button label="Done" variant="secondary" onPress={() => router.back()} /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.md, gap: spacing.md },
  card: { padding: spacing.lg, gap: 10, alignItems: 'flex-start' },
  title: { fontFamily: fonts.headingBold, fontSize: 20 },
});
