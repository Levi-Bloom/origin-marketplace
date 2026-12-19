import { useColorScheme } from 'react-native';

/** Colors from the Origin Marketplace design canvas. */
const light = {
  background: '#F5F6F2',
  surface: '#FFFFFF',
  text: '#1A1D1A',
  muted: '#5E645D',
  mutedStrong: '#4A5049',
  border: '#E2E5DD',
  inputBorder: '#DCE0D6',
  divider: '#ECEEE8',
  primary: '#2F5D3A',
  onPrimary: '#FFFFFF',
  successBg: '#E6F0E4',
  successText: '#24502E',
  neutralBg: '#EEEFEA',
  neutralText: '#3B3F3A',
  infoBg: '#EAF1F8',
  infoText: '#1F3B57',
  danger: '#A1261D',
  photoTint: '#E3E8DE',
  overlay: 'rgba(20,22,20,0.75)',
  watermarkOpacity: 0.08,
};

const dark: typeof light = {
  background: '#141613',
  surface: '#1D201C',
  text: '#F0F2EC',
  muted: '#A3AA9F',
  mutedStrong: '#BFC5BA',
  border: '#30352E',
  inputBorder: '#3A4037',
  divider: '#272B25',
  primary: '#8DBF83',
  onPrimary: '#10200E',
  successBg: '#22351F',
  successText: '#B5D9AC',
  neutralBg: '#2A2E28',
  neutralText: '#D3D8CE',
  infoBg: '#1C2A38',
  infoText: '#BCD3EA',
  danger: '#F2B8B5',
  photoTint: '#2A3027',
  overlay: 'rgba(0,0,0,0.7)',
  watermarkOpacity: 0.12,
};

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

/** Custom fonts are picked by family name, one per weight. */
export const fonts = {
  heading: 'Archivo_800ExtraBold',
  headingBold: 'Archivo_700Bold',
  headingRegular: 'Archivo_400Regular',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemibold: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
};

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };
