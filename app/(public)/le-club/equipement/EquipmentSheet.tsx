import React from 'react';
import Link from 'next/link';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import type { PaymentInfo } from '@/app/lib/payments/settings';
import type { ShopCampaign } from '@/app/lib/shop/availability';
import type { Equipment } from '@/app/types/equipment';
import { pluralize } from '@/app/utils/format';
import EquipmentCatalogue from './EquipmentCatalogue';

/** The shop from data already read: the page and the practice of « Le Brevet » print the same one. */
export default function EquipmentSheet({
  equipment,
  campaign,
  payment,
  isMember,
}: {
  equipment: Equipment[];
  campaign: ShopCampaign | null;
  payment: PaymentInfo;
  isMember: boolean;
}): React.ReactElement {
  return (
    <div className="min-h-screen bg-paper text-ink transition-colors duration-200 dark:bg-night dark:text-snow">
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
          isMember ? (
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
        isMember={isMember}
        paymentContact={payment.contact}
      />
    </div>
  );
}
