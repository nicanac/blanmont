#!/usr/bin/env node
/**
 * Outfit-guide dressing chain: renders the master frames of the oil-motion asset.
 *
 * The rider of the outfit guide (front view, IGN map-legend style) is dressed state by state,
 * warmest to coldest: base → été → tempéré → frais → froid → hiver. Each segment plots its new
 * garments in (wipes with a hairline "plotter" edge, pops for gloves), the isotherm rings behind
 * the rider drift and shift from amber to hydro blue as it gets colder.
 *
 * The frames are drawn in code (no AI generator: decision 2026-12-05), so the chain is continuous
 * by construction: the hold frame of segment i IS the first state of segment i + 1.
 *
 * Usage: node motion/outfit-dress/render-frames.mjs <day|night> <outDir> [--only <frame>]
 *        node motion/outfit-dress/render-frames.mjs overlay <file.json>   (page overlay geometry)
 * Needs Playwright + Chromium (pre-installed in the cloud sessions; `npx playwright install
 * chromium` elsewhere).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);

/* ── Timeline plan (source frame indices; the compiled timeline.json is the runtime truth) ── */

export const STATES = ['base', 'ete', 'tempere', 'frais', 'froid', 'hiver'];
/** Moving frames per segment; frame `SEG * i` is the exact keyframe K_i. */
export const SEG = 20;
export const FPS = 30;
export const FRAME_COUNT = SEG * (STATES.length - 1) + 1; // 101: frames 0..100, K5 = frame 100
export const WIDTH = 528; // 176 CSS px × DPR 3
export const HEIGHT = 792; // 2:3

/* ── Palettes and club logo: one source with the live ride scene (palette.json) ─────────────── */

const SHARED = JSON.parse(readFileSync(new URL('./palette.json', import.meta.url), 'utf8'));
export const PALETTES = { day: SHARED.day, night: SHARED.night };
export const LOGO = SHARED.logo;

/** The club heart-line mark, `size` units wide, its top-left corner at (x, y). */
export function logoSvg(x, y, size, colour) {
  const k = size / 24;
  return `<g transform="translate(${x} ${y}) scale(${k.toFixed(4)})" fill="none" stroke="${colour}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${LOGO.heart}"/><path d="${LOGO.pulse}"/></g>`;
}

/* ── Geometry (viewBox 0 0 150 225, rider centred on x = 75) ───────────────────────────── */

const mirror = (d) =>
  d.replace(/(-?\d+(?:\.\d+)?)[ ,](-?\d+(?:\.\d+)?)/g, (_, x, y) => `${(150 - Number(x)).toFixed(2)} ${y}`);
const pair = (d) => `${d} ${mirror(d)}`;

const G = {
  head: 'M75 16.5 a10.5 10.5 0 1 1 -0.01 0 Z',
  neck: 'M71 35.5 L79 35.5 L79.6 43.5 L70.4 43.5 Z',
  torso: 'M56 45 Q75 40 94 45 L91.5 72 Q89.5 86 89.5 100 L60.5 100 Q60.5 86 58.5 72 Z',
  upperArm: pair('M57 45 L49.5 48 L44 77 L52 79 Z'),
  foreArm: pair('M44 77 L52 79 L48.6 105.6 L41.6 104.6 Z'),
  hands: `M45 105.8 a5.2 5.2 0 1 1 -0.01 0 Z M105 105.8 a5.2 5.2 0 1 1 -0.01 0 Z`,
  pelvis: 'M60.5 100 L89.5 100 L90.5 109 L75 112 L59.5 109 Z',
  thigh: pair('M59.5 108 L75 111 L73.5 146 L62.5 146 Z'),
  shin: pair('M62.5 146 L73.5 146 L72 186 L64.5 186 Z'),
  shoe: pair('M64.3 186 L72.3 186 L73 196 L56.5 196 Q56.6 191 61 189.8 Z'),
  helmet: 'M63.5 27 Q63 13.4 75 12.4 Q87 13.4 86.5 27 L83 25.2 L67 25.2 Z',
  helmetVents: 'M70 15.5 L69 22 M75 14.6 L75 21.6 M80 15.5 L81 22',
  straps: 'M65 26.5 L70 37 M85 26.5 L80 37',
};

