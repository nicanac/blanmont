import { describe, expect, it } from 'vitest';
import { belgianHolidays, easterSunday, holidayName } from '@/app/lib/belgian-holidays';

describe('easterSunday', () => {
  it('matches known Easter dates', () => {
    expect(easterSunday(2024)).toEqual({ month0: 2, day: 31 });
    expect(easterSunday(2025)).toEqual({ month0: 3, day: 20 });
    expect(easterSunday(2026)).toEqual({ month0: 3, day: 5 });
    expect(easterSunday(2027)).toEqual({ month0: 2, day: 28 });
  });
});

describe('belgianHolidays', () => {
  it('lists the twelve days of 2027 in calendar order, Easter-based ones included', () => {
    expect(belgianHolidays(2027).map((h) => [h.iso, h.name])).toEqual([
      ['2027-01-01', 'Jour de l’an'],
      ['2027-03-28', 'Pâques'],
      ['2027-03-29', 'Lundi de Pâques'],
      ['2027-05-01', 'Fête du Travail'],
      ['2027-05-06', 'Ascension'],
      ['2027-05-16', 'Pentecôte'],
      ['2027-05-17', 'Lundi de Pentecôte'],
      ['2027-07-21', 'Fête nationale'],
      ['2027-08-15', 'Assomption'],
      ['2027-11-01', 'Toussaint'],
      ['2027-11-11', 'Armistice'],
      ['2027-12-25', 'Noël'],
    ]);
  });

  it('crosses month ends when Easter is late March (2024: Easter Monday on 1 April)', () => {
    expect(holidayName('2024-04-01')).toBe('Lundi de Pâques');
    expect(holidayName('2024-05-09')).toBe('Ascension');
  });

  it('names a holiday by date and nothing else', () => {
    expect(holidayName('2027-07-21')).toBe('Fête nationale');
    expect(holidayName('2027-07-22')).toBeUndefined();
  });
});
