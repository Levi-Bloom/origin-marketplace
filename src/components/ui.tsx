import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import type { ComponentProps, PropsWithChildren, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { fonts, radius, spacing, useTheme } from '@/lib/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

const symbol = require('../../assets/origin-symbol.png');

export function Screen({ children, edges = ['top'], style }: PropsWithChildren<{ edges?: Edge[]; style?: StyleProp<ViewStyle> }>) {
  const t = useTheme();
  return (
    <SafeAreaView edges={edges} style={[styles.screen, { backgroundColor: t.background }, style]}>
      {children}
    </SafeAreaView>
  );
}

/** The large, faint Origin symbol behind a screen's header. */
export function Watermark({ top = 0 }: { top?: number }) {
  const t = useTheme();
  return (
    <Image
      source={symbol}
      accessible={false}
      contentFit="contain"
      style={[styles.watermark, { top, opacity: t.watermarkOpacity }]}
    />
  );
}

/** "Origin Marketplace": Origin regular, Marketplace bold. */
export function BrandTitle({ size = 22 }: { size?: number }) {
  const t = useTheme();
  return (
    <Text accessibilityRole="header" style={{ fontSize: size, color: t.text, letterSpacing: -0.3 }}>
      <Text style={{ fontFamily: fonts.headingRegular }}>Origin </Text>
      <Text style={{ fontFamily: fonts.heading }}>Marketplace</Text>
    </Text>
  );
}

export function Title({ children, size = 26, style }: PropsWithChildren<{ size?: number; style?: StyleProp<TextStyle> }>) {
  const t = useTheme();
  return (
    <Text accessibilityRole="header" style={[{ fontFamily: fonts.heading, fontSize: size, letterSpacing: -0.5, color: t.text }, style]}>
      {children}
    </Text>
  );
}

export function SectionTitle({ children }: PropsWithChildren) {
  const t = useTheme();
  return <Text accessibilityRole="header" style={[styles.sectionTitle, { color: t.text }]}>{children}</Text>;
}

export function Body({ children, muted, size = 15, style, numberOfLines }: PropsWithChildren<{ muted?: boolean; size?: number; style?: StyleProp<TextStyle>; numberOfLines?: number }>) {
  const t = useTheme();
  return (
    <Text numberOfLines={numberOfLines} style={[{ fontFamily: fonts.body, fontSize: size, lineHeight: size * 1.45, color: muted ? t.muted : t.text }, style]}>
      {children}
    </Text>
  );
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, onPress, loading, disabled, variant = 'primary', icon, style }: ButtonProps) {
  const t = useTheme();
  const primary = variant === 'primary';
  const inactive = disabled || loading;
  const fg = primary ? t.onPrimary : variant === 'danger' ? t.danger : t.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: primary ? t.primary : t.surface,
          borderColor: primary ? t.primary : '#C9CEC3',
          opacity: inactive ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.buttonInner}>
          {icon ? <Ionicons name={icon} size={20} color={fg} /> : null}
          <Text style={[styles.buttonLabel, { color: fg, fontFamily: primary ? fonts.bodyBold : fonts.bodySemibold }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, color, filled, size = 44 }: { icon: IconName; label: string; onPress: () => void; color?: string; filled?: boolean; size?: number }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.iconButton,
        { width: size, height: size, borderRadius: size / 2, opacity: pressed ? 0.7 : 1 },
        filled && [styles.iconButtonFilled, { backgroundColor: t.surface }],
      ]}
    >
      <Ionicons name={icon} size={22} color={color ?? t.text} />
    </Pressable>
  );
}

export function Field({ label, hint, style, ...props }: TextInputProps & { label: string; hint?: string }) {
  const t = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: t.text }]}>{label}</Text>
      <TextInput
        placeholderTextColor="#6A7068"
        accessibilityLabel={label}
        {...props}
        style={[
          styles.input,
          { color: t.text, backgroundColor: t.surface, borderColor: t.inputBorder },
          props.multiline && styles.inputMultiline,
          style,
        ]}
      />
      {hint ? <Text style={[styles.hint, { color: t.muted }]}>{hint}</Text> : null}
    </View>
  );
}

export function Chip({ label, selected, onPress, compact }: { label: string; selected: boolean; onPress: () => void; compact?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        compact ? styles.chipCompact : styles.chip,
        {
          backgroundColor: selected ? t.primary : t.surface,
          borderColor: selected ? t.primary : t.inputBorder,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <Text style={[styles.chipLabel, { color: selected ? t.onPrimary : t.text }]}>{label}</Text>
    </Pressable>
  );
}

/** A row of equal options where exactly one is chosen. */
export function Segmented<T extends string | number>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={styles.segmented}>
      {options.map((o) => (
        <View key={String(o.value)} style={styles.flex}>
          <Chip label={o.label} selected={o.value === value} onPress={() => onChange(o.value)} compact />
        </View>
      ))}
    </View>
  );
}

