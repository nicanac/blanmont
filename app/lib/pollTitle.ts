import { formatFrenchDate } from '../utils/date';

/**
 * Title of the weekend poll for a given Saturday, written the way the club says it:
 * « Sortie du samedi 28 novembre · Blanmont » (no ISO date, no English « Weekend », the site's
 * « · » separator rather than a dash).
 */
export function weekendPollTitle(saturdayIso: string, location?: string): string {
  const day = formatFrenchDate(saturdayIso, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: undefined,
  }).toLowerCase();
  const place = location?.trim();
  return place ? `Sortie du ${day} · ${place}` : `Sortie du ${day}`;
}

/**
 * Member-facing wording of a stored poll title: machine ISO dates become a French date,
 * « Weekend » becomes « week-end », a spaced hyphen or dash becomes « · ».
 * « Sortie du Weekend - 2026-11-28 (Blanmont) » → « Sortie du week-end · 28 novembre (Blanmont) ».
 */
export function humanizePollTitle(title: string): string {
  return title
    .replace(/(\d{4})-(\d{2})-(\d{2})/g, (_, y: string, m: string, d: string) => {
      const date = new Date(Number(y), Number(m) - 1, Number(d));
      return date.toLocaleDateString('fr-BE', { day: 'numeric', month: 'long' });
    })
    .replace(/weekend/gi, 'week-end')
    .replace(/\s+[-–—]\s+/g, ' · ');
}
