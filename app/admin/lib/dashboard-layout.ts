import { z } from 'zod';

/**
 * The admin's own layout of the Quartier Général (/admin): which quick-action buttons the header
 * shows and in which order, where each section sits (top band, main column, side column), and which
 * sections are hidden. Pure data, shared by the server (load, validate, store) and the client
 * (drag and drop, buttons picker). Stored per member at `admin-dashboard-layouts/{memberId}`.
 */

export const DASHBOARD_ZONES = ['top', 'main', 'side'] as const;
export type DashboardZone = (typeof DASHBOARD_ZONES)[number];

export const DASHBOARD_ZONE_LABELS: Record<DashboardZone, string> = {
  top: 'Bandeau du haut',
  main: 'Colonne principale',
  side: 'Colonne latérale',
};

export const DASHBOARD_SECTION_IDS = [
  'onboarding',
  'priority',
  'blocked-access',
  'mail-health',
  'peloton',
  'upcoming-rides',
  'recent-posts',
  'recent-logs',
  'season',
  'equipment',
  'backoffice-index',
  'geodetic',
] as const;
export type DashboardSectionId = (typeof DASHBOARD_SECTION_IDS)[number];

export interface DashboardSectionMeta {
  title: string;
  /** One line under the title in the customizer: what the block shows. */
  hint: string;
  zone: DashboardZone;
}

/** Titles and default places of the sections, in their default order. */
export const DASHBOARD_SECTIONS: Record<DashboardSectionId, DashboardSectionMeta> = {
  onboarding: { title: 'Démarrage du club', hint: 'Liste de mise en route', zone: 'top' },
  priority: { title: "Points d'attention", hint: 'Ce qui attend une action', zone: 'top' },
  'blocked-access': { title: 'Bloqués à la connexion', hint: 'Membres qui n’arrivent pas à se connecter', zone: 'top' },
  'mail-health': { title: 'E-mails du site', hint: 'E-mails non partis, service de secours, limite du jour', zone: 'top' },
  peloton: { title: 'Peloton du week-end', hint: 'Sondage, inscrits et groupes', zone: 'main' },
  'upcoming-rides': { title: 'Prochaines sorties', hint: 'Feuille de route et traces GPX', zone: 'main' },
  'recent-posts': { title: 'Articles & médias', hint: 'Derniers articles et galeries', zone: 'main' },
  'recent-logs': { title: "Journal d'activité", hint: 'Dernières entrées du journal', zone: 'main' },
  season: { title: 'Saison & Carré Vert', hint: 'Sorties comptabilisées', zone: 'side' },
  equipment: { title: 'Équipements & Banque', hint: 'Commandes et virements CODA', zone: 'side' },
  'backoffice-index': { title: 'Index du back-office', hint: 'Liens vers chaque rubrique', zone: 'side' },
  geodetic: { title: 'Repère géodésique', hint: 'Point de rassemblement', zone: 'side' },
};

/** Every button the header can show (labels and icons live in dashboard-actions-catalog.ts). */
export const QUICK_ACTION_IDS = [
  'next-poll',
  'next-ride',
  'next-ride-trace',
  'add-trace',
  'new-post',
  'new-event',
  'new-poll',
  'new-member',
  'import-calendar',
  'prefill-calendar',
  'pointage-express',
  'carre-vert',
  'notifications',
  'members',
  'prospects',
  'contacts',
  'groupes',
  'portraits',
  'events',
  'traces',
  'sondages',
  'blog',
  'galerie',
  'hero',
  'equipements',
  'commandes',
  'campagnes',
  'banque',
  'paiements',
  'statistics',
  'retours',
  'logs',
  'settings',
  'acces',
  'public-site',
] as const;
export type QuickActionId = (typeof QUICK_ACTION_IDS)[number];

/** The header buttons before the admin changes anything (the historical set). */
export const DEFAULT_QUICK_ACTIONS: QuickActionId[] = ['next-poll', 'next-ride', 'next-ride-trace', 'add-trace', 'new-post'];

/** More than this many buttons stops being a toolbar. */
export const MAX_QUICK_ACTIONS = 12;

export interface DashboardLayout {
  version: 1;
  quickActions: QuickActionId[];
  zones: Record<DashboardZone, DashboardSectionId[]>;
  hidden: DashboardSectionId[];
}

export function defaultDashboardLayout(): DashboardLayout {
  const zones: Record<DashboardZone, DashboardSectionId[]> = { top: [], main: [], side: [] };
  for (const id of DASHBOARD_SECTION_IDS) zones[DASHBOARD_SECTIONS[id].zone].push(id);
  return { version: 1, quickActions: [...DEFAULT_QUICK_ACTIONS], zones, hidden: [] };
}

const sectionIdSet = new Set<string>(DASHBOARD_SECTION_IDS);
const actionIdSet = new Set<string>(QUICK_ACTION_IDS);

const isSectionId = (value: unknown): value is DashboardSectionId => typeof value === 'string' && sectionIdSet.has(value);
const isActionId = (value: unknown): value is QuickActionId => typeof value === 'string' && actionIdSet.has(value);

/** Buttons that no longer exist, and the one that took their place (a saved layout keeps working). */
const RETIRED_ACTIONS: Record<string, QuickActionId> = { 'import-trace': 'add-trace' };

/** The shape a client may send: ids are checked by normalizeDashboardLayout, not here. */
export const DashboardLayoutSchema = z.object({
  version: z.literal(1),
  quickActions: z.array(z.string().max(40)).max(QUICK_ACTION_IDS.length),
  zones: z.object({
    top: z.array(z.string().max(40)).max(DASHBOARD_SECTION_IDS.length),
    main: z.array(z.string().max(40)).max(DASHBOARD_SECTION_IDS.length),
    side: z.array(z.string().max(40)).max(DASHBOARD_SECTION_IDS.length),
  }),
  hidden: z.array(z.string().max(40)).max(DASHBOARD_SECTION_IDS.length),
});

