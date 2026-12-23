/** Last Sunday of a month (0-based) as a day of month. */
function lastSunday(year: number, month: number): number {
  const lastDay = new Date(Date.UTC(year, month + 1, 0));
  return lastDay.getUTCDate() - lastDay.getUTCDay();
}

/** Belgian summer time (Europe/Brussels DST): last Sunday of March to last Sunday of October, 01:00 UTC. */
export function isSummerTime(now: Date): boolean {
  const y = now.getUTCFullYear();
  return (
    now.getTime() >= Date.UTC(y, 2, lastSunday(y, 2), 1) &&
    now.getTime() < Date.UTC(y, 9, lastSunday(y, 9), 1)
  );
}

export interface WeekendSchedule {
  saturday: { value: string; detail: string };
  sunday: { value: string; detail: string };
}

/**
 * Standing weekend departures. Summer: Saturday morning (calendar time when given, else 8h30)
 * with a 13h00 alternative. Winter: Saturday 13h00 only. Sunday 9h00 all year.
 */
export function weekendSchedule(now: Date, saturdayEventDeparture?: string): WeekendSchedule {
  const sunday = { value: '9h00', detail: '· Route, gravel & VTT' };
  if (!isSummerTime(now)) return { saturday: { value: '13h00', detail: '· Route & gravel' }, sunday };
  return {
    saturday: { value: saturdayEventDeparture?.trim() || '8h30', detail: '· Route & gravel, ou 13h00' },
    sunday,
  };
}

/** Standing departure of the ride of this day (YYYY-MM-DD), when the calendar gives no time. */
export function standingDeparture(isoDate: string): string {
  const noon = new Date(`${isoDate}T12:00:00Z`);
  const { saturday, sunday } = weekendSchedule(noon);
  return noon.getUTCDay() === 0 ? sunday.value : saturday.value;
}

/** Riders meet this long before the departure. */
export const MEETING_LEAD_MINUTES = 15;

/** Parses « 8h30 », « 08h30 », « 8 h 30 », « 9h » or « 08:30 » (also with a non-breaking space) into minutes since midnight. */
function parseClock(time: string): number | null {
  const match = /^\s*(\d{1,2})\s*(?:h\s*(\d{2})?|:\s*(\d{2}))\s*$/i.exec(time.replace(/[  ]/g, ' '));
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2] ?? match[3] ?? 0);
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
}

function formatClock(totalMinutes: number): string {
  const minutes = ((totalMinutes % 1440) + 1440) % 1440;
  return `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, '0')}`;
}

/** A departure in the club's house style (« 08h30 » → « 8h30 »); text that is not a clock time is returned as typed. */
export function clockLabel(time: string): string {
  const minutes = parseClock(time);
  return minutes === null ? time.trim() : formatClock(minutes);
}

/** « Heure de départ » an officer types: one or several clock times, words around them allowed (« 8h30 ou 13h »). */
export function isDepartureText(text: string): boolean {
  const times = text.match(/\d+\s*(?:h(?:\s*\d+)?|:\s*\d+)/gi) ?? [];
  return times.length > 0 && times.every((time) => parseClock(time) !== null);
}

/** Meeting time = departure − 15 min (« 13h00 » → « 12h45 »), or null when the departure is not a clock time. */
export function meetingTime(departure: string): string | null {
  const minutes = parseClock(departure);
  return minutes === null ? null : formatClock(minutes - MEETING_LEAD_MINUTES);
}

/** The Saturday and Sunday times printed in the public copy, derived from the seasonal schedule. */
export interface WeekendTimes {
  saturdayDeparture: string;
  /** Saturday meeting time, or null when the departure is not a clock time. */
  saturdayMeeting: string | null;
  sundayDeparture: string;
}

/** « Rendez-vous à 12h45 », or « Rendez-vous avant le départ » when the departure is not a clock time. */
export function meetingHeadline({ saturdayMeeting }: WeekendTimes): string {
  return saturdayMeeting ? `Rendez-vous à ${saturdayMeeting}` : 'Rendez-vous avant le départ';
}

export function weekendTimes(schedule: WeekendSchedule): WeekendTimes {
  return {
    saturdayDeparture: clockLabel(schedule.saturday.value),
    saturdayMeeting: meetingTime(schedule.saturday.value),
    sundayDeparture: clockLabel(schedule.sunday.value),
  };
}
