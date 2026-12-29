'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  ArrowDownTrayIcon,
  ExclamationTriangleIcon,
  UserGroupIcon,
} from '@heroicons/react/24/outline';
import MaillotsPageHeader from '../../components/MaillotsPageHeader';
import { Button } from '@/app/components/ui/Button';
import Badge from '@/app/components/ui/Badge';
import AdminSection from '@/app/admin/components/AdminSection';
import {
  adminCardTitleClass,
  adminEyebrowClass,
  adminLedgerClass,
  adminRowClass,
  adminTableClass,
  adminTableFrameClass,
  adminTbodyClass,
  adminTdClass,
  adminTextLinkClass,
  adminTheadClass,
  adminThClass,
} from '@/app/admin/components/admin-ui';
import { cn } from '@/app/utils/cn';
import type { SizeMatrix } from '@/app/lib/firebase/equipment-campaigns';
import { formatPaymentReference } from '@/app/lib/payments/ogm';
import type { CampaignStatus, EquipmentCampaign, EquipmentOrder } from '@/app/types/equipment';
import { downloadCsv, formatDate, formatEuro } from '../../components/format';
import { markCampaignOrderDeliveredAction, transitionCampaignAction } from '../actions';
import { CAMPAIGN_STATUS_LABELS } from './campaign-labels';
import { articleLabels, sizeGrid } from './size-grid';
import { HeatGrid } from '@/app/components/carte/HeatGrid';

const STEPS: CampaignStatus[] = ['open', 'closed', 'ordered', 'received'];

const NEXT_LABELS: Record<'closed' | 'ordered' | 'received', string> = {
  closed: 'Clôturer la commande',
  ordered: 'Marquer commandée chez Gobik',
  received: 'Marquer reçue',
};

/**
 * Day the orders were closed. Older campaigns only hold the planned day, which is left out when it falls
 * after the next step: the campaign was closed earlier, on a day nobody recorded.
 */
function closedOn(campaign: EquipmentCampaign): string | undefined {
  if (campaign.closedAt) return campaign.closedAt;
  const nextStep = campaign.supplierOrderedAt ?? campaign.receivedAt ?? campaign.updatedAt;
  return !nextStep || Date.parse(campaign.closesAt) <= Date.parse(nextStep) ? campaign.closesAt : undefined;
}

