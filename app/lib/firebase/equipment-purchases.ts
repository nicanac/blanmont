import { createHash } from 'node:crypto';
import type { EquipmentPurchase, StockForecastSettings } from '../../types/equipment';
import { DEFAULT_FORECAST_SETTINGS, StockForecastSettingsSchema } from '../shop/stock-forecast';
import { NotFoundError, ValidationError } from '../errors';
import { getAdminDatabase } from './admin';
import { isMockMode, snapshotToArray } from './client';
import { adjustEquipmentStock } from './equipment';
import { clubToday } from './equipment-orders';
import { updateRecord } from './update-record';

/** In-memory store used when Firebase is not configured (local dev / tests). */
export const MOCK_EQUIPMENT_PURCHASES: EquipmentPurchase[] = [];
let mockSettings: StockForecastSettings | null = null;

const PURCHASES_PATH = 'equipment-purchases';
const SETTINGS_PATH = 'settings/stock-forecast';

export type NewEquipmentPurchase = Omit<EquipmentPurchase, 'id' | 'createdAt' | 'updatedAt'>;

/** All supplier orders, newest first. Throws when the read fails: a forecast without them would be wrong. */
export async function getEquipmentPurchases(): Promise<EquipmentPurchase[]> {
  const purchases = isMockMode
    ? [...MOCK_EQUIPMENT_PURCHASES]
    : snapshotToArray<EquipmentPurchase>(await getAdminDatabase().ref(PURCHASES_PATH).once('value'));
  return purchases.sort((a, b) => b.orderedAt.localeCompare(a.orderedAt));
}

/**
 * The same order always gets the same id: its day and its reference or, without one, its content. Importing a
 * file twice, or clicking twice, adds nothing.
 */
export function purchaseId({ orderedAt, reference, lines }: NewEquipmentPurchase): string {
  const content = lines.map((l) => `${l.equipmentId}|${l.size}|${l.quantity}`).sort().join('\n');
  const hash = createHash('sha256').update(reference?.trim().toLowerCase() || content).digest('hex');
  return `purchase_${orderedAt}_${hash.slice(0, 10)}`;
}

/** Records a supplier order. Never touches the stock. Returns false when it is already recorded. */
export async function createEquipmentPurchase(data: NewEquipmentPurchase): Promise<boolean> {
  const id = purchaseId(data);
  // JSON round-trip drops undefined optional fields, which RTDB refuses.
  const record: EquipmentPurchase = JSON.parse(
    JSON.stringify({ ...data, id, createdAt: new Date().toISOString() })
  );
  if (isMockMode) {
    if (MOCK_EQUIPMENT_PURCHASES.some((p) => p.id === id)) return false;
    MOCK_EQUIPMENT_PURCHASES.push(record);
    return true;
  }
  const { committed } = await getAdminDatabase()
    .ref(`${PURCHASES_PATH}/${id}`)
    .transaction((current: EquipmentPurchase | null) => (current === null ? record : undefined));
  return committed;
}

/**
 * ordered → received, today: the units join the club stock, once even if two officers click together (the
 * status guard runs in the transaction). Returns the lines that could not be added (article deleted since).
 */
export async function receiveEquipmentPurchase(id: string): Promise<string[]> {
  const purchase = await updateRecord(MOCK_EQUIPMENT_PURCHASES, PURCHASES_PATH, id, (current): EquipmentPurchase => {
    if (current.status !== 'ordered') throw new ValidationError('Cette commande est déjà reçue');
    return { ...current, status: 'received', receivedAt: clubToday(), updatedAt: new Date().toISOString() };
  });
  if (!purchase) throw new NotFoundError('Commande introuvable');

  const missed: string[] = [];
  for (const { equipmentId, equipmentName, size, quantity } of purchase.lines) {
    if (!(await adjustEquipmentStock(equipmentId, size, quantity))) {
      missed.push(`${quantity} × ${equipmentName} (${size})`);
    }
  }
  return missed;
}

/** Forgets a supplier order typed by mistake. The stock stays as it is. */
export async function deleteEquipmentPurchase(id: string): Promise<void> {
  if (isMockMode) {
    const index = MOCK_EQUIPMENT_PURCHASES.findIndex((p) => p.id === id);
    if (index >= 0) MOCK_EQUIPMENT_PURCHASES.splice(index, 1);
    return;
  }
  await getAdminDatabase().ref(`${PURCHASES_PATH}/${id}`).remove();
}

/** The saved settings, or the defaults while there are none (or they no longer fit the schema). */
export async function getForecastSettings(): Promise<StockForecastSettings> {
  const saved: unknown = isMockMode
    ? mockSettings
    : (await getAdminDatabase().ref(SETTINGS_PATH).once('value')).val();
  const parsed = StockForecastSettingsSchema.safeParse(saved);
  return parsed.success ? parsed.data : DEFAULT_FORECAST_SETTINGS;
}

export async function saveForecastSettings(settings: StockForecastSettings): Promise<void> {
  if (isMockMode) {
    mockSettings = settings;
    return;
  }
  await getAdminDatabase().ref(SETTINGS_PATH).set(settings);
}
