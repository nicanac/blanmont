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
