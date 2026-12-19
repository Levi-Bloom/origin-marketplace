import { useColorScheme } from 'react-native';

const light = {
  background: '#FAF7F2',
  surface: '#FFFFFF',
  text: '#1F1B16',
  muted: '#6B6359',
  border: '#E4DDD2',
  primary: '#3F6B3A',
  onPrimary: '#FFFFFF',
  danger: '#B3261E',
};

const dark: typeof light = {
  background: '#15130F',
  surface: '#1F1C17',
  text: '#F2EDE5',
  muted: '#A89F92',
  border: '#36312A',
  primary: '#8DBF83',
  onPrimary: '#10200E',
  danger: '#F2B8B5',
};

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };
export const radius = { sm: 8, md: 12, lg: 20 };
