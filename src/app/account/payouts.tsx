import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ScreenHeader } from '@/components/ScreenHeader';
import { Body, Button, Card, ErrorText, Loading, Screen } from '@/components/ui';
import { callFunction } from '@/lib/api';
import { fonts, spacing, useTheme } from '@/lib/theme';

type Status = { connected: boolean; payouts_enabled: boolean; details_submitted: boolean };

export default function Payouts() {
  const t = useTheme();
  const { refresh } = useLocalSearchParams<{ refresh?: string }>();
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState<'start' | 'dashboard' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await callFunction<Status>('stripe-connect-onboard', { action: 'status' });
    return res;
  }, []);

  // Re-check every time the screen shows, e.g. coming back from Stripe.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      load().then((res) => {
        if (!active) return;
        if (res.ok) setStatus(res.data);
        else setError(res.error);
      });
      return () => {
        active = false;
      };
    }, [load]),
  );

  async function open(action: 'start' | 'dashboard') {
    setBusy(action);
    setError(null);
    const res = await callFunction<{ url: string }>('stripe-connect-onboard', { action });
    if (!res.ok) {
      setBusy(null);
      return setError(res.error);
    }
    await WebBrowser.openBrowserAsync(res.data.url);
    const again = await load();
    if (again.ok) setStatus(again.data);
    setBusy(null);
  }

  const ready = status?.payouts_enabled;

  return (
    <Screen>
      <ScreenHeader title="Payouts" />
      {!status && !error ? (
        <Loading />
      ) : (
        <ScrollView contentContainerStyle={styles.body}>
          <Card style={styles.card}>
            <Ionicons name={ready ? 'checkmark-circle' : 'card-outline'} size={32} color={ready ? t.primary : t.mutedStrong} />
            <Text style={[styles.title, { color: t.text }]}>
              {ready ? 'Payouts are on' : status?.details_submitted ? 'Stripe is checking your details' : 'Get paid in the app'}
            </Text>
            <Body muted>
              {ready
                ? 'When a buyer confirms pickup, the sale price minus the platform fee goes to your bank, usually within 2 business days.'
                : status?.details_submitted
                  ? 'This usually takes a few minutes. You may need to add a missing detail.'
                  : 'Buyers can only pay you in the app once payouts are set up. Stripe, our payment partner, asks for your bank account and a few identity details.'}
            </Body>
          </Card>

          {refresh ? <Body muted size={14}>The setup link expired. Tap below to pick up where you left off.</Body> : null}
          <ErrorText>{error}</ErrorText>

          {!ready ? (
            <Button label={status?.connected ? 'Continue setup with Stripe' : 'Set up payouts'} onPress={() => open('start')} loading={busy === 'start'} />
          ) : (
            <Button label="Open Stripe dashboard" variant="secondary" icon="open-outline" onPress={() => open('dashboard')} loading={busy === 'dashboard'} />
          )}

          <View style={[styles.note, { backgroundColor: t.infoBg }]}>
            <Ionicons name="shield-checkmark-outline" size={18} color={t.infoText} />
            <Body size={14} style={{ flex: 1, color: t.infoText }}>
              Origin never sees your bank login. Your details are handled by Stripe.
            </Body>
          </View>
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.md, gap: spacing.md },
  card: { padding: spacing.lg, gap: 10, alignItems: 'flex-start' },
  title: { fontFamily: fonts.headingBold, fontSize: 20 },
  note: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 12 },
});