// Garment shapes.
const S = {
  baseLayer: 'M60 45.5 Q75 49 90 45.5 L89.6 72 Q88 86 88 100 L62 100 Q62 86 60.4 72 Z',
  // Pelvis and legs are separate paths: in one path the mirrored leg's opposite winding would
  // cancel the pelvis where they overlap and leave a hairline hole.
  bibPelvis: 'M60.5 100 L89.5 100 L90.5 109 L75 112 L59.5 109 Z',
  bibLegs: pair('M59.5 108 L75 111 L74.2 128 L61.2 128 Z'),
  bibStraps: 'M66 100 L67.5 45.5 M84 100 L82.5 45.5',
  socks: pair('M64.2 180 L72.3 180 L72 186.5 L64.5 186.5 Z'),
  jerseyTorso: 'M55.4 44.6 Q75 39.4 94.6 44.6 L92.2 72 Q90.2 86 90.2 101.5 L59.8 101.5 Q59.8 86 57.8 72 Z',
  jerseySleeve: pair('M57.6 44.4 L49 47.6 L45.9 65.5 L54.5 66.6 Z'),
  jerseyLong: pair('M57.6 44.4 L49 47.6 L43.4 77 L40.9 104.9 L49.2 106 L52.6 79.2 Z'),
  jerseyZip: 'M75 41.6 L75 70',
  jerseyPanel: pair('M58.3 72 Q60.2 86 60.2 101.5 L64 101.5 Q63.6 86 62 70 Z'),
  armWarmers: pair('M54.8 60 L47.2 60 L44 77 L41.6 104 L48.6 105 L52 79 Z'),
  legWarmers: pair('M60.9 126 L74.4 126 L73.5 146 L72.1 184 L64.4 184 L62.5 146 Z'),
  tights: pair('M60.3 99.5 L75 99.5 L75 111.4 L73.9 146 L72.5 184.5 L64 184.5 L62.1 146 L59.1 108 Z'),
  gilet: 'M54.8 44.2 Q75 38.8 95.2 44.2 L93 72 Q91 86 91 103 L59 103 Q59 86 57 72 Z',
  jacket:
    'M54.4 44 Q75 38.4 95.6 44 L101.4 48 L106.9 77 L109.6 105.4 L101.2 106.6 L97.8 79.6 L92.8 72.4 Q91.2 86 91.4 104 L58.6 104 Q58.8 86 57.2 72.4 L52.2 79.6 L48.8 106.6 L40.4 105.4 L43.1 77 L48.6 48 Z',
  jacketSeams: pair('M57.2 72.4 L54.4 44.6 M52.2 79.6 L49.4 79') + ' M75 40.2 L75 104',
  collar: 'M68.8 33 L81.2 33 L81.8 45.2 L68.2 45.2 Z',
  winterBand: 'M57.6 60 L92.4 60 L92 66.4 L58 66.4 Z',
  // Club winter jacket: ink side panels under the arms (mirrored), clipped to the jacket.
  kitPanels: pair('M56 70 Q58.4 86 58.2 104.5 L64 104.5 Q63.8 88 61.6 70 Z'),
  neckWarmer: 'M69.6 33.2 L80.4 33.2 L81 45 L69 45 Z',
  headband: 'M63.6 21.6 L86.4 21.6 L86.6 27.6 L63.4 27.6 Z',
  cap: 'M63.2 21 L86.8 21 L86.4 35 L82 35.6 L81.6 27.8 L68.4 27.8 L68 35.6 L63.6 35 Z',
  toeCovers: pair('M56.5 196 Q56.6 191 61 189.8 L66.2 188.6 L66.6 196 Z'),
  overshoes: pair('M63.6 177.6 L72.8 177.6 L72.5 186 L73.4 196.4 L56.2 196.4 Q56.3 190.9 60.8 189.5 L63.9 186 Z'),
  shadow: 'M49 199 a26 3.2 0 1 0 52 0 a26 3.2 0 1 0 -52 0 Z',
};

