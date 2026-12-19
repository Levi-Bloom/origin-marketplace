import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { Body, Button, ErrorText, Field, Screen, Title } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { spacing, useTheme } from '@/lib/theme';

type Form = { display_name: string; farm_name: string; phone: string; city: string; state: string };
const EMPTY: Form = { display_name: '', farm_name: '', phone: '', city: '', state: '' };

export default function Account() {
  const t = useTheme();
  const { session } = useAuth();
  const [form, setForm] = useState<Form>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.rpc('get_my_profile').then(({ data, error }) => {
      const p = data?.[0];
      if (error) setError(error.message);
      if (p) {
        setForm({
          display_name: p.display_name ?? '',
          farm_name: p.farm_name ?? '',
          phone: p.phone ?? '',
          city: p.city ?? '',
          state: p.state ?? '',
        });
      }
      setLoading(false);
    });
  }, []);

  const set = (key: keyof Form) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setMessage(null);
  };

  async function save() {
    if (!session) return;
    setSaving(true);
    setError(null);
    const clean = (v: string) => v.trim() || null;
    const { error } = await supabase
      .from('profiles')
      .update({
        display_name: clean(form.display_name),
        farm_name: clean(form.farm_name),
        phone: clean(form.phone),
        city: clean(form.city),
        state: clean(form.state.toUpperCase()),
      })
      .eq('id', session.user.id);
    setSaving(false);
    if (error) setError(error.message);
    else setMessage('Saved');
  }

  if (loading) {
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator color={t.primary} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Title>Account</Title>
            <Body muted>{session?.user.email}</Body>
          </View>

          <Field label="Your name" value={form.display_name} onChangeText={set('display_name')} autoComplete="name" />
          <Field label="Farm or ranch name" value={form.farm_name} onChangeText={set('farm_name')} />
          <Field
            label="Phone (private)"
            value={form.phone}
            onChangeText={set('phone')}
            keyboardType="phone-pad"
            autoComplete="tel"
          />
          <View style={styles.row}>
            <View style={styles.flex}>
              <Field label="City" value={form.city} onChangeText={set('city')} />
            </View>
            <View style={styles.stateField}>
              <Field
                label="State"
                value={form.state}
                onChangeText={set('state')}
                autoCapitalize="characters"
                maxLength={2}
                placeholder="TX"
              />
            </View>
          </View>

          <ErrorText>{error}</ErrorText>
          {message ? <Body muted>{message}</Body> : null}
          <Button label="Save profile" onPress={save} loading={saving} />
          <Button label="Sign out" variant="secondary" onPress={() => supabase.auth.signOut()} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { padding: spacing.lg, gap: spacing.md },
  header: { gap: spacing.xs, marginBottom: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.md },
  stateField: { width: 90 },
});
