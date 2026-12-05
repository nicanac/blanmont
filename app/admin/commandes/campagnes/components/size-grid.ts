import type { SizeMatrixLine } from '@/app/lib/firebase/equipment-campaigns';

/** Garment sizes in the order a size run reads; any other size follows in first-seen order. */
export const SIZE_RUN: readonly string[] = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL', 'XXXL', '4XL'];

export interface SizeGrid {
  articles: { id: string; name: string }[];
  sizes: string[];
  /** Units to order for one article in one size (0 when none). */
  value: (articleId: string, size: string) => number;
}

/**
 * The supplier lines pivoted to article × size: articles keep the campaign order of the
 * lines, sizes follow the size run (XS → 3XL) then the sizes it does not know. Values are
 * the line totals (member orders + club stock), what goes on the supplier order.
 */
export function sizeGrid(lines: ReadonlyArray<SizeMatrixLine>): SizeGrid {
  const articles = new Map<string, string>();
  const seenSizes: string[] = [];
  const totals = new Map<string, number>();
  for (const l of lines) {
    if (!articles.has(l.equipmentId)) articles.set(l.equipmentId, l.equipmentName);
    if (!seenSizes.includes(l.size)) seenSizes.push(l.size);
    const key = `${l.equipmentId}|${l.size}`;
    totals.set(key, (totals.get(key) ?? 0) + l.total);
  }
  const rank = (size: string): number => {
    const i = SIZE_RUN.indexOf(size.toUpperCase());
    return i === -1 ? SIZE_RUN.length + seenSizes.indexOf(size) : i;
  };
  return {
    articles: [...articles].map(([id, name]) => ({ id, name })),
    sizes: [...seenSizes].sort((a, b) => rank(a) - rank(b)),
    value: (articleId, size) => totals.get(`${articleId}|${size}`) ?? 0,
  };
}