/** Garments whose plotter edge follows another shape than `S[id]`. */
const EDGE_SHAPE = { thermal: S.tights, winter: S.jacket };

/* ── Choreography ─────────────────────────────────────────────────────────────────────────
 * Each garment: first state it is worn in (`on`), the state after which it is covered and no
 * longer drawn (`off`, exclusive), the wipe (`down` | `up` | `sides` | `pop`) and its window
 * [a, b] inside the segment that brings it on (local time 0..1).
 */
const GARMENTS = [
  { id: 'baseLayer', on: 0, off: 2, wipe: 'none' },
  { id: 'legWarmers', on: 3, off: 4, wipe: 'up', w: [0.08, 0.58] },
  { id: 'bib', on: 0, off: 4, wipe: 'none' },
  { id: 'socks', on: 0, off: 9, wipe: 'none' },
  { id: 'tights', on: 4, off: 9, wipe: 'up', w: [0, 0.5] },
  { id: 'thermal', on: 5, off: 9, wipe: 'up', w: [0, 0.5] },
  { id: 'armWarmers', on: 2, off: 4, wipe: 'up', w: [0, 0.75] },
  { id: 'jerseyTorso', on: 1, off: 5, wipe: 'down', w: [0, 0.6] },
  { id: 'jerseySleeve', on: 1, off: 3, wipe: 'down', w: [0.22, 0.72] },
  { id: 'jerseyLong', on: 3, off: 5, wipe: 'down', w: [0, 0.45], from: 62 },
  { id: 'gilet', on: 3, off: 4, wipe: 'sides', w: [0.55, 1] },
  { id: 'jacket', on: 4, off: 5, wipe: 'sides', w: [0.15, 0.65] },
  { id: 'winter', on: 5, off: 9, wipe: 'sides', w: [0.1, 0.62] },
  { id: 'neckWarmer', on: 4, off: 5, wipe: 'down', w: [0.55, 0.8], from: 28 },
  { id: 'headband', on: 4, off: 5, wipe: 'down', w: [0.6, 0.86], from: 14 },
  { id: 'cap', on: 5, off: 9, wipe: 'down', w: [0.6, 0.95], from: 12 },
  { id: 'mitts', on: 1, off: 3, wipe: 'pop', w: [0.6, 0.95] },
  { id: 'glovesThin', on: 3, off: 5, wipe: 'pop', w: [0.32, 0.64] },
  { id: 'glovesWinter', on: 5, off: 9, wipe: 'pop', w: [0.55, 0.88] },
  { id: 'toeCovers', on: 3, off: 4, wipe: 'up', w: [0.45, 0.75], from: 197 },
  { id: 'overshoes', on: 4, off: 9, wipe: 'up', w: [0.65, 0.96], from: 197 },
];

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
// The site's ease-plot (cubic-bezier(0.22, 1, 0.36, 1)) approximated as an ease-out.
const easePlot = (t) => 1 - (1 - t) ** 3.2;

/** Progress of a garment at global frame f: 0 hidden, 1 fully on. */
function progress(g, f) {
  const seg = f / SEG; // 0..5, integer at keyframes
  const k = Math.floor(seg);
  const t = seg - k; // local time inside segment k → k+1
  // Covered by its replacement once the state `off` is reached.
  if (seg >= g.off) return 0;
  if (seg >= g.on) return 1;
  if (k + 1 === g.on) {
    const [a, b] = g.w;
    return easeInOut(clamp((t - a) / (b - a), 0, 1));
  }
  return 0;
}

/* ── SVG ─────────────────────────────────────────────────────────────────────────────────── */

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

