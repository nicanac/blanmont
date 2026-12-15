/**
 * The survey sheet the year film is played on: a 6000 × 4000 drawing of the country around
 * Blanmont (woods, relief, water, roads, rail, villages, kilometric grid) and the red loop of the
 * season. Knot 0 is Blanmont on 1 January, knots 1–12 are the months (mid-month), knot 13 is
 * Blanmont again on 31 December. Deterministic: the same sheet on every screen and in the MP4.
 *
 * The sheet is a drawing, not a map: the villages are the club's neighbours, placed around the
 * loop. Colours are the design-system inks, as Tailwind classes.
 */

export const SHEET_W = 6000;
export const SHEET_H = 4000;
export const CENTRE: [number, number] = [3000, 1950];
/** Segments of the loop: one per month plus the ride home. */
export const KNOTS = 13;

type Pt = [number, number];

export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f1 = (v: number): number => Math.round(v * 10) / 10;
const mid = (p: Pt, q: Pt): string => `${f1((p[0] + q[0]) / 2)} ${f1((p[1] + q[1]) / 2)}`;

function closed(pts: Pt[]): string {
  const n = pts.length;
  let d = `M${mid(pts[n - 1], pts[0])}`;
  for (let i = 0; i < n; i++) d += ` Q${f1(pts[i][0])} ${f1(pts[i][1])} ${mid(pts[i], pts[(i + 1) % n])}`;
  return `${d}Z`;
}

function open(pts: Pt[]): string {
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) d += ` Q${f1(pts[i][0])} ${f1(pts[i][1])} ${mid(pts[i], pts[i + 1])}`;
  const e = pts[pts.length - 1];
  return `${d} L${f1(e[0])} ${f1(e[1])}`;
}

function wander(r: () => number, a: Pt, b: Pt, n: number, amp: number): string {
  const pts: Pt[] = [a];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  const nx = -dy / len;
  const ny = dx / len;
  for (let i = 1; i < n; i++) {
    const u = i / n;
    const o = (r() - 0.5) * 2 * amp;
    pts.push([a[0] + dx * u + nx * o, a[1] + dy * u + ny * o]);
  }
  pts.push(b);
  return open(pts);
}

function ringPts(cx: number, cy: number, rad: number, ks: number[], squash: number): Pt[] {
  return ks.map((k, i) => {
    const a = (i / ks.length) * Math.PI * 2;
    return [cx + Math.cos(a) * rad * k, cy + Math.sin(a) * rad * k * squash];
  });
}

/** The 14 knots of the loop, clockwise from Blanmont at the bottom of the sheet. */
export const STOPS: Pt[] = (() => {
  const r = prng(11);
  const rx = 2250;
  const ry = 1380;
  const out: Pt[] = [];
  for (let i = 0; i <= KNOTS; i++) {
    const a = Math.PI / 2 + (i * 2 * Math.PI) / KNOTS;
    const k = i === 0 || i === KNOTS ? 1 : 1 + 0.08 * Math.sin(3 * a + 1) + (r() - 0.5) * 0.1;
    out.push([CENTRE[0] + rx * k * Math.cos(a), CENTRE[1] + ry * k * Math.sin(a)]);
  }
  return out;
})();

/** Unit vector from the sheet centre out through knot i: labels sit on that side of the road. */
export function outward(i: number): Pt {
  const s = STOPS[i];
  const dx = s[0] - CENTRE[0];
  const dy = s[1] - CENTRE[1];
  const l = Math.hypot(dx, dy) || 1;
  return [dx / l, dy / l];
}

const SEG = 36;

/** The ridden road: Catmull-Rom through the knots, with lane wiggles that vanish at each knot. */
export const ROUTE = (() => {
  const n = STOPS.length - 1;
  const at = (i: number): Pt => STOPS[(i + n) % n];
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    for (let s = 0; s < SEG; s++) {
      const u = s / SEG;
      const u2 = u * u;
      const u3 = u2 * u;
      const w = Math.sin(Math.PI * u);
      const cr = (k: 0 | 1): number =>
        0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u3);
      pts.push([cr(0) + w * 46 * Math.sin(i * 1.7 + s * 0.33), cr(1) + w * 34 * Math.cos(i * 2.3 + s * 0.27)]);
    }
  }
  pts.push([STOPS[0][0], STOPS[0][1]]);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return {
    d: `M${pts.map((p) => `${f1(p[0])} ${f1(p[1])}`).join(' L')}`,
    points: pts,
    cum,
    total: cum[cum.length - 1],
  };
})();

