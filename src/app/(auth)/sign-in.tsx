import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { Body, BrandTitle, Button, ErrorText, Field, Screen, Watermark } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { spacing } from '@/lib/theme';

/** Passwordless sign-in: email a 6-digit code, then verify it. New emails get an account. */
export default function SignIn() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmed = email.trim();
  const emailValid = /^\S+@\S+\.\S+$/.test(trimmed);

  async function sendCode() {
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOtp({ email: trimmed });
    setBusy(false);
    if (error) return setError(error.message);
    setStep('code');
  }

  async function verifyCode() {
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.verifyOtp({ email: trimmed, token: code.trim(), type: 'email' });
    setBusy(false);
    // On success the auth listener updates the session and the router leaves this screen.
    if (error) setError(error.message);
  }

  return (
    <Screen>
      <Watermark top={60} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <View style={styles.container}>
          <View style={styles.header}>
            <BrandTitle size={34} />
            <Body muted size={17}>
              Buy and sell livestock from farms and ranches near you.
            </Body>
          </View>

          {step === 'email' ? (
            <View style={styles.form}>
              <Field
                label="Email"
                value={email}
                onChangeText={setEmail}
                placeholder="you@yourfarm.com"
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                textContentType="emailAddress"
                returnKeyType="send"
                onSubmitEditing={() => emailValid && sendCode()}
              />
              <ErrorText>{error}</ErrorText>
              <Button label="Send sign-in code" onPress={sendCode} loading={busy} disabled={!emailValid} />
              <Body muted size={13}>
                No password needed. New here? We&apos;ll set up your account with the same code.
              </Body>
            </View>
          ) : (
            <View style={styles.form}>
              <Body muted>We sent a 6-digit code to {trimmed}.</Body>
              <Field
                label="Code"
                value={code}
                onChangeText={(v) => setCode(v.replace(/\D/g, ''))}
                placeholder="123456"
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                maxLength={8}
                autoFocus
                style={styles.code}
              />
              <ErrorText>{error}</ErrorText>
              <Button label="Sign in" onPress={verifyCode} loading={busy} disabled={code.length < 6} />
              <Button
                label="Use a different email"
                variant="secondary"
                onPress={() => {
                  setStep('email');
                  setCode('');
                  setError(null);
                }}
              />
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, justifyContent: 'center', padding: spacing.lg, gap: spacing.xl },
  header: { gap: spacing.sm },
  form: { gap: 14 },
  code: { fontSize: 24, letterSpacing: 8, minHeight: 56 },
});
