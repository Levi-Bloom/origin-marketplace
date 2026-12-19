import type { PropsWithChildren } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { radius, spacing, useTheme } from '@/lib/theme';

export function Screen({ children, edges = ['top'] }: PropsWithChildren<{ edges?: Edge[] }>) {
  const t = useTheme();
  return (
    <SafeAreaView edges={edges} style={[styles.screen, { backgroundColor: t.background }]}>
      {children}
    </SafeAreaView>
  );
}

export function Title({ children }: PropsWithChildren) {
  const t = useTheme();
  return <Text style={[styles.title, { color: t.text }]}>{children}</Text>;
}

export function Body({ children, muted }: PropsWithChildren<{ muted?: boolean }>) {
  const t = useTheme();
  return <Text style={[styles.body, { color: muted ? t.muted : t.text }]}>{children}</Text>;
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary';
};

export function Button({ label, onPress, loading, disabled, variant = 'primary' }: ButtonProps) {
  const t = useTheme();
  const primary = variant === 'primary';
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: primary ? t.primary : 'transparent',
          borderColor: primary ? t.primary : t.border,
          opacity: inactive ? 0.5 : pressed ? 0.85 : 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={primary ? t.onPrimary : t.text} />
      ) : (
        <Text style={[styles.buttonLabel, { color: primary ? t.onPrimary : t.text }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const t = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: t.muted }]}>{label}</Text>
      <TextInput
        placeholderTextColor={t.muted}
        {...props}
        style={[
          styles.input,
          { color: t.text, backgroundColor: t.surface, borderColor: t.border },
          props.style,
        ]}
      />
    </View>
  );
}

export function EmptyState({ title, message }: { title: string; message: string }) {
  const t = useTheme();
  return (
    <View style={styles.empty}>
      <Text style={[styles.emptyTitle, { color: t.text }]}>{title}</Text>
      <Text style={[styles.body, { color: t.muted, textAlign: 'center' }]}>{message}</Text>
    </View>
  );
}

export function ErrorText({ children }: PropsWithChildren) {
  const t = useTheme();
  if (!children) return null;
  return <Text style={[styles.body, { color: t.danger }]}>{children}</Text>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
  body: { fontSize: 16, lineHeight: 22 },
  button: {
    minHeight: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  buttonLabel: { fontSize: 16, fontWeight: '600' },
  field: { gap: spacing.xs },
  fieldLabel: { fontSize: 14, fontWeight: '500' },
  input: {
    minHeight: 50,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 16,
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.sm },
  emptyTitle: { fontSize: 20, fontWeight: '600' },
});
