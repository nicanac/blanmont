// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { articleLabels, sizeGrid } from '@/app/admin/commandes/campagnes/components/size-grid';

const line = (equipmentId: string, size: string, total: number) => ({
  equipmentId,
  equipmentName: equipmentId === 'm' ? 'Maillot' : 'Cuissard',
  size,
  members: total,
  extra: 0,
  total,
});

describe('articleLabels', () => {
  const lines = [
    { equipmentId: 'a', equipmentName: 'Maillot' },
    { equipmentId: 'b', equipmentName: 'Maillot' },
    { equipmentId: 'c', equipmentName: 'Cuissard' },
  ];

  it('adds the Gobik reference to articles that share a name, and only to them', () => {
    const label = articleLabels(lines, { a: 'CX PRO 2', b: 'CX PRO 3', c: 'BIB' });
    expect(['a', 'b', 'c'].map(label)).toEqual(['Maillot (CX PRO 2)', 'Maillot (CX PRO 3)', 'Cuissard']);
  });

  it('falls back to the id when the references are the same or missing', () => {
    expect(['a', 'b'].map(articleLabels(lines, { a: 'CX', b: 'CX' }))).toEqual(['Maillot (a)', 'Maillot (b)']);
    // The page passes the name when an article has no reference.
    expect(articleLabels(lines, { a: 'Maillot', b: 'CX' })('a')).toBe('Maillot (a)');
  });
});

describe('sizeGrid', () => {
  it('pivots the supplier lines to article × size, sizes in run order', () => {
    const grid = sizeGrid([line('m', 'XL', 2), line('m', 'S', 4), line('c', 'Unique', 1), line('c', 'M', 3)]);
    expect(grid.articles).toEqual([
      { id: 'm', name: 'Maillot' },
      { id: 'c', name: 'Cuissard' },
    ]);
    expect(grid.sizes).toEqual(['S', 'M', 'XL', 'Unique']);
    expect(grid.value('m', 'S')).toBe(4);
    expect(grid.value('m', 'M')).toBe(0);
    expect(grid.value('c', 'Unique')).toBe(1);
  });
});
