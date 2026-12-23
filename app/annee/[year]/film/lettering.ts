/**
 * The film's lettering: HTML laid over the points, set in Archivo. Width is the hierarchy here too,
 * so titles open along the width axis (62 % to 125 %) instead of sliding or fading in.
 * Static styling is Tailwind classes; `paint` only writes opacity, transforms, width and figures.
 */
import {
  RIDE_FALL,
  RIDE_RUN,
  clamp01,
  easeInOut,
  easeOut,
  lerp,
  seg,
  type FilmRecordKey,
  type FilmScene,
  type FilmTimeline,
  type YearFilmData,
} from '@/app/lib/year-film';
import { projectToSheet, territory } from '@/app/components/carte/territory';
import { BEATS, INTRO, type FilmState, type Lens, type StageLayout } from './direction';

const NBSP = '\u00a0';
const nf = new Intl.NumberFormat('fr-BE');
export const figure = (n: number): string => nf.format(n);
const km = (n: number): string => `${nf.format(n)}${NBSP}km`;
const plural = (n: number, one: string, many: string): string => `${nf.format(n)}${NBSP}${n > 1 ? many : one}`;
const esc = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

const RECORD_TITLE: Record<FilmRecordKey, string> = {
  biggestPeloton: 'Le plus gros peloton',
  longest: 'La plus longue',
  toughest: 'La plus exigeante',
};

/** Towns that keep the map readable once the camera leaves Blanmont. */
const TOWNS: Array<{ name: string; x: number; z: number; far: boolean }> = [
  ...['Gembloux', 'Wavre', 'Perwez', 'Villers-la-Ville'].flatMap((name) => {
    const place = territory.places.find((p) => p.name === name && p.kind !== 'station');
    return place ? [{ name, x: (place.x - 50) * 0.32, z: (place.y - 50) * 0.32, far: false }] : [];
  }),
  ...(
    [
      ['Bruxelles', 50.8467, 4.3525],
      ['Namur', 50.4669, 4.8675],
      ['Charleroi', 50.4108, 4.4446],
      ['Louvain', 50.8798, 4.7005],
      ['Nivelles', 50.5974, 4.3275],
      ['Hannut', 50.6717, 5.0783],
    ] as const
  ).map(([name, lat, lon]) => {
    const p = projectToSheet(lat, lon);
    return { name, x: (p.x - 50) * 0.32, z: (p.y - 50) * 0.32, far: true };
  }),
];

const INK = 'text-snow group-data-[day=true]/film:text-ink';
const INK2 = 'text-snow-2 group-data-[day=true]/film:text-ink-2';
const INK3 = 'text-snow-3 group-data-[day=true]/film:text-ink-3';
const RED = 'text-brand-soft group-data-[day=true]/film:text-brand-strong';
const HALO = '[text-shadow:0_0_3px_var(--color-night),0_0_3px_var(--color-night),0_0_6px_var(--color-night)] group-data-[day=true]/film:[text-shadow:0_0_3px_var(--color-paper),0_0_3px_var(--color-paper),0_0_6px_var(--color-paper)]';
/** "2026-09-20" → "20/9": short enough to stay clear of the longest month name. */
const shortDay = (isoDate: string): string => `${Number(isoDate.slice(8, 10))}/${Number(isoDate.slice(5, 7))}`;

const LABEL = `m-0 font-narrow text-[max(11px,min(2.1cqh,3.2cqw))] font-bold uppercase leading-tight tracking-[0.1em]`;
const BODY = `m-0 text-[max(13px,min(2.7cqh,4cqw))] leading-[1.4]`;
const DISPLAY = 'm-0 whitespace-nowrap font-extrabold uppercase leading-[0.92]';
/** Names on the map change ink one by one, as the wipe reaches their place. */
const MAP_HALO = '[text-shadow:0_0_3px_var(--color-night),0_0_3px_var(--color-night),0_0_6px_var(--color-night)] data-[on-day=true]:[text-shadow:0_0_3px_var(--color-paper),0_0_3px_var(--color-paper),0_0_6px_var(--color-paper)]';
/** Lower left corner of the stage: months and records speak from there. */
const CORNER = 'absolute bottom-[5cqh] left-[5cqw] right-[5cqw] opacity-0';

