import { describe, it, expect } from 'vitest';
import { ageInDays, buildTodoLedger, formatAge, oldestDate } from '@/app/admin/lib/todo-ledger';

const NOW = new Date('2026-12-04T10:00:00Z');
const none = { dates: [] as string[] };

describe('QG "À traiter" ledger (visual audit #9)', () => {
  it('reads timestamps and plain dates', () => {
    expect(ageInDays('2026-12-01T09:00:00Z', NOW)).toBe(3);
    expect(ageInDays('2026-11-20', NOW)).toBe(14);
    expect(ageInDays('not a date', NOW)).toBeNull();
    expect(ageInDays(undefined, NOW)).toBeNull();
  });

  it('writes ages short', () => {
    expect(formatAge(0)).toBe('aujourd’hui');
    expect(formatAge(1)).toBe('hier');
    expect(formatAge(9)).toBe('9 j');
    expect(formatAge(15)).toBe('2 sem.');
  });

  it('finds the oldest readable date', () => {
    expect(oldestDate(['2026-12-02T00:00:00Z', undefined, '2026-11-30', 'x'])).toBe('2026-11-30');
    expect(oldestDate([])).toBeNull();
  });

  it('lists each kind with its count and oldest age, the oldest first, late after a week', () => {
    const rows = buildTodoLedger(
      {
        trials: { dates: ['2026-12-03T08:00:00Z'] },
        contacts: none,
        orders: { dates: ['2026-11-20T08:00:00Z', '2026-12-01T08:00:00Z'] },
        bank: { dates: ['2026-11-30'] },
        reports: none,
        rideWithoutGpx: null,
      },
      NOW
    );
    expect(rows.map((r) => [r.key, r.count, r.ageLabel, r.late])).toEqual([
      ['orders', 2, '2 sem.', true],
      ['bank', 1, '4 j', false],
      ['trials', 1, 'hier', false],
    ]);
    expect(rows[0].label).toBe('commandes d’équipement en attente de paiement');
    expect(rows[2].label).toBe('candidature de sortie d’essai en attente de parrainage');
    expect(rows[0].href).toBe('/admin/commandes');
  });

  it('puts a ride two days away without its GPX first, a later one last', () => {
    const input = {
      trials: { dates: ['2026-11-01T08:00:00Z'] },
      contacts: none,
      orders: none,
      bank: none,
      reports: none,
      todayIso: '2026-12-04',
    };
    const soon = buildTodoLedger({ ...input, rideWithoutGpx: { isoDate: '2026-12-05', location: 'Perwez' } }, NOW);
    expect(soon[0]).toMatchObject({ key: 'gpx', ageLabel: 'sortie dans 1 j', late: true, href: '/admin/traces' });
    expect(soon[0].label).toBe('sortie sans trace GPX (Perwez)');

    const later = buildTodoLedger({ ...input, rideWithoutGpx: { isoDate: '2026-12-12' } }, NOW);
    expect(later.map((r) => r.key)).toEqual(['trials', 'gpx']);
    expect(later[1]).toMatchObject({ ageLabel: 'sortie dans 8 j', late: false });
  });

  it('lists the affiliation bulletins to handle with their oldest age', () => {
    const rows = buildTodoLedger(
      {
        trials: none,
        affiliations: { dates: ['2026-11-25T08:00:00Z', '2026-12-03T08:00:00Z'] },
        contacts: none,
        orders: none,
        bank: none,
        reports: none,
        rideWithoutGpx: null,
      },
      NOW
    );
    expect(rows).toEqual([
      expect.objectContaining({
        key: 'affiliations',
        count: 2,
        label: 'bulletins d’affiliation à traiter',
        href: '/admin/affiliations',
        action: 'Traiter les affiliations',
        late: true,
      }),
    ]);
    const one = buildTodoLedger(
      { trials: none, affiliations: { dates: ['2026-12-03T08:00:00Z'] }, contacts: none, orders: none, bank: none, reports: none, rideWithoutGpx: null },
      NOW
    );
    expect(one[0]).toMatchObject({ label: 'bulletin d’affiliation à traiter', ageLabel: 'hier', late: false });
  });

  it('is empty when nothing waits', () => {
    expect(
      buildTodoLedger({ trials: none, contacts: none, orders: none, bank: none, reports: none, rideWithoutGpx: null }, NOW)
    ).toEqual([]);
  });
});
