'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import AdminDeleteButton from '@/app/admin/components/AdminDeleteButton';
import AdminSection from '@/app/admin/components/AdminSection';
import { adminLedgerClass, adminTextLinkClass } from '@/app/admin/components/admin-ui';
import Badge from '@/app/components/ui/Badge';
import { Button } from '@/app/components/ui/Button';
import type { Equipment, EquipmentPurchase } from '@/app/types/equipment';
import { cn } from '@/app/utils/cn';
import { formatDateShort, pluralize } from '@/app/utils/format';
import { deletePurchaseAction, receivePurchaseAction, setCampaignCountedAction } from '../actions';
import type { CampaignRow } from './ForecastClient';
import PurchaseForm from './PurchaseForm';
import PurchaseImportPanel from './PurchaseImportPanel';

const unitsOf = (purchase: EquipmentPurchase): number => purchase.lines.reduce((sum, l) => sum + l.quantity, 0);

/** "Maillot CX PRO : 4 M, 6 L" per article. */
function detail(purchase: EquipmentPurchase): string[] {
  const articles = new Map<string, string[]>();
  for (const l of purchase.lines) {
    articles.set(l.equipmentName, [...(articles.get(l.equipmentName) ?? []), `${l.quantity} ${l.size}`]);
  }
  return [...articles].map(([name, sizes]) => `${name} : ${sizes.join(', ')}`);
}

type Row = { day: string; purchase: EquipmentPurchase } | { day: string; campaign: CampaignRow };

/** Every order placed with Gobik: typed or imported ones, and the group campaigns of the site. */
export default function PurchaseLedger({
  equipment,
  purchases,
  campaigns,
  today,
}: {
  equipment: Equipment[];
  purchases: EquipmentPurchase[];
  campaigns: CampaignRow[];
  today: string;
}): React.ReactElement {
  const router = useRouter();
  const [receiving, setReceiving] = useState<string | null>(null);

  const rows: Row[] = [
    ...purchases.map((purchase) => ({ day: purchase.orderedAt, purchase })),
    ...campaigns.map((campaign) => ({ day: campaign.orderedAt.slice(0, 10), campaign })),
  ].sort((a, b) => b.day.localeCompare(a.day));

  const receive = async (purchase: EquipmentPurchase): Promise<void> => {
    if (!confirm(`La commande est arrivée ? ${pluralize(unitsOf(purchase), 'pièce')} vont s’ajouter au stock du catalogue.`)) return;
    setReceiving(purchase.id);
    const res = await receivePurchaseAction(purchase.id);
    setReceiving(null);
    if (!res.success) toast.error(res.error);
    else if (res.missed.length > 0) toast.error(`À ajouter au stock à la main : ${res.missed.join(', ')}`);
    else toast.success('Pièces ajoutées au stock');
    router.refresh();
  };

  const [toggling, setToggling] = useState<string | null>(null);
  const setCounted = async (campaign: CampaignRow, counted: boolean): Promise<void> => {
    setToggling(campaign.id);
    const res = await setCampaignCountedAction(campaign.id, counted);
    setToggling(null);
    if (!res.success) toast.error(res.error);
    else toast.success(counted ? 'La commande compte de nouveau.' : 'La commande ne compte plus dans les prévisions. Le stock n’a pas changé.');
    router.refresh();
  };

  return (
    <>
      <AdminSection
        id="commandes-gobik"
        tone="band"
        title="Commandes passées chez Gobik"
        description="Plus l’historique est long, plus les prévisions sont justes. Les commandes groupées du site y sont déjà : ne les ajoutez pas une deuxième fois. Un essai ou une erreur ? Cliquez sur « Ne pas compter »."
      >
        {rows.length === 0 ? (
          <p className="text-sm text-ink-2 dark:text-snow-2">
            Aucune commande enregistrée. Importez un tableau ou ajoutez-les une par une ci-dessous.
          </p>
        ) : (
          <ul className={adminLedgerClass}>
            {rows.map((row) => {
              if ('campaign' in row) {
                const { campaign } = row;
                return (
                  <li key={campaign.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3 text-xs">
                    <span className="w-24 shrink-0 font-bold tabular-nums text-ink dark:text-snow">{formatDateShort(row.day)}</span>
                    <span className="min-w-40 flex-1 text-ink-2 dark:text-snow-2">
                      <Link href={`/admin/commandes/campagnes/${campaign.id}`} className={cn(adminTextLinkClass, 'normal-case')}>
                        {campaign.title}
                      </Link>
                      <span className="block text-ink-3 dark:text-snow-3">Commande groupée du site</span>
                    </span>
                    <span className="font-semibold tabular-nums text-ink dark:text-snow">{pluralize(campaign.units, 'pièce')}</span>
                    {campaign.counted ? (
                      <Badge size="sm" variant={campaign.received ? 'success' : 'warning'}>
                        {campaign.received ? 'Reçue' : 'En route'}
                      </Badge>
                    ) : (
                      <Badge size="sm">Non comptée</Badge>
                    )}
                    <Button
                      type="button"
                      variant="admin-secondary"
                      size="sm"
                      isLoading={toggling === campaign.id}
                      aria-label={`${campaign.counted ? 'Ne pas compter' : 'Compter'} la commande ${campaign.title}`}
                      onClick={() => void setCounted(campaign, !campaign.counted)}
                    >
                      {campaign.counted ? 'Ne pas compter' : 'Compter'}
                    </Button>
                  </li>
                );
              }
              const { purchase } = row;
              const name = purchase.reference ? `la commande ${purchase.reference}` : `la commande du ${formatDateShort(row.day)}`;
              return (
                <li key={purchase.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3 text-xs">
                  <span className="w-24 shrink-0 font-bold tabular-nums text-ink dark:text-snow">{formatDateShort(row.day)}</span>
                  <details className="min-w-40 flex-1 text-ink-2 dark:text-snow-2">
                    <summary className="min-h-6 cursor-pointer font-semibold">
                      {purchase.reference ?? 'Sans référence'}
                    </summary>
                    <ul className="mt-1 space-y-0.5 tabular-nums text-ink-3 dark:text-snow-3">
                      {detail(purchase).map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </details>
                  <span className="font-semibold tabular-nums text-ink dark:text-snow">{pluralize(unitsOf(purchase), 'pièce')}</span>
                  {purchase.status === 'received' ? (
                    <Badge size="sm" variant="success">
                      Reçue
                    </Badge>
                  ) : (
                    <Button
                      type="button"
                      variant="admin-secondary"
                      size="sm"
                      isLoading={receiving === purchase.id}
                      aria-label={`Marquer ${name} comme reçue`}
                      onClick={() => void receive(purchase)}
                    >
                      Reçue
                    </Button>
                  )}
                  <AdminDeleteButton
                    ariaLabel={`Supprimer ${name}`}
                    successMessage="Commande supprimée. Le stock n’a pas changé."
                    onDelete={async () => {
                      const res = await deletePurchaseAction(purchase.id);
                      if (!res.success) throw new Error(res.error);
                    }}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </AdminSection>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <PurchaseImportPanel equipment={equipment} today={today} />
        <PurchaseForm equipment={equipment} today={today} />
      </div>
    </>
  );
}
