import type React from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/app/lib/auth/session';
import { getEquipmentLive } from '@/app/lib/firebase/equipment';
import { getOpenCampaign } from '@/app/lib/firebase/equipment-campaigns';
import { getPaymentSettings } from '@/app/lib/firebase/payment-settings';
import { toPaymentInfo } from '@/app/lib/payments/settings';
import CheckoutClient from './CheckoutClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Bon de commande',
  description: 'Vérifiez votre bon de commande d’équipement et payez par virement.',
};

/** Members only: anonymous visitors go to /login and come back with the same query string. */
export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<React.ReactElement> {
  const session = await getSessionUser();
  if (!session) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(await searchParams)) {
      if (typeof value === 'string') query.set(key, value);
    }
    const target = query.size ? `/checkout?${query}` : '/checkout';
    redirect(`/login?redirect=${encodeURIComponent(target)}`);
  }

  const [equipment, campaign, settings] = await Promise.all([
    getEquipmentLive(),
    getOpenCampaign().catch((error: unknown) => {
      console.error('Failed to fetch the open campaign:', error);
      return null;
    }),
    getPaymentSettings(),
  ]);

  return (
    <CheckoutClient
      memberName={session.name}
      equipment={equipment}
      campaign={
        campaign
          ? { id: campaign.id, title: campaign.title, closesAt: campaign.closesAt, equipmentIds: campaign.equipmentIds }
          : null
      }
      payment={toPaymentInfo(settings)}
    />
  );
}
