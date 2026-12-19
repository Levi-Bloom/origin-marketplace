import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Body, Button, ErrorText, Field, IconButton, Loading, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { fonts, spacing, useTheme } from '@/lib/theme';

type Form = { display_name: string; farm_name: string; phone: string; city: string; state: string };
const EMPTY: Form = { display_name: '', farm_name: '', phone: '', city: '', state: '' };

export default function EditProfile() {
  const t = useTheme();
  const { session } = useAuth();
  const [form, setForm] = useState<Form>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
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

  const set = (key: keyof Form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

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
    else router.back();
  }

  return (
    <Screen>
      <View style={[styles.top, { borderBottomColor: t.border }]}>
        <IconButton icon="chevron-back" label="Back" onPress={() => router.back()} />
        <Text accessibilityRole="header" style={[styles.title, { color: t.text }]}>
          Profile details
        </Text>
      </View>
      {loading ? (
        <Loading />
      ) : (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <Body muted size={14}>
              {session?.user.email}
            </Body>
            <Field label="Your name" value={form.display_name} onChangeText={set('display_name')} autoComplete="name" />
            <Field label="Farm or ranch name" value={form.farm_name} onChangeText={set('farm_name')} hint="Shown to buyers instead of your name when set" />
            <Field label="Phone" value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel" hint="Private. Never shown on listings." />
            <View style={styles.row}>
              <View style={styles.flex}>
                <Field label="Town" value={form.city} onChangeText={set('city')} />
              </View>
              <View style={styles.state}>
                <Field label="State" value={form.state} onChangeText={set('state')} autoCapitalize="characters" maxLength={2} placeholder="TX" />
              </View>
            </View>
            <ErrorText>{error}</ErrorText>
            <Button label="Save" onPress={save} loading={saving} />
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingBottom: 6, borderBottomWidth: 1 },
  title: { fontFamily: fonts.headingBold, fontSize: 18 },
  body: { padding: spacing.md, gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md },
  state: { width: 90 },
});