function ringColour(p, f) {
  // Warm in summer, bistre in the shoulder season, hydro in winter: an isotherm reading.
  const s = f / SEG;
  let c;
  if (s <= 1) c = mix(p.mid, p.warm, s);
  else if (s <= 3) c = mix(p.warm, p.mid, (s - 1) / 2);
  else c = mix(p.mid, p.cold, clamp((s - 3) / 2, 0, 1));
  return `rgb(${c.join(',')})`;
}

function rings(p, f) {
  // Contour rings behind the rider, drifting outward while the chain plays (static on holds).
  const drift = (f / SEG) * 6; // one ring spacing per segment
  const colour = ringColour(p, f);
  const out = [];
  for (let i = 0; i < 12; i += 1) {
    const r = 14 + ((i * 6 + drift) % 72);
    const index = (i + Math.floor((i * 6 + drift) / 72)) % 4 === 0; // index contour, heavier
    out.push(
      `<ellipse cx="75" cy="112" rx="${(r * 1.05).toFixed(2)}" ry="${(r * 1.32).toFixed(2)}" fill="none" stroke="${colour}" stroke-width="${index ? 0.8 : 0.45}" />`
    );
  }
  return `<g mask="url(#fade)" opacity="${p.ringAlpha}">${out.join('')}</g>`;
}

function wipeClip(id, g, pr) {
  // Clip rect for a wipe at progress pr; also returns the plotter edge line.
  if (g.wipe === 'down') {
    const y0 = g.from ?? 38;
    const y = y0 + (200 - y0) * pr;
    return { clip: `<clipPath id="w-${id}"><rect x="0" y="0" width="150" height="${y.toFixed(2)}"/></clipPath>`, edge: `M0 ${y.toFixed(2)} L150 ${y.toFixed(2)}` };
  }
  if (g.wipe === 'up') {
    const y0 = g.from ?? 190;
    const y = y0 - (y0 - 30) * pr;
    return { clip: `<clipPath id="w-${id}"><rect x="0" y="${y.toFixed(2)}" width="150" height="${(225 - y).toFixed(2)}"/></clipPath>`, edge: `M0 ${y.toFixed(2)} L150 ${y.toFixed(2)}` };
  }
  // sides: from the outer edges in, meeting on the zip.
  const half = 36 * pr;
  const l = 39 + half;
  const r = 111 - half;
  return {
    clip: `<clipPath id="w-${id}"><rect x="0" y="0" width="${l.toFixed(2)}" height="225"/><rect x="${r.toFixed(2)}" y="0" width="${(150 - r).toFixed(2)}" height="225"/></clipPath>`,
    edge: `M${l.toFixed(2)} 0 L${l.toFixed(2)} 225 M${r.toFixed(2)} 0 L${r.toFixed(2)} 225`,
  };
}

