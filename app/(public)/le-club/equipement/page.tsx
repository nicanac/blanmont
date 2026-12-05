import type React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import { getSessionUser } from '@/app/lib/auth/session';
import { getEquipmentLive } from '@/app/lib/firebase/equipment';
import { getOpenCampaign } from '@/app/lib/firebase/equipment-campaigns';
import { getPaymentSettings } from '@/app/lib/firebase/payment-settings';
import { toPaymentInfo } from '@/app/lib/payments/settings';
import { pluralize } from '@/app/utils/format';
import type { ShopCampaign } from '@/app/lib/shop/availability';
import EquipmentCatalogue from './EquipmentCatalogue';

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

  return (
    <main className="min-h-screen bg-paper text-ink transition-colors duration-200 dark:bg-night dark:text-snow">
      <SheetHeader
        sheet="Équipement officiel"
        focus={{ x: 55, y: 44 }}
        title="Tenues et équipements"
        description="Portez les couleurs du CC Saint-Martin Blanmont. Choisissez votre taille, remplissez votre bon de commande et payez par virement : la commande est suivie dans votre profil."
        legend={[
          { term: 'Catalogue officiel', value: pluralize(equipment.length, 'article') },
          { term: 'Partenaire technique', value: 'Gobik (Espagne)' },
          { term: 'Distribution club', value: payment.pickupPlace },
        ]}
        actions={
          session ? (
            <Link
              href="/profile/commandes"
              className="inline-flex min-h-[44px] items-center rounded-md border border-line bg-paper px-3.5 py-2 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:bg-paper-2 dark:border-night-line dark:bg-night-2 dark:text-snow dark:hover:bg-night-3"
            >
              Mes commandes
            </Link>
          ) : undefined
        }
      />
      <EquipmentCatalogue
        equipment={equipment}
        campaign={campaign}
        isMember={Boolean(session)}
        paymentContact={payment.contact}
      />
    </main>
  );
}
