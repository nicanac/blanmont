import type { Equipment, EquipmentOrder } from '@/app/types/equipment';

/** What the count screen needs of one size: the free stock, and the pieces on the shelf a member already ordered. */
export interface CountedSize {
  size: string;
  stock: number;
  reserved: number;
}

export interface CountedArticle {
  id: string;
  name: string;
  sizes: CountedSize[];
}

export const countKey = (equipmentId: string, size: string): string => `${equipmentId}|${size}`;

/**
 * An order from the stock takes its pieces off the catalogue at once, but they stay on the shelf until they are
 * handed over: whoever counts the shelf counts them too. Imported orders never moved the stock.
 */
export function articlesToCount(equipment: Equipment[], orders: EquipmentOrder[]): CountedArticle[] {
  const reserved = new Map<string, number>();
  for (const order of orders) {
    if (order.source !== 'stock' || order.imported || order.status === 'delivered' || order.status === 'cancelled') continue;
    for (const item of order.items) {
      const key = countKey(item.equipmentId, item.size);
      reserved.set(key, (reserved.get(key) ?? 0) + item.quantity);
    }
  }
  return equipment.map((item) => ({
    id: item.id,
    name: item.name,
    sizes: item.sizes.map((size) => ({
      size,
      stock: Number(item.stock[size]) || 0,
      reserved: reserved.get(countKey(item.id, size)) ?? 0,
    })),
  }));
}

/**
 * Reads a count carried by a link, « MaiCXPRO.XL.2~CoupeVent.XL.1 » (article, size, pieces on the shelf). A count
 * covers the whole shelf: a size it does not name has none left. Null without a count; what the catalogue does
 * not know is returned apart, never dropped in silence.
 */
export function readCount(
  text: string | undefined,
  articles: CountedArticle[]
): { counts: Record<string, string>; unknown: string[] } | null {
  if (!text) return null;
  const counts: Record<string, string> = Object.fromEntries(
    articles.flatMap((article) => article.sizes.map((s) => [countKey(article.id, s.size), '0']))
  );
  const unknown: string[] = [];
  for (const entry of text.split('~').filter(Boolean)) {
    const [id = '', size = '', pieces = ''] = entry.split('.');
    const key = countKey(id, size);
    if (Object.hasOwn(counts, key) && /^\d{1,3}$/.test(pieces)) counts[key] = String(Number(pieces));
    else unknown.push([id, size, pieces].filter(Boolean).join(' '));
  }
  return { counts, unknown };
}
