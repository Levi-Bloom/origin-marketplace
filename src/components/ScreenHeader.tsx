import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { fonts, useTheme } from '@/lib/theme';

import { IconButton } from './ui';

/** Back button and title used by pushed screens. */
export function ScreenHeader({ title, right, fallback = '/account' }: { title: string; right?: ReactNode; fallback?: string }) {
  const t = useTheme();
  return (
    <View style={[styles.top, { borderBottomColor: t.border }]}>
      <IconButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback as never))} />
      <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, { color: t.text }]}>
        {title}
      </Text>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingBottom: 6, borderBottomWidth: 1 },
  title: { flex: 1, fontFamily: fonts.headingBold, fontSize: 18 },
});
