import { clubCache } from '../practice-club/cached';
import { Equipment } from '../../types/equipment';
import { isMockMode, snapshotToArray } from './client';
import { getAdminDatabase } from './admin';
import { EQUIPMENT_DATA } from '../../data/equipment';

// === Cache Revalidation Utilities ===

/**
 * Revalidates the equipment cache
 */
export const revalidateEquipmentCache = async (): Promise<void> => {
  const { revalidatePath } = await import('next/cache');
  revalidatePath('/boutique');
  revalidatePath('/le-club/equipement');
  revalidatePath('/admin/equipements');
};

/**
 * Revalidates a specific equipment item cache
 */
export const revalidateEquipmentItemCache = async (id: string): Promise<void> => {
  const { revalidatePath } = await import('next/cache');
  revalidatePath(`/admin/equipements/${id}`);
  revalidatePath('/boutique');
  revalidatePath('/le-club/equipement');
  revalidatePath(`/le-club/equipement/${id}`);
  revalidatePath('/admin/equipements');
};

// === CRUD Operations ===

/** The database drops empty lists: an article saved without sizes or stock comes back without them. */
const withLists = (item: Equipment): Equipment => ({ ...item, sizes: item.sizes ?? [], stock: item.stock ?? {} });

/**
 * All equipment items, straight from the database (the built-in catalogue while it holds none). Throws when the
 * read fails: a stock forecast on sample items would tell the club to order the wrong sizes.
 */
export async function readEquipment(): Promise<Equipment[]> {
  if (isMockMode) return getMockEquipment();
  const snapshot = await getAdminDatabase().ref('equipment').once('value');
  if (!snapshot.exists()) return getMockEquipment();
  return snapshotToArray<Equipment>(snapshot)
    .map(withLists)
    .sort((a, b) =>
      a.order !== undefined && b.order !== undefined ? a.order - b.order : a.name.localeCompare(b.name)
    );
}

/**
 * Fetches all equipment items (uncached version)
 */
const getEquipmentUncached = async (): Promise<Equipment[]> => {
  try {
    return await readEquipment();
  } catch (error) {
    console.error('Error fetching equipment:', error);
    return getMockEquipment();
  }
};

/**
 * Fetches all equipment straight from the database. The shop pages use this one: stock moves with every
 * order, so a 60 s cache would show units a member can no longer get.
 */
export const getEquipmentLive = getEquipmentUncached;

/**
 * Fetches all equipment with caching
 */
export const getEquipment = clubCache(getEquipmentUncached, ['equipment'], {
  revalidate: 60,
  tags: ['equipment'],
});

/**
 * The stored item, null when there is none. Throws when the read fails. The back office uses this one:
 * a sample item in its place would be saved over the real one.
 */
export async function readEquipmentById(id: string): Promise<Equipment | null> {
  if (isMockMode) return getMockEquipment().find((item) => item.id === id) ?? null;
  const snapshot = await getAdminDatabase().ref(`equipment/${id}`).once('value');
  return snapshot.exists() ? withLists({ id, ...snapshot.val() } as Equipment) : null;
}

/**
 * Fetches a single equipment item by ID for the shop, with the sample catalogue as a fallback.
 */
export const getEquipmentById = async (id: string): Promise<Equipment | null> => {
  try {
    return (await readEquipmentById(id)) ?? getMockEquipment().find((item) => item.id === id) ?? null;
  } catch (error) {
    console.error('Error fetching equipment by ID:', error);
    const mockItem = getMockEquipment().find((item) => item.id === id);
    return mockItem || null;
  }
};

/**
 * Creates a new equipment item
 */
