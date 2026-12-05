import { parseDateInfo } from '../lib/carreVert';

/**
 * Checks if a calendar ride has completed
 */
export function isEventDone(isoDate: string, departure: string): boolean {
  if (!isoDate) return false;
  const dateInfo = parseDateInfo(isoDate);
  if (!dateInfo) return false;

  const now = new Date();
  const eventDate = new Date(Date.UTC(dateInfo.year, dateInfo.month - 1, dateInfo.day));
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));

  if (eventDate < today) return true;
  if (eventDate > today) return false;

  // Same day: check if past departure + 3 hours
  try {
    const match = departure.match(/(\d{1,2})[h:](\d{0,2})/i);
    if (match) {
      const depHour = parseInt(match[1], 10);
      const depMin = match[2] ? parseInt(match[2], 10) : 0;
      const endTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), depHour + 3, depMin);
      return now >= endTime;
    }
  } catch {
    return now.getHours() >= 13;
  }
  return false;
}
