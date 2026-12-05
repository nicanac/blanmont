/**
 * Pure data helpers behind the route charts: the catalogue's elevation sparkline,
 * the distance × D+ scatter, recency colouring of the catalogue map, the grade-coloured
 * profile and map line of a route sheet, and the rating distribution of its reviews.
 * Components only draw what these functions return, so every rule is unit-tested here.
 */

import { inkColor, sheetInk, type ChartInk } from '@/app/lib/inks';

// ── Elevation sparkline ──────────────────────────────────────────────────────────────

/**
 * Resamples a [distanceKm, elevationM] profile into `samples` evenly spaced elevations
 * (rounded metres), small enough to ship with every catalogue card.
 * Returns undefined when the profile is missing or too short to draw.
 */
export function elevationSpark(
  profile: ReadonlyArray<readonly [number, number]> | undefined,
  samples = 32
): number[] | undefined {
  const clean = (Array.isArray(profile) ? profile : []).filter(
    (p): p is [number, number] =>
      Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])
  );
  if (clean.length < 2 || samples < 2) return undefined;
  const start = clean[0][0];
  const end = clean[clean.length - 1][0];
  if (!(end > start)) return undefined;

  const out: number[] = [];
  let j = 0;
  for (let i = 0; i < samples; i++) {
    const d = start + ((end - start) * i) / (samples - 1);
    while (j < clean.length - 2 && clean[j + 1][0] < d) j++;
    const [d0, e0] = clean[j];
    const [d1, e1] = clean[j + 1];
    const t = d1 > d0 ? Math.min(1, Math.max(0, (d - d0) / (d1 - d0))) : 0;
    out.push(Math.round(e0 + (e1 - e0) * t));
  }
  return out;
}

/** SVG path data (line and closed area) for a sparkline drawn in a `width` × `height` box. */
export function sparkPaths(
  values: ReadonlyArray<number>,
  width: number,
  height: number,
  pad = 1
): { line: string; area: string; min: number; max: number } | null {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  // A flat route still gets a visible line: give it a 20 m span.
  const span = Math.max(20, max - min);
  const innerH = height - pad * 2;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * width;
    const y = pad + innerH - ((v - min) / span) * innerH;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const line = `M${pts.join(' L')}`;
  const area = `${line} L${width},${height} L0,${height} Z`;
  return { line, area, min, max };
}

// ── Recency (catalogue map and scatter) ──────────────────────────────────────────────

export type RecencyBand = 'recent' | 'annee' | 'ancien' | 'inconnu';

const DAY_MS = 86_400_000;

/** How long ago the club last rode a route: ≤ 3 months, ≤ 12 months, older, or never/unknown. */
export function recencyBand(riddenAt: number | null | undefined, now: number): RecencyBand {
  if (typeof riddenAt !== 'number' || !Number.isFinite(riddenAt)) return 'inconnu';
  const days = (now - riddenAt) / DAY_MS;
  if (days <= 92) return 'recent';
  if (days <= 366) return 'annee';
  return 'ancien';
}

/**
 * Legend order, French labels and spot inks. `ink` is the token Leaflet reads at runtime
 * (paths take no CSS variables, see `app/lib/inks.ts`); `swatch` the class for HTML.
 */
export const RECENCY_BANDS: ReadonlyArray<{
  id: RecencyBand;
  label: string;
  ink: ChartInk;
  swatch: string;
}> = [
  { id: 'recent', label: 'Roulé ces 3 mois', ink: 'brand-vif', swatch: 'bg-brand-vif' },
  { id: 'annee', label: 'Cette année', ink: 'ambre', swatch: 'bg-ambre' },
  { id: 'ancien', label: 'Plus d’un an', ink: 'hydro', swatch: 'bg-hydro' },
  { id: 'inconnu', label: 'Date inconnue', ink: 'ink-3', swatch: 'bg-ink-3 dark:bg-snow-3' },
];

/** Leaflet colour of a recency band on the current sheet (the grey turns snow at night). */
export function recencyColor(band: RecencyBand, dark = false): string {
  const ink = RECENCY_BANDS.find((b) => b.id === band)?.ink ?? 'ink-3';
  return inkColor(sheetInk(ink, dark));
}

// ── Scatter scales ───────────────────────────────────────────────────────────────────

/** "Nice" round axis ticks from 0 to a little above `max` (1, 2, 2.5, 5 × 10ⁿ steps). */
export function niceTicks(max: number, target = 5): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= top + step / 2; v += step) ticks.push(Math.round(v * 1000) / 1000);
  return ticks;
}

// ── Grade (route sheet) ──────────────────────────────────────────────────────────────

export type GradeBand = 'descente' | 'plat' | 'modere' | 'raide' | 'mur';

/**
 * Bands of the grade legend, from descents to walls: `ink` for Leaflet (read at runtime),
 * `stroke` for SVG, `swatch` for HTML. Spot inks print the same on both sheets.
 */