/** Road length to a (fractional) knot: 2.5 = halfway from February's stop to March's. */
export function lengthAtKnot(knot: number): number {
  const k = Math.min(Math.max(knot, 0), KNOTS);
  const idx = k * SEG;
  const i = Math.min(Math.floor(idx), ROUTE.cum.length - 2);
  return ROUTE.cum[i] + (ROUTE.cum[i + 1] - ROUTE.cum[i]) * (idx - i);
}

/** Sheet point at a road length. */
export function pointAtLength(len: number): Pt {
  const { cum, points } = ROUTE;
  const l = Math.min(Math.max(len, 0), ROUTE.total);
  let lo = 0;
  let hi = cum.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (cum[m] <= l) lo = m;
    else hi = m;
  }
  const span = cum[hi] - cum[lo] || 1;
  const p = (l - cum[lo]) / span;
  return [points[lo][0] + (points[hi][0] - points[lo][0]) * p, points[lo][1] + (points[hi][1] - points[lo][1]) * p];
}

const DAY = 86_400_000;

/** Where a day sits on the loop, as a fractional knot: mid-month is the month's stop. */
export function dayKnot(isoDate: string, year: number): number {
  const t = Date.parse(`${isoDate}T12:00:00Z`);
  const start = Date.UTC(year, 0, 1);
  const days = (Date.UTC(year + 1, 0, 1) - start) / DAY;
  const day = Number.isNaN(t) ? 0 : Math.min(Math.max((t - start) / DAY, 0), days);
  const anchors: Array<[number, number]> = [[0, 0]];
  for (let m = 0; m < 12; m++) {
    const a = (Date.UTC(year, m, 1) - start) / DAY;
    const b = (Date.UTC(year, m + 1, 1) - start) / DAY;
    anchors.push([(a + b) / 2, m + 1]);
  }
  anchors.push([days, KNOTS]);
  for (let i = 1; i < anchors.length; i++) {
    const [d1, k1] = anchors[i];
    if (day <= d1) {
      const [d0, k0] = anchors[i - 1];
      return k0 + ((day - d0) / (d1 - d0 || 1)) * (k1 - k0);
    }
  }
  return KNOTS;
}

const VILLAGE_NAMES: Array<[string, number, number]> = [
  ['Blanmont', 0, -230],
  ['Chastre', 1, 300],
  ['Villeroux', 2, -300],
  ['Gentinnes', 3, 290],
  ['Saint-Géry', 4, -290],
  ['Mont-Saint-Guibert', 5, 310],
  ['Corbais', 6, -290],
  ['Walhain', 8, 300],
  ['Sart-Dames-Avelines', 9, -310],
  ['Cortil-Noirmont', 10, 290],
  ['Ernage', 11, -290],
];

/** Which side of the road a knot's month label goes: away from its village (1 = outward). */
export function labelSide(knot: number): 1 | -1 {
  const village = VILLAGE_NAMES.find(([, k]) => k === knot);
  return village && village[2] > 0 ? -1 : 1;
}

/** Villages printed on the sheet, beside the loop. */
export const VILLAGES = VILLAGE_NAMES.map(([name, knot, off]) => {
  const s = STOPS[knot];
  const o = outward(knot);
  return { name, x: f1(s[0] + o[0] * off), y: f1(s[1] + o[1] * off) };
});

/**
 * The sheet itself, as the inner markup of a 6000 × 4000 SVG: woods, relief, water, roads, rail,
 * villages, the kilometric grid printed over all, and the graduated frame. `id` keeps the SVG ids
 * unique on the page.
 */