function garmentArt(id, p) {
  const o = `stroke="${p.ink}" stroke-width="0.8" stroke-linejoin="round"`;
  switch (id) {
    case 'baseLayer':
      return `<path d="${S.baseLayer}" fill="${p.bistreTint}" ${o}/>`;
    case 'bib':
      return `<path d="${S.bibStraps}" stroke="${p.bib}" stroke-width="3.2" stroke-linecap="round"/><path d="${S.bibLegs}" fill="${p.bib}" ${o}/><path d="${S.bibPelvis}" fill="${p.bib}" ${o}/>`;
    case 'socks':
      return `<path d="${S.socks}" fill="${p.paper}" ${o}/>`;
    case 'jerseyTorso':
      return `<path d="${S.jerseyTorso}" fill="${p.jersey}" ${o}/><path d="${S.jerseyPanel}" fill="${p.jerseyShade}"/><path d="${S.jerseyZip}" stroke="${p.paper}" stroke-width="0.9" stroke-dasharray="1.4 1"/>`;
    case 'jerseySleeve':
      return `<path d="${S.jerseySleeve}" fill="${p.jersey}" ${o}/>`;
    case 'jerseyLong':
      return `<path d="${S.jerseyLong}" fill="${p.jersey}" ${o}/>`;
    case 'armWarmers':
      return `<path d="${S.armWarmers}" fill="url(#hatch)" ${o}/>`;
    case 'legWarmers':
      return `<path d="${S.legWarmers}" fill="url(#hatch)" ${o}/>`;
    case 'tights':
      return `<path d="${S.tights}" fill="${p.tights}" ${o}/>`;
    case 'thermal':
      return `<path d="${S.tights}" fill="url(#cross)" ${o}/>`;
    case 'gilet':
      return `<path d="${S.gilet}" fill="${p.gilet}" fill-opacity="0.9" ${o}/><path d="M75 40 L75 103" stroke="${p.ink}" stroke-width="0.6"/><path d="M59.5 80 L90.5 80" stroke="${p.paper}" stroke-width="1.6" stroke-opacity="0.85"/>`;
    case 'jacket':
      return `<path d="${S.jacket}" fill="${p.shell}" ${o}/><path d="${S.jacketSeams}" fill="none" stroke="${p.ink}" stroke-width="0.45" stroke-opacity="0.7"/>`;
    case 'winter':
      // Club kit: Route Red body, ink yoke, side panels, hem and cuffs, white chest band, and
      // the heart-line logo on the wearer's left chest.
      return `<path d="${S.collar}" fill="${p.kitBlack}" ${o}/><path d="${S.jacket}" fill="${p.kitRed}" ${o}/><g clip-path="url(#jacketClip)"><rect x="0" y="0" width="150" height="51" fill="${p.kitBlack}"/><path d="${S.kitPanels}" fill="${p.kitBlack}"/><rect x="0" y="100.5" width="150" height="8" fill="${p.kitBlack}"/></g><path d="${S.winterBand}" fill="${p.kitWhite}"/><path d="${S.jacketSeams}" fill="none" stroke="${p.ink}" stroke-width="0.45" stroke-opacity="0.45"/>${logoSvg(79.6, 51.4, 7.6, p.kitWhite)}<path d="${S.jacket}" fill="none" ${o}/>`;
    case 'neckWarmer':
      return `<path d="${S.neckWarmer}" fill="${p.bistre}" ${o}/><path d="M69.4 38 L80.6 38 M69.3 41.4 L80.7 41.4" stroke="${p.ink}" stroke-width="0.35" stroke-opacity="0.6"/>`;
    case 'headband':
      return `<g clip-path="url(#headClip)"><path d="${S.headband}" fill="${p.bistre}" ${o}/></g>`;
    case 'cap':
      return `<g clip-path="url(#capClip)"><path d="${S.cap}" fill="${p.ink2}" ${o}/></g>`;
    case 'toeCovers':
      return `<path d="${S.toeCovers}" fill="${p.ink2}" ${o}/>`;
    case 'overshoes':
      return `<path d="${S.overshoes}" fill="${p.overshoe}" ${o}/><path d="${pair('M57.2 195.2 L72.9 195.2')}" stroke="${p.bistre}" stroke-width="0.6"/>`;
    default:
      return '';
  }
}

