import React from 'react';
import { readEquipment } from '@/app/lib/firebase/equipment';
import { getEquipmentCampaigns } from '@/app/lib/firebase/equipment-campaigns';
import { clubToday, readEquipmentOrders } from '@/app/lib/firebase/equipment-orders';
import { getEquipmentPurchases, getForecastSettings } from '@/app/lib/firebase/equipment-purchases';
import { missingOrders } from '@/app/lib/shop/history-import';
import { collectStockHistory } from '@/app/lib/shop/stock-forecast';
import type { Equipment, EquipmentCampaign, EquipmentOrder, EquipmentPurchase, StockForecastSettings } from '@/app/types/equipment';
import ForecastClient, { type CampaignRow } from './components/ForecastClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Prévisions de stock · Admin',
  description: 'Ce que le club doit commander chez Gobik pour ne jamais être à court.',
};

async function load(): Promise<{
  equipment: Equipment[];
  orders: EquipmentOrder[];
  campaigns: EquipmentCampaign[];
  purchases: EquipmentPurchase[];
  settings: StockForecastSettings;
}> {
  const [equipment, orders, campaigns, purchases, settings] = await Promise.all([
    readEquipment(),
    readEquipmentOrders(),
    getEquipmentCampaigns(),
    getEquipmentPurchases(),
    getForecastSettings(),
  ]);
  return { equipment, orders, campaigns, purchases, settings };
}

export default async function StockForecastPage(): Promise<React.ReactElement> {
  const data = await load().catch((error: unknown) => {
    console.error('Failed to load the stock forecast:', error);
    return null; // a forecast on partial data would order the wrong sizes
  });
  if (!data) {
    return (
      <p
        role="alert"
        className="rounded-md border border-line bg-paper p-5 text-xs font-semibold text-brand-strong dark:border-night-line dark:bg-night-2 dark:text-brand-soft"
      >
        Impossible de charger les commandes et le stock pour le moment. Réessayez plus tard.
      </p>
    );
  }

  const { equipment, orders, campaigns, purchases, settings } = data;
  // Already counted from the site: listed beside the typed orders so nobody types them again.
  const campaignRows: CampaignRow[] = campaigns
    .filter((c) => c.supplierOrderedAt)
    .map((c) => ({
      id: c.id,
      title: c.title,
      orderedAt: c.supplierOrderedAt as string,
      received: c.status === 'received',
      counted: !c.uncounted,
      units:
        Object.values(c.extraStock ?? {})
          .flatMap((sizes) => Object.values(sizes))
          .reduce((sum, n) => sum + n, 0) +
        orders
          .filter((o) => o.campaignId === c.id && o.status !== 'pending' && o.status !== 'cancelled')
          .flatMap((o) => o.items)
          .reduce((sum, item) => sum + item.quantity, 0),
    }));

  return (
    <ForecastClient
      history={collectStockHistory({ equipment, orders, campaigns, purchases })}
      initialSettings={settings}
      equipment={equipment}
      purchases={purchases}
      campaigns={campaignRows}
      missing={missingOrders(campaignRows.filter((c) => c.counted).map((c) => c.title))}
      today={clubToday()}
    />
  );
}
