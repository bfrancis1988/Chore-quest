// Chore Legends look ("Storybook", picked by Brad Dec 20, 2026): warm parchment, gold frames,
// royal blue, berry ribbons and the painted island art up front. Fredoka for titles and buttons,
// Nunito for everything else. Big rounded touch targets for kids (min 64pt in kid mode).

export const colors = {
  parchment: '#FFF4D6',
  parchmentDeep: '#F3DFA8',
  parchmentEdge: '#C9A25E',
  /** Page ground behind parchment cards. */
  page: '#F6E7C1',
  royal: '#2747A8',
  royalDark: '#1A3178',
  royalLight: '#DCE5FF',
  gold: '#F5BE1B',
  goldDark: '#C48F00',
  goldLight: '#FFE9A3',
  leaf: '#46A84A',
  leafDark: '#2E7D32',
  leafLight: '#D9F2D2',
  sky: '#BFE6FF',
  skyDeep: '#8FD0FA',
  hill: '#7CCB62',
  hillDark: '#5BAF45',
  ink: '#3B2A14',
  inkSoft: '#6B5434',
  white: '#FFFFFF',
  berry: '#C2416B',
  berryDark: '#8E2A4C',
  fog: '#C9D3DC',
  fogDark: '#8C99A6',
  shadow: 'rgba(59, 42, 20, 0.18)',
} as const;

/**
 * Font families, loaded in app/_layout.tsx. Custom families carry their own weight, so styles set
 * fontFamily and never fontWeight (Android falls back to the system font when both are set).
 */
export const fonts = {
  display: 'Fredoka_700Bold',
  displaySemi: 'Fredoka_600SemiBold',
  body: 'Nunito_600SemiBold',
  bold: 'Nunito_700Bold',
  heavy: 'Nunito_800ExtraBold',
  black: 'Nunito_900Black',
} as const;

export const radius = {
  sm: 10,
  md: 16,
  lg: 24,
  xl: 32,
  pill: 999,
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const font = {
  small: 14,
  body: 17,
  large: 20,
  title: 26,
  hero: 34,
  giant: 56,
} as const;

/** Minimum touch target sizes. */
export const touch = {
  parent: 48,
  kid: 64,
} as const;

export const shadow = {
  shadowColor: '#3B2A14',
  shadowOpacity: 0.18,
  shadowRadius: 6,
  shadowOffset: { width: 0, height: 3 },
  elevation: 4,
} as const;

export type ButtonTone = 'gold' | 'royal' | 'leaf' | 'parchment' | 'berry';

export const tones: Record<ButtonTone, { bg: string; edge: string; text: string }> = {
  gold: { bg: colors.gold, edge: colors.goldDark, text: colors.ink },
  royal: { bg: colors.royal, edge: colors.royalDark, text: colors.white },
  leaf: { bg: colors.leaf, edge: colors.leafDark, text: colors.white },
  parchment: { bg: colors.parchment, edge: colors.parchmentEdge, text: colors.ink },
  berry: { bg: colors.berry, edge: colors.berryDark, text: colors.white },
};
