import type React from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import { getSessionUser } from '@/app/lib/auth/session';
import { getOrdersByMember } from '@/app/lib/firebase/equipment-orders';
import { getEquipmentCampaigns } from '@/app/lib/firebase/equipment-campaigns';
import { getPaymentSettings } from '@/app/lib/firebase/payment-settings';
import { epcPayloadFor, toPaymentInfo } from '@/app/lib/payments/settings';
import OrderCard from './OrderCard';
import EmptyState from '@/app/components/ui/EmptyState';
import { ShoppingBagIcon } from '@heroicons/react/24/outline';
import OrderHowTo from '@/app/components/payments/OrderHowTo';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Mes commandes | CC Saint-Martin Blanmont',
  description: 'Suivi de vos commandes d’équipement : paiement, commande groupée et remise.',
};

export default async function MemberOrdersPage(): Promise<React.ReactElement> {
  const session = await getSessionUser();
  if (!session) redirect('/login?redirect=%2Fprofile%2Fcommandes');

  const [orders, campaigns, settings] = await Promise.all([
    getOrdersByMember(session.id).catch((error: unknown) => {
      console.error('Failed to fetch member orders:', error);
      return null; // shown as an error, not as "no order"
    }),
    getEquipmentCampaigns(),
    getPaymentSettings(),
  ]);
  const campaignById = new Map(campaigns.map((c) => [c.id, c]));
  const payment = toPaymentInfo(settings);

  return (
    <main className="min-h-screen bg-paper transition-colors duration-200 dark:bg-night">
      <SheetHeader
        sheet="Espace membre"
        focus={{ x: 50, y: 50 }}
        title="Mes commandes"
        description="Suivez le paiement, la commande chez Gobik et la remise de votre équipement."
        legend={[
          { term: 'Membre', value: session.name },
          { term: 'Commandes', value: orders ? String(orders.length) : '—' },
          { term: 'Club', value: 'CC Saint-Martin Blanmont' },
        ]}
      />
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
        {!orders ? (
          <p role="alert" className="rounded-lg border border-line bg-white p-6 text-sm font-semibold text-brand-strong dark:border-night-line dark:bg-night-2">
            Impossible de charger les commandes pour le moment. Réessayez plus tard.
          </p>
        ) : orders.length === 0 ? (
          <EmptyState
            icon={ShoppingBagIcon}
            title="Aucune commande pour l’instant"
            headingLevel={2}
            description="Les maillots et l’équipement du club se commandent pendant les campagnes."
            primaryAction={{ label: 'Voir l’équipement', href: '/le-club/equipement' }}
          />
        ) : (
          <ul className="space-y-6">
            {orders.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                campaign={order.campaignId ? campaignById.get(order.campaignId) : null}
                epcPayload={epcPayloadFor(payment, order.totalPrice, order.paymentReference)}
                payment={payment}
              />
            ))}
          </ul>
        )}
        <OrderHowTo showDates contact={payment.contact} />
      </div>
    </main>
  );
}