function hands(p, f) {
  // Bare hands, then mitts, thin gloves and winter gloves, each popping in (scale + plot).
  const out = [];
  const hand = (cx, r, fill, extra = '') =>
    `<circle cx="${cx}" cy="111" r="${r.toFixed(2)}" fill="${fill}" stroke="${p.ink}" stroke-width="0.8"/>${extra}`;
  for (const cx of [45, 105]) {
    out.push(hand(cx, 5.2, p.skin));
    const mitts = progress(GARMENTS.find((g) => g.id === 'mitts'), f);
    const thin = progress(GARMENTS.find((g) => g.id === 'glovesThin'), f);
    const winter = progress(GARMENTS.find((g) => g.id === 'glovesWinter'), f);
    const pop = (v) => (v <= 0 ? 0 : easePlot(v) * (1 + 0.14 * Math.sin(Math.PI * v)));
    if (mitts > 0) {
      const s = pop(mitts);
      out.push(
        `<g transform="translate(${cx} 111) scale(${s.toFixed(3)}) translate(${-cx} -111)" opacity="${clamp(mitts * 2, 0, 1).toFixed(2)}"><path d="M${cx - 5.4} 109.6 A5.4 5.4 0 0 1 ${cx + 5.4} 109.6 L${cx + 5.4} 111 L${cx - 5.4} 111 Z" fill="${p.ink2}" stroke="${p.ink}" stroke-width="0.8"/></g>`
      );
    }
    if (thin > 0) {
      const s = pop(thin);
      out.push(
        `<g transform="translate(${cx} 111) scale(${s.toFixed(3)}) translate(${-cx} -111)" opacity="${clamp(thin * 2, 0, 1).toFixed(2)}">${hand(cx, 5.5, p.ink2, `<path d="M${cx - 2.4} 114.6 L${cx - 2.4} 116 M${cx} 115.2 L${cx} 116.6 M${cx + 2.4} 114.6 L${cx + 2.4} 116" stroke="${p.ground}" stroke-width="0.5"/>`)}</g>`
      );
    }
    if (winter > 0) {
      const s = pop(winter);
      out.push(
        `<g transform="translate(${cx} 111) scale(${s.toFixed(3)}) translate(${-cx} -111)" opacity="${clamp(winter * 2, 0, 1).toFixed(2)}">${hand(cx, 6.7, p.winter)}<path d="M${cx - 6.2} 107.4 A6.7 6.7 0 0 1 ${cx + 6.2} 107.4" fill="none" stroke="${p.bistre}" stroke-width="1.6"/><path d="M${cx} 111 L${cx} 117.4" stroke="${p.hatchOnDark}" stroke-width="0.5"/></g>`
      );
    }
  }
  return out.join('');
}

