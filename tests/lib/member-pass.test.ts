import { describe, it, expect } from 'vitest';
import {
  clubSeasonYear,
  cotisationPaidThrough,
  cotisationState,
  memberCotisationState,
  cotisationValidity,
  formatPassDate,
  passValidityLabel,
  seasonAttendance,
} from '@/app/lib/member-pass';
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

describe('cotisationState', () => {
  it('reads paid this season as à jour, paid in an earlier season as expirée', () => {
    expect(cotisationState('paid', '2026-01-16', 2026)).toBe('a-jour');
    expect(cotisationState('paid', '16/01/2025', 2026)).toBe('expiree');
    expect(cotisationState('paid', undefined, 2026)).toBe('a-jour');
    expect(cotisationState('paid', '2026-01-16', 2027)).toBe('expiree');
  });
  it('reads an undated payment as a 2026 one, so it expires with that season', () => {
    expect(cotisationState('paid', undefined, 2027)).toBe('expiree');
    expect(cotisationState('paid', '', 2027)).toBe('expiree');
  });
  it('counts a payment made in November or December for the next season too', () => {
    expect(cotisationPaidThrough('2026-10-31')).toBe(2026);
    expect(cotisationPaidThrough('2026-12-20T10:00:00.000Z')).toBe(2027);
    expect(cotisationPaidThrough('20/11/2026')).toBe(2027);
    expect(cotisationState('paid', '2026-12-20', 2026)).toBe('a-jour');
    expect(cotisationState('paid', '2026-12-20', 2027)).toBe('a-jour');
    expect(cotisationState('paid', '2026-12-20', 2028)).toBe('expiree');
  });
  it('reads a member record for a season', () => {
    expect(memberCotisationState({ cotisation2026Status: 'paid', cotisation2026PaidAt: '2026-01-16' }, 2027)).toBe('expiree');
    expect(memberCotisationState({}, 2027)).toBe('en-attente');
  });
  it('keeps pending, honorary and exempt apart', () => {
    expect(cotisationState(undefined, undefined, 2026)).toBe('en-attente');
    expect(cotisationState('pending', undefined, 2026)).toBe('en-attente');
    expect(cotisationState('honorary', undefined, 2026)).toBe('honneur');
    expect(cotisationState('exempt', undefined, 2026)).toBe('non-affilie');
  });
  it('says how long the cotisation is valid, or what is missing', () => {
    expect(cotisationValidity('a-jour', '2026-01-16', 2026)).toBe('Valide jusqu’au 31 décembre 2026 · payée le 16 janvier 2026');
    expect(cotisationValidity('expiree', '2025-02-01', 2026)).toBe('Dernière cotisation : 2025. À renouveler pour 2026.');
    expect(cotisationValidity('en-attente', undefined, 2026)).toContain('pas encore enregistrée');
  });
});

describe('seasonAttendance', () => {
  const records = [
    { isoDate: '2026-03-07', members: { m1: {}, m2: {} } },
    { isoDate: '2026-11-28', members: { m1: {} } },
    { isoDate: '2026-12-12', members: { m1: {} } }, // after today: not yet
    { isoDate: '2025-03-08', members: { m1: {} } },
    { isoDate: '2025-12-20', members: { m1: {} } }, // after the same date last year
    { isoDate: '2024-03-09', members: { m1: {} } }, // two seasons ago
    { isoDate: '2026-04-04', members: { m2: {} } },
    { members: { m1: {} } }, // no date
  ];
  it('counts this season to today and last season to the same date', () => {
    expect(seasonAttendance(records, 'm1', '2026-12-05')).toEqual({ season: 2026, current: 2, previous: 1 });
    expect(seasonAttendance(records, 'nobody', '2026-12-05')).toEqual({ season: 2026, current: 0, previous: 0 });
  });
});
