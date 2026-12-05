import { parseIsoDate } from '@/app/utils/date';

const LONG_DATE = new Intl.DateTimeFormat('fr-BE', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/** Year of the club season (the club's season is the calendar year, read in Brussels time). */
export function clubSeasonYear(now: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat('en', { timeZone: 'Europe/Brussels', year: 'numeric' }).format(now));
}

/** « Valide jusqu'au 31 décembre 2026 »: the pass runs to the end of the season. */
export function passValidityLabel(season: number): string {
  return `Valide jusqu’au 31 décembre ${season}`;
}

/**
 * A stored date in the pass's one long format (« 16 janvier 2026 »). Reads the ISO form the
 * back-office stores and the day/month/year form typed by hand; anything else is printed as typed.
 */
export function formatPassDate(raw?: string | null): string {
  const text = raw?.trim();
  if (!text) return '';
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  const iso = dmy ? `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}` : text;
  const parsed = parseIsoDate(iso);
  if (!parsed || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return text;
  return LONG_DATE.format(parsed.date);
}

// ── Cotisation state and season attendance (dashboard « Mon pass » block) ─────────────

export type CotisationStatus = 'paid' | 'pending' | 'exempt' | 'honorary';

/** What the member's cotisation means for the current season. */
export type CotisationState = 'a-jour' | 'en-attente' | 'expiree' | 'honneur' | 'non-affilie';

export const COTISATION_STATE_LABEL: Record<CotisationState, string> = {
  'a-jour': 'Cotisation à jour',
  'en-attente': 'Cotisation en attente',
  expiree: 'Cotisation expirée',
  honneur: 'Membre d’honneur',
  'non-affilie': 'Non affilié',
};

/** Year of a stored date (ISO « 2026-01-16… » or typed « 16/01/2026 »), null when none. */
function yearOf(raw?: string | null): number | null {
  const match = raw ? /\b(\d{4})\b/.exec(raw) : null;
  return match ? Number(match[1]) : null;
}

/**
 * The cotisation for `season`: paid in an earlier season (the stored key keeps its 2026 name)
 * is « expirée », a payment with no date counts for the season, nothing recorded is « en attente ».
 */
export function cotisationState(
  status: CotisationStatus | undefined,
  paidAt: string | undefined,
  season: number
): CotisationState {
  if (status === 'honorary') return 'honneur';
  if (status === 'exempt') return 'non-affilie';
  if (status === 'paid') {
    const year = yearOf(paidAt);
    return year !== null && year < season ? 'expiree' : 'a-jour';
  }
  return 'en-attente';
}

/** One line under the chip: the validity of a paid cotisation, or what is missing. */
export function cotisationValidity(state: CotisationState, paidAt: string | undefined, season: number): string {
  switch (state) {
    case 'a-jour':
      return paidAt ? `${passValidityLabel(season)} · payée le ${formatPassDate(paidAt)}` : passValidityLabel(season);
    case 'honneur':
      return passValidityLabel(season);
    case 'expiree':
      return `Dernière cotisation : ${yearOf(paidAt)}. À renouveler pour ${season}.`;
    case 'en-attente':
      return `Cotisation ${season} pas encore enregistrée par le trésorier.`;
    case 'non-affilie':
      return 'Pas de licence prise par le club.';
  }
}

/** Rides a member was ticked present for, this season and last season up to the same day. */
export interface SeasonAttendance {
  season: number;
  current: number;
  previous: number;
}

/**
 * Counts the attendance records (`attendance/{eventId}`, denormalized `isoDate`) that list
 * `memberId`: from 1 January to `todayIso` this season, and over the same span last season,
 * so a season in progress is not measured against a whole year.
 */
export function seasonAttendance(
  records: ReadonlyArray<{ isoDate?: string; members?: Record<string, unknown> }>,
  memberId: string,
  todayIso: string
): SeasonAttendance {
  const season = Number(todayIso.slice(0, 4));
  const dayOfYear = todayIso.slice(5, 10);
  let current = 0;
  let previous = 0;
  for (const record of records) {
    const iso = record.isoDate;
    if (!iso || !record.members || !(memberId in record.members)) continue;
    if (iso.slice(5, 10) > dayOfYear) continue;
    const year = Number(iso.slice(0, 4));
    if (year === season) current += 1;
    else if (year === season - 1) previous += 1;
  }
  return { season, current, previous };
}