export function frameSvg(theme, f) {
  const p = PALETTES[theme];
  const o = `stroke="${p.ink}" stroke-width="0.8" stroke-linejoin="round"`;
  const defs = [
    `<radialGradient id="fadeGrad" cx="50%" cy="50%" r="50%"><stop offset="35%" stop-color="#fff" stop-opacity="1"/><stop offset="100%" stop-color="#fff" stop-opacity="0"/></radialGradient>`,
    `<mask id="fade"><rect x="0" y="0" width="150" height="225" fill="url(#fadeGrad)"/></mask>`,
    `<pattern id="hatch" width="2.6" height="2.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.6" height="2.6" fill="${p.bistreTint}"/><line x1="0" y1="0" x2="0" y2="2.6" stroke="${p.bistre}" stroke-width="0.9"/></pattern>`,
    `<pattern id="cross" width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.4" height="2.4" fill="${p.tights}"/><line x1="0" y1="0" x2="0" y2="2.4" stroke="${p.hatchOnDark}" stroke-width="0.5"/><line x1="0" y1="0" x2="2.4" y2="0" stroke="${p.hatchOnDark}" stroke-width="0.5"/></pattern>`,
    `<pattern id="crossLight" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="3" stroke="${p.hatchOnDark}" stroke-width="0.35"/><line x1="0" y1="0" x2="3" y2="0" stroke="${p.hatchOnDark}" stroke-width="0.35"/></pattern>`,
    `<pattern id="shadowHatch" width="1.8" height="1.8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="1.8" stroke="${p.bistre}" stroke-width="0.45"/></pattern>`,
    `<clipPath id="headClip"><path d="${G.head}"/></clipPath>`,
    `<clipPath id="jacketClip"><path d="${S.jacket}"/></clipPath>`,
    `<clipPath id="capClip"><path d="M63 21 L87 21 L87 36 L63 36 Z"/></clipPath>`,
  ];

  const layers = [];
  for (const g of GARMENTS) {
    if (g.wipe === 'pop') continue; // gloves are drawn with the hands
    const pr = progress(g, f);
    if (pr <= 0) continue;
    const art = garmentArt(g.id, p);
    if (pr >= 1 || g.wipe === 'none') {
      layers.push(art);
      continue;
    }
    const { clip, edge } = wipeClip(g.id, g, pr);
    defs.push(clip);
    defs.push(`<clipPath id="s-${g.id}"><path d="${EDGE_SHAPE[g.id] ?? S[g.id]}"/></clipPath>`);
    // The plotter: a hairline riding the wipe edge, inside the garment only.
    layers.push(
      `<g clip-path="url(#w-${g.id})">${art}</g><g clip-path="url(#s-${g.id})"><path d="${edge}" stroke="${p.ink}" stroke-width="0.9"/></g>`
    );
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 225" width="${WIDTH}" height="${HEIGHT}" shape-rendering="geometricPrecision">
<defs>${defs.join('')}</defs>
<rect x="0" y="0" width="150" height="225" fill="${p.ground}"/>
${rings(p, f)}
<path d="${S.shadow}" fill="url(#shadowHatch)"/>
<path d="M44 199 L106 199" stroke="${p.ink}" stroke-width="0.5" stroke-opacity="0.5"/>
<path d="${G.thigh}" fill="${p.skin}" ${o}/>
<path d="${G.shin}" fill="${p.skin}" ${o}/>
<path d="${G.pelvis}" fill="${p.skin}" ${o}/>
<path d="${G.upperArm}" fill="${p.skin}" ${o}/>
<path d="${G.foreArm}" fill="${p.skin}" ${o}/>
<path d="${G.torso}" fill="${p.skin}" ${o}/>
<path d="${G.neck}" fill="${p.skin}" ${o}/>
<path d="${G.head}" fill="${p.skin}" ${o}/>
<path d="${G.shoe}" fill="${p.paper}" ${o}/>
<path d="${pair('M56.6 196 L73 196')}" stroke="${p.ink}" stroke-width="1.4"/>
${layers.join('\n')}
${hands(p, f)}
<path d="${G.straps}" stroke="${p.ink}" stroke-width="0.6"/>
<path d="${G.helmet}" fill="${p.helmet}" ${o}/>
<path d="${G.helmetVents}" stroke="${p.ground}" stroke-width="1.1" stroke-linecap="round"/>
</svg>`;
}

/* ── Rasterise ───────────────────────────────────────────────────────────────────────────── */

/** Geometry the page draws over the video (same viewBox): the waterproof shell outline. */
export function overlayGeometry() {
  return { viewBox: '0 0 150 225', width: WIDTH, height: HEIGHT, shell: S.jacket };
}

async function main() {
  const [theme, outDir, flag, only] = process.argv.slice(2);
  if (theme === 'overlay' && outDir) {
    writeFileSync(outDir, `${JSON.stringify(overlayGeometry(), null, 2)}\n`);
    console.log(`overlay geometry → ${outDir}`);
    return;
  }
  if (!PALETTES[theme] || !outDir) {
    console.error('usage: render-frames.mjs <day|night> <outDir> [--only <frame>]');
    process.exit(2);
  }
  mkdirSync(outDir, { recursive: true });
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
  const frames = flag === '--only' ? [Number(only)] : Array.from({ length: FRAME_COUNT }, (_, i) => i);
  for (const f of frames) {
    await page.setContent(
      `<!doctype html><html><body style="margin:0;background:${PALETTES[theme].ground}">${frameSvg(theme, f)}</body></html>`
    );
    await page.screenshot({ path: join(outDir, `${String(f).padStart(4, '0')}.png`), clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT } });
  }
  await browser.close();
  writeFileSync(
    join(outDir, 'plan.json'),
    JSON.stringify({ theme, fps: FPS, frames: FRAME_COUNT, seg: SEG, states: STATES, keyframes: STATES.map((_, i) => i * SEG) }, null, 2)
  );
  console.log(`rendered ${frames.length} ${theme} frame(s) → ${outDir}`);
}

// pathToFileURL: a plain `file://${argv[1]}` never matches on Windows (drive letter, backslashes).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
