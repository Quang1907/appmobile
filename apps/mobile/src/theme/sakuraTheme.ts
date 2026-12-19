import { useColorScheme } from 'react-native';
import { useAppStore } from '../store/useAppStore';

export interface SakuraPalette {
  isDark: boolean;
  bg: string;
  bgSoft: string;
  card: string;
  cardElevated: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primaryDark: string;
  primarySoft: string;
  secondary: string;
  secondarySoft: string;
  sky: string;
  skySoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  tabBar: string;
  inputBg: string;
}

export const LIGHT_PALETTE: SakuraPalette = {
  isDark: false,
  bg: '#FFF6F9',
  bgSoft: '#FDECF2',
  card: '#FFFFFF',
  cardElevated: '#FFFBFD',
  border: '#F7D7E3',
  borderStrong: '#F2B5CB',
  text: '#2B192E',
  textSecondary: '#64486A',
  textMuted: '#987E9E',
  primary: '#E85D88',
  primaryDark: '#C93B6B',
  primarySoft: '#FFE4EE',
  secondary: '#8B6CE8',
  secondarySoft: '#F1EBFF',
  sky: '#4A9DF8',
  skySoft: '#E8F3FF',
  success: '#10B981',
  successSoft: '#DCFCE7',
  warning: '#F59E0B',
  warningSoft: '#FEF3C7',
  danger: '#EF4444',
  dangerSoft: '#FEE2E2',
  tabBar: '#FFFFFF',
  inputBg: '#FFF9FB',
};

export const DARK_PALETTE: SakuraPalette = {
  isDark: true,
  bg: '#140E1D',
  bgSoft: '#1E152B',
  card: '#211830',
  cardElevated: '#2A1F3D',
  border: '#3B2B52',
  borderStrong: '#593F78',
  text: '#FDF2F8',
  textSecondary: '#D8C2E6',
  textMuted: '#9C82B0',
  primary: '#FF7FA8',
  primaryDark: '#FF5C91',
  primarySoft: '#421B31',
  secondary: '#B79CFF',
  secondarySoft: '#2E214F',
  sky: '#7CC0FF',
  skySoft: '#182D47',
  success: '#34D399',
  successSoft: '#113A2D',
  warning: '#FBBF24',
  warningSoft: '#3D2B0D',
  danger: '#F87171',
  dangerSoft: '#451A1A',
  tabBar: '#1B1327',
  inputBg: '#191124',
};

export function useSakuraTheme(): SakuraPalette {
  const mode = useAppStore((s) => s.settings.themeMode);
  const system = useColorScheme();
  if (mode === 'dark') return DARK_PALETTE;
  if (mode === 'light') return LIGHT_PALETTE;
  return system === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
}
