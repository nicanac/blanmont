/** « 1 janv., 10:32 », in the club's time zone. */
export function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('fr-BE', {
      timeZone: 'Europe/Brussels',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}
