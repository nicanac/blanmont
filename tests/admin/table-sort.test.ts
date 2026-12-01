import { describe, it, expect } from 'vitest';
import {
  compareSortValues,
  nextSort,
  parseSortParams,
  sortAnnouncement,
  sortRows,
  writeSortParams,
  type SortColumns,
} from '@/app/admin/components/table-sort';

interface Row {
  id: string;
  name: string;
  km?: number | null;
  at?: string;
}

const columns: SortColumns<Row, 'name' | 'km' | 'at'> = {
  name: { label: 'Nom', value: (r) => r.name },
  km: { label: 'Distance', value: (r) => r.km },
  at: { label: 'Date', value: (r) => (r.at ? new Date(r.at) : null) },
};

const ids = (rows: Row[]): string[] => rows.map((r) => r.id);

describe('compareSortValues', () => {
  it('compares text the French way: accents and case ignored, numbers inside text as numbers', () => {
    expect(compareSortValues('Émile', 'Eric')).toBeLessThan(0);
    expect(compareSortValues('élodie', 'Elodie')).toBe(0);
    expect(compareSortValues('Groupe 2', 'Groupe 10')).toBeLessThan(0);
  });

  it('compares numbers, dates and booleans as values, not as text', () => {
    expect(compareSortValues(9, 10)).toBeLessThan(0);
    expect(compareSortValues(new Date('2026-01-02'), new Date('2026-01-10'))).toBeLessThan(0);
    expect(compareSortValues(false, true)).toBeLessThan(0);
  });

  it('flips the order for descending', () => {
    expect(compareSortValues(1, 2, 'desc')).toBeGreaterThan(0);
  });

  it('puts empty values last in both directions', () => {
    for (const empty of [null, undefined, '', '  ', Number.NaN]) {
      expect(compareSortValues(empty, 'a', 'asc')).toBeGreaterThan(0);
      expect(compareSortValues(empty, 'a', 'desc')).toBeGreaterThan(0);
      expect(compareSortValues('a', empty, 'desc')).toBeLessThan(0);
    }
  });

  it('reads a list item by item: a tie on the first item is settled by the next', () => {
    expect(compareSortValues(['Dupont', 'Anne'], ['Dupont', 'Marc'])).toBeLessThan(0);
    expect(compareSortValues([1, 'b'], [1, 'a'])).toBeGreaterThan(0);
    expect(compareSortValues([0, 'z'], [1, 'a'])).toBeLessThan(0);
  });
});

describe('sortRows', () => {
  const rows: Row[] = [
    { id: 'a', name: 'Zoé', km: 80, at: '2026-11-02' },
    { id: 'b', name: 'albert', km: null, at: '2026-11-30' },
    { id: 'c', name: 'Édouard', km: 120 },
    { id: 'd', name: 'Albert', km: 80, at: '2026-10-01' },
  ];

  it('sorts on the raw value and keeps ties in their incoming order', () => {
    expect(ids(sortRows(rows, columns, { key: 'name', direction: 'asc' }))).toEqual(['b', 'd', 'c', 'a']);
    expect(ids(sortRows(rows, columns, { key: 'km', direction: 'asc' }))).toEqual(['a', 'd', 'c', 'b']);
    expect(ids(sortRows(rows, columns, { key: 'km', direction: 'desc' }))).toEqual(['c', 'a', 'd', 'b']);
    expect(ids(sortRows(rows, columns, { key: 'at', direction: 'desc' }))).toEqual(['b', 'a', 'd', 'c']);
  });

  it('returns a new array and leaves the input alone', () => {
    const before = ids(rows);
    const sorted = sortRows(rows, columns, { key: 'name', direction: 'desc' });
    expect(sorted).not.toBe(rows);
    expect(ids(rows)).toEqual(before);
  });

  it('keeps the incoming order without a sort or with an unknown column', () => {
    expect(ids(sortRows(rows, columns, null))).toEqual(['a', 'b', 'c', 'd']);
    expect(ids(sortRows(rows, columns, { key: 'nope' as 'name', direction: 'asc' }))).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('nextSort', () => {
  it('starts ascending, toggles on the same column, restarts ascending on another one', () => {
    expect(nextSort(null, 'name')).toEqual({ key: 'name', direction: 'asc' });
    expect(nextSort({ key: 'name', direction: 'asc' }, 'name')).toEqual({ key: 'name', direction: 'desc' });
    expect(nextSort({ key: 'name', direction: 'desc' }, 'name')).toEqual({ key: 'name', direction: 'asc' });
    expect(nextSort({ key: 'name', direction: 'desc' }, 'km')).toEqual({ key: 'km', direction: 'asc' });
  });
});

describe('sort in the URL', () => {
  const keys = ['name', 'km'] as const;

  it('reads ?tri=…&ordre=… and ignores unknown columns', () => {
    expect(parseSortParams('?tri=km&ordre=desc', keys)).toEqual({ key: 'km', direction: 'desc' });
    expect(parseSortParams('tri=name', keys)).toEqual({ key: 'name', direction: 'asc' });
    expect(parseSortParams('tri=name&ordre=sideways', keys)).toEqual({ key: 'name', direction: 'asc' });
    expect(parseSortParams('tri=password', keys)).toBeNull();
    expect(parseSortParams('', keys)).toBeNull();
  });

  it('takes custom parameter names for a second table on the page', () => {
    const params = { key: 'tri-triage', order: 'ordre-triage' };
    expect(parseSortParams('tri=km&tri-triage=name&ordre-triage=desc', keys, params)).toEqual({
      key: 'name',
      direction: 'desc',
    });
  });

  it('writes the sort, keeps the other parameters and leaves the default order out', () => {
    const defaultSort = { key: 'name', direction: 'asc' } as const;
    expect(writeSortParams('?onglet=2', { key: 'km', direction: 'desc' }, defaultSort)).toBe('onglet=2&tri=km&ordre=desc');
    expect(writeSortParams('?onglet=2&tri=km&ordre=desc', defaultSort, defaultSort)).toBe('onglet=2');
    expect(writeSortParams('tri=km&ordre=asc', { key: 'name', direction: 'desc' }, null)).toBe('tri=name&ordre=desc');
  });
});

describe('sortAnnouncement', () => {
  it('names the column, the direction and the row count once', () => {
    expect(sortAnnouncement('Nom', 'asc', 118)).toBe('Trié par Nom, ordre croissant, 118 lignes');
    expect(sortAnnouncement('Date', 'desc', 1)).toBe('Trié par Date, ordre décroissant, 1 ligne');
  });
});
