import { describe, expect, it } from 'vitest';
import {
  countPages,
  pageAnnouncement,
  pageLinks,
  pageOfRow,
  pageRange,
  paginate,
  parsePageParams,
  rangeLabel,
  writePageParams,
} from '@/app/admin/components/table-pagination';

const rows = Array.from({ length: 25 }, (_, i) => i + 1);

describe('paginate', () => {
  it('slices the page and says where it sits', () => {
    expect(paginate(rows, { page: 2, size: 10 })).toEqual({
      rows: [11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
      page: 2,
      pageCount: 3,
      first: 11,
      last: 20,
      total: 25,
    });
    expect(paginate(rows, { page: 3, size: 10 }).rows).toEqual([21, 22, 23, 24, 25]);
  });

  it('shows every row on one page for « all »', () => {
    const all = paginate(rows, { page: 4, size: 'all' });
    expect(all.rows).toHaveLength(25);
    expect(all).toMatchObject({ page: 1, pageCount: 1, first: 1, last: 25 });
  });

  it('clamps a page past the end (a search left fewer rows) and a broken page', () => {
    expect(paginate(rows, { page: 9, size: 10 })).toMatchObject({ page: 3, first: 21, last: 25 });
    expect(paginate(rows, { page: 0, size: 10 })).toMatchObject({ page: 1, first: 1, last: 10 });
    expect(paginate(rows, { page: Number.NaN, size: 20 })).toMatchObject({ page: 1, last: 20 });
  });

  it('handles an empty list', () => {
    expect(paginate([], { page: 2, size: 10 })).toEqual({ rows: [], page: 1, pageCount: 1, first: 0, last: 0, total: 0 });
    expect(countPages(0, 50)).toBe(1);
  });
});

describe('pageOfRow', () => {
  it('keeps the first row on screen when the size changes', () => {
    expect(pageOfRow(21, 20)).toBe(2);
    expect(pageOfRow(21, 50)).toBe(1);
    expect(pageOfRow(41, 20)).toBe(3);
    expect(pageOfRow(21, 'all')).toBe(1);
    expect(pageOfRow(0, 10)).toBe(1);
  });
});

describe('pageLinks', () => {
  it('lists every page up to seven', () => {
    expect(pageLinks(1, 4)).toEqual([1, 2, 3, 4]);
    expect(pageLinks(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('keeps seven slots with gaps on long lists', () => {
    expect(pageLinks(1, 12)).toEqual([1, 2, 3, 4, 5, 'gap', 12]);
    expect(pageLinks(4, 12)).toEqual([1, 2, 3, 4, 5, 'gap', 12]);
    expect(pageLinks(6, 12)).toEqual([1, 'gap', 5, 6, 7, 'gap', 12]);
    expect(pageLinks(9, 12)).toEqual([1, 'gap', 8, 9, 10, 11, 12]);
    expect(pageLinks(12, 12)).toEqual([1, 'gap', 8, 9, 10, 11, 12]);
  });

  it('never puts a gap where a single page fits', () => {
    expect(pageLinks(5, 8)).toEqual([1, 'gap', 4, 5, 6, 7, 8]);
    expect(pageLinks(4, 8)).toEqual([1, 2, 3, 4, 5, 'gap', 8]);
  });
});

describe('page URL', () => {
  it('reads page and size, falling back on anything unknown', () => {
    expect(parsePageParams('?page=3&lignes=20')).toEqual({ page: 3, size: 20 });
    expect(parsePageParams('?lignes=tout')).toEqual({ page: 1, size: 'all' });
    expect(parsePageParams('?page=-2&lignes=15')).toEqual({ page: 1, size: 10 });
    expect(parsePageParams('?page=2.5')).toEqual({ page: 1, size: 10 });
    expect(parsePageParams('', 20)).toEqual({ page: 1, size: 20 });
  });

  it('writes only what differs from page 1 and the default size, keeping other parameters', () => {
    expect(writePageParams('tri=distance&ordre=desc', { page: 2, size: 'all' })).toBe('tri=distance&ordre=desc&page=2&lignes=tout');
    expect(writePageParams('page=4&lignes=50&x=1', { page: 1, size: 10 })).toBe('x=1');
    expect(writePageParams('', { page: 1, size: 20 }, 20)).toBe('');
  });

  it('round-trips', () => {
    const state = { page: 5, size: 50 } as const;
    expect(parsePageParams(writePageParams('', state))).toEqual(state);
  });
});

describe('labels', () => {
  it('prints the range and the announcement in French', () => {
    const range = pageRange(40, { page: 2, size: 10 });
    expect(rangeLabel(range)).toBe('11–20 sur 40');
    expect(pageAnnouncement(range)).toBe('Page 2 sur 4, lignes 11 à 20 sur 40');
    expect(pageAnnouncement(pageRange(40, { page: 1, size: 'all' }))).toBe('Lignes 1 à 40 sur 40');
  });
});