export function Badge({ label, tone = 'neutral', icon }: { label: string; tone?: 'success' | 'neutral'; icon?: IconName }) {
  const t = useTheme();
  const bg = tone === 'success' ? t.successBg : t.neutralBg;
  const fg = tone === 'success' ? t.successText : t.neutralText;
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {icon ? <Ionicons name={icon} size={11} color={fg} /> : null}
      <Text style={[styles.badgeLabel, { color: fg }]}>{label}</Text>
    </View>
  );
}

export function Card({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const t = useTheme();
  return <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.border }, style]}>{children}</View>;
}

export function Row({ icon, title, subtitle, right, onPress, last }: { icon?: IconName; title: string; subtitle?: string; right?: ReactNode; onPress?: () => void; last?: boolean }) {
  const t = useTheme();
  const content = (
    <View style={[styles.row, !last && { borderBottomWidth: 1, borderBottomColor: t.divider }]}>
      {icon ? <Ionicons name={icon} size={22} color={t.text} /> : null}
      <View style={styles.flex}>
        <Text style={[styles.rowTitle, { color: t.text }]}>{title}</Text>
        {subtitle ? <Text style={[styles.rowSubtitle, { color: t.muted }]}>{subtitle}</Text> : null}
      </View>
      {right ?? (onPress ? <Ionicons name="chevron-forward" size={18} color={t.muted} /> : null)}
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      {content}
    </Pressable>
  );
}

export function Avatar({ name, size = 48 }: { name: string; size?: number }) {
  const t = useTheme();
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join('') || '?';
  return (
    <View accessible={false} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.successBg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: fonts.heading, fontSize: size * 0.36, color: t.successText }}>{initials}</Text>
    </View>
  );
}

export function EmptyState({ title, message, icon }: { title: string; message: string; icon?: IconName }) {
  const t = useTheme();
  return (
    <View style={styles.empty}>
      {icon ? <Ionicons name={icon} size={36} color={t.muted} /> : null}
      <Text style={[styles.emptyTitle, { color: t.text }]}>{title}</Text>
      <Text style={[styles.emptyMessage, { color: t.muted }]}>{message}</Text>
    </View>
  );
}

export function ErrorText({ children }: PropsWithChildren) {
  const t = useTheme();
  if (!children) return null;
  return <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 14, color: t.danger }}>{children}</Text>;
}

export function Loading() {
  const t = useTheme();
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={t.primary} />
    </View>
  );
}

/** Tinted box used where a listing has no photo yet. */
export function PhotoPlaceholder({ style, label = 'No photo' }: { style?: StyleProp<ViewStyle>; label?: string }) {
  const t = useTheme();
  return (
    <View style={[{ backgroundColor: t.photoTint, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Ionicons name="image-outline" size={22} color={t.muted} />
      <Text style={{ marginTop: 4, fontFamily: fonts.body, fontSize: 12, color: t.muted }}>{label}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  screen: { flex: 1 },
  watermark: { position: 'absolute', right: -170, width: 560, height: 270 },
  sectionTitle: { fontFamily: fonts.headingBold, fontSize: 18, marginBottom: spacing.sm },
  button: {
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  buttonInner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  buttonLabel: { fontSize: 16 },
  iconButton: { alignItems: 'center', justifyContent: 'center' },
  iconButtonFilled: { shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  field: { gap: 6 },
  fieldLabel: { fontFamily: fonts.bodySemibold, fontSize: 14 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    fontFamily: fonts.body,
    fontSize: 16,
  },
  inputMultiline: { minHeight: 104, paddingTop: 12, paddingBottom: 12, textAlignVertical: 'top' },
  hint: { fontFamily: fonts.body, fontSize: 13 },
  chip: { height: 38, paddingHorizontal: 16, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  chipCompact: { height: 42, paddingHorizontal: 8, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  chipLabel: { fontFamily: fonts.bodySemibold, fontSize: 14 },
  segmented: { flexDirection: 'row', gap: 6 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 3, alignSelf: 'flex-start', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  badgeLabel: { fontFamily: fonts.bodySemibold, fontSize: 11 },
  card: { borderWidth: 1, borderRadius: radius.lg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md - 4, minHeight: 56, paddingHorizontal: 14, paddingVertical: 10 },
  rowTitle: { fontFamily: fonts.bodySemibold, fontSize: 15 },
  rowSubtitle: { fontFamily: fonts.body, fontSize: 13, marginTop: 2 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.sm },
  emptyTitle: { fontFamily: fonts.headingBold, fontSize: 20, textAlign: 'center' },
  emptyMessage: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
});
