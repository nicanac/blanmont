import React from 'react';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';
import { readEquipment } from '@/app/lib/firebase/equipment';
import { readEquipmentOrders } from '@/app/lib/firebase/equipment-orders';
import { articlesToCount, readCount } from '@/app/lib/shop/stock-count';
import StockCountClient from './StockCountClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Compter le stock · Admin',
  description: 'Mettre à jour en une fois les pièces en stock de tout le catalogue.',
};

export default async function StockCountPage({
  searchParams,
}: {
  searchParams: Promise<{ compte?: string | string[] }>;
}): Promise<React.ReactElement> {
  const { compte } = await searchParams;
  const [equipment, orders] = await Promise.all([readEquipment(), readEquipmentOrders()]);
  const articles = articlesToCount(equipment, orders);
  return (
    <div className="space-y-6 pb-16">
      <AdminPageHeader
        variant="compact"
        backHref="/admin/equipements"
        backLabel="Retour au catalogue"
        title="Compter le stock"
        description="Indiquez les pièces présentes dans l’armoire, taille par taille. Rien ne change avant l’enregistrement."
      />
      <StockCountClient articles={articles} proposed={readCount(typeof compte === 'string' ? compte : undefined, articles)} />
    </div>
  );
}
