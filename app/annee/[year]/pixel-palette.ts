/**
 * The pixel-art palette of the 3D sheet: a few short ramps, one per ink, each from a warm dark
 * ink up to a pale highlight. The renderer snaps every pixel to the nearest swatch after a 4×4
 * Bayer dither, so the scene reads as hand-placed pixels in the club's own map inks. Pure.
 */

/** Steps of a ramp: toward the ink (shadows), the ink itself, toward the light (highlight). */
const RAMP: Array<[toward: 'ink' | 'light', amount: number]> = [
  ['ink', 0.72],
  ['ink', 0.4],
  ['ink', 0.14],
  ['light', 0.42],
];

export const MAX_SWATCHES = 64;

function rgb(hex: string): [number, number, number] {
  const h = hex.trim().replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [0.5, 0.5, 0.5];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const mix3 = (a: number[], b: number[], t: number): [number, number, number] => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/**
 * Swatches (sRGB, 0–1) for the given anchor inks. `ink` is the darkest value (warm, never black)
 * and `light` the brightest; near-duplicates are dropped so the ramps stay distinct.
 */
export function buildPalette(anchors: string[], ink: string, light: string): Array<[number, number, number]> {
  const dark = rgb(ink);
  const bright = rgb(light);
  const out: Array<[number, number, number]> = [dark, bright];
  const push = (c: [number, number, number]): void => {
    if (out.length >= MAX_SWATCHES) return;
    if (out.some((o) => Math.hypot(o[0] - c[0], o[1] - c[1], o[2] - c[2]) < 0.035)) return;
    out.push(c);
  };
  // Every ink first, then the ramp steps level by level, so a long list loses highlights, not inks.
  const bases = anchors.map(rgb);
  bases.forEach(push);
  for (const [toward, amount] of RAMP) for (const base of bases) push(mix3(base, toward === 'ink' ? dark : bright, amount));
  return out;
}

/** The 4×4 Bayer matrix, normalised to [0, 1). */
export const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
