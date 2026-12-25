import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { cn } from '@/app/utils/cn';
import { formatCents } from '@/app/utils/format';
import AdminPageHeader from './AdminPageHeader';
import AdminSection from './AdminSection';
import { adminEyebrowClass, adminLedgerClass } from './admin-ui';
import { ADMIN_SECTIONS, type AdminSectionId } from '@/app/constants/admin-sections';
import type { SheetLegendRow } from '@/app/components/carte/SheetHeader';
import type { DelegatedDashboardData } from '../lib/delegated-dashboard-data';
import {
  AffiliationCard,
  BankCard,
  CampaignCard,
  InboxCard,
  StockCard,
  TreasuryBand,
  UnpaidCard,
} from './dashboard/TreasuryPanels';

const NO_PANELS: DelegatedDashboardData = { treasury: null, stock: null, inbox: null, affiliations: null };

/**
 * Dashboard for a non-admin role (docs/admin-rbac.md). Each section the role holds brings its own
 * panel, read on the server for that section only (delegated-dashboard-data.ts): the Trésorier
 * (commandes, equipements) gets the cash book, the bank queue, the open campaign and the stock; a
 * role with contacts gets its unread messages; a role with affiliations (Trésorier, Secrétaire by
 * default) gets the bulletins to handle, also counted in the header. No club-wide figure of another section is read or
 * shown. The section index closes the page, grouped as in the sidebar.
 */
export default function DelegatedDashboard({
  sections,
  denied,
  data = NO_PANELS,
  invite,
}: {
  sections: AdminSectionId[];
  denied: boolean;
  data?: DelegatedDashboardData;
  /** « Le Brevet du comité », under the header. */
  invite?: React.ReactNode;
}): React.ReactElement {
  const mine = ADMIN_SECTIONS.filter((s) => sections.includes(s.id));
  // Sidebar order: ADMIN_SECTIONS is already grouped.
  const groups = [...new Set(mine.map((s) => s.group))];
  const { treasury, stock, inbox, affiliations } = data;

  const legend: SheetLegendRow[] = [
    ...(treasury
      ? [
          { term: 'À encaisser', value: formatCents(treasury.toCollect.cents) },
          { term: 'À rapprocher', value: treasury.bank.unmatchedCount },
          { term: 'À remettre', value: treasury.toHandOver.count },
        ]
      : [{ term: 'Sections ouvertes', value: mine.length }]),
    ...(affiliations ? [{ term: 'Bulletins à traiter', value: affiliations.newCount + affiliations.paidCount }] : []),
  ];

  const cards = [
    treasury && <UnpaidCard key="unpaid" t={treasury} />,
    affiliations && <AffiliationCard key="affiliations" a={affiliations} />,
    treasury && <BankCard key="bank" t={treasury} />,
    treasury && <CampaignCard key="campaign" t={treasury} />,
    stock && <StockCard key="stock" s={stock} />,
    inbox && <InboxCard key="inbox" inbox={inbox} />,
  ].filter(Boolean);

  return (
    <div className="space-y-6">
      <AdminPageHeader sheet="Quartier Général" title="Tableau de bord" legend={legend} />

      {invite}

      {denied && (
        <p
          role="status"
          className="rounded-md border border-ambre/40 bg-ambre/10 px-4 py-3 text-sm text-ink dark:text-snow"
        >
          Cette page n’est pas ouverte à votre rôle. Un administrateur peut changer cela dans « Accès &amp; rôles ».
        </p>
      )}

      {treasury && <TreasuryBand t={treasury} />}

      {cards.length > 0 && <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-2">{cards}</div>}

      <AdminSection
        tone="band"
        title="Vos sections"
        description="Les parties de l’administration ouvertes à votre rôle."
      >
        <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map((group) => (
            <div key={group} className="space-y-1.5">
              <h3 className={adminEyebrowClass}>{group}</h3>
              <ul className={cn(adminLedgerClass, 'text-xs')}>
                {mine
                  .filter((s) => s.group === group)
                  .map((s) => (
                    <li key={s.id}>
                      <Link
                        href={s.pages[0]}
                        className="group flex min-h-11 items-center justify-between gap-3 py-2 font-semibold text-ink transition-colors hover:text-brand-strong dark:text-snow dark:hover:text-brand-soft"
                      >
                        <span>{s.label}</span>
                        <ArrowRightIcon
                          className="h-3.5 w-3.5 shrink-0 text-ink-3 group-hover:text-brand"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      </AdminSection>
    </div>
  );
}
