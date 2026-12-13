/**
 * Light, fog and trees of the 3D sheet through the year, after the 2.5D pixel-art grammar of the
 * Lemo Opuscar style guide: one key light and one fog colour per "set" (here per season), a large
 * cold, pale ambient against small warm practicals (the village windows, the lamp at the Place),
 * the darkest value a warm ink, never black. Pure: colours are sRGB hex strings, mixed in sRGB.
 */

export interface SeasonLight {
  /** Key (sun or moon) colour and intensity, elevation above the horizon in radians. */
  key: string;
  keyIntensity: number;
  elevation: number;
  /** Hemisphere fill: sky and ground colours, intensity. */
  sky: string;
  ground: string;
  fill: number;
  /** Fog and backdrop colour, and the backdrop's top. */
  fog: string;
  backdrop: string;
  /** Village windows and the practical lights, 0 (off) – 1 (night). */
  windows: number;
  /** Tint of the leafy trees, and how bare they are (≥ 0.5 = winter trees). */
  foliage: string;
  bare: number;
}

interface Anchor extends SeasonLight {
  /** Day of the anchor as a fraction of the year. */
  at: number;
}

/** Mid-January, mid-April, mid-July, mid-October. */
const ANCHORS: Anchor[] = [
  {
    at: 0.04,
    key: '#d4dff0',
    keyIntensity: 1.55,
    elevation: (17 * Math.PI) / 180,
    sky: '#c6d3e3',
    ground: '#8a8476',
    fill: 1.35,
    fog: '#d3dbe4',
    backdrop: '#eef2f6',
    windows: 0.45,
    foliage: '#8b7d68',
    bare: 1,
  },
  {
    at: 0.29,
    key: '#f7f1dc',
    keyIntensity: 2.05,
    elevation: (38 * Math.PI) / 180,
    sky: '#cfe0ea',
    ground: '#99a37c',
    fill: 1.4,
    fog: '#dfe8dc',
    backdrop: '#f1f6ef',
    windows: 0.08,
    foliage: '#93c15c',
    bare: 0,
  },
  {
    at: 0.54,
    key: '#fff0cc',
    keyIntensity: 2.35,
    elevation: (57 * Math.PI) / 180,
    sky: '#d2e1ec',
    ground: '#a69f72',
    fill: 1.3,
    fog: '#ebe5cf',
    backdrop: '#f8f4e6',
    windows: 0,
    foliage: '#5a9640',
    bare: 0,
  },
  {
    at: 0.79,
    key: '#ffd5a0',
    keyIntensity: 1.85,
    elevation: (27 * Math.PI) / 180,
    sky: '#ccd4df',
    ground: '#a08a6a',
    fill: 1.3,
    fog: '#e5d5c1',
    backdrop: '#f5ece1',
    windows: 0.3,
    foliage: '#c97a32',
    bare: 0.3,
  },
];

/** The night sheet: moonlight, a deep blue fog, every window lit. */
const NIGHT = {
  key: '#9fb6e2',
  keyScale: 0.75,
  sky: '#3a4866',
  ground: '#151a26',
  fillScale: 0.95,
  fog: '#1c2335',
  backdrop: '#242d44',
};

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mixHex(a: string, b: string, t: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const c = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (t: number): number => t * t * (3 - 2 * t);

/** The set of a day of the year (`season` = fraction of the year, 0 = 1 January), by day or by night. */
export function seasonLight(season: number, theme: 'light' | 'dark' = 'light'): SeasonLight {
  const s = ((season % 1) + 1) % 1;
  // The anchor at or before the day, and the next one round the year.
  let i = ANCHORS.length - 1;
  for (let k = 0; k < ANCHORS.length; k++) if (ANCHORS[k].at <= s) i = k;
  const a = ANCHORS[i];
  const b = ANCHORS[(i + 1) % ANCHORS.length];
  const span = (((b.at - a.at) % 1) + 1) % 1 || 1;
  const t = smooth(((((s - a.at) % 1) + 1) % 1) / span);
  const day: SeasonLight = {
    key: mixHex(a.key, b.key, t),
    keyIntensity: lerp(a.keyIntensity, b.keyIntensity, t),
    elevation: lerp(a.elevation, b.elevation, t),
    sky: mixHex(a.sky, b.sky, t),
    ground: mixHex(a.ground, b.ground, t),
    fill: lerp(a.fill, b.fill, t),
    fog: mixHex(a.fog, b.fog, t),
    backdrop: mixHex(a.backdrop, b.backdrop, t),
    windows: lerp(a.windows, b.windows, t),
    foliage: mixHex(a.foliage, b.foliage, t),
    bare: lerp(a.bare, b.bare, t),
  };
  if (theme === 'light') return day;
  return {
    ...day,
    key: NIGHT.key,
    keyIntensity: day.keyIntensity * NIGHT.keyScale,
    elevation: Math.max(day.elevation, (32 * Math.PI) / 180),
    sky: NIGHT.sky,
    ground: NIGHT.ground,
    fill: day.fill * NIGHT.fillScale,
    fog: NIGHT.fog,
    backdrop: NIGHT.backdrop,
    windows: 1,
    foliage: mixHex(day.foliage, '#22304a', 0.35),
  };
}
