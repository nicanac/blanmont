import { formatFrenchDate } from '../utils/date';

/**
 * Title of the weekend poll for a given Saturday, written the way the club says it:
 * « Sortie du samedi 28 novembre – Blanmont » (no ISO date, no English « Weekend »).
 */
export function weekendPollTitle(saturdayIso: string, location?: string): string {
  const day = formatFrenchDate(saturdayIso, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: undefined,
  }).toLowerCase();
  const place = location?.trim();
  return place ? `Sortie du ${day} – ${place}` : `Sortie du ${day}`;
}
