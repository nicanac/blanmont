import { describe, it, expect } from 'vitest';
import { clubSeasonYear, formatPassDate, passValidityLabel } from '@/app/lib/member-pass';
import { roleLabel, rolesLabel } from '@/app/constants/roles';

describe('formatPassDate', () => {
  it('prints ISO and day/month/year dates in one long French format', () => {
    expect(formatPassDate('2026-01-16')).toBe('16 janvier 2026');
    expect(formatPassDate('16/01/2026')).toBe('16 janvier 2026');
    expect(formatPassDate('2026-01-16T09:00:00Z')).toBe('16 janvier 2026');
  });
  it('keeps text it cannot read and drops empty values', () => {
    expect(formatPassDate('en janvier')).toBe('en janvier');
    expect(formatPassDate('')).toBe('');
    expect(formatPassDate(undefined)).toBe('');
  });
});

describe('season validity', () => {
  it('follows the Brussels calendar year, not a literal', () => {
    expect(clubSeasonYear(new Date('2027-03-01T12:00:00Z'))).toBe(2027);
    // 23:30 UTC on 31 December is already 1 January in Brussels.
    expect(clubSeasonYear(new Date('2026-12-31T23:30:00Z'))).toBe(2027);
    expect(passValidityLabel(2027)).toBe('Valide jusqu’au 31 décembre 2027');
  });
});

describe('role labels', () => {
  it('translates stored role codes and keeps specialties as stored', () => {
    expect(roleLabel('Member')).toBe('Membre');
    expect(roleLabel('Admin')).toBe('Administrateur');
    expect(roleLabel('treasurer')).toBe('Trésorier');
    expect(roleLabel('Vice-Président')).toBe('Vice-Président');
    expect(roleLabel('WebMaster')).toBe('WebMaster');
    expect(rolesLabel(['Capitaine de Route', 'Member'])).toBe('Capitaine de Route, Membre');
    expect(rolesLabel([])).toBe('Membre');
    expect(rolesLabel(undefined)).toBe('Membre');
  });
});