export function sheetMarkup(id: string): string {
  const r = prng(5);
  let s =
    `<defs><pattern id="${id}-grid" width="500" height="500" patternUnits="userSpaceOnUse"><path d="M500 0H0V500" class="fill-none stroke-hydro/20 stroke-[3]"/></pattern>` +
    `<clipPath id="${id}-clip"><rect width="${SHEET_W}" height="${SHEET_H}"/></clipPath></defs>` +
    `<rect x="-8000" y="-8000" width="22000" height="20000" class="fill-paper-2"/><rect width="${SHEET_W}" height="${SHEET_H}" class="fill-paper"/>` +
    `<g clip-path="url(#${id}-clip)"><g>`;
  for (let i = 0; i < 14; i++) {
    const ks = Array.from({ length: 11 }, () => 1 + (r() - 0.5) * 0.55);
    const x = 300 + r() * 5400;
    const y = 250 + r() * 3500;
    const rad = 180 + r() * 260;
    s += `<path d="${closed(ringPts(x, y, rad, ks, 0.72))}" class="fill-bois stroke-vert/35 stroke-[3]"/>`;
  }
  s += '</g><g>';
  for (let h = 0; h < 4; h++) {
    const x = 900 + r() * 4200;
    const y = 600 + r() * 2800;
    const rad = 420 + r() * 380;
    const ks = Array.from({ length: 14 }, () => 1 + (r() - 0.5) * 0.4);
    for (let j = 0; j < 6; j++) {
      const index = j % 4 === 0;
      s += `<path d="${closed(ringPts(x, y, rad * (1 - j / 6.6), ks, 0.66))}" class="fill-none ${index ? 'stroke-bistre stroke-[5]' : 'stroke-bistre-soft stroke-[3]'}"/>`;
    }
  }
  s += '</g><g>';
  const rivers: Array<[Pt, Pt, number, number, string]> = [
    [[-60, 1250], [6060, 3050], 12, 170, 'stroke-[13]'],
    [[2100, -60], [2650, 2050], 6, 120, 'stroke-[7]'],
    [[4900, -60], [4300, 2500], 7, 130, 'stroke-[7]'],
  ];
  for (const [a, b, n, amp, width] of rivers) s += `<path d="${wander(r, a, b, n, amp)}" class="fill-none stroke-hydro ${width}" stroke-linecap="round"/>`;
  for (let i = 0; i < 3; i++) {
    const ks = Array.from({ length: 9 }, () => 1 + (r() - 0.5) * 0.5);
    const x = 800 + r() * 4400;
    const y = 500 + r() * 3000;
    const rad = 70 + r() * 60;
    s += `<path d="${closed(ringPts(x, y, rad, ks, 0.7))}" class="fill-hydro-soft stroke-hydro stroke-[3]"/>`;
  }
  s += '</g><g stroke-linecap="round">';
  for (const v of VILLAGES) {
    for (let k = 0; k < 2; k++) {
      const a = r() * Math.PI * 2;
      const l = 500 + r() * 400;
      s += `<path d="${wander(r, [v.x, v.y], [v.x + Math.cos(a) * l, v.y + Math.sin(a) * l], 4, 60)}" class="fill-none stroke-line-strong stroke-[6]"/>`;
    }
  }
  for (let i = 0; i < VILLAGES.length - 1; i += 2) {
    const a = VILLAGES[i];
    const b = VILLAGES[(i + 3) % VILLAGES.length];
    s += `<path d="${wander(r, [a.x, a.y], [b.x, b.y], 5, 110)}" class="fill-none stroke-ambre stroke-[9]"/>`;
  }
  s += `<path d="${wander(r, [-100, 2750], [6100, 1150], 8, 130)}" class="fill-none stroke-brand-strong stroke-[13]"/>`;
  const rail = wander(r, [700, -60], [4700, 4060], 7, 70);
  s += `<path d="${rail}" class="fill-none stroke-ink stroke-[8]"/><path d="${rail}" class="fill-none stroke-paper stroke-[3.5]" stroke-dasharray="26 26"/></g><g class="fill-ink-2">`;
  VILLAGES.forEach((v, vi) => {
    let d = '';
    const n = vi === 0 ? 14 : 9;
    for (let k = 0; k < n; k++) {
      const x = v.x + (r() - 0.5) * 300;
      const y = v.y + (r() - 0.5) * 200;
      const w = 34 + r() * 30;
      const hh = 24 + r() * 20;
      const a = (r() - 0.5) * 0.9;
      const c = Math.cos(a);
      const sn = Math.sin(a);
      const q = [[-w, -hh], [w, -hh], [w, hh], [-w, hh]].map((p) => [x + (p[0] * c - p[1] * sn) / 2, y + (p[0] * sn + p[1] * c) / 2]);
      d += `M${q.map((p) => `${f1(p[0])} ${f1(p[1])}`).join(' L')}Z`;
    }
    s += `<path d="${d}"/>`;
  });
  return (
    s +
    `</g><rect width="${SHEET_W}" height="${SHEET_H}" fill="url(#${id}-grid)"/></g>` +
    `<g class="fill-none stroke-ink"><rect x="-8" y="-8" width="6016" height="4016" class="stroke-[6]"/>` +
    `<path d="M-30 -30 H6030 V4030 H-30 Z" class="stroke-[12]" stroke-dasharray="110 110"/>` +
    `<rect x="-52" y="-52" width="6104" height="4104" class="stroke-[4]"/></g>`
  );
}
