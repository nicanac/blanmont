import type { Equipment } from '../types/equipment';

/**
 * Catalogue entries seeded before the shop went live point at /images/equipment/<code>.jpg.
 * Those files were never shipped in public/, so such a path is a 404: treat it as "no photo"
 * and let the placeholder show at once. Photos uploaded from the admin (Cloudinary or
 * Firebase Storage URLs) and any other path are served as they are.
 */
const UNSHIPPED_PHOTO_PREFIX = '/images/equipment/';

/** Uploads that show another garment (a long sleeve HYDER on the CX PRO short sleeve jersey): no photo either. */
const MISFILED_PHOTOS = ['/equipment/uploads/2026-02-07-hydra.png'];

/** The photo URL worth requesting, or null when the product has no usable photo. */
export function usablePhotoUrl(url: string | null | undefined): string | null {
  const trimmed = url?.trim();
  if (!trimmed || trimmed.startsWith(UNSHIPPED_PHOTO_PREFIX)) return null;
  if (MISFILED_PHOTOS.some((path) => trimmed.endsWith(path))) return null;
  return trimmed;
}

/** Articles pictured in the club's 2027 price list; the files are public/images/catalogue-2027/<code>.jpg. */
export const CATALOGUE_PHOTO_CODES = [
  'MaiManLonHO',
  'MaiManLonFE',
  'VesteHO',
  'VesteFE',
  'MaiCXPRO',
  'MaiAttHO',
  'MaiMagHO',
  'CoupeVent',
  'CuiCouHo',
  'CuiCouFe',
  'CuiLonHo',
] as const;

/** Codes pictured under another one: the price list prints the SKIMO PRO winter jacket on the VesteHO line. */
const CATALOGUE_PHOTO_ALIASES: Record<string, string> = { vestehiverho: 'vesteho', vestehiverfe: 'vestefe' };

/** The shipped catalogue photo of an article, found by its order code (or its id), or null. */
export function cataloguePhotoUrl(item: Pick<Equipment, 'productCode'> & { id?: string }): string | null {
  const keys = [item.productCode, item.id].map((key) => {
    const code = key?.trim().toLowerCase() ?? '';
    return CATALOGUE_PHOTO_ALIASES[code] ?? code;
  });
  const code = CATALOGUE_PHOTO_CODES.find((c) => keys.includes(c.toLowerCase()));
  return code ? `/images/catalogue-2027/${code}.jpg` : null;
}

/** The photo to show for an article: the one uploaded in the back office, else the catalogue one. */
export function equipmentPhotoUrl(item: Pick<Equipment, 'imageUrl' | 'productCode'> & { id?: string }): string | null {
  return usablePhotoUrl(item.imageUrl) ?? cataloguePhotoUrl(item);
}

/** Pieces held in club stock across the product's sizes (the sizes the chips list). */
export function totalStock(item: Pick<Equipment, 'sizes' | 'stock'>): number {
  return item.sizes.reduce((sum, size) => sum + Math.max(0, item.stock?.[size] ?? 0), 0);
}

/** Sizes with at least one piece in stock, in the product's size order. */
export function sizesInStock(item: Pick<Equipment, 'sizes' | 'stock'>): string[] {
  return item.sizes.filter((size) => (item.stock?.[size] ?? 0) > 0);
}

/**
 * The one availability answer shown everywhere:
 * - `unlisted`: the manual isAvailable flag is off (hidden from orders, whatever the stock);
 * - `in-stock`: listed and at least one piece in stock;
 * - `campaign`: listed, no stock, but covered by the open group order;
 * - `sold-out`: listed, no stock and no open group order.
 */
export type EquipmentAvailability = 'unlisted' | 'in-stock' | 'campaign' | 'sold-out';

export function availabilityOf(
  item: Pick<Equipment, 'id' | 'isAvailable' | 'sizes' | 'stock'>,
  campaignEquipmentIds: readonly string[] = []
): EquipmentAvailability {
  if (!item.isAvailable) return 'unlisted';
  if (totalStock(item) > 0) return 'in-stock';
  return campaignEquipmentIds.includes(item.id) ? 'campaign' : 'sold-out';
}

/** True when a member can order the product right now (from stock or through the group order). */
export function isOrderable(availability: EquipmentAvailability): boolean {
  return availability === 'in-stock' || availability === 'campaign';
}

/** The supplier's English cut names, in French. Unknown values pass through. */
const CUT_LABELS: Record<string, string> = {
  'slim fit': 'ajustée',
  'regular fit': 'standard',
  standard: 'standard',
};

/** « Coupe ajustée » for a stored cut such as "Slim fit". */
export function cutLabel(cut: string | undefined): string {
  const key = cut?.trim().toLowerCase();
  return `Coupe ${(key && CUT_LABELS[key]) || cut?.trim() || 'standard'}`;
}

/** The product description without the trailing internal reference (« … Code: MaiCXPRO »). */
export function cleanDescription(description: string | undefined): string {
  return (description ?? '').replace(/\s*Code\s*:\s*\S+\s*$/i, '').trim();
}
