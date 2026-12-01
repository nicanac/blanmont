import { describe, it, expect } from 'vitest';
import {
  formatCents,
  formatDateShort,
  formatDateTimeShort,
  formatDateWeekday,
  formatDistanceLabel,
  formatDistances,
  formatEuro,
  formatKm,
  formatLooseDate,
  formatMeters,
  formatMultiple,
  formatNumber,
  formatPriceEur,
  formatRange,
  formatRating,
  frenchTypography,
  formatRideDay,
  measured,
  pluralize,
} from '@/app/utils/format';

/** Intl joins the amount and the sign with a no-break space: compare on plain spaces. */
const plain = (value: string): string => value.replace(/[  ]/g, ' ');

describe('fr-BE number formatting', () => {
  it('uses a decimal comma and a narrow no-break space for thousands', () => {
    expect(formatNumber(72.4, 1)).toBe('72,4');
    expect(formatNumber(1209)).toBe('1 209');
  });

  it('formats distances with one decimal at most', () => {
    expect(formatKm(148.6574011835993)).toBe('148,7');
    expect(formatKm(95)).toBe('95');
    expect(formatKm('88.1')).toBe('88,1');
  });

  it('formats elevation in whole metres', () => {
    expect(formatMeters(2501)).toBe('2 501');
    expect(formatMeters(476.6)).toBe('477');
  });

  it('treats zero, negative and missing values as unknown', () => {
    expect(formatKm(0)).toBeNull();
    expect(formatMeters(undefined)).toBeNull();
    expect(measured(-3)).toBeNull();
    expect(measured(Number.NaN)).toBeNull();
  });

  it('prints ranges with an en dash', () => {
    expect(formatRange(10, 321)).toBe('10–321');
    expect(formatRange(80, 80)).toBe('80');
  });
});

describe('fr-BE price formatting', () => {
  it('prints two decimals with a comma and a no-break space before the euro sign', () => {
    expect(formatPriceEur(83)).toBe('83,00 €');
    expect(formatPriceEur(79.5)).toBe('79,50 €');
    expect(formatPriceEur(0)).toBe('0,00 €');
  });

  it('matches formatEuro, so the shop and the back-office print the same price', () => {
    expect(formatPriceEur(105.5)).toBe(formatEuro(105.5));
  });
});

describe('admin dates (fr-BE, Europe/Brussels)', () => {
  it('prints one short shape for lists, from a day or a timestamp', () => {
    expect(plain(formatDateShort('2026-11-20'))).toBe('20 nov. 2026');
    expect(plain(formatDateShort('2026-11-20T09:30:00.000Z'))).toBe('20 nov. 2026');
  });

  it('does not shift a bare day across the timezone', () => {
    expect(plain(formatDateShort('2026-03-29'))).toBe('29 mars 2026');
    expect(plain(formatDateShort('2026-01-01'))).toBe('1 janv. 2026');
  });

  it('prints a ride day without the year and the weekday form of the public pages', () => {
    expect(formatRideDay('2026-11-28')).toBe('samedi 28 novembre');
    expect(plain(formatDateWeekday('2026-11-28'))).toBe('sam. 28 nov. 2026');
  });

  it('adds the hour to a timestamp, read in Brussels time', () => {
    expect(plain(formatDateTimeShort('2026-11-20T13:05:00.000Z'))).toMatch(/^20 nov\. 2026,? 14:05$/);
  });

  it('returns an empty string for a missing or invalid date', () => {
    expect(formatDateShort(undefined)).toBe('');
    expect(formatDateShort('')).toBe('');
    expect(formatDateShort('pas une date')).toBe('');
  });

  it('turns stored d/m/yyyy display strings and ISO days into the same shape', () => {
    expect(plain(formatLooseDate('4/4/2026'))).toBe('4 avr. 2026');
    expect(plain(formatLooseDate('21/02/2026'))).toBe('21 févr. 2026');
    expect(plain(formatLooseDate('2026-11-28'))).toBe('28 nov. 2026');
    expect(formatLooseDate('Semaine 3')).toBe('Semaine 3');
  });
});

describe('admin money, plurals and ride distances', () => {
  it('prints euros with a decimal comma and two decimals', () => {
    expect(plain(formatEuro(83))).toBe('83,00 €');
    expect(plain(formatEuro(105.5))).toBe('105,50 €');
    expect(plain(formatCents(8300))).toBe('83,00 €');
  });

  it('uses the singular for zero and one', () => {
    expect(pluralize(0, 'pièce')).toBe('0 pièce');
    expect(pluralize(1, 'pièce')).toBe('1 pièce');
    expect(pluralize(2, 'pièce')).toBe('2 pièces');
    expect(pluralize(2, 'cheval', 'chevaux')).toBe('2 chevaux');
  });

  it('prints distance ranges with an en dash and the unit', () => {
    expect(formatDistances('75-95')).toBe('75–95\u00a0km');
    expect(formatDistances('65-85-105')).toBe('65–85–105\u00a0km');
    expect(formatDistances('70 km / 95 km')).toBe('70\u00a0km / 95\u00a0km');
    expect(formatDistances('75-95 km')).toBe('75–95\u00a0km');
    expect(formatDistances('')).toBeNull();
    expect(formatDistances(undefined)).toBeNull();
  });

  it('formats trace labels as distances only when they are numbers', () => {
    expect(formatDistanceLabel('75-95')).toBe('75–95\u00a0km');
    expect(formatDistanceLabel('GR1')).toBe('GR1');
    expect(formatDistanceLabel(undefined)).toBeNull();
  });

  it('writes a ratio with a decimal comma and the multiplication sign', () => {
    expect(plain(formatMultiple(1.16))).toBe('1,16 ×');
    expect(plain(formatMultiple(42.2, 1))).toBe('42,2 ×');
  });
});

describe('ratings and French punctuation (#320)', () => {
  it('writes an average rating with a decimal comma', () => {
    expect(formatRating(4.5)).toBe('4,5');
    expect(formatRating(4)).toBe('4');
    expect(`${formatRating(3.75)}/5`).toBe('3,8/5');
  });

  it('keeps « : ; ? ! % » and the quotes attached to their word', () => {
    expect(frenchTypography('Assemblée générale : le bilan de la saison')).toBe(
      'Assemblée générale\u00a0: le bilan de la saison'
    );
    expect(frenchTypography('Prêts ? Partez !')).toBe('Prêts\u00a0? Partez\u00a0!');
    expect(frenchTypography('81 %')).toBe('81\u00a0%');
    expect(frenchTypography('Le « week-end » du club')).toBe('Le «\u00a0week-end\u00a0» du club');
  });

  it('leaves URLs, times and already attached signs alone', () => {
    expect(frenchTypography('https://cc-blanmont.be à 9:30')).toBe('https://cc-blanmont.be à 9:30');
    expect(frenchTypography('Déjà\u00a0: ok')).toBe('Déjà\u00a0: ok');
  });
});
