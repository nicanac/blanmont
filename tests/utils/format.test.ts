import { describe, it, expect } from 'vitest';
import { formatKm, formatMeters, formatNumber, formatPriceEur, formatRange, measured } from '@/app/utils/format';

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
});
