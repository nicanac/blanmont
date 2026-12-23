/**
 * Draws « Le film de l'année » into a stage element and paints any instant of it with `seek(t)`.
 * No framework, no clock: what is on screen is a function of `t` alone, so the page can scrub it
 * with the scroll and HyperFrames can seek it frame by frame for the MP4 (`video/annee`).
 *
 * The stage is `w × 1080` logical px (`stageLayout`); the caller scales it to its box.
 * Static styling is Tailwind classes; `seek` only writes transforms, opacity and SVG geometry.
 */
import {
  buildFilmTimeline,
  cameraAt,
  cameraKeys,
  clamp01,
  easeIn,
  easeInOut,
  easeOut,
  easeOutBack,
  lerp,
  recordFocusAt,
  seg,
  stageLayout,
  STAGE_H,
  type FilmRecordKey,
  type FilmScene,
  type StageLayout,
  type YearFilmData,
} from '@/app/lib/year-film';
import {
  CENTRE,
  KNOTS,
  ROUTE,
  SHEET_H,
  SHEET_W,
  STOPS,
  VILLAGES,
  dayKnot,
  lengthAtKnot,
  labelSide,
  outward,
  pointAtLength,
  sheetMarkup,
} from '@/app/lib/year-film-sheet';

export interface FilmHandle {
  /** Film length in seconds. */
  duration: number;
  /** Paint the film at `t` seconds. */
  seek(t: number): void;
  /** Re-lay the stage for a new logical width (see `stageFor`). */
  layout(w: number): void;
  destroy(): void;
}

const NBSP = ' ';
const nf = new Intl.NumberFormat('fr-BE');
const nf1 = new Intl.NumberFormat('fr-BE', { maximumFractionDigits: 1 });
const km = (n: number): string => `${nf.format(n)}${NBSP}km`;
const plural = (n: number, one: string, many: string): string => `${nf.format(n)}${NBSP}${n > 1 ? many : one}`;
const no = (n: number): string => String(n).padStart(2, '0');
const f1 = (v: number): string => (Math.round(v * 10) / 10).toString();
const esc = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

const COORDS = '50°37′23″ N · 4°38′32″ E';
const HEART =
  '<svg viewBox="0 0 24 24" class="size-full fill-none stroke-brand-vif" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676a.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/>' +
  '<path d="M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/></svg>';

const RECORD_TITLE: Record<FilmRecordKey, string> = {
  biggestPeloton: 'Le plus gros peloton',
  longest: 'La plus longue',
  toughest: 'La plus exigeante',
};

// Shared class strings (stage px: the stage is scaled as a whole).
const LABEL = 'm-0 font-narrow text-[22px] font-bold uppercase tracking-[0.1em]';
const MARGIN = 'm-0 mt-auto flex justify-between gap-6 pt-5 font-narrow text-[20px] font-bold uppercase tracking-[0.12em]';
const SHEET = 'absolute flex origin-left flex-col border p-10 outline outline-1 outline-offset-[7px] opacity-0';
const DAY_SHEET = `${SHEET} border-ink bg-paper text-ink outline-ink/40`;
const NIGHT_SHEET = `${SHEET} border-night-line-strong bg-night-2 text-snow outline-snow/25`;

let mounted = 0;