export default function CampaignDetail({
  campaign,
  matrix,
  toHandOver,
  gobikReferences,
}: {
  campaign: EquipmentCampaign;
  matrix: SizeMatrix;
  toHandOver: EquipmentOrder[];
  /** equipmentId -> Gobik reference (falls back to the product name) */
  gobikReferences: Record<string, string>;
}): React.ReactElement {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const current = STEPS.indexOf(campaign.status);
  const next = STEPS[current + 1] as 'closed' | 'ordered' | 'received' | undefined;
  const stepDates: Record<CampaignStatus, string | undefined> = {
    open: campaign.createdAt,
    closed: current >= 1 ? closedOn(campaign) : undefined,
    ordered: campaign.supplierOrderedAt,
    received: campaign.receivedAt,
  };
  const totals = matrix.lines.reduce(
    (t, l) => ({
      members: t.members + l.members,
      extra: t.extra + l.extra,
      total: t.total + l.total,
    }),
    { members: 0, extra: 0, total: 0 }
  );

  const act = async (
    key: string,
    call: () => Promise<{ success: boolean; error?: string }>,
    done: string
  ): Promise<void> => {
    setBusy(key);
    const res = await call();
    setBusy(null);
    if (!res.success) {
      toast.error(res.error || 'Action impossible');
      return;
    }
    toast.success(done);
    router.refresh();
  };

  const advance = async (): Promise<void> => {
    if (!next) return;
    if (
      next === 'received' &&
      !window.confirm(
        'Marquer la commande comme reçue ? Les unités supplémentaires seront ajoutées au stock du club.'
      )
    )
      return;
    await act(
      'step',
      () => transitionCampaignAction(campaign.id, next),
      `Statut : ${CAMPAIGN_STATUS_LABELS[next]}`
    );
  };

  const exportCsv = (): void =>
    downloadCsv(`commande-gobik-${campaign.id}.csv`, [
      ['Article', 'Référence Gobik', 'Taille', 'Quantité'],
      ...matrix.lines
        .filter((l) => l.total > 0)
        .map((l) => [labelOf(l.equipmentId), gobikReferences[l.equipmentId] ?? '', l.size, l.total]),
    ]);

  const unpaidCount = matrix.unpaidOrders.length;
  const grid = sizeGrid(matrix.lines);
  const labelOf = articleLabels(matrix.lines, gobikReferences);

  return (
    <div className="space-y-6">
      <MaillotsPageHeader
        variant="compact"
        backHref="/admin/commandes/campagnes"
        backLabel="Commandes groupées"
        initialTab="order"
        sheet="Commande groupée"
        title={campaign.title}
        badge={{ icon: UserGroupIcon, label: CAMPAIGN_STATUS_LABELS[campaign.status] }}
        description={
          current >= 1 && closedOn(campaign)
            ? `Clôturée le ${formatDate(closedOn(campaign))}`
            : `Clôture prévue le ${formatDate(campaign.closesAt)}`
        }
      />

      {/* Dashboard split: what to order (and, once received, what to hand over) is the sheet; the
          progress with its next step and the unpaid warning sit beside it. */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <AdminSection
            id="matrix"
            tone="band"
            flush
            title="À commander chez Gobik"
            description="Commandes payées et unités pour le stock du club, par article et par taille."
            aside={
              <button
                type="button"
                onClick={exportCsv}
                disabled={matrix.lines.length === 0}
                className={cn(
                  adminTextLinkClass,
                  'min-h-11 cursor-pointer disabled:cursor-default disabled:opacity-50 sm:min-h-0'
                )}
              >
                <ArrowDownTrayIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Exporter CSV</span>
              </button>
            }
          >
            {matrix.lines.length === 0 ? (
              <p className="px-5 py-6 text-xs text-ink-3 dark:text-snow-3">
                Aucune commande payée pour le moment.
              </p>
            ) : (
              <>
                {/* The run of sizes per article, shaded by quantity: the supplier order at a glance.
                    The count is printed in every cell; the table below keeps members vs club stock. */}
                <div className="border-b border-line px-5 py-4 dark:border-night-line">
                  <HeatGrid
                    caption="Unités à commander par article et par taille"
                    ink="hydro"
                    rows={grid.articles.map((a) => ({ key: a.id, label: labelOf(a.id) }))}
                    cols={grid.sizes.map((size) => ({ key: size, label: size }))}
                    value={grid.value}
                    cellLabel={(r, c, n) =>
                      `${r.label}, taille ${c.label} : ${n} unité${n > 1 ? 's' : ''} à commander`
                    }
                  />
                </div>
                {/* Phones: one row per line so the number to order (Total) is never scrolled off-screen. */}
                <ul className={cn(adminLedgerClass, 'sm:hidden')}>
                  {matrix.lines.map((l) => (
                    <li
                      key={`${l.equipmentId}-${l.size}`}
                      className="flex items-start justify-between gap-4 px-5 py-3 text-xs tabular-nums text-ink dark:text-snow"
                    >
                      <div className="min-w-0">
                        <p className="font-bold">{labelOf(l.equipmentId)}</p>
                        <p className="text-ink-3 dark:text-snow-3">
                          Taille {l.size} · {l.members} membre{l.members > 1 ? 's' : ''} · stock
                          club {l.extra}
                        </p>
                      </div>
                      <p className="shrink-0 text-right">
                        <span className={cn(adminEyebrowClass, 'block')}>Total</span>
                        <span className="font-semiwide text-lg font-bold">{l.total}</span>
                      </p>
                    </li>
                  ))}
                  <li className="flex items-center justify-between gap-4 border-t border-ink px-5 py-3 text-xs font-bold tabular-nums text-ink dark:border-snow dark:text-snow">
                    <span>Total</span>
                    <span className="text-right">
                      {totals.members} membres · {totals.extra} stock ·{' '}
                      <span className="font-semiwide text-lg">{totals.total}</span>
                    </span>
                  </li>
                </ul>
                <div className={cn(adminTableFrameClass, 'hidden sm:block')}>
                  <table className={adminTableClass}>
                    <thead className={adminTheadClass}>
                      <tr>
                        <th scope="col" className={adminThClass}>
                          Article
                        </th>
                        <th scope="col" className={adminThClass}>
                          Taille
                        </th>
                        <th scope="col" className={cn(adminThClass, 'text-right')}>
                          Membres
                        </th>
                        <th scope="col" className={cn(adminThClass, 'text-right')}>
                          Stock club
                        </th>
                        <th scope="col" className={cn(adminThClass, 'text-right')}>
                          Total
                        </th>
                      </tr>
                    </thead>
                    <tbody className={cn(adminTbodyClass, 'tabular-nums text-ink dark:text-snow')}>
                      {matrix.lines.map((l) => (
                        <tr key={`${l.equipmentId}-${l.size}`} className={adminRowClass}>
                          <th scope="row" className={cn(adminTdClass, 'text-left font-bold')}>
                            {labelOf(l.equipmentId)}
                          </th>
                          <td className={adminTdClass}>{l.size}</td>
                          <td className={cn(adminTdClass, 'text-right')}>{l.members}</td>
                          <td className={cn(adminTdClass, 'text-right')}>{l.extra}</td>
                          <td className={cn(adminTdClass, 'text-right font-bold')}>{l.total}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t border-ink text-xs font-bold tabular-nums text-ink dark:border-snow dark:text-snow">
                      <tr>
                        <th scope="row" colSpan={2} className={cn(adminTdClass, 'text-left')}>
                          Total
                        </th>
                        <td className={cn(adminTdClass, 'text-right')}>{totals.members}</td>
                        <td className={cn(adminTdClass, 'text-right')}>{totals.extra}</td>
                        <td className={cn(adminTdClass, 'text-right font-semiwide text-sm')}>
                          {totals.total}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </>
            )}
          </AdminSection>

          {campaign.status === 'received' && (
            <AdminSection id="handover" tone="band" title="Remise aux membres">
              {toHandOver.length === 0 ? (
                <p className="text-xs text-ink-3 dark:text-snow-3">
                  Aucune commande payée à remettre.
                </p>
              ) : (
                <ul className={adminLedgerClass}>
                  {toHandOver.map((o) => (
                    <li
                      key={o.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                    >
                      <span className="min-w-0 text-ink-3 dark:text-snow-3">
                        <span className="block font-bold text-ink dark:text-snow">
                          {o.memberName}
                        </span>
                        {o.items
                          .map((it) => `${it.quantity} × ${it.equipmentName} (${it.size})`)
                          .join(', ')}
                      </span>
                      {o.status === 'delivered' ? (
                        <Badge variant="success" size="sm" className="tabular-nums">
                          {o.deliveredAt ? `Remis le ${formatDate(o.deliveredAt)}` : 'Remis'}
                        </Badge>
                      ) : (
                        <Button
                          size="sm"
                          variant="admin-secondary"
                          isLoading={busy === o.id}
                          aria-label={`Marquer la commande de ${o.memberName} comme remise`}
                          onClick={() =>
                            act(
                              o.id,
                              () => markCampaignOrderDeliveredAction(o.id),
                              'Commande remise'
                            )
                          }
                        >
                          Remis
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </AdminSection>
          )}
        </div>

        <div className="space-y-6 lg:col-span-4">
          <AdminSection id="stepper" title="Avancement">
            {/* Four steps down the card, the current one marked; the next step is the one red action. */}
            <ol className="space-y-3">
              {STEPS.map((step, i) => (
                <li
                  key={step}
                  aria-current={i === current ? 'step' : undefined}
                  className={cn(
                    'border-l-2 pl-3',
                    i <= current ? 'border-brand' : 'border-line dark:border-night-line'
                  )}
                >
                  <span
                    className={cn(
                      'block font-narrow text-xs font-bold uppercase tracking-wider',
                      i <= current ? 'text-ink dark:text-snow' : 'text-ink-3 dark:text-snow-3'
                    )}
                  >
                    {CAMPAIGN_STATUS_LABELS[step]}
                  </span>
                  <span className="block min-h-4 text-xs tabular-nums text-ink-3 dark:text-snow-3">
                    {i <= current ? formatDate(stepDates[step]) : ''}
                  </span>
                </li>
              ))}
            </ol>
            {next && (
              <Button
                variant="admin-primary"
                isLoading={busy === 'step'}
                onClick={advance}
                className="mt-5 w-full"
              >
                {NEXT_LABELS[next]}
              </Button>
            )}
          </AdminSection>

          {unpaidCount > 0 && (
            <section
              role="status"
              aria-labelledby="unpaid-title"
              className="rounded-md border border-ambre/40 bg-paper p-5 text-xs dark:border-ambre/30 dark:bg-night-2"
            >
              <h2
                id="unpaid-title"
                className={cn(
                  adminCardTitleClass,
                  'flex items-start gap-2 border-b border-line pb-3 dark:border-night-line'
                )}
              >
                <ExclamationTriangleIcon
                  className="h-4 w-4 shrink-0 text-ambre-ink dark:text-ambre"
                  aria-hidden="true"
                />
                <span>
                  {unpaidCount} commande{unpaidCount > 1 ? 's' : ''} non payée
                  {unpaidCount > 1 ? 's' : ''} (non incluse{unpaidCount > 1 ? 's' : ''} dans le
                  tableau)
                </span>
              </h2>
              <ul className={adminLedgerClass}>
                {matrix.unpaidOrders.map((o) => (
                  <li key={o.id} className="py-2.5 tabular-nums text-ink dark:text-snow">
                    {o.memberName} · {formatEuro(o.totalPrice)}
                    {o.paymentReference && ` · ${formatPaymentReference(o.paymentReference)}`}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
