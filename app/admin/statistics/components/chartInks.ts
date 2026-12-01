/**
 * Chart colours for the statistics page, read from the design tokens in `app/globals.css`
 * (`--color-<ink>`), so charts never carry their own hex literals (#296).
 * Canvas cannot resolve `var(--x)`, hence the read at call time. Outside a browser (SSR,
 * tests) the system colour `CanvasText` stands in; the canvas only paints on the client.
 */

/** The spot inks and ink greys charts may use, named like the Tailwind tokens. */
export type ChartInk =
  | 'brand'
  | 'brand-strong'
  | 'hydro'
  | 'vert'
  | 'vert-strong'
  | 'ambre'
  | 'bistre'
  | 'ink'
  | 'ink-2'
  | 'ink-3'
  | 'line'
  | 'paper'
  | 'snow'
  | 'night-2'
  | 'night-line';

/** Resolved CSS value of a token, or null when it cannot be read. */
function readToken(ink: ChartInk): string | null {
  if (typeof document === 'undefined') return null;
  const value = getComputedStyle(document.documentElement).getPropertyValue(`--color-${ink}`).trim();
  return value || null;
}

/** `#rrggbb` to `rgb(r g b / a)`; any other format is returned unchanged (no alpha). */
function withAlpha(color: string, alpha: number): string {
  const match = /^#([0-9a-f]{6})$/i.exec(color);
  if (!match) return color;
  const n = parseInt(match[1], 16);
  return `rgb(${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255} / ${alpha})`;
}

/** A token as a canvas colour, optionally translucent (area fills, grid lines). */
export function inkColor(ink: ChartInk, alpha = 1): string {
  const value = readToken(ink);
  if (!value) return 'CanvasText';
  return alpha < 1 ? withAlpha(value, alpha) : value;
}

/** One tooltip skin for every chart: night sheet, snow lettering. */
export function tooltipStyle(): {
  backgroundColor: string;
  titleColor: string;
  bodyColor: string;
  borderColor: string;
  borderWidth: number;
} {
  return {
    backgroundColor: inkColor('night-2'),
    titleColor: inkColor('snow'),
    bodyColor: inkColor('snow'),
    borderColor: inkColor('night-line'),
    borderWidth: 1,
  };
}

/** Axis tick and grid colours shared by the charts. */
export function axisStyle(): { tick: string; grid: string } {
  return { tick: inkColor('ink-3'), grid: inkColor('line', 0.7) };
}

/** Static class names (so Tailwind generates them) for legend swatches. */
export const INK_BG_CLASS: Record<ChartInk, string> = {
  brand: 'bg-brand',
  'brand-strong': 'bg-brand-strong',
  hydro: 'bg-hydro',
  vert: 'bg-vert',
  'vert-strong': 'bg-vert-strong',
  ambre: 'bg-ambre',
  bistre: 'bg-bistre',
  ink: 'bg-ink',
  'ink-2': 'bg-ink-2',
  'ink-3': 'bg-ink-3',
  line: 'bg-line',
  paper: 'bg-paper',
  snow: 'bg-snow',
  'night-2': 'bg-night-2',
  'night-line': 'bg-night-line',
};

/** Inks distinct enough to tell categories apart, in the order they are handed out. */
export const CATEGORY_INKS: readonly ChartInk[] = [
  'brand',
  'hydro',
  'vert',
  'bistre',
  'ambre',
  'ink-2',
  'ink-3',
  'vert-strong',
  'brand-strong',
  'ink',
];

/** Opacity step of the monthly attendance bars: four graded intensities of one ink. */
export function monthIntensityClass(ratio: number): string {
  if (ratio > 0.75) return 'opacity-100';
  if (ratio > 0.5) return 'opacity-75';
  if (ratio > 0.25) return 'opacity-50';
  return 'opacity-30';
}
