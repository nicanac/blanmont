/**
 * Club time: every departure is a Blanmont wall-clock time (Europe/Brussels), whatever the
 * browser's own zone. Pure functions on Intl, no I/O.
 */
import { isSummerTime } from '@/app/lib/weekendSchedule';

export const CLUB_TIME_ZONE = 'Europe/Brussels';

/** Brussels offset from UTC at `instant`, minutes (60 in winter, 120 in summer). */
export function brusselsOffsetMinutes(instant: Date): number {
  const name = new Intl.DateTimeFormat('en-GB', { timeZone: CLUB_TIME_ZONE, timeZoneName: 'shortOffset' })
    .formatToParts(instant)
    .find((part) => part.type === 'timeZoneName')?.value;
  const match = /GMT([+-])(\d{1,2})(?::(\d{2}))?/.exec(name ?? '');
  if (!match) return 60;
  const minutes = Number(match[2]) * 60 + Number(match[3] ?? 0);
  return match[1] === '-' ? -minutes : minutes;
}

/**
 * The instant of a Brussels date ("2026-12-19") and time ("09:00"), or null when either does not
 * parse. Two passes on the offset so a time on the day the clocks change lands on the right side.
 */
export function brusselsInstant(date: string, time: string): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  const [h, m] = [Number(t[1]), Number(t[2])];
  if (h > 23 || m > 59) return null;
  const wall = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), h, m);
  let at = wall - brusselsOffsetMinutes(new Date(wall)) * 60_000;
  at = wall - brusselsOffsetMinutes(new Date(at)) * 60_000;
  const out = new Date(at);
  return Number.isNaN(out.getTime()) ? null : out;
}

/** Brussels calendar date ("2026-12-19"), hour (0–23) and minute of an instant. */
export function brusselsParts(instant: Date): { date: string; hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: CLUB_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const get = (type: string): string => parts.find((p) => p.type === type)?.value ?? '00';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')), minute: Number(get('minute')) };
}

/** "9 h", "13 h 30": a Brussels hour the French way. */
export function clubHour(instant: Date | string): string {
  const { hour, minute } = brusselsParts(typeof instant === 'string' ? new Date(instant) : instant);
  return minute ? `${hour} h ${String(minute).padStart(2, '0')}` : `${hour} h`;
}

/** "samedi 19 décembre, 9 h": a departure the French way, in Brussels time. */
export function clubDeparture(instant: Date | string): string {
  const at = typeof instant === 'string' ? new Date(instant) : instant;
  const day = new Intl.DateTimeFormat('fr-BE', { timeZone: CLUB_TIME_ZONE, weekday: 'long', day: 'numeric', month: 'long' }).format(at);
  return `${day}, ${clubHour(at)}`;
}

/** A club departure the planner offers in one click. */
export interface DeparturePreset {
  id: 'samedi' | 'dimanche';
  label: string;
  date: string;
  time: string;
}

/**
 * The next weekend departures of the club (weekendSchedule.ts): Saturday 8 h 30 in summer time,
 * 13 h in winter time, Sunday 9 h all year.
 */
export function departurePresets(now: Date = new Date()): DeparturePreset[] {
  const saturday = nextClubDay(6, now);
  const sunday = nextClubDay(0, now);
  const summer = isSummerTime(new Date(`${saturday}T12:00:00Z`));
  const satTime = summer ? '08:30' : '13:00';
  return [
    { id: 'samedi', label: `Samedi ${summer ? '8 h 30' : '13 h'}`, date: saturday, time: satTime },
    { id: 'dimanche', label: 'Dimanche 9 h', date: sunday, time: '09:00' },
  ];
}

/** Departure hours of the club, for the hour chips. */
export const CLUB_HOURS = ['08:00', '08:30', '09:00', '13:00'] as const;

/** The next given weekday (0 = Sunday … 6 = Saturday) in Brussels, today excluded once `afterHour` has passed. */
export function nextClubDay(weekday: number, now: Date = new Date(), afterHour = 14): string {
  const today = brusselsParts(now);
  const [y, m, d] = today.date.split('-').map(Number);
  const base = new Date(Date.UTC(y, m - 1, d));
  let ahead = (weekday - base.getUTCDay() + 7) % 7;
  if (ahead === 0 && today.hour >= afterHour) ahead = 7;
  base.setUTCDate(base.getUTCDate() + ahead);
  return base.toISOString().slice(0, 10);
}
