// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { sizeGrid } from '@/app/admin/commandes/campagnes/components/size-grid';

const line = (equipmentId: string, size: string, total: number) => ({
  equipmentId,
  equipmentName: equipmentId === 'm' ? 'Maillot' : 'Cuissard',
  size,
  members: total,
  extra: 0,
  total,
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
