/**
 * One ink helper for every surface that cannot take a CSS class: canvas charts, Leaflet
 * paths and markers. Colours are read from the design tokens of `app/globals.css`
 * (`--color-<ink>`, `--map-<role>`), so no chart or map carries its own hex literal (#296).
 * Canvas and Leaflet cannot resolve `var(--x)`, hence the read at call time. Outside a
 * browser (SSR, tests) the system colour `CanvasText` stands in: they only paint on the client.
 *
 * SVG drawn in JSX uses the Tailwind classes instead (`stroke-brand-vif`, `fill-bistre`),
 * which follow the sheet on their own.
 */

/** The spot inks, ink greys and grounds charts and maps may use, named like the Tailwind tokens. */
export type ChartInk =
  | 'brand'
  | 'brand-strong'
  | 'brand-vif'
  | 'hydro'
  | 'hydro-soft'
  | 'vert'
  | 'vert-strong'
  | 'ambre'
  | 'bistre'
  | 'ink'
  | 'ink-2'
  | 'ink-3'
  | 'line'
  | 'paper'
  | 'paper-2'
  | 'snow'
  | 'snow-2'
  | 'snow-3'
  | 'night'
  | 'night-2'
  | 'night-3'
  | 'night-line';

/**
 * Day inks that would vanish on the night sheet, and the ink that replaces each one there.
 * Spot inks (brand, vert, hydro, ambre, bistre) print the same on both sheets.
 */
export const NIGHT_PAIRS: Partial<Record<ChartInk, ChartInk>> = {
  ink: 'snow',
  'ink-2': 'snow-2',
  'ink-3': 'snow-3',
  paper: 'night',
  'paper-2': 'night-2',
  line: 'night-line',
};

/** The ink to print on the current sheet: the night pair of a day ink when `dark`. */
export function sheetInk(ink: ChartInk, dark: boolean): ChartInk {
  return dark ? (NIGHT_PAIRS[ink] ?? ink) : ink;
}

/** Map roles of `globals.css` (`--map-*`), redefined under `.dark` for the night sheet. */
export type MapInk =
  | 'paper'
  | 'woods'
  | 'contour'
  | 'contour-index'
  | 'water'
  | 'lake'
  | 'road-major'
  | 'road-primary'
  | 'road-secondary'
  | 'road-tertiary'
  | 'rail'
  | 'grid'
  | 'label'
  | 'halo'
  | 'wind';

function readVar(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || null;
}

/** Resolved CSS value of a token, or null when it cannot be read. */
function readToken(ink: ChartInk): string | null {
  return readVar(`--color-${ink}`);
}

/** A map role as a Leaflet or canvas colour (already the night value under `.dark`). */
export function mapInkColor(role: MapInk): string {
  return readVar(`--map-${role}`) ?? 'CanvasText';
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
  'brand-vif': 'bg-brand-vif',
  hydro: 'bg-hydro',
  'hydro-soft': 'bg-hydro-soft',
  vert: 'bg-vert',
  'vert-strong': 'bg-vert-strong',
  ambre: 'bg-ambre',
  bistre: 'bg-bistre',
  ink: 'bg-ink',
  'ink-2': 'bg-ink-2',
  'ink-3': 'bg-ink-3',
  line: 'bg-line',
  paper: 'bg-paper',
  'paper-2': 'bg-paper-2',
  snow: 'bg-snow',
  'snow-2': 'bg-snow-2',
  'snow-3': 'bg-snow-3',
  night: 'bg-night',
  'night-2': 'bg-night-2',
  'night-3': 'bg-night-3',
  'night-line': 'bg-night-line',
};

/** Static SVG fill classes (so Tailwind generates them) for the kit's bars and grids. */
export const INK_FILL_CLASS: Record<ChartInk, string> = {
  brand: 'fill-brand',
  'brand-strong': 'fill-brand-strong',
  'brand-vif': 'fill-brand-vif',
  hydro: 'fill-hydro',
  'hydro-soft': 'fill-hydro-soft',
  vert: 'fill-vert',
  'vert-strong': 'fill-vert-strong',
  ambre: 'fill-ambre',
  bistre: 'fill-bistre',
  ink: 'fill-ink dark:fill-snow',
  'ink-2': 'fill-ink-2 dark:fill-snow-2',
  'ink-3': 'fill-ink-3 dark:fill-snow-3',
  line: 'fill-line dark:fill-night-line',
  paper: 'fill-paper dark:fill-night',
  'paper-2': 'fill-paper-2 dark:fill-night-2',
  snow: 'fill-snow',
  'snow-2': 'fill-snow-2',
  'snow-3': 'fill-snow-3',
  night: 'fill-night',
  'night-2': 'fill-night-2',
  'night-3': 'fill-night-3',
  'night-line': 'fill-night-line',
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
