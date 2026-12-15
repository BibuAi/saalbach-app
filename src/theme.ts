import { Platform, type TextStyle } from 'react-native';

/** Saalbach-Palette: Weiß, Anthrazit, Signalrot. */
export const C = {
  bg: '#F3F3F4',
  card: '#FFFFFF',
  raised: '#FAFAFA',
  line: '#E6E6E8',
  lineStrong: '#D4D4D7',
  ink: '#1C1D1F',
  ink2: '#555759',
  ink3: '#8D8E90',
  ink4: '#B9BABC',
  red: '#E2231A',
  redDeep: '#B5150E',
  redSoft: '#FDECEB',
  green: '#12A150',
  greenSoft: '#E7F6EE',
  amber: '#E59400',
  amberSoft: '#FFF4DF',
  blue: '#1F6FE5',
  blueSoft: '#E8F0FD',
  piste: { easy: '#1F6FE5', intermediate: '#E2231A', advanced: '#1C1D1F', freeride: '#E59400', unknown: '#8D8E90' },
} as const;

export const R = { s: 10, m: 16, l: 24, xl: 32 } as const;

export const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, SFMono-Regular, Menlo, monospace' });

export const T = {
  hero: { fontSize: 64, fontWeight: '800', letterSpacing: -3, color: C.ink, fontVariant: ['tabular-nums'] },
  display: { fontSize: 40, fontWeight: '800', letterSpacing: -1.6, color: C.ink, fontVariant: ['tabular-nums'] },
  title: { fontSize: 30, fontWeight: '800', letterSpacing: -1, color: C.ink },
  h2: { fontSize: 20, fontWeight: '700', letterSpacing: -0.4, color: C.ink },
  h3: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2, color: C.ink },
  body: { fontSize: 15, fontWeight: '400', color: C.ink, lineHeight: 21 },
  small: { fontSize: 13, fontWeight: '500', color: C.ink2 },
  num: { fontSize: 22, fontWeight: '700', letterSpacing: -0.6, color: C.ink, fontVariant: ['tabular-nums'] },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 1.4, color: C.ink3, textTransform: 'uppercase' },
  hud: { fontFamily: mono, fontSize: 10.5, letterSpacing: 0.6, color: C.ink3 },
} satisfies Record<string, TextStyle>;

export const shadow = {
  shadowColor: '#000',
  shadowOpacity: 0.05,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: 6 },
} as const;
