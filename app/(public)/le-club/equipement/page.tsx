import type React from 'react';
import type { Metadata } from 'next';
import { getSessionUser } from '@/app/lib/auth/session';
import { getEquipmentLive } from '@/app/lib/firebase/equipment';
import { getOpenCampaign } from '@/app/lib/firebase/equipment-campaigns';
import { getPaymentSettings } from '@/app/lib/firebase/payment-settings';
import { toPaymentInfo } from '@/app/lib/payments/settings';
import type { ShopCampaign } from '@/app/lib/shop/availability';
import EquipmentSheet from './EquipmentSheet';

// Stock and the open group order change with every order: never serve this page from a static build.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Équipement officiel',
  description:
    'Maillots, vestes et cuissards officiels du CC Saint-Martin Blanmont : choisissez votre taille, commandez et payez par virement.',
};

export default async function EquipementPage(): Promise<React.ReactElement> {
  const [equipment, openCampaign, session, settings] = await Promise.all([
    getEquipmentLive(),
    getOpenCampaign().catch((error: unknown) => {
      console.error('Failed to fetch the open campaign:', error);
      return null; // the shop still works from the club stock
    }),
    getSessionUser(),
    getPaymentSettings().catch((error: unknown) => {
      console.error('Failed to fetch the payment settings:', error);
      return null; // defaults: pickup place and the treasurer in general
    }),
  ]);
  const payment = toPaymentInfo(settings);
  const campaign: ShopCampaign | null = openCampaign
    ? {
        id: openCampaign.id,
        title: openCampaign.title,
        opensAt: openCampaign.createdAt,
        closesAt: openCampaign.closesAt,
        equipmentIds: openCampaign.equipmentIds,
      }
    : null;

  return <EquipmentSheet equipment={equipment} campaign={campaign} payment={payment} isMember={Boolean(session)} />;
}