export interface Lettering {
  html: string;
  bind(root: HTMLElement): void;
  paint(s: FilmState, lens: Lens, layout: StageLayout, aspect: number): void;
}

export function lettering(data: YearFilmData, timeline: FilmTimeline, unit: number): Lettering {
  const { scenes, rideStarts, seasonEnd } = timeline;
  const total = data.totals.pelotonKm;
  const months = scenes.filter((s): s is Extract<FilmScene, { kind: 'month' }> => s.kind === 'month');
  const records = scenes.filter((s): s is Extract<FilmScene, { kind: 'record' }> => s.kind === 'record');
  const carre = scenes.find((s) => s.kind === 'carre');
  const routes = scenes.find((s) => s.kind === 'routes');
  const arrivee = scenes[scenes.length - 1];
  const per = unit === 1 ? 'un kilomètre roulé' : `${nf.format(unit)} kilomètres roulés`;
  const hasLoops = data.rides.some((r) => r.course === null);
  const TICKER = 4;

  const recordBlock = (s: Extract<FilmScene, { kind: 'record' }>): string => {
    const r = data.rides[s.ride];
    const value =
      s.record === 'biggestPeloton' ? plural(r.riders, 'coureur', 'coureurs') : s.record === 'longest' ? km(r.distance) : `${nf.format(r.elevation)}${NBSP}m${NBSP}D+`;
    const extra =
      s.record === 'biggestPeloton'
        ? `${km(r.distance)} roulés ensemble.`
        : `${plural(r.riders, 'coureur', 'coureurs')} au départ.${s.record === 'toughest' && r.elevation >= 200 ? ` Un étage par 100${NBSP}m de montée.` : ''}`;
    const place = s.record !== 'toughest' ? 'absolute left-[6cqw] right-[5cqw] top-[7cqh] opacity-0' : CORNER;
    return (
      `<div data-record class="${place}"><p class="${LABEL} ${RED} ${HALO}">${RECORD_TITLE[s.record]}</p>` +
      `<p data-wide class="${DISPLAY} ${INK} ${HALO} mt-[1.2cqh] text-[min(13cqh,9.2cqw)] normal-case tabular-nums">${esc(value)}</p>` +
      `<p class="${BODY} ${INK2} ${HALO} mt-[1.6cqh] max-w-[62ch]">Le ${esc(r.dayLabel)}, ${esc(r.name)}. ${esc(extra)}</p></div>`
    );
  };

  const html =
    // Towns under everything.
    TOWNS.map(
      (t) =>
        `<p data-town class="absolute left-0 top-0 m-0 whitespace-nowrap font-semiwide text-[max(10px,min(1.7cqh,2.8cqw))] font-bold uppercase tracking-[0.08em] text-snow-3 data-[on-day=true]:text-ink-3 ${MAP_HALO} opacity-0">${esc(t.name)}</p>`
    ).join('') +
    `<p data-hub class="absolute left-0 top-0 m-0 whitespace-nowrap font-wide text-[max(11px,min(2cqh,3.2cqw))] font-extrabold uppercase tracking-[0.06em] text-snow data-[on-day=true]:text-ink ${MAP_HALO} opacity-0">Blanmont</p>` +
    // Opening.
    `<p data-first class="absolute inset-x-[7cqw] top-[62cqh] m-0 text-balance text-center font-semiwide text-[min(5cqh,6cqw)] font-bold leading-[1.15] ${INK}">${esc(`Un point rouge, c’est ${per} par l’un de nous.`)}</p>` +
    `<p data-year class="absolute inset-x-[5cqw] m-0 text-center font-semiwide text-[min(5cqh,5.6cqw)] font-bold leading-tight ${INK} opacity-0">En ${data.year}, nous en avons roulé</p>` +
    `<p data-unit class="absolute inset-x-[5cqw] m-0 text-center font-semiwide text-[min(5cqh,5.6cqw)] font-bold leading-tight ${INK} opacity-0">kilomètres à plusieurs</p>` +
    `<div data-go class="${CORNER}"><p data-wide class="${DISPLAY} ${INK} ${HALO} text-[min(12cqh,5.9cqw)]">Regardez-les partir</p></div>` +
    // Gauge under the docked figures.
    `<p data-gauge class="absolute inset-x-[5cqw] m-0 text-center ${LABEL} tabular-nums ${INK2} ${HALO} opacity-0"></p>` +
    // Months.
    months
      .map((s) => {
        const m = data.months[s.month - 1];
        return (
          `<div data-month="${s.month}" class="${CORNER}">` +
          (data.peakMonth === s.month
            ? '<p data-peak class="m-0 mb-[1.6cqh] inline-block rounded-full bg-vert px-[1.6em] py-[0.35em] font-narrow text-[max(11px,min(2cqh,3cqw))] font-bold uppercase tracking-[0.08em] text-white">Mois le plus fréquenté</p>'
            : '') +
          `<p data-wide class="${DISPLAY} ${INK} ${HALO} text-[min(16cqh,6.4cqw)] group-data-[narrow=true]/film:text-[11cqw]">${esc(m.name)}</p>` +
          `<p data-stats class="${BODY} ${INK2} ${HALO} mt-[1.4cqh] tabular-nums">${
            s.open ? `${plural(m.rides, 'sortie', 'sorties')} · ${plural(m.attendance, 'présence', 'présences')} · ${km(m.pelotonKm)} à plusieurs` : 'Pas de sortie pointée'
          }</p></div>`
        );
      })
      .join('') +
    // The rides leaving, latest at the bottom.
    `<div data-ticker class="absolute right-[5cqw] flex max-w-[36cqw] flex-col gap-[0.7cqh] text-right opacity-0 group-data-[narrow=true]/film:max-w-none group-data-[narrow=true]/film:left-[5cqw] group-data-[narrow=true]/film:text-left">${Array.from(
      { length: TICKER },
      () =>
        `<p data-row class="m-0 flex justify-end whitespace-nowrap group-data-[narrow=true]/film:justify-start text-[max(12px,min(2.2cqh,3.4cqw))] leading-tight tabular-nums ${INK} ${HALO}"><span data-day-label class="mr-[0.7em] font-narrow font-bold uppercase tracking-[0.06em] ${INK3}"></span><span data-name class="min-w-0 truncate"></span><span data-km class="ml-[0.7em] ${INK2}"></span></p>`
    ).join('')}${hasLoops ? `<p data-loops class="${LABEL} ${INK3} ${HALO} mt-[1cqh] normal-case tracking-normal">Cercle : sortie sans tracé, à sa vraie longueur</p>` : ''}</div>` +
    records.map(recordBlock).join('') +
    // Carré Vert.
    (carre
      ? `<div data-carre class="absolute inset-x-[6cqw] top-[7cqh] flex justify-between gap-[3cqw] opacity-0 group-data-[narrow=true]/film:flex-col group-data-[narrow=true]/film:gap-[2.6cqh]">` +
        `<div><h2 data-wide class="${DISPLAY} ${INK} text-[min(10cqh,4.9cqw)] group-data-[narrow=true]/film:text-[7.9cqw]">Le Carré Vert</h2>` +
        `<p class="${BODY} ${INK2} mt-[1.6cqh] max-w-[34ch]">${plural(data.totals.attendances, 'présence', 'présences')}, un carré chacune. De gauche à droite, de janvier à décembre.</p></div>` +
        `<ol class="m-0 w-[32cqw] shrink-0 list-none p-0 group-data-[narrow=true]/film:w-auto">${data.podium
          .map(
            (p) =>
              `<li data-line class="grid grid-cols-[2.2em_minmax(0,1fr)_auto] items-baseline gap-[0.5em] border-b border-night-line-strong py-[0.9cqh] text-[max(14px,min(3.1cqh,4.2cqw))] ${INK} opacity-0"><span class="font-wide font-extrabold tabular-nums text-vert-vif">${p.rank}</span><span class="truncate font-semiwide font-bold">${esc(p.name)}</span><span class="text-[0.8em] tabular-nums ${INK2}">${plural(p.rides, 'sortie', 'sorties')} · ${p.percent}${NBSP}%</span></li>`
          )
          .join('')}</ol></div>`
      : '') +
    // Favourite courses.
    (routes
      ? `<div data-routes class="absolute inset-x-[6cqw] top-[7cqh] opacity-0"><h2 data-wide class="${DISPLAY} ${INK} text-[min(10cqh,4.8cqw)] group-data-[narrow=true]/film:text-[5cqw]">Les parcours préférés</h2><p class="${BODY} ${INK2} mt-[1.4cqh]">Un étage par passage du peloton.</p></div>` +
        data.favourites
          .slice(0, 5)
          .map(
            (f) =>
              `<div data-fav class="absolute left-0 top-0 opacity-0 group-data-[narrow=false]/film:text-center"><p class="m-0 text-balance font-semiwide text-[max(13px,min(2.6cqh,4cqw))] font-bold leading-tight ${INK}">${esc(f.name)}</p><p class="m-0 mt-[0.5cqh] text-[max(12px,min(2.3cqh,3.5cqw))] tabular-nums ${INK2}">${plural(f.rides, 'fois', 'fois')} · ${km(f.distance)}</p></div>`
          )
          .join('')
      : '') +
    // Home.
    `<div data-end class="absolute inset-x-[5cqw] text-center">` +
    `<p data-end-a class="m-0 font-semiwide text-[min(4.4cqh,5.4cqw)] font-bold leading-tight ${INK2} opacity-0">${esc(km(total))}, un seul peloton.</p>` +
    `<p data-end-b data-wide class="${DISPLAY} ${INK} mt-[1.8cqh] text-[min(11cqh,5.7cqw)] opacity-0">Rendez-vous en ${data.year + 1}</p></div>`;

  let el: Record<string, HTMLElement[]> = {};
  const keys = ['town', 'hub', 'first', 'year', 'unit', 'go', 'gauge', 'month', 'ticker', 'row', 'loops', 'record', 'carre', 'line', 'routes', 'fav', 'end', 'end-a', 'end-b'];

  const show = (node: HTMLElement | undefined, a: number): void => {
    if (!node) return;
    node.style.opacity = a.toFixed(3);
    node.style.visibility = a <= 0.002 ? 'hidden' : 'visible';
  };
  /** Opens a title along the width axis. */
  const open = (block: HTMLElement | undefined, p: number, from = 62): void => {
    const title = block?.matches('[data-wide]') ? block : block?.querySelector<HTMLElement>('[data-wide]');
    if (title) title.style.fontStretch = `${lerp(from, 125, p).toFixed(1)}%`;
  };
  const put = (node: HTMLElement | undefined, x: number, y: number, extra = ''): void => {
    if (node) node.style.transform = `translate(${x.toFixed(2)}cqw, ${y.toFixed(2)}cqh)${extra}`;
  };

  // How much of the season has been told at `t`, following the points that have landed.
  const landed = data.rides.map((r, i) => ({ at: rideStarts[i], km: r.riders * r.distance }));
  const sum = landed.reduce((s, r) => s + r.km, 0) || 1;

  return {
    html,
    bind(root) {
      el = Object.fromEntries(keys.map((k) => [k, Array.from(root.querySelectorAll<HTMLElement>(`[data-${k}]`))]));
    },
    paint(s, lens, layout, aspect) {
      const { t } = s;
      // Stage units → container units.
      const X = (x: number): number => (x / aspect) * 50 + 50;
      const Y = (y: number): number => 50 - y * 50;

      // Towns stand on the map and turn with it.
      const place = (node: HTMLElement | undefined, x: number, z: number, a: number, below: boolean): void => {
        const p = lens.project([x, 0.15, z]);
        const inside = p.depth > 1 && Math.abs(p.x) < aspect * 1.1 && Math.abs(p.y) < 0.72;
        const visible = inside ? a * (1 - seg(Math.abs(p.y), 0.55, 0.7)) : 0;
        show(node, visible);
        if (node) node.dataset.onDay = String(s.dayAt(Math.hypot(x, z)));
        put(node, X(p.x), Y(p.y), ` translate(-50%, ${below ? '60%' : '-50%'})`);
      };
      TOWNS.forEach((town, i) => {
        const d = Math.hypot(town.x, town.z);
        place(el.town[i], town.x, town.z, s.map * seg(s.developed, d, d + 4) * (1 - s.pack) * (town.far ? 0.9 : layout.narrow ? 0 : 0.9 * (1 - s.climbs)), false);
      });
      place(el.hub[0], 0, 0, s.map * seg(t, INTRO.map + 0.4, INTRO.map + 1) * (1 - s.pack), true);

      // Opening. The sentence is there from the first frame, so the still page already says it.
      const firstOut = seg(t, INTRO.burst - 0.35, INTRO.burst);
      show(el.first[0], 1 - firstOut);
        const figuresTop = layout.figures.y + layout.figures.scale / 2;
      const figuresBottom = layout.figures.y - layout.figures.scale / 2;
      const out = 1 - seg(t, INTRO.dock - 0.3, INTRO.dock + 0.1);
      show(el.year[0], easeOut(seg(t, INTRO.burst + 0.7, INTRO.burst + 1.3)) * out);
      put(el.year[0], 0, Y(figuresTop) - (layout.narrow ? 7 : 11));
      show(el.unit[0], easeOut(seg(t, INTRO.burst + 1.7, INTRO.burst + 2.3)) * out);
      put(el.unit[0], 0, Y(figuresBottom) + (layout.narrow ? 3 : 5));
      const go = seg(t, INTRO.dock + 0.5, INTRO.dock + 1.1) * (1 - seg(t, scenes[0].dur - 0.35, scenes[0].dur));
      show(el.go[0], go);
      open(el.go[0], easeOut(seg(t, INTRO.dock + 0.5, INTRO.dock + 1.7)));

      // Gauge.
      let told = 0;
      let left = 0;
      for (const r of landed) {
        if (t < r.at) break;
        left++;
        told += r.km * clamp01((t - r.at) / (RIDE_FALL + RIDE_RUN));
      }
      show(el.gauge[0], seg(t, INTRO.docked, INTRO.docked + 0.4) * (1 - seg(t, seasonEnd - 0.4, seasonEnd)));
      put(el.gauge[0], 0, Y(layout.dock.y - layout.dock.scale / 2) + 1.8);
      if (el.gauge[0]) {
        const text =
          left === 0
            ? 'kilomètres à raconter'
            : `Sortie ${left} sur ${data.rides.length} · ${km(Math.round((told / sum) * total))} racontés`;
        if (el.gauge[0].textContent !== text) el.gauge[0].textContent = text;
      }

      // Months.
      months.forEach((m, i) => {
        const node = el.month[i];
        const local = t - m.start;
        const quick = m.open ? 1 : 0.5;
        show(node, seg(local, 0, 0.18 * quick) * (1 - seg(local, m.dur - 0.22 * quick, m.dur)));
        open(node, easeOut(seg(local, 0, Math.min(1.5, m.dur * 0.8))));
        const stats = node?.querySelector<HTMLElement>('[data-stats]');
        if (stats) stats.style.opacity = easeOut(seg(local, 0.25 * quick, 0.7 * quick)).toFixed(3);
      });

      // Rides leaving.
      const seasonOn = rideStarts.length > 0 ? seg(t, rideStarts[0], rideStarts[0] + 0.3) * (1 - seg(t, seasonEnd - 0.5, seasonEnd - 0.1)) : 0;
      const ticker = el.ticker[0];
      show(ticker, seasonOn);
      if (ticker) ticker.style.bottom = layout.narrow ? 'max(22cqh, 9.7rem)' : '5cqh';
      const rows = layout.narrow ? 2 : TICKER;
      el.row.forEach((row, i) => {
        // Row 0 is the oldest.
        const back = TICKER - 1 - i;
        const at = left - 1 - back;
        const ride = at >= 0 && back < rows ? data.rides[at] : undefined;
        row.style.display = back < rows ? '' : 'none';
        const age = ride ? t - rideStarts[at] : 0;
        row.style.opacity = ride ? (easeOut(clamp01(age / 0.25)) * [1, 0.7, 0.45, 0.25][back]).toFixed(3) : '0';
        const [day, name, dist] = Array.from(row.children) as HTMLElement[];
        const texts: Array<[HTMLElement, string]> = [
          [day, ride ? shortDay(ride.isoDate) : ''],
          [name, ride?.name ?? ''],
          [dist, ride ? `${km(ride.distance)} · ${plural(ride.riders, 'coureur', 'coureurs')}` : ''],
        ];
        for (const [node, text] of texts) if (node.textContent !== text) node.textContent = text;
      });

      // Records.
      records.forEach((r, i) => {
        const local = t - r.start;
        const on = r.record === 'biggestPeloton' ? 0.9 : r.record === 'toughest' ? 0.9 : 1.6;
        show(el.record[i], seg(local, on, on + 0.3) * (1 - seg(local, r.dur - 0.4, r.dur - 0.1)));
        open(el.record[i], easeOut(seg(local, on, on + 1.4)));
      });

      // Carré Vert.
      if (carre) {
        const local = t - carre.start;
        show(el.carre[0], seg(local, 0.9, 1.2) * (1 - seg(local, carre.dur - 0.4, carre.dur - 0.1)));
        open(el.carre[0], easeOut(seg(local, 0.9, 2.3)));
        el.line.forEach((li, i) => {
          const a = easeOut(seg(local, 2.6 + i * 0.35, 3.1 + i * 0.35));
          li.style.opacity = a.toFixed(3);
          li.style.transform = `translateX(${((1 - a) * 2).toFixed(2)}cqw)`;
        });
      }

      // Favourites.
      if (routes) {
        const local = t - routes.start;
        const bye = 1 - seg(local, routes.dur - 0.4, routes.dur - 0.1);
        show(el.routes[0], seg(local, 0.7, 1) * bye);
        open(el.routes[0], easeOut(seg(local, 0.7, 2.1)));
        el.fav.forEach((node, i) => {
          const f = layout.favourites[i];
          show(node, easeOut(seg(local, 1.8 + i * 0.18, 2.3 + i * 0.18)) * bye);
          if (layout.narrow) {
            node.style.width = '56cqw';
            put(node, X(f.x + f.r * 1.15), Y(f.y), ' translateY(-50%)');
          } else {
            node.style.width = `${((f.r * 2.1) / aspect) * 50}cqw`;
            put(node, X(f.x), Y(f.y - f.r * 0.95), ' translateX(-50%)');
          }
        });
      }

      // Home.
      const local = t - arrivee.start;
      if (el.end[0]) el.end[0].style.top = `${Y(layout.heart.y - layout.heart.scale * 0.5).toFixed(2)}cqh`;
      show(el['end-a'][0], easeInOut(seg(local, BEATS[0], BEATS[0] + 0.7)));
      show(el['end-b'][0], seg(local, BEATS[1] + 0.9, BEATS[1] + 1.1));
      open(el['end-b'][0], easeOut(seg(local, BEATS[1] + 0.9, BEATS[1] + 2.4)));
    },
  };
}
