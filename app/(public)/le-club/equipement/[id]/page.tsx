import type React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import Badge from '@/app/components/ui/Badge';
import ProductDetail from '@/app/components/shop/ProductDetail';
import { formatEuro } from '@/app/components/payments/format';
import { getSessionUser } from '@/app/lib/auth/session';
import { getEquipmentById, getEquipmentLive } from '@/app/lib/firebase/equipment';
import { getOpenCampaign } from '@/app/lib/firebase/equipment-campaigns';
import { getPaymentSettings } from '@/app/lib/firebase/payment-settings';
import { toPaymentInfo } from '@/app/lib/payments/settings';
import { isOrderable, type ShopCampaign } from '@/app/lib/shop/availability';
import { cleanDescription } from '@/app/utils/equipment';

// Stock and the open group order change with every order: never serve this page from a static build.
export const dynamic = 'force-dynamic';

function decodeId(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** Search snippet of an article: its own text, completed when it is too short to describe it. */
function equipmentDescription(name: string, text: string): string {
  const club = 'Tenue officielle du CC Saint-Martin Blanmont, commandée par le club.';
  if (!text) return `${name}. ${club}`;
  const own = text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text;
  return own.length >= 50 ? own : `${own.replace(/[.\s]+$/, '')}. ${club}`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const product = await getEquipmentById(decodeId(id));
  if (!product) {
    return { title: 'Article introuvable' };
  }
  return {
    title: `${product.name} · Équipement`,
    description: equipmentDescription(product.name, cleanDescription(product.description)),
  };
}

export default async function EquipementDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  const decodedId = decodeId(id);

  const [equipment, openCampaign, session, settings] = await Promise.all([
    getEquipmentLive(),
    getOpenCampaign().catch((error: unknown) => {
      console.error('Failed to fetch the open campaign:', error);
      return null;
    }),
    getSessionUser(),
    getPaymentSettings().catch((error: unknown) => {
      console.error('Failed to fetch the payment settings:', error);
      return null;
    }),
  ]);

  const product = equipment.find((item) => item.id === decodedId) ?? (await getEquipmentById(decodedId));
  if (!product) {
    notFound();
  }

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
            {session && (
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
        isMember={Boolean(session)}
        paymentContact={payment.contact}
      />
    </div>
  );
}