export function mountFilm(root: HTMLElement, data: YearFilmData, initialW = 1920): FilmHandle {
  const timeline = buildFilmTimeline(data);
  const { scenes, duration, homeAt } = timeline;
  const year = data.year;
  const knotLen = Array.from({ length: KNOTS + 1 }, (_, k) => lengthAtKnot(k));

  // Rides on the loop: a dot at their day, as big as their peloton.
  const rideLen = data.rides.map((r) => lengthAtKnot(dayKnot(r.isoDate, year)));
  const ridePt = rideLen.map((l) => pointAtLength(l));
  const keys = cameraKeys(timeline, (k) => STOPS[Math.min(Math.max(k, 0), KNOTS)], (i) => ridePt[i] ?? CENTRE, CENTRE);

  const monthScenes = scenes.filter((s): s is Extract<FilmScene, { kind: 'month' }> => s.kind === 'month');
  const openMonths = monthScenes.filter((s) => s.open);
  const recordScenes = scenes.filter((s): s is Extract<FilmScene, { kind: 'record' }> => s.kind === 'record');
  const carre = scenes.find((s) => s.kind === 'carre');
  const routes = scenes.find((s) => s.kind === 'routes');
  const arrivee = scenes.find((s) => s.kind === 'arrivee') as FilmScene;
  const depart = scenes[0];

  // ------------------------------------------------------------------ markup
  const id = `yf${++mounted}`;
  const peakMonth = data.peakMonth;

  const routeSvg =
    `<svg class="absolute left-0 top-0 overflow-visible" viewBox="0 0 ${SHEET_W} ${SHEET_H}" width="${SHEET_W}" height="${SHEET_H}">` +
    `<path data-plan d="${ROUTE.d}" class="fill-none stroke-ink-3 stroke-[5]" stroke-dasharray="22 18"/>` +
    `<path data-ride d="${ROUTE.d}" class="fill-none stroke-paper stroke-[26]" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path data-ride d="${ROUTE.d}" class="fill-none stroke-brand-vif stroke-[13]" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<g>${ridePt
      .map((p, i) => {
        const r = 9 + Math.sqrt(Math.max(1, data.rides[i].riders)) * 3.2;
        return `<circle data-dot cx="${f1(p[0])}" cy="${f1(p[1])}" r="0" data-r="${f1(r)}" class="fill-brand stroke-paper stroke-[5]"/>`;
      })
      .join('')}</g>` +
    `<circle data-pulse r="40" class="fill-none stroke-brand stroke-[8] opacity-0"/>` +
    `<g>${monthScenes
      .map(() => '<g data-stop><circle r="30" class="fill-paper stroke-ink stroke-[5]"/><circle r="13" class="fill-brand"/></g>')
      .join('')}</g>` +
    `<g transform="translate(${f1(STOPS[0][0])} ${f1(STOPS[0][1])})"><path d="M0 -44 L48 40 H-48Z" class="fill-ink"/><circle cy="14" r="11" class="fill-paper"/></g>` +
    '</svg>';

  const names =
    VILLAGES.map(
      (v) =>
        `<p class="absolute m-0 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap font-semiwide text-[44px] font-bold uppercase tracking-[0.08em] text-ink-2" style="left:${v.x}px;top:${f1(v.y - 150)}px">${esc(v.name)}</p>`
    ).join('') +
    monthScenes
      .map((s) => {
        const p = STOPS[s.month];
        const side = labelSide(s.month);
        const o = outward(s.month).map((v) => v * side);
        const name = data.months[s.month - 1]?.name ?? '';
        return `<p data-mlabel class="absolute m-0 flex -translate-x-1/2 -translate-y-1/2 items-baseline gap-3 whitespace-nowrap bg-paper px-3 py-1 font-narrow text-[40px] font-bold uppercase tracking-[0.08em] text-ink" style="left:${f1(p[0] + o[0] * 120)}px;top:${f1(p[1] + o[1] * 120)}px"><span class="font-wide font-extrabold tabular-nums text-brand">${no(s.month)}</span>${esc(name)}</p>`;
      })
      .join('');

  const titleCard =
    `<div data-title class="${DAY_SHEET} origin-top-left">` +
    `<div class="flex items-center gap-6"><div class="size-[84px]">${HEART}</div>` +
    '<p class="m-0 font-wide text-[62px] group-data-[narrow=true]:text-[50px] font-extrabold uppercase leading-none tracking-[0.03em]">Blanmont</p>' +
    `<div class="border-l border-line pl-5"><p class="${LABEL} text-ink-3">Cyclo Club</p><p class="${LABEL} text-ink-3">Saint-Martin</p></div></div>` +
    `<h2 class="m-0 mt-11 font-wide text-[96px] group-data-[narrow=true]:text-[66px] font-extrabold uppercase leading-[0.95]">L’année ${year}</h2>` +
    '<p class="m-0 mt-6 max-w-[30ch] text-[34px] leading-[1.35] text-ink-2">La saison du club, mois après mois, le long d’une boucle rouge au départ de Blanmont.</p>' +
    `<dl class="m-0 mt-9 border-t border-line">${[
      ['Sorties', nf.format(data.totals.rides)],
      ['Kilomètres à plusieurs', km(data.totals.pelotonKm)],
      ['Peloton moyen', plural(data.totals.avgPeloton, 'coureur', 'coureurs')],
    ]
      .map(
        ([term, value]) =>
          `<div data-row class="flex items-baseline justify-between gap-6 border-b border-line py-3.5"><dt class="${LABEL} text-ink-3">${term}</dt><dd class="m-0 font-semiwide text-[34px] font-bold tabular-nums">${esc(value)}</dd></div>`
      )
      .join('')}</dl>` +
    `<p class="${MARGIN} text-ink-3"><span>Feuille 00 · Blanmont</span><span>${COORDS}</span></p></div>`;

  const monthPanel = (s: Extract<FilmScene, { kind: 'month' }>): string => {
    const m = data.months[s.month - 1];
    const rides = data.rides.filter((r) => r.month === s.month);
    const figures: Array<[string, string]> = [
      ['Sorties', nf.format(m.rides)],
      ['Présences', nf.format(m.attendance)],
      ['Km à plusieurs', nf.format(m.pelotonKm)],
    ];
    return (
      `<div data-month="${s.month}" class="${DAY_SHEET}">` +
      `<div class="flex flex-wrap items-baseline justify-between gap-4 border-b-2 border-ink pb-5"><p class="m-0 font-wide text-[64px] group-data-[narrow=true]:text-[50px] font-extrabold uppercase leading-none">${esc(m.name)} <span class="text-ink-3">${year}</span></p>` +
      (peakMonth === s.month
        ? '<p class="m-0 rounded-full bg-vert-tint px-4 py-1.5 font-narrow text-[22px] font-bold uppercase tracking-[0.08em] text-vert-strong">Mois le plus fréquenté</p>'
        : '') +
      '</div>' +
      `<dl class="m-0 grid grid-cols-3 gap-6 border-b border-line py-6">${figures
        .map(([t, v]) => `<div><dt class="${LABEL} text-ink-3">${t}</dt><dd class="m-0 mt-1 font-semiwide text-[54px] group-data-[narrow=true]:text-[42px] font-bold leading-none tabular-nums">${v}</dd></div>`)
        .join('')}</dl>` +
      `<ol class="m-0 list-none p-0">${rides
        .map(
          (r, i) =>
            `<li data-line="${i}" class="grid grid-cols-[150px_minmax(0,1fr)_auto] group-data-[narrow=true]:grid-cols-[110px_minmax(0,1fr)_auto] items-baseline gap-5 border-b border-line py-3 text-[27px] group-data-[narrow=true]:text-[23px]"><span class="font-narrow font-bold uppercase tracking-[0.06em] text-ink-3">${esc(r.dayLabel)}</span><span class="truncate">${esc(r.name)}</span><span class="tabular-nums text-ink-2">${km(r.distance)} · ${plural(r.riders, 'coureur', 'coureurs')}</span></li>`
        )
        .join('')}</ol>` +
      `<p data-more class="m-0 mt-3 text-[24px] text-ink-3"></p>` +
      `<p class="${MARGIN} text-ink-3"><span>Feuille ${no(s.month)} · ${esc(m.name)}</span><span>${COORDS}</span></p></div>`
    );
  };

  const recordChip = (s: Extract<FilmScene, { kind: 'record' }>): string => {
    const r = data.rides[s.ride];
    const figure =
      s.record === 'biggestPeloton' ? plural(r.riders, 'coureur', 'coureurs') : s.record === 'longest' ? km(r.distance) : `${nf.format(r.elevation)}${NBSP}m${NBSP}D+`;
    const extra = s.record === 'biggestPeloton' ? `${km(r.distance)} roulés ensemble.` : `${plural(r.riders, 'coureur était', 'coureurs étaient')} au départ.`;
    return (
      `<div data-chip class="absolute w-[600px] border border-ink bg-paper px-8 pb-7 pt-6 opacity-0">` +
      `<p class="${LABEL} text-brand-strong">${RECORD_TITLE[s.record]}</p>` +
      `<p class="m-0 mt-2 font-wide text-[68px] font-extrabold leading-none tabular-nums">${esc(figure)}</p>` +
      `<p class="m-0 mt-4 text-[28px] leading-[1.3] text-ink-2">Le ${esc(r.dayLabel)}, ${esc(r.name)}. ${esc(extra)}</p></div>`
    );
  };

  const tiers: Array<[string, number]> = [
    ['Or · 80 % et plus', data.tiers.or],
    ['Argent · 60 % et plus', data.tiers.argent],
    ['Bronze · 40 % et plus', data.tiers.bronze],
    ['Peloton · 20 % et plus', data.tiers.peloton],
  ];
  const carrePanel = carre
    ? `<div data-carre class="${NIGHT_SHEET}">` +
      '<h2 class="m-0 font-wide text-[72px] group-data-[narrow=true]:text-[54px] font-extrabold uppercase leading-none">Le Carré Vert</h2>' +
      `<p class="m-0 mt-4 text-[30px] text-snow-2">Les plus assidus de la saison, sur ${plural(data.possibleCarres, 'sortie pointée', 'sorties pointées')}.</p>` +
      `<ol class="m-0 mt-8 list-none border-t-2 border-snow-2 p-0">${data.podium
        .map(
          (p) =>
            `<li data-line class="grid grid-cols-[70px_minmax(0,1fr)_auto] items-baseline gap-5 border-b border-night-line-strong py-4"><span class="font-wide text-[52px] font-extrabold tabular-nums text-vert-vif">${p.rank}</span><span class="truncate font-semiwide text-[40px] group-data-[narrow=true]:text-[30px] font-bold">${esc(p.name)}</span><span class="text-[26px] tabular-nums text-snow-2">${plural(p.rides, 'sortie', 'sorties')} · ${p.percent}${NBSP}%</span></li>`
        )
        .join('')}</ol>` +
      `<dl class="m-0 mt-8 grid grid-cols-2 gap-x-8 gap-y-4">${tiers
        .map(
          ([t, n]) =>
            `<div class="flex items-baseline justify-between gap-4 border-b border-night-line-strong pb-2"><dt class="text-[26px] text-snow-2">${t}</dt><dd class="m-0 font-semiwide text-[34px] font-bold tabular-nums">${n}</dd></div>`
        )
        .join('')}</dl>` +
      `<p class="${MARGIN} text-snow-3"><span>Feuille ${year} · Carré Vert</span><span>${COORDS}</span></p></div>`
    : '';

  const routesPanel = routes
    ? `<div data-routes class="${NIGHT_SHEET}">` +
      '<h2 class="m-0 font-wide text-[60px] group-data-[narrow=true]:text-[46px] font-extrabold uppercase leading-none">Les parcours préférés</h2>' +
      '<p class="m-0 mt-3 text-[28px] text-snow-2">Les routes que le peloton a le plus roulées.</p>' +
      `<ol class="m-0 mt-6 list-none border-t-2 border-snow-2 p-0">${data.favourites
        .map(
          (r) =>
            `<li data-line class="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-5 border-b border-night-line-strong py-2.5"><span class="truncate font-semiwide text-[31px] font-bold">${esc(r.name)}</span><span class="text-[26px] tabular-nums text-snow-2">${plural(r.rides, 'fois', 'fois')} · ${km(r.distance)}</span></li>`
        )
        .join('')}</ol>` +
      (data.topRated.length > 0
        ? `<p class="${LABEL} mt-6 text-snow-3">Les mieux notés</p><ul class="m-0 mt-1 list-none p-0">${data.topRated
            .map(
              (r) =>
                `<li data-line class="flex items-baseline justify-between gap-5 border-b border-night-line-strong py-2 text-[26px]"><span class="truncate">${esc(r.name)}</span><span class="tabular-nums text-snow-2">${nf1.format(r.rating)}/5 · ${plural(r.reviews, 'avis', 'avis')}</span></li>`
            )
            .join('')}</ul>`
        : '') +
      `<p class="${MARGIN} text-snow-3"><span>Feuille ${year} · Parcours</span><span>${COORDS}</span></p></div>`
    : '';

  const endCard =
    `<div data-end class="${DAY_SHEET} origin-top-left">` +
    `<div class="flex items-center gap-7"><div data-logo class="size-[112px] group-data-[narrow=true]:size-[84px]">${HEART}</div><p class="m-0 font-wide text-[88px] group-data-[narrow=true]:text-[64px] font-extrabold uppercase leading-none tracking-[0.03em]">Blanmont</p></div>` +
    `<p data-end-line class="m-0 mt-10 font-semiwide text-[60px] font-bold leading-[1.1]">Rendez-vous en ${year + 1}</p>` +
    `<p data-end-sub class="m-0 mt-5 max-w-[34ch] text-[32px] leading-[1.35] text-ink-2">${plural(data.totals.rides, 'sortie', 'sorties')}, ${km(data.totals.pelotonKm)} à plusieurs et une boucle couverte de rouge. La saison ${year + 1} repart de la Place de la Féchère.</p>` +
    `<p class="${MARGIN} text-ink-3"><span>Feuille ${year} · Arrivée</span><span>${COORDS}</span></p></div>`;

  const badge = (n: string, title: string, sub: string): string =>
    `<div data-badge class="absolute flex items-end gap-7 border border-ink bg-paper px-10 pb-8 pt-7 opacity-0">` +
    `<p class="m-0 bg-brand px-4 pb-1.5 pt-2.5 font-wide text-[70px] font-extrabold leading-none tabular-nums text-white">${n}</p>` +
    `<div><h2 class="m-0 font-wide text-[76px] group-data-[narrow=true]:text-[56px] font-extrabold uppercase leading-none">${esc(title)}</h2><p class="m-0 mt-3 text-[32px] text-ink-2">${esc(sub)}</p></div></div>`;
  const recordsFrom = recordScenes[0]?.start ?? 0;
  const recordsTo = recordScenes.length ? recordScenes[recordScenes.length - 1].start + recordScenes[recordScenes.length - 1].dur : 0;
  const badges: Array<{ html: string; from: number; to: number; month: boolean }> = monthScenes.map((s) => {
    const m = data.months[s.month - 1];
    const sub = s.open ? `${plural(m.rides, 'sortie', 'sorties')} · ${km(m.pelotonKm)} à plusieurs` : 'Pas de sortie pointée';
    return { html: badge(no(s.month), m.name, sub), from: s.start, to: s.start + s.dur, month: true };
  });
  if (recordScenes.length) badges.push({ html: badge(String(year), 'Les records', 'Les sorties qui ont marqué la saison'), from: recordsFrom, to: recordsTo, month: false });

  root.innerHTML =
    `<div data-frame class="group absolute inset-0 overflow-hidden bg-paper font-sans text-ink">` +
    `<div data-cam class="absolute left-0 top-0 h-[4000px] w-[6000px] origin-top-left will-change-transform">` +
    `<svg class="absolute left-0 top-0" viewBox="0 0 ${SHEET_W} ${SHEET_H}" width="${SHEET_W}" height="${SHEET_H}" aria-hidden="true">${sheetMarkup(id)}</svg>` +
    routeSvg +
    // Map labels: the cards and sheets are laid over the map on purpose (HyperFrames' layout check).
    `<div data-layout-allow-overlap>${names}</div></div>` +
    '<div data-night class="absolute inset-0 bg-night opacity-0"></div>' +
    `<svg data-leaders class="absolute left-0 top-0 h-full w-full overflow-visible">${recordScenes
      .map(() => '<g class="opacity-0"><line class="stroke-ink stroke-[2.5]"/><circle r="10" class="fill-brand stroke-paper stroke-[3]"/></g>')
      .join('')}</svg>` +
    recordScenes.map(recordChip).join('') +
    openMonths.map(monthPanel).join('') +
    carrePanel +
    routesPanel +
    titleCard +
    endCard +
    badges.map((b) => b.html).join('') +
    '</div>';

  // ------------------------------------------------------------------ elements
  const q = <E extends Element = HTMLElement>(sel: string): E => root.querySelector(sel) as E;
  const qa = <E extends Element = HTMLElement>(sel: string): E[] => Array.from(root.querySelectorAll<E>(sel));
  const frame = q('[data-frame]');
  const cam = q('[data-cam]');
  const night = q('[data-night]');
  const ridePaths = qa<SVGPathElement>('[data-ride]');
  const plan = q<SVGPathElement>('[data-plan]');
  const dots = qa<SVGCircleElement>('[data-dot]');
  const dotR = dots.map((d) => Number(d.dataset.r));
  const pulse = q<SVGCircleElement>('[data-pulse]');
  const stops = qa<SVGGElement>('[data-stop]');
  const mlabels = qa('[data-mlabel]');
  const leaders = Array.from(q<SVGSVGElement>('[data-leaders]').children) as SVGGElement[];
  const chips = qa('[data-chip]');
  const panels = openMonths.map((s) => {
    const el = q(`[data-month="${s.month}"]`);
    return { scene: s, el, lines: Array.from(el.querySelectorAll<HTMLElement>('[data-line]')), more: el.querySelector('[data-more]') as HTMLElement };
  });
  const nightPanels = [
    carre ? { scene: carre, el: q('[data-carre]') } : null,
    routes ? { scene: routes, el: q('[data-routes]') } : null,
  ].flatMap((p) => (p ? [{ ...p, lines: Array.from(p.el.querySelectorAll<HTMLElement>('[data-line]')) }] : []));
  const title = q('[data-title]');
  const titleRows = qa('[data-title] [data-row]');
  const end = q('[data-end]');
  const endLogo = q('[data-logo]');
  const endLine = q('[data-end-line]');
  const endSub = q('[data-end-sub]');
  const badgeEls = qa('[data-badge]');
  ridePaths.forEach((p) => {
    p.style.strokeDasharray = `${ROUTE.total} ${ROUTE.total}`;
  });

  // ------------------------------------------------------------------ layout
  let L: StageLayout = stageLayout(initialW);
  let fullZ = 0.25;
  let lastT = 0;

  const place = (el: HTMLElement, x: number, y: number, w?: number, h?: number): void => {
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    if (w !== undefined) el.style.width = `${w}px`;
    if (h !== undefined) el.style.height = `${h}px`;
  };

  function layout(w: number): void {
    L = stageLayout(w);
    root.style.width = `${L.w}px`;
    frame.dataset.narrow = String(L.narrow);
    root.style.height = `${STAGE_H}px`;
    fullZ = Math.min(L.w / (SHEET_W + 400), L.h / (SHEET_H + 400));
    const rows = L.narrow ? 4 : 5;
    for (const p of panels) {
      place(p.el, L.panel.x, L.panel.y, L.panel.w, L.panel.h);
      const total = p.lines.length;
      p.lines.forEach((li, i) => li.classList.toggle('hidden', i >= rows));
      p.more.textContent = total > rows ? `et ${plural(total - rows, 'autre sortie', 'autres sorties')}` : '';
    }
    for (const p of nightPanels) place(p.el, L.panel.x, L.panel.y, L.panel.w, L.panel.h);
    if (L.narrow) {
      place(title, 40, 56, L.w - 80);
      place(end, 40, 120, L.w - 80);
    } else {
      place(title, 80, 90, 900);
      place(end, 80, 250, 860);
    }
    chips.forEach((c) => place(c, L.narrow ? 40 : L.w - 72 - 600, L.narrow ? 640 : 150, L.narrow ? L.w - 80 : 600));
    badgeEls.forEach((b) => {
      b.style.transformOrigin = L.narrow ? '0 0' : '0 100%';
      b.style.left = L.narrow ? '40px' : '72px';
      b.style.top = L.narrow ? '40px' : '';
      b.style.bottom = L.narrow ? '' : '60px';
      b.style.maxWidth = `${L.w - 80}px`;
    });
    seek(lastT);
  }

  // ------------------------------------------------------------------ painting
  const ridden = (t: number): number => {
    if (t >= homeAt) return lerp(knotLen[12], knotLen[13], easeInOut(seg(t, homeAt, homeAt + 1.2)));
    let len = 0;
    for (const s of monthScenes) {
      if (t < s.start) break;
      len = lerp(knotLen[s.month - 1], knotLen[s.month], easeInOut(seg(t - s.start, 0.2, 1.4)));
    }
    return len;
  };

  const show = (el: HTMLElement | SVGElement, a: number): void => {
    el.style.opacity = a.toFixed(3);
    el.style.visibility = a <= 0.001 ? 'hidden' : 'visible';
  };

  /** A sheet that unfolds across, then down; folds back up, then in. */
  const unfold = (el: HTMLElement, local: number, dur: number, at: number, ox: number, oy: number): number => {
    const sx = easeOut(seg(local, at, at + 0.6)) * (1 - easeIn(seg(local, dur - 0.7, dur - 0.4)));
    const sy = easeOut(seg(local, at + 0.25, at + 1)) * (1 - easeIn(seg(local, dur - 0.95, dur - 0.6)));
    const a = seg(local, at - 0.05, at + 0.15) * (1 - seg(local, dur - 0.45, dur - 0.35));
    el.style.transformOrigin = `${f1(ox)}px ${f1(oy)}px`;
    el.style.transform = `scale(${Math.max(0.02, sx).toFixed(4)},${Math.max(0.02, sy).toFixed(4)})`;
    show(el, a);
    return a;
  };

  const stagger = (lines: HTMLElement[], local: number, from: number, step: number): void => {
    lines.forEach((li, i) => {
      const a = easeOut(seg(local, from + i * step, from + i * step + 0.4));
      li.style.opacity = a.toFixed(3);
      li.style.transform = `translateX(${f1((1 - a) * 26)}px)`;
    });
  };

  function seek(tIn: number): void {
    const t = Math.min(Math.max(tIn, 0), duration);
    lastT = t;
    const c = cameraAt(keys, t, fullZ);
    const z = c.z * (1 + 0.002 * (t % 30));
    const ax = lerp(L.centre.x, L.side.x, c.side);
    const ay = lerp(L.centre.y, L.side.y, c.side);
    cam.style.transform = `translate(${f1(ax - c.x * z)}px,${f1(ay - c.y * z)}px) scale(${z.toFixed(5)})`;
    const toScreen = (p: [number, number]): [number, number] => [ax + (p[0] - c.x) * z, ay + (p[1] - c.y) * z];

    // The road ridden so far, its rides and its stops; drawn heavier as the camera pulls out,
    // so the loop still reads when the whole sheet is in frame.
    const len = ridden(t);
    const weight = Math.min(Math.max(0.42 / z, 1), 2.6);
    plan.style.strokeWidth = f1(5 * weight);
    ridePaths.forEach((p, i) => {
      p.style.strokeDashoffset = `${ROUTE.total - len}`;
      p.style.strokeWidth = f1((i === 0 ? 26 : 13) * weight);
      p.style.opacity = len > 2 ? '1' : '0';
    });
    dots.forEach((d, i) => {
      const s = easeOutBack(clamp01((len - rideLen[i]) / 160), 1.8);
      d.setAttribute('r', f1(Math.max(0, s) * dotR[i] * Math.sqrt(weight)));
    });
    stops.forEach((g, j) => {
      const k = j + 1;
      const stamp = easeOutBack(clamp01((t - 1.1 - j * 0.15) / 0.4), 1.6);
      const reached = clamp01((len - knotLen[k] + 1) / 140);
      const sc = (0.8 + 0.3 * easeOutBack(reached, 2)) * stamp * weight;
      g.setAttribute('transform', `translate(${f1(STOPS[k][0])} ${f1(STOPS[k][1])}) scale(${Math.max(0.001, sc).toFixed(3)})`);
      (g.lastChild as SVGElement).style.opacity = reached > 0 ? '1' : '0';
      mlabels[j].style.opacity = (stamp * (0.55 + 0.45 * reached)).toFixed(3);
    });

    // Opening card.
    const titleOut = easeInOut(seg(t, depart.dur - 2.4, depart.dur - 1.7));
    // On screen from the first frame: at the top of the page, before any scroll.
    show(title, 1 - titleOut);
    title.style.transform = `translateX(${f1(-40 * titleOut)}px)`;
    stagger(titleRows, t, 0.5, 0.25);

    // Month sheets, unfolding from their stop.
    for (const p of panels) {
      // Every property is written on every frame, shown or not: a frame never depends on the one before.
      const local = t - p.scene.start;
      const m = toScreen(STOPS[p.scene.month]);
      unfold(p.el, local, p.scene.dur, 1.6, m[0] - L.panel.x, m[1] - L.panel.y);
      // Reveal all visible month rows briskly as the panel unfolds so no blank space sits above "et N autres sorties".
      stagger(p.lines, local, 1.8, 0.12);
    }

    // Records: the camera rides to the day, a chip names it.
    let pulseOn = false;
    recordScenes.forEach((s, i) => {
      const local = t - s.start;
      const focus = recordFocusAt(s) - s.start;
      const a = easeOut(seg(local, focus - 0.2, focus + 0.3)) * (1 - seg(local, s.dur - 0.35, s.dur));
      const chip = chips[i];
      show(chip, a);
      chip.style.transform = `translateY(${f1((1 - a) * 16)}px)`;
      const g = leaders[i];
      g.style.opacity = a.toFixed(3);
      {
        const p = toScreen(ridePt[s.ride]);
        const cx = L.narrow ? L.w / 2 : L.w - 72 - 600;
        const cy = L.narrow ? 640 : 150 + 60;
        const dr = easeOut(seg(local, focus, focus + 0.4));
        const line = g.firstChild as SVGLineElement;
        line.setAttribute('x1', f1(cx));
        line.setAttribute('y1', f1(cy));
        line.setAttribute('x2', f1(lerp(cx, p[0], dr)));
        line.setAttribute('y2', f1(lerp(cy, p[1], dr)));
        const dot = g.lastChild as SVGCircleElement;
        dot.setAttribute('cx', f1(p[0]));
        dot.setAttribute('cy', f1(p[1]));
        dot.style.opacity = dr.toFixed(3);
      }
      if (local >= focus && local < s.dur) {
        pulseOn = true;
        const k = ((local - focus) / 1.2) % 1;
        pulse.setAttribute('cx', f1(ridePt[s.ride][0]));
        pulse.setAttribute('cy', f1(ridePt[s.ride][1]));
        pulse.setAttribute('r', f1(40 + 140 * easeOut(k)));
        pulse.style.opacity = ((1 - k) * 0.9).toFixed(3);
      }
    });
    if (!pulseOn) {
      pulse.setAttribute('cx', '0');
      pulse.setAttribute('cy', '0');
      pulse.setAttribute('r', '40');
      pulse.style.opacity = '0';
    }

    // Night sheets: the Carré Vert and the courses.
    const nightFrom = carre?.start ?? routes?.start ?? arrivee.start;
    const nightA = 0.9 * easeInOut(seg(t, nightFrom, nightFrom + 1)) * (1 - easeInOut(seg(t, arrivee.start, arrivee.start + 1.2)));
    show(night, nightA);
    for (const p of nightPanels) {
      const local = t - p.scene.start;
      unfold(p.el, local, p.scene.dur, 0.9, 0, L.panel.h / 2);
      stagger(p.lines, local, 1.7, 0.3);
    }

    // Badges: the stop's number and name, docked small while a sheet is open.
    badges.forEach((b, i) => {
      const el = badgeEls[i];
      const a = easeOut(seg(t, b.from + 0.1, b.from + 0.6)) * (1 - seg(t, b.to - 0.4, b.to));
      show(el, a);
      el.style.transform = `translateY(${f1((1 - a) * 20)}px) scale(${lerp(1, L.narrow ? 0.5 : 0.55, c.side).toFixed(4)})`;
    });

    // Home: the end card.
    const local = t - arrivee.start;
    const e = easeOut(seg(local, 1.6, 2.2));
    show(end, e);
    end.style.transform = `translateY(${f1((1 - e) * 26)}px)`;
    endLogo.style.transform = `scale(${Math.max(0.001, easeOutBack(clamp01((local - 1.9) / 0.55), 1.6)).toFixed(3)})`;
    endLine.style.opacity = easeOut(seg(local, 2.4, 2.9)).toFixed(3);
    endSub.style.opacity = easeOut(seg(local, 3.1, 3.6)).toFixed(3);
  }

  layout(initialW);

  return {
    duration,
    seek,
    layout,
    destroy() {
      root.innerHTML = '';
    },
  };
}
