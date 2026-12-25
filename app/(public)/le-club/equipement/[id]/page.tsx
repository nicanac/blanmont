import type React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getSessionUser } from '@/app/lib/auth/session';
import { getEquipmentById, getEquipmentLive } from '@/app/lib/firebase/equipment';
import { getOpenCampaign } from '@/app/lib/firebase/equipment-campaigns';
import { getPaymentSettings } from '@/app/lib/firebase/payment-settings';
import { toPaymentInfo } from '@/app/lib/payments/settings';
import type { ShopCampaign } from '@/app/lib/shop/availability';
import { cleanDescription } from '@/app/utils/equipment';
import ProductSheet from './ProductSheet';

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

  return (
    <ProductSheet
      product={product}
      equipment={equipment}
      campaign={campaign}
      payment={payment}
      isMember={Boolean(session)}
    />
  );
}
