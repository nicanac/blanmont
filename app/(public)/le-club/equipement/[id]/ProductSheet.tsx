import React from 'react';
import Link from 'next/link';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import Badge from '@/app/components/ui/Badge';
import ProductDetail from '@/app/components/shop/ProductDetail';
import { formatEuro } from '@/app/components/payments/format';
import type { PaymentInfo } from '@/app/lib/payments/settings';
import { isOrderable, type ShopCampaign } from '@/app/lib/shop/availability';
import type { Equipment } from '@/app/types/equipment';
import { cleanDescription } from '@/app/utils/equipment';

/** One article from data already read: the page and the practice of « Le Brevet » print the same one. */
export default function ProductSheet({
  product,
  equipment,
  campaign,
  payment,
  isMember,
}: {
  product: Equipment;
  equipment: Equipment[];
  campaign: ShopCampaign | null;
  payment: PaymentInfo;
  isMember: boolean;
}): React.ReactElement {
  const orderable = isOrderable(product, campaign);

  return (
    <div className="min-h-screen bg-paper text-ink transition-colors duration-200 dark:bg-night dark:text-snow">
      <SheetHeader
        sheet={`Équipement · ${product.category}`}
        focus={{ x: 55, y: 44 }}
        title={product.name}
        titleBadge={
          !orderable ? (
            <Badge variant="brand-solid">{product.isAvailable ? 'Épuisé' : 'Indisponible'}</Badge>
          ) : undefined
        }
        description={cleanDescription(product.description)}
        legend={[
          { term: 'Catégorie', value: product.category },
          { term: 'Prix à la pièce', value: formatEuro(product.price) },
          { term: 'Distribution club', value: payment.pickupPlace },
        ]}
        actions={
          <>
            <Link
              href="/le-club/equipement"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-line bg-paper px-3.5 py-2 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:bg-paper-2 dark:border-night-line dark:bg-night-2 dark:text-snow dark:hover:bg-night-3"
            >
              <ArrowLeftIcon className="size-4" aria-hidden="true" />
              <span>Tous les articles</span>
            </Link>
            {isMember && (
              <Link
                href="/profile/commandes"
                className="inline-flex min-h-[44px] items-center rounded-md border border-line bg-paper px-3.5 py-2 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:bg-paper-2 dark:border-night-line dark:bg-night-2 dark:text-snow dark:hover:bg-night-3"
              >
                Mes commandes
              </Link>
            )}
          </>
        }
      />

      <ProductDetail
        product={product}
        equipment={equipment}
        campaign={campaign}
        isMember={isMember}
        paymentContact={payment.contact}
      />
    </div>
  );
}
