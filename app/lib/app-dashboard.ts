/**
 * Phone-app dashboard (docs/pwa.md « Mon tableau »): the blocks a member can show on the page the
 * installed app opens on (/mon-tableau), and their order. Pure module, shared by the page, the
 * settings on /profile and the save action. Stored per member in `members/{id}/appDashboard`.
 */

export interface AppWidget {
  id: string;
  /** Name in the settings list. */
  label: string;
  /** One line under the name in the settings list. */
  hint: string;
  /** Shown to signed-in members only (the server never loads it for guests). */
  membersOnly?: boolean;
}

export const APP_WIDGETS = [
  { id: 'depart', label: 'Prochain départ', hint: 'Date, heure, météo et vent du prochain départ.' },
  { id: 'sondage', label: 'Sondage du week-end', hint: 'Votre vote et les inscrits par groupe.' },
  { id: 'calendrier', label: 'Calendrier', hint: 'Les prochaines sorties de la saison.' },
  { id: 'traces', label: 'Traces du week-end', hint: 'Les parcours GPX des sorties du week-end.', membersOnly: true },
  { id: 'carre-vert', label: 'Carré Vert', hint: 'Les plus assidus de la saison.' },
  { id: 'pass', label: 'Mon pass', hint: 'Votre carte de membre et son QR code de pointage.', membersOnly: true },
  { id: 'actualites', label: 'Actualités', hint: 'Les derniers articles du club.' },
  { id: 'photos', label: 'Photos', hint: 'Les derniers albums photo.' },
] as const satisfies readonly AppWidget[];

export type AppWidgetId = (typeof APP_WIDGETS)[number]['id'];

export const APP_WIDGET_IDS: readonly AppWidgetId[] = APP_WIDGETS.map((w) => w.id);

/** What a member sees before choosing: the ride, the vote, the dates, the traces, the attendance, the pass. */
export const DEFAULT_APP_DASHBOARD: readonly AppWidgetId[] = [
  'depart',
  'sondage',
  'calendrier',
  'traces',
  'carre-vert',
  'pass',
];

export function appWidget(id: AppWidgetId): (typeof APP_WIDGETS)[number] {
  return APP_WIDGETS.find((w) => w.id === id)!;
}

export function isAppWidgetId(value: unknown): value is AppWidgetId {
  return typeof value === 'string' && (APP_WIDGET_IDS as readonly string[]).includes(value);
}

/**
 * The stored choice as a clean ordered list: unknown ids (a widget removed since) and duplicates
 * dropped; nothing stored, or nothing usable left, gives the default.
 */
export function normaliseAppDashboard(value: unknown): AppWidgetId[] {
  // RTDB returns arrays as arrays, or as {0: …, 1: …} objects once an index is missing.
  const list = Array.isArray(value) ? value : value && typeof value === 'object' ? Object.values(value) : [];
  const ids = [...new Set(list.filter(isAppWidgetId))];
  return ids.length > 0 ? ids : [...DEFAULT_APP_DASHBOARD];
}

/** The blocks a guest sees: the member's list without the members-only blocks. */
export function guestAppDashboard(widgets: readonly AppWidgetId[] = DEFAULT_APP_DASHBOARD): AppWidgetId[] {
  return widgets.filter((id) => !isMembersOnly(id));
}

/** Traces and the pass: shown to signed-in members only. */
export function isMembersOnly(id: AppWidgetId): boolean {
  const widget: AppWidget = appWidget(id);
  return widget.membersOnly === true;
}

/**
 * Settings rows: the chosen blocks first, in the member's order, then the others in catalogue
 * order, each with its on/off state.
 */
export function appDashboardRows(chosen: readonly AppWidgetId[]): Array<{ id: AppWidgetId; enabled: boolean }> {
  const rest = APP_WIDGET_IDS.filter((id) => !chosen.includes(id));
  return [...chosen.map((id) => ({ id, enabled: true })), ...rest.map((id) => ({ id, enabled: false }))];
}
