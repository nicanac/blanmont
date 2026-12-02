import React from 'react';
import Link from 'next/link';
import MaillotsPageHeader from '../components/MaillotsPageHeader';
import AdminSection from '@/app/admin/components/AdminSection';
import { adminLedgerClass, adminTextLinkClass } from '@/app/admin/components/admin-ui';
import Badge from '@/app/components/ui/Badge';
import { getEquipment } from '@/app/lib/firebase/equipment';
import { getEquipmentCampaigns } from '@/app/lib/firebase/equipment-campaigns';
import { getEquipmentOrders } from '@/app/lib/firebase/equipment-orders';
import CampaignForm from './components/CampaignForm';
import { CAMPAIGN_STATUS_LABELS } from './components/campaign-labels';
import { formatDate } from '../components/format';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Commandes groupées | Administration CC Blanmont',
  description: 'Commandes groupées de maillots chez Gobik.',
};

export default async function AdminCampaignsPage(): Promise<React.ReactElement> {
  const [campaigns, orders, equipment] = await Promise.all([
    getEquipmentCampaigns(),
    getEquipmentOrders(),
    getEquipment(),
  ]);
  const openCount = campaigns.filter((c) => c.status === 'open').length;

  return (
    <div className="space-y-6">
      <MaillotsPageHeader
        initialTab="setup"
        section="campaigns"
        sheet="Commandes groupées"
        title="Commandes groupées"
        legend={[
          { term: 'Campagnes', value: campaigns.length },
          { term: 'Ouvertes', value: openCount },
        ]}
      />

      {/* Dashboard split: the campaigns ledger is the sheet, the creation form sits beside it. */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <AdminSection
          tone="band"
          title="Campagnes"
          description="Ouvrez une campagne, suivez les paiements, puis commandez chez Gobik."
          className="lg:col-span-8"
        >
          {campaigns.length === 0 ? (
            <p className="text-xs text-ink-3 dark:text-snow-3">
              Aucune commande groupée.{' '}
              <Link
                href="#nouvelle-commande-groupee"
                className="font-semibold text-brand-strong hover:underline dark:text-brand-soft"
              >
                Créer la première
              </Link>
              .
            </p>
          ) : (
            <ul className={adminLedgerClass}>
              {campaigns.map((c) => {
                const own = orders.filter((o) => o.campaignId === c.id && o.status !== 'cancelled');
                const paid = own.filter(
                  (o) => o.status === 'paid' || o.status === 'delivered'
                ).length;
                return (
                  <li key={c.id}>
                    {/* The whole row opens the campaign: one tab stop, the « Suivre » cue is not a second link. */}
                    <Link
                      href={`/admin/commandes/campagnes/${c.id}`}
                      className="group grid min-h-11 grid-cols-1 items-center gap-2 py-3 text-xs transition-colors hover:bg-paper-2 sm:grid-cols-[7.5rem_minmax(0,1fr)_auto_auto_auto] sm:gap-4 dark:hover:bg-night-3"
                    >
                      <span className="font-narrow font-bold uppercase tracking-wider tabular-nums text-ink-2 dark:text-snow-2">
                        {formatDate(c.closesAt)}
                      </span>
                      <span className="min-w-0">
                        <span className="block font-bold text-ink dark:text-snow">{c.title}</span>
                        <span className="block tabular-nums text-ink-3 dark:text-snow-3">
                          {c.equipmentIds.length} article{c.equipmentIds.length > 1 ? 's' : ''}
                        </span>
                      </span>
                      <span className="font-semibold tabular-nums text-ink dark:text-snow">
                        {paid} / {own.length} payées
                      </span>
                      <span>
                        <Badge
                          variant={
                            c.status === 'open'
                              ? 'success'
                              : c.status === 'received'
                                ? 'paper'
                                : 'warning'
                          }
                          size="sm"
                        >
                          {CAMPAIGN_STATUS_LABELS[c.status]}
                        </Badge>
                      </span>
                      <span aria-hidden="true" className={adminTextLinkClass}>
                        Suivre
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </AdminSection>

        <CampaignForm
          className="lg:col-span-4"
          equipment={equipment
            .filter((e) => e.isAvailable)
            .map((e) => ({ id: e.id, name: e.name, sizes: e.sizes }))}
        />
      </div>
    </div>
  );
}
