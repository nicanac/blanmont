import type { EquipmentCampaign, EquipmentOrder } from '../../types/equipment';
import type { HistoryPlan } from '../shop/history-import';
import { ValidationError } from '../errors';
import { getAdminDatabase } from './admin';
import { isMockMode } from './client';
import { readEquipment } from './equipment';
import { getEquipmentCampaigns } from './equipment-campaigns';
import { readEquipmentOrders } from './equipment-orders';

export interface HistoryState {
  /** Recreated from the files. */
  campaigns: EquipmentCampaign[];
  orders: EquipmentOrder[];
  /** Placed through the site itself. */
  siteCampaigns: EquipmentCampaign[];
}

export async function readHistoryState(): Promise<HistoryState> {
  const [campaigns, orders] = await Promise.all([getEquipmentCampaigns(), readEquipmentOrders()]);
  return {
    campaigns: campaigns.filter((c) => c.imported),
    orders: orders.filter((o) => o.imported),
    siteCampaigns: campaigns.filter((c) => !c.imported),
  };
}

export interface HistoryResult {
  campaigns: number;
  orders: number;
  articles: number;
  sizes: number;
}

/**
 * Writes the plan in one atomic update: everything or nothing. A supplier order already recreated is left as it
 * is, with its member orders. The stock never moves: these pieces came and went before the site counted them.
 */
export async function applyHistory(plan: HistoryPlan): Promise<HistoryResult> {
  if (isMockMode) throw new ValidationError('Import indisponible sans base de données');
  const db = getAdminDatabase();
  const [state, equipment, stored] = await Promise.all([
    readHistoryState(),
    readEquipment(),
    db.ref('equipment').once('value'),
  ]);
  const knownCampaigns = new Set(state.campaigns.map((c) => c.id));
  const knownOrders = new Set(state.orders.map((o) => o.id));
  const campaigns = plan.campaigns.filter((c) => !knownCampaigns.has(c.id));
  const orders = plan.orders.filter((o) => !knownOrders.has(o.id) && !(o.campaignId && knownCampaigns.has(o.campaignId)));

  const used = new Set([
    ...orders.flatMap((o) => o.items.map((item) => item.equipmentId)),
    ...campaigns.flatMap((c) => c.equipmentIds),
  ]);
  const now = new Date().toISOString();
  const updates: Record<string, unknown> = {};
  const articles = plan.newArticles.filter((a) => used.has(a.id) && !equipment.some((e) => e.id === a.id));
  const sizes = plan.newSizes.filter((s) => used.has(s.equipmentId));
  const withSizes = (id: string, current: string[]): string[] => [
    ...new Set([...current, ...sizes.filter((s) => s.equipmentId === id).map((s) => s.size)]),
  ];

  for (const article of articles) {
    updates[`equipment/${article.id}`] = {
      ...article,
      stock: Object.fromEntries(article.sizes.map((size) => [size, 0])),
      createdAt: now,
      updatedAt: now,
    };
  }
  for (const item of equipment) {
    const sizesNow = withSizes(item.id, item.sizes);
    // The built-in catalogue shows only while the database holds no article: keep it beside the first one.
    if (!stored.exists()) updates[`equipment/${item.id}`] = { ...item, sizes: sizesNow };
    else if (sizesNow.length > item.sizes.length) updates[`equipment/${item.id}/sizes`] = sizesNow;
  }
  for (const campaign of campaigns) updates[`equipment-campaigns/${campaign.id}`] = campaign;
  for (const order of orders) updates[`equipment-orders/${order.id}`] = order;

  if (campaigns.length + orders.length > 0) {
    // JSON round-trip drops undefined optional fields, which RTDB refuses.
    await db.ref().update(JSON.parse(JSON.stringify(updates)));
  }
  return {
    campaigns: campaigns.length,
    orders: orders.length,
    articles: campaigns.length + orders.length > 0 ? articles.length : 0,
    sizes: campaigns.length + orders.length > 0 ? sizes.length : 0,
  };
}

/**
 * Takes the recreated orders back out, to import a corrected file. A group order whose step has changed since
 * stays, with its member orders: its units may already be in the stock.
 */
export async function removeHistory(): Promise<{ campaigns: number; orders: number; kept: number }> {
  if (isMockMode) throw new ValidationError('Import indisponible sans base de données');
  const { campaigns, orders } = await readHistoryState();
  const kept = new Set(campaigns.filter((c) => c.updatedAt).map((c) => c.id));
  const goneCampaigns = campaigns.filter((c) => !kept.has(c.id));
  const goneOrders = orders.filter((o) => !(o.campaignId && kept.has(o.campaignId)));
  const updates = Object.fromEntries([
    ...goneCampaigns.map((c) => [`equipment-campaigns/${c.id}`, null]),
    ...goneOrders.map((o) => [`equipment-orders/${o.id}`, null]),
  ]);
  if (Object.keys(updates).length > 0) await getAdminDatabase().ref().update(updates);
  return { campaigns: goneCampaigns.length, orders: goneOrders.length, kept: kept.size };
}