export const GRADE_BANDS: ReadonlyArray<{
  id: GradeBand;
  label: string;
  range: string;
  ink: ChartInk;
  stroke: string;
  swatch: string;
}> = [
  { id: 'descente', label: 'Descente', range: '< −2 %', ink: 'hydro', stroke: 'stroke-hydro', swatch: 'bg-hydro' },
  { id: 'plat', label: 'Plat', range: '−2 à 3 %', ink: 'vert', stroke: 'stroke-vert', swatch: 'bg-vert' },
  { id: 'modere', label: 'Faux plat', range: '3 à 6 %', ink: 'ambre', stroke: 'stroke-ambre', swatch: 'bg-ambre' },
  { id: 'raide', label: 'Raide', range: '6 à 9 %', ink: 'brand-vif', stroke: 'stroke-brand-vif', swatch: 'bg-brand-vif' },
  { id: 'mur', label: 'Mur', range: '≥ 9 %', ink: 'brand-strong', stroke: 'stroke-brand-strong', swatch: 'bg-brand-strong' },
];

export function gradeBand(pct: number): GradeBand {
  if (!Number.isFinite(pct)) return 'plat';
  if (pct < -2) return 'descente';
  if (pct < 3) return 'plat';
  if (pct < 6) return 'modere';
  if (pct < 9) return 'raide';
  return 'mur';
}

/** Leaflet colour of a grade band (read from the token at call time). */
export function gradeColor(band: GradeBand): string {
  return inkColor(GRADE_BANDS.find((b) => b.id === band)?.ink ?? 'vert');
}

/** SVG stroke class of a grade band. */
export function gradeStrokeClass(band: GradeBand): string {
  return GRADE_BANDS.find((b) => b.id === band)?.stroke ?? 'stroke-vert';
}

/**
 * Grade (%) at each profile point, measured over a window of about `windowKm` centred on it,
 * so GPS noise between two close samples does not paint a 30 % spike.
 */
export function smoothedGrades(
  profile: ReadonlyArray<readonly [number, number]>,
  windowKm = 0.4
): number[] {
  const n = profile.length;
  const out = new Array<number>(n).fill(0);
  if (n < 2) return out;
  const half = windowKm / 2;
  let lo = 0;
  let hi = 0;
  for (let i = 0; i < n; i++) {
    const d = profile[i][0];
    while (lo < i && profile[lo][0] < d - half) lo++;
    if (hi < i) hi = i;
    while (hi < n - 1 && profile[hi + 1][0] <= d + half) hi++;
    // Always span at least one step so the first and last points get a grade.
    const a = lo === hi ? Math.max(0, i - 1) : lo;
    const b = lo === hi ? Math.min(n - 1, i + 1) : hi;
    const dKm = profile[b][0] - profile[a][0];
    out[i] = dKm > 0.005 ? ((profile[b][1] - profile[a][1]) / (dKm * 1000)) * 100 : 0;
  }
  return out;
}

export interface GradeRun {
  band: GradeBand;
  /** First and last index (inclusive) of the run; consecutive runs share their boundary point. */
  from: number;
  to: number;
}

/** Groups consecutive points of the same band; each run starts on the previous run's last point. */
export function gradeRuns(bands: ReadonlyArray<GradeBand>): GradeRun[] {
  const runs: GradeRun[] = [];
  for (let i = 1; i < bands.length; i++) {
    const band = bands[i];
    const last = runs[runs.length - 1];
    if (last && last.band === band) last.to = i;
    else runs.push({ band, from: i - 1, to: i });
  }
  return runs;
}

/** Great-circle distance in km between two [lat, lon] points. */
function haversineKm(a: readonly [number, number], b: readonly [number, number]): number {
  const R = 6371;
  const toRad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * toRad;
  const dLon = (b[1] - a[1]) * toRad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a[0] * toRad) * Math.cos(b[0] * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Splits a map line into grade-coloured pieces: each position is placed on the profile by
 * its share of the line's length (the two come from the same GPX but are sampled apart),
 * takes the smoothed grade there, and consecutive positions of the same band form a piece.
 */
export function gradeSegments(
  positions: ReadonlyArray<[number, number]>,
  profile: ReadonlyArray<readonly [number, number]> | undefined
): { band: GradeBand; positions: [number, number][] }[] {
  if (positions.length < 2 || !profile || profile.length < 2) return [];
  const grades = smoothedGrades(profile);
  const pStart = profile[0][0];
  const pSpan = profile[profile.length - 1][0] - pStart;
  if (!(pSpan > 0)) return [];

  const cum = [0];
  for (let i = 1; i < positions.length; i++) {
    cum.push(cum[i - 1] + haversineKm(positions[i - 1], positions[i]));
  }
  const total = cum[cum.length - 1];
  if (!(total > 0)) return [];

  let j = 0;
  const bands = positions.map((_, i) => {
    const d = pStart + (cum[i] / total) * pSpan;
    while (j < profile.length - 1 && profile[j + 1][0] <= d) j++;
    return gradeBand(grades[j]);
  });
  return gradeRuns(bands).map((r) => ({
    band: r.band,
    positions: positions.slice(r.from, r.to + 1) as [number, number][],
  }));
}

// ── Reviews ──────────────────────────────────────────────────────────────────────────

/** Count of reviews per star, 5 → 1; ratings outside 1–5 are ignored, halves round. */
export function ratingDistribution(
  ratings: ReadonlyArray<number | string | null | undefined>
): { stars: number; count: number }[] {
  const counts = [0, 0, 0, 0, 0];
  for (const r of ratings) {
    const n = Math.round(Number(r));
    if (n >= 1 && n <= 5) counts[n - 1]++;
  }
  return [5, 4, 3, 2, 1].map((stars) => ({ stars, count: counts[stars - 1] }));
}
