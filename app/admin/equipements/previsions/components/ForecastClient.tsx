'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArchiveBoxIcon } from '@heroicons/react/24/outline';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';
import AdminSection from '@/app/admin/components/AdminSection';
import { adminQuietLinkClass, adminTextLinkClass } from '@/app/admin/components/admin-ui';
import type { Equipment, EquipmentPurchase, StockForecastSettings } from '@/app/types/equipment';
import { forecastStock, type StockHistory } from '@/app/lib/shop/stock-forecast';
import { formatDateShort, formatEuro, pluralize } from '@/app/utils/format';
import HistoryNotice from './HistoryNotice';
import ForecastSettings from './ForecastSettings';
import OrderProposal from './OrderProposal';
import PurchaseLedger from './PurchaseLedger';
import StockStatistics from './StockStatistics';

/** A group campaign already sent to Gobik, reduced to a line of the ledger. */
export interface CampaignRow {
  id: string;
  title: string;
  orderedAt: string;
  received: boolean;
  /** False when an admin left it out of the forecast. */
  counted: boolean;
  units: number;
}

export interface ForecastClientProps {
  history: StockHistory;
  initialSettings: StockForecastSettings;
  equipment: Equipment[];
  purchases: EquipmentPurchase[];
  campaigns: CampaignRow[];
  /** Supplier orders the club's numbering skips. */
  missing?: string[];
  /** The club's current day, YYYY-MM-DD. */
  today: string;
}

/** What to order from Gobik, the figures behind it, and the past orders that feed them. */
export default function ForecastClient({
  history,
  initialSettings,
  equipment,
  purchases,
  campaigns,
  missing = [],
  today,
}: ForecastClientProps): React.ReactElement {
  const [settings, setSettings] = useState(initialSettings);
  const forecast = useMemo(
    () => forecastStock(history, settings, new Date(`${today}T12:00:00Z`)),
    [history, settings, today]
  );

  const hasSales = forecast.some((a) => a.sold > 0);
  const units = forecast.reduce((sum, a) => sum + a.toOrder, 0);
  const value = forecast.reduce((sum, a) => sum + a.toOrder * a.price, 0);
  const out = forecast.flatMap((a) => (a.listed ? a.sizes : [])).filter((s) => s.state === 'out').length;
  const orderBy = forecast
    .map((a) => a.orderBy)
    .filter((day): day is string => day !== null)
    .sort()[0];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Prévisions de stock"
        sheet="Prévisions de stock"
        icon={ArchiveBoxIcon}
        description="Ce que le club doit commander chez Gobik pour ne jamais être à court d’une taille."
        legend={
          hasSales
            ? [
                { term: 'À commander', value: pluralize(units, 'pièce'), hint: formatEuro(value) },
                { term: 'En rupture', value: pluralize(out, 'taille') },
                {
                  term: 'Commander avant',
                  value: !orderBy ? '–' : orderBy <= today ? 'Dès maintenant' : formatDateShort(orderBy),
                },
                { term: 'Historique depuis', value: formatDateShort(history.since) },
              ]
            : undefined
        }
        rightExtra={
          <Link href="/admin/equipements" className={adminQuietLinkClass}>
            Catalogue
          </Link>
        }
      />

      {hasSales ? (
        <>
          <HistoryNotice forecast={forecast} unexplained={history.unexplained} missing={missing} today={today} />
          <OrderProposal
            forecast={forecast}
            settings={settings}
            today={today}
            settingsSlot={
              <ForecastSettings
                value={settings}
                saved={initialSettings}
                measuredLeadWeeks={history.measuredLeadWeeks}
                onChange={setSettings}
              />
            }
          />
          <StockStatistics forecast={forecast} today={today} />
        </>
      ) : (
        <AdminSection id="previsions-vides" tone="band" title="Pas encore assez d’historique">
          <p className="max-w-[72ch] text-sm leading-relaxed text-ink-2 dark:text-snow-2">
            {purchases.length > 0
              ? 'Tout ce qui a été acheté est encore en stock : aucune pièce n’est sortie, il n’y a donc rien à prévoir. Vérifiez le stock de chaque article au catalogue.'
              : 'Ajoutez les commandes déjà passées chez Gobik. La page en déduit ce qui sort chaque année, puis la quantité à commander par taille. Les commandes des membres sur le site comptent toutes seules.'}
          </p>
          <p className="mt-4">
            <Link href={purchases.length > 0 ? '/admin/equipements' : '#commandes-gobik'} className={adminTextLinkClass}>
              {purchases.length > 0 ? 'Vérifier le stock' : 'Ajouter les commandes passées'}
            </Link>
          </p>
        </AdminSection>
      )}

      <PurchaseLedger equipment={equipment} purchases={purchases} campaigns={campaigns} today={today} />
    </div>
  );
}
