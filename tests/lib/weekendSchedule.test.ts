import { describe, it, expect, vi } from 'vitest';
import {
  clockLabel,
  isDepartureText,
  isSummerTime,
  meetingHeadline,
  meetingTime,
  standingDeparture,
  weekendSchedule,
  weekendTimes,
} from '@/app/lib/weekendSchedule';

describe('isSummerTime (Europe/Brussels DST)', () => {
  it('switches on the last Sunday of March at 01:00 UTC', () => {
    expect(isSummerTime(new Date('2026-03-29T00:59:59Z'))).toBe(false);
    expect(isSummerTime(new Date('2026-03-29T01:00:00Z'))).toBe(true);
  });
  it('switches back on the last Sunday of October at 01:00 UTC', () => {
    expect(isSummerTime(new Date('2026-10-25T00:59:59Z'))).toBe(true);
    expect(isSummerTime(new Date('2026-10-25T01:00:00Z'))).toBe(false);
  });
  it('is winter in January and December', () => {
    expect(isSummerTime(new Date('2026-01-15T12:00:00Z'))).toBe(false);
    expect(isSummerTime(new Date('2026-12-15T12:00:00Z'))).toBe(false);
  });
});

describe('weekendSchedule', () => {
  const summer = new Date('2026-07-01T10:00:00Z');
  const winter = new Date('2026-11-26T10:00:00Z');

  it('summer defaults to 8h30 with a 13h00 alternative', () => {
    const s = weekendSchedule(summer);
    expect(s.saturday.value).toBe('8h30');
    expect(s.saturday.detail).toContain('13h00');
    expect(s.sunday.value).toBe('9h00');
  });
  it('summer takes the Saturday calendar event time', () => {
    expect(weekendSchedule(summer, '8h00').saturday.value).toBe('8h00');
  });
  it('winter is Saturday 13h00 only, ignoring the calendar morning time', () => {
    const s = weekendSchedule(winter, '8h00');
    expect(s.saturday.value).toBe('13h00');
    expect(s.saturday.detail).not.toContain(', ou');
    expect(s.sunday.value).toBe('9h00');
  });
});

describe('meeting time = departure − 15 min', () => {
  it('derives the meeting time from a departure', () => {
    expect(meetingTime('13h00')).toBe('12h45');
    expect(meetingTime('8h30')).toBe('8h15');
    expect(meetingTime('08h30')).toBe('8h15');
    expect(meetingTime('9h00')).toBe('8h45');
    expect(meetingTime('8 h 30')).toBe('8h15');
    expect(meetingTime('9h')).toBe('8h45');
  });
  it('crosses the hour and midnight boundaries', () => {
    expect(meetingTime('10h10')).toBe('9h55');
    expect(meetingTime('0h10')).toBe('23h55');
  });
  it('returns null when the departure is not a clock time', () => {
    expect(meetingTime('matin')).toBeNull();
    expect(meetingTime('')).toBeNull();
    expect(meetingTime('25h00')).toBeNull();
  });
  it('writes departures in the house style', () => {
    expect(clockLabel('08h30')).toBe('8h30');
    expect(clockLabel('13h00')).toBe('13h00');
    expect(clockLabel(' après le café ')).toBe('après le café');
  });
});

describe('weekendTimes (public copy)', () => {
  it('winter, pinned on 2026-11-28: Saturday 13h00, meeting 12h45, Sunday 9h00', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-28T09:00:00Z'));
    try {
      const times = weekendTimes(weekendSchedule(new Date()));
      expect(times).toEqual({
        saturdayDeparture: '13h00',
        saturdayMeeting: '12h45',
        sundayDeparture: '9h00',
      });
      expect(meetingHeadline(times)).toBe('Rendez-vous à 12h45');
    } finally {
      vi.useRealTimers();
    }
  });
  it('summer, pinned on 2026-07-11: Saturday 8h30, meeting 8h15, Sunday 9h00', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-11T07:00:00Z'));
    try {
      const times = weekendTimes(weekendSchedule(new Date()));
      expect(times).toEqual({
        saturdayDeparture: '8h30',
        saturdayMeeting: '8h15',
        sundayDeparture: '9h00',
      });
      expect(meetingHeadline(times)).toBe('Rendez-vous à 8h15');
    } finally {
      vi.useRealTimers();
    }
  });
  it('summer follows the Saturday calendar time, normalised', () => {
    const times = weekendTimes(weekendSchedule(new Date('2026-07-11T07:00:00Z'), '08h00'));
    expect(times.saturdayDeparture).toBe('8h00');
    expect(times.saturdayMeeting).toBe('7h45');
  });
  it('falls back to a generic headline without a clock time', () => {
    const times = weekendTimes(weekendSchedule(new Date('2026-07-11T07:00:00Z'), 'au lever du soleil'));
    expect(times.saturdayMeeting).toBeNull();
    expect(meetingHeadline(times)).toBe('Rendez-vous avant le départ');
  });
});

describe('standingDeparture', () => {
  it('follows the season on Saturday and the Sunday time all year', () => {
    expect(standingDeparture('2026-07-04')).toBe('8h30');
    expect(standingDeparture('2027-01-02')).toBe('13h00');
    expect(standingDeparture('2027-01-03')).toBe('9h00');
  });
});

describe('isDepartureText', () => {
  it.each(['8h30', '08:30', '13h', '8h30 ou 13h00', '8h30 (GR1), 9h00 (GR2)'])('accepts %s', (t) => expect(isDepartureText(t)).toBe(true));
  it.each(['banane', '25h99', '8', '8h30 ou 27h00', '8:75'])('refuses %s', (t) => expect(isDepartureText(t)).toBe(false));
});