export const createEquipment = async (item: Omit<Equipment, 'id'>): Promise<Equipment> => {
  if (isMockMode) {
    throw new Error('Cannot create equipment in mock mode');
  }

  const db = getAdminDatabase();
  const equipmentRef = db.ref('equipment');
  // The built-in catalogue shows only while the database holds no article: keep it beside the first one.
  const existing = await equipmentRef.once('value');
  if (!existing.exists()) {
    await equipmentRef.set(Object.fromEntries(getMockEquipment().map((e) => [e.id, e])));
  }
  const newItemRef = equipmentRef.push();

  const newItem: Equipment = {
    ...item,
    id: newItemRef.key!,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await newItemRef.set(newItem);
  await revalidateEquipmentCache();

  return newItem;
};

/**
 * Updates an existing equipment item
 */
export const updateEquipment = async (
  id: string,
  updates: Partial<Omit<Equipment, 'id'>>
): Promise<void> => {
  if (isMockMode) {
    throw new Error('Cannot update equipment in mock mode');
  }

  const db = getAdminDatabase();
  const itemRef = db.ref(`equipment/${id}`);

  const snapshot = await itemRef.once('value');

  if (!snapshot.exists()) {
    const mockItem = getMockEquipment().find((item) => item.id === id);
    if (mockItem) {
      const fullItem: Equipment = {
        ...mockItem,
        ...updates,
        updatedAt: new Date().toISOString(),
      };
      await itemRef.set(fullItem);
    } else {
      throw new Error(`Equipment item ${id} not found`);
    }
  } else {
    await itemRef.update({
      ...updates,
      updatedAt: new Date().toISOString(),
    });
  }

  await revalidateEquipmentItemCache(id);
};

/**
 * Adds `delta` (negative to reserve) to /equipment/{id}/stock/{size} in an RTDB transaction.
 * Returns false, writing nothing, when the stock would go below 0 or the product does not exist.
 */
export const adjustEquipmentStock = async (
  equipmentId: string,
  size: string,
  delta: number
): Promise<boolean> => {
  if (isMockMode) {
    const item = getMockEquipment().find((i) => i.id === equipmentId);
    const next = (item?.stock[size] ?? 0) + delta;
    if (!item || next < 0) return false;
    item.stock[size] = next;
    return true;
  }

  // Whole product node, so a missing product is never created (same as mock mode).
  const { committed, snapshot } = await getAdminDatabase()
    .ref(`equipment/${equipmentId}`)
    .transaction((current: { stock?: Record<string, number> } | null) => {
      // The first call may see null before the server value is known: writing null is a
      // no-op when the product is really missing, otherwise the server retries with it.
      if (current === null) return null;
      const next = Number(current.stock?.[size] ?? 0) + delta;
      return next < 0 ? undefined : { ...current, stock: { ...current.stock, [size]: next } };
    });
  return committed && snapshot.exists();
};

/** One size after a count: the stock the count started from, and the stock it leaves. */
export interface StockChange {
  size: string;
  from: number;
  to: number;
}

/**
 * Writes the counted stock of one article, all its sizes or none. Returns false, writing nothing, when a size
 * no longer holds the stock the count started from (a member ordered meanwhile) or the article is gone.
 */
export const setCountedStock = async (equipmentId: string, changes: StockChange[]): Promise<boolean> => {
  const apply = <T extends { stock?: Record<string, number> }>(item: T): T | undefined =>
    changes.every((c) => (Number(item.stock?.[c.size]) || 0) === c.from)
      ? { ...item, stock: { ...item.stock, ...Object.fromEntries(changes.map((c) => [c.size, c.to])) } }
      : undefined;

  if (isMockMode) {
    const item = getMockEquipment().find((i) => i.id === equipmentId);
    const next = item && apply(item);
    if (!item || !next) return false;
    item.stock = next.stock;
    return true;
  }

  const { committed, snapshot } = await getAdminDatabase()
    .ref(`equipment/${equipmentId}`)
    // See adjustEquipmentStock: the first call may see null before the server value is known.
    .transaction((current: { stock?: Record<string, number> } | null) => (current === null ? null : apply(current)));
  return committed && snapshot.exists();
};

/**
 * Deletes an equipment item
 */
export const deleteEquipment = async (id: string): Promise<void> => {
  if (isMockMode) {
    throw new Error('Cannot delete equipment in mock mode');
  }

  const db = getAdminDatabase();
  const itemRef = db.ref(`equipment/${id}`);
  await itemRef.remove();
  await revalidateEquipmentCache();
};

/**
 * Seeds the database with initial equipment data
 */
export const seedEquipment = async (): Promise<void> => {
  if (isMockMode) {
    throw new Error('Cannot seed equipment in mock mode');
  }

  const db = getAdminDatabase();
  const equipmentRef = db.ref('equipment');

  const promises = EQUIPMENT_DATA.map((item) => {
    const itemRef = equipmentRef.child(item.id);
    return itemRef.set({
      ...item,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  });

  await Promise.all(promises);
  await revalidateEquipmentCache();
};

// === Mock Data for Development ===

function getMockEquipment(): Equipment[] {
  return EQUIPMENT_DATA;
}
