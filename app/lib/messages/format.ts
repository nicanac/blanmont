/**
 * Dates of the messaging pages, always in Brussels time so the server render and the browser
 * agree (no hydration mismatch whatever the visitor's own time zone). Client-safe.
 */
const TZ = 'Europe/Brussels';

const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const time = new Intl.DateTimeFormat('fr-BE', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const dayMonth = new Intl.DateTimeFormat('fr-BE', { timeZone: TZ, day: 'numeric', month: 'short' });
const fullDate = new Intl.DateTimeFormat('fr-BE', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' });
const longDay = new Intl.DateTimeFormat('fr-BE', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

const yearOf = (d: Date): string => dayKey.format(d).slice(0, 4);

/** Inbox and message stamp: « 14:05 » today, « 3 déc. » this year, « 3 déc. 2025 » before. */
export function formatMessageStamp(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  if (dayKey.format(date) === dayKey.format(now)) return time.format(date);
  if (yearOf(date) === yearOf(now)) return dayMonth.format(date);
  return fullDate.format(date);
}

/** Hour of a message inside a thread: « 14:05 ». */
export function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : time.format(date);
}

/** Brussels calendar day of a message, « 2026-12-07 », to group a thread by day. */
export function messageDay(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : dayKey.format(date);
}

/** Day separator of a thread: « aujourd’hui », « hier » or « lundi 7 décembre 2026 ». */
export function formatDayHeading(day: string, now: Date = new Date()): string {
  const today = dayKey.format(now);
  const yesterday = dayKey.format(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  if (day === today) return 'Aujourd’hui';
  if (day === yesterday) return 'Hier';
  const label = longDay.format(new Date(`${day}T12:00:00Z`));
  return label.charAt(0).toUpperCase() + label.slice(1);
}