const asArray = (value: unknown): unknown[] => {
  if (Array.isArray(value)) return value;
  // RTDB stores arrays as objects keyed "0", "1"… when one entry is missing.
  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .filter(([key]) => /^\d+$/.test(key))
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([, v]) => v);
  }
  return [];
};

/**
 * Any stored or sent value → a complete, valid layout. Unknown ids and duplicates are dropped; a
 * section the stored layout does not know (added to the app later) goes back to its default zone,
 * at the end; null or garbage gives the default layout. An empty button list stays empty (the
 * admin removed them all), only a missing one falls back to the defaults.
 */
export function normalizeDashboardLayout(raw: unknown): DashboardLayout {
  const fallback = defaultDashboardLayout();
  if (!raw || typeof raw !== 'object') return fallback;
  const input = raw as Record<string, unknown>;

  const quickActions: QuickActionId[] = [];
  if ('quickActions' in input) {
    for (const stored of asArray(input.quickActions)) {
      const id = typeof stored === 'string' ? (RETIRED_ACTIONS[stored] ?? stored) : stored;
      if (isActionId(id) && !quickActions.includes(id) && quickActions.length < MAX_QUICK_ACTIONS) quickActions.push(id);
    }
  } else {
    quickActions.push(...fallback.quickActions);
  }

  const zones: Record<DashboardZone, DashboardSectionId[]> = { top: [], main: [], side: [] };
  const placed = new Set<DashboardSectionId>();
  const rawZones = input.zones && typeof input.zones === 'object' ? (input.zones as Record<string, unknown>) : {};
  for (const zone of DASHBOARD_ZONES) {
    for (const id of asArray(rawZones[zone])) {
      if (isSectionId(id) && !placed.has(id)) {
        zones[zone].push(id);
        placed.add(id);
      }
    }
  }
  for (const id of DASHBOARD_SECTION_IDS) {
    if (!placed.has(id)) zones[DASHBOARD_SECTIONS[id].zone].push(id);
  }

  const hidden: DashboardSectionId[] = [];
  for (const id of asArray(input.hidden)) if (isSectionId(id) && !hidden.includes(id)) hidden.push(id);

  return { version: 1, quickActions, zones, hidden };
}

export function zoneOfSection(layout: DashboardLayout, id: DashboardSectionId): DashboardZone {
  return DASHBOARD_ZONES.find((zone) => layout.zones[zone].includes(id)) ?? DASHBOARD_SECTIONS[id].zone;
}

/** Moves a section to `index` of `zone` (index past the end = last). Same zone: index counts without the section. */
export function moveSection(layout: DashboardLayout, id: DashboardSectionId, zone: DashboardZone, index: number): DashboardLayout {
  const zones = { ...layout.zones };
  for (const z of DASHBOARD_ZONES) zones[z] = layout.zones[z].filter((s) => s !== id);
  const target = [...zones[zone]];
  target.splice(Math.max(0, Math.min(index, target.length)), 0, id);
  zones[zone] = target;
  return { ...layout, zones };
}

/** One step up (-1) or down (+1) inside its zone; at an edge it goes to the end/start of the neighbour zone. */
export function stepSection(layout: DashboardLayout, id: DashboardSectionId, direction: -1 | 1): DashboardLayout {
  const zone = zoneOfSection(layout, id);
  const list = layout.zones[zone];
  const index = list.indexOf(id);
  const next = index + direction;
  if (next >= 0 && next < list.length) return moveSection(layout, id, zone, next);
  const zoneIndex = DASHBOARD_ZONES.indexOf(zone) + direction;
  if (zoneIndex < 0 || zoneIndex >= DASHBOARD_ZONES.length) return layout;
  const neighbour = DASHBOARD_ZONES[zoneIndex];
  return moveSection(layout, id, neighbour, direction === 1 ? 0 : layout.zones[neighbour].length);
}

/** True when stepSection(…, direction) would change something. */
export function canStepSection(layout: DashboardLayout, id: DashboardSectionId, direction: -1 | 1): boolean {
  return stepSection(layout, id, direction) !== layout;
}

export function setSectionHidden(layout: DashboardLayout, id: DashboardSectionId, hidden: boolean): DashboardLayout {
  const rest = layout.hidden.filter((s) => s !== id);
  return { ...layout, hidden: hidden ? [...rest, id] : rest };
}

export function addQuickAction(layout: DashboardLayout, id: QuickActionId): DashboardLayout {
  if (layout.quickActions.includes(id) || layout.quickActions.length >= MAX_QUICK_ACTIONS) return layout;
  return { ...layout, quickActions: [...layout.quickActions, id] };
}

export function removeQuickAction(layout: DashboardLayout, id: QuickActionId): DashboardLayout {
  return { ...layout, quickActions: layout.quickActions.filter((a) => a !== id) };
}

/** Moves a button to `index` (counted without it). */
export function moveQuickAction(layout: DashboardLayout, id: QuickActionId, index: number): DashboardLayout {
  const rest = layout.quickActions.filter((a) => a !== id);
  if (rest.length === layout.quickActions.length) return layout;
  rest.splice(Math.max(0, Math.min(index, rest.length)), 0, id);
  return { ...layout, quickActions: rest };
}

export function layoutsEqual(a: DashboardLayout, b: DashboardLayout): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
