/**
 * The QG "À traiter" ledger: one row per kind of pending work, with its count, the age of
 * the oldest item and the page that clears it, the oldest first. Pure: the dashboard data
 * builds it on the server with the request time, so the page never reads the clock.
 */

export type TodoKey = 'trials' | 'affiliations' | 'contacts' | 'orders' | 'bank' | 'reports' | 'gpx';

export interface TodoRow {
  key: TodoKey;
  count: number;
  /** "candidature de sortie d'essai en attente de parrainage" (singular or plural). */
  label: string;
  href: string;
  action: string;
  /** Whole days since the oldest item; for the missing GPX, days left before the ride. */
  ageDays: number | null;
  /** "12 j", "hier", "aujourd'hui"; "sortie dans 2 j" for the missing GPX. */
  ageLabel: string | null;
  /** Waiting a week or more, or a ride two days away without its trace. */
  late: boolean;
}

const DAY_MS = 86_400_000;

/** Whole days from `iso` (a timestamp or a YYYY-MM-DD date) to `now`; null when unreadable. */
export function ageInDays(iso: string | null | undefined, now: Date): number | null {
  if (!iso) return null;
  const t = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((now.getTime() - t) / DAY_MS));
}

/** "aujourd’hui", "hier", "5 j", "3 sem." */
export function formatAge(days: number): string {
  if (days <= 0) return 'aujourd’hui';
  if (days === 1) return 'hier';
  if (days < 14) return `${days} j`;
  return `${Math.floor(days / 7)} sem.`;
}

/** The earliest of the readable dates, or null. */
export function oldestDate(dates: ReadonlyArray<string | null | undefined>): string | null {
  let best: { iso: string; t: number } | null = null;
  for (const iso of dates) {
    if (!iso) continue;
    const t = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T00:00:00Z` : iso);
    if (Number.isNaN(t)) continue;
    if (!best || t < best.t) best = { iso, t };
  }
  return best?.iso ?? null;
}

/** A week waiting is late. */
export const LATE_AFTER_DAYS = 7;

interface PendingKind {
  /** Creation dates of the pending items (their count is the list length). */
  dates: ReadonlyArray<string | null | undefined>;
}

export interface TodoLedgerInput {
  trials: PendingKind;
  /** Affiliation bulletins an admin must act on: new (total to confirm) or paid (members to create). */
  affiliations?: PendingKind;
  contacts: PendingKind;
  orders: PendingKind;
  bank: PendingKind;
  reports: PendingKind;
  /** The next ride when it has no GPX yet. */
  rideWithoutGpx: { isoDate: string; location?: string } | null;
  /** Today in Brussels (YYYY-MM-DD), for the days left before the ride; UTC date of `now` otherwise. */
  todayIso?: string;
}

const KINDS: Array<{ key: Exclude<TodoKey, 'gpx'>; one: string; many: string; href: string; action: string }> = [
  {
    key: 'trials',
    one: 'candidature de sortie d’essai en attente de parrainage',
    many: 'candidatures de sortie d’essai en attente de parrainage',
    href: '/admin/prospects',
    action: 'Gérer les candidatures',
  },
  {
    key: 'affiliations',
    one: 'bulletin d’affiliation à traiter',
    many: 'bulletins d’affiliation à traiter',
    href: '/admin/affiliations',
    action: 'Traiter les affiliations',
  },
  {
    key: 'contacts',
    one: 'nouveau message de contact à traiter',
    many: 'nouveaux messages de contact à traiter',
    href: '/admin/contacts',
    action: 'Ouvrir les messages',
  },
  {
    key: 'orders',
    one: 'commande d’équipement en attente de paiement',
    many: 'commandes d’équipement en attente de paiement',
    href: '/admin/commandes',
    action: 'Voir les commandes',
  },
  {
    key: 'bank',
    one: 'virement CODA non rapproché',
    many: 'virements CODA non rapprochés',
    href: '/admin/commandes/banque',
    action: 'Rapprocher en banque',
  },
  {
    key: 'reports',
    one: 'retour visuel ouvert à traiter',
    many: 'retours visuels ouverts à traiter',
    href: '/admin/retours',
    action: 'Ouvrir les retours',
  },
];

/** A ride this many days away (or closer) without its trace is late. */
export const GPX_LATE_WITHIN_DAYS = 2;

export function buildTodoLedger(input: TodoLedgerInput, now: Date): TodoRow[] {
  const rows: TodoRow[] = [];
  for (const kind of KINDS) {
    const dates = input[kind.key]?.dates ?? [];
    if (dates.length === 0) continue;
    const ageDays = ageInDays(oldestDate(dates), now);
    rows.push({
      key: kind.key,
      count: dates.length,
      label: dates.length > 1 ? kind.many : kind.one,
      href: kind.href,
      action: kind.action,
      ageDays,
      ageLabel: ageDays === null ? null : formatAge(ageDays),
      late: ageDays !== null && ageDays >= LATE_AFTER_DAYS,
    });
  }

  // Oldest first; rows without a readable date go last.
  rows.sort((a, b) => (b.ageDays ?? -1) - (a.ageDays ?? -1));

  if (input.rideWithoutGpx) {
    const ride = input.rideWithoutGpx;
    const ridesAt = Date.parse(`${ride.isoDate}T00:00:00Z`);
    const today = Date.parse(`${input.todayIso ?? now.toISOString().slice(0, 10)}T00:00:00Z`);
    const daysLeft = Number.isNaN(ridesAt) ? null : Math.max(0, Math.round((ridesAt - today) / DAY_MS));
    const row: TodoRow = {
      key: 'gpx',
      count: 1,
      label: `sortie sans trace GPX (${ride.location || 'Blanmont'})`,
      href: '/admin/traces',
      action: 'Lier une trace',
      ageDays: daysLeft,
      ageLabel: daysLeft === null ? null : daysLeft === 0 ? 'sortie aujourd’hui' : `sortie dans ${daysLeft} j`,
      late: daysLeft !== null && daysLeft <= GPX_LATE_WITHIN_DAYS,
    };
    // A ride about to leave without its trace comes first.
    if (row.late) rows.unshift(row);
    else rows.push(row);
  }
  return rows;
}
