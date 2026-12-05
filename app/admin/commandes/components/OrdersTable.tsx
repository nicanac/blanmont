'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { TrashIcon, ArrowDownTrayIcon } from '@heroicons/react/24/outline';
import MaillotsPageHeader from './MaillotsPageHeader';
import OrderPipeline from './OrderPipeline';
import AdminSection from '@/app/admin/components/AdminSection';
import FilterChips from '@/app/admin/components/FilterChips';
import { adminRowActionClass } from '@/app/admin/components/AdminRowActions';
import { adminLedgerClass, adminTextLinkClass } from '@/app/admin/components/admin-ui';
import { cn } from '@/app/utils/cn';
import Badge, { type BadgeVariant } from '@/app/components/ui/Badge';
import { Button } from '@/app/components/ui/Button';
import { formatPaymentReference } from '@/app/lib/payments/ogm';
import { EquipmentOrder, EquipmentOrderStatus } from '@/app/types/equipment';
import {
  cancelOrderAction,
  deleteOrderAction,
  markOrderDeliveredAction,
  markOrderPaidAction,
} from '../actions';
import { downloadCsv, formatDate, formatEuro, STATUS_LABELS } from './format';

const STATUS_VARIANTS: Record<EquipmentOrderStatus, BadgeVariant> = {
  pending: 'warning',
  paid: 'success',
  confirmed: 'brand',
  delivered: 'paper',
  cancelled: 'outline',
};

type Filter = EquipmentOrderStatus | 'all';

/** Allowed next statuses per status, computed on the server from canTransitionOrder. */
export type OrderTransitions = Record<EquipmentOrderStatus, EquipmentOrderStatus[]>;

const todayInBrussels = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date());

export default function OrdersTable({
  initialOrders,
  transitions,
}: {
  initialOrders: EquipmentOrder[];
  transitions: OrderTransitions;
}): React.ReactElement {
  const [orders, setOrders] = useState<EquipmentOrder[]>(initialOrders);
  const [filter, setFilter] = useState<Filter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const visible = useMemo(
    () => (filter === 'all' ? orders : orders.filter((o) => o.status === filter)),
    [orders, filter]
  );
  const pending = orders.filter((o) => o.status === 'pending');
  const pendingTotal = pending.reduce((sum, o) => sum + o.totalPrice, 0);
  const filters: Filter[] = ['all', 'pending', 'paid', 'delivered', 'cancelled'];
  if (orders.some((o) => o.status === 'confirmed')) filters.splice(3, 0, 'confirmed');

  const run = async (
    order: EquipmentOrder,
    action: (id: string) => Promise<{ success: boolean; error?: string }>,
    patch: Partial<EquipmentOrder>,
    done: string
  ): Promise<void> => {
    setBusyId(order.id);
    const res = await action(order.id);
    setBusyId(null);
    if (!res.success) {
      toast.error(res.error || 'Mise à jour impossible');
      return;
    }
    setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, ...patch } : o)));
    toast.success(done);
  };

  const handlePaid = (o: EquipmentOrder): Promise<void> =>
    run(
      o,
      markOrderPaidAction,
      { status: 'paid', paidAt: todayInBrussels() },
      'Commande marquée payée'
    );

  const handleDelivered = (o: EquipmentOrder): Promise<void> =>
    run(
      o,
      markOrderDeliveredAction,
      { status: 'delivered', deliveredAt: new Date().toISOString() },
      'Commande remise'
    );

  const handleCancel = async (o: EquipmentOrder): Promise<void> => {
    const refund =
      o.status === 'paid' || o.status === 'confirmed'
        ? ' Cette commande est déjà payée : remboursement à faire hors application.'
        : '';
    if (!window.confirm(`Annuler la commande de ${o.memberName} ?${refund}`)) return;
    await run(
      o,
      cancelOrderAction,
      { status: 'cancelled', cancelledAt: new Date().toISOString() },
      'Commande annulée'
    );
  };

  const handleDelete = async (order: EquipmentOrder): Promise<void> => {
    if (!window.confirm(`Supprimer définitivement la commande de ${order.memberName} ?`)) return;
    setBusyId(order.id);
    const res = await deleteOrderAction(order.id);
    setBusyId(null);
    if (!res.success) {
      toast.error(res.error || 'Suppression impossible');
      return;
    }
    setOrders((prev) => prev.filter((o) => o.id !== order.id));
    toast.success('Commande supprimée');
  };

  const handleExport = (): void =>
    downloadCsv('commandes-equipement.csv', [
      [
        'Date',
        'Nom',
        'Email',
        'Téléphone',
        'Article',
        'Taille',
        'Quantité',
        'Total',
        'Statut',
        'Référence',
        'Payé le',
        'Remis le',
        'Remarques',
      ],
      ...orders.flatMap((o) =>
        o.items.map((it) => [
          o.createdAt.slice(0, 10),
          o.memberName,
          o.memberEmail,
          o.memberPhone,
          it.equipmentName,
          it.size,
          it.quantity,
          o.totalPrice,
          STATUS_LABELS[o.status],
          o.paymentReference ? formatPaymentReference(o.paymentReference) : '',
          o.paidAt,
          o.deliveredAt?.slice(0, 10),
          o.notes,
        ])
      ),
    ]);

  const statusCount = (f: Filter): number =>
    f === 'all' ? orders.length : orders.filter((o) => o.status === f).length;
  const toHandOver = orders.filter((o) => o.status === 'paid' || o.status === 'confirmed').length;

  return (
    <div className="space-y-6">
      <MaillotsPageHeader
        initialTab="payments"
        section="orders"
        sheet="Commandes"
        title="Commandes Équipement"
        legend={[
          { term: 'Commandes', value: orders.length },
          {
            term: 'À payer',
            value: (
              <span className={pending.length > 0 ? 'text-ambre-ink dark:text-ambre' : undefined}>
                {formatEuro(pendingTotal)}
              </span>
            ),
            hint: `${pending.length} commande${pending.length > 1 ? 's' : ''}`,
          },
          { term: 'À remettre', value: toHandOver },
        ]}
      />

      <AdminSection
        tone="band"
        title="Registre des commandes"
        aside={
          <button
            type="button"
            onClick={handleExport}
            className={cn(adminTextLinkClass, 'min-h-11 cursor-pointer sm:min-h-0')}
          >
            <ArrowDownTrayIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Exporter CSV</span>
          </button>
        }
      >
        {/* The whole register at a glance: orders per status with the euros at each stage. */}
        <OrderPipeline orders={orders} className="mb-4" />

        <FilterChips
          label="Filtrer par statut"
          value={filter}
          onChange={setFilter}
          options={filters.map((f) => ({
            value: f,
            label: f === 'all' ? 'Toutes' : STATUS_LABELS[f],
            count: statusCount(f),
          }))}
        />

        {visible.length === 0 ? (
          <p className="mt-4 border-t border-line pt-4 text-xs text-ink-3 dark:border-night-line dark:text-snow-3">
            Aucune commande{filter === 'all' ? ' pour le moment' : ' dans ce statut'}.{' '}
            {filter !== 'all' ? (
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="cursor-pointer font-semibold text-brand-strong hover:underline dark:text-brand-soft"
              >
                Voir toutes les commandes
              </button>
            ) : (
              <Link
                href="/admin/equipements"
                className="font-semibold text-brand-strong hover:underline dark:text-brand-soft"
              >
                Voir le catalogue
              </Link>
            )}
          </p>
        ) : (
          // Ledger: one row per order, like « Feuille de route » on the dashboard. Key column: the
          // order date with the payment and hand-over dates under it; then member, total, status, actions.
          <ul className={cn(adminLedgerClass, 'mt-4 border-t border-line dark:border-night-line')}>
            {visible.map((order) => {
              const next = transitions[order.status] ?? [];
              const busy = busyId === order.id;
              return (
                <li
                  key={order.id}
                  className="grid grid-cols-1 gap-2 py-3 text-xs sm:grid-cols-[7rem_minmax(0,1fr)_17rem] sm:gap-x-4 xl:grid-cols-[7rem_minmax(0,1fr)_8.5rem_11.5rem_17rem] xl:items-start"
                >
                  <div className="tabular-nums text-ink-3 dark:text-snow-3">
                    <p className="font-narrow font-bold uppercase tracking-wider text-ink-2 dark:text-snow-2">
                      {formatDate(order.createdAt)}
                    </p>
                    {order.paidAt && <p>Payé {formatDate(order.paidAt)}</p>}
                    {order.deliveredAt && <p>Remis {formatDate(order.deliveredAt)}</p>}
                  </div>

                  <div className="min-w-0 space-y-0.5">
                    <p className="font-bold text-ink dark:text-snow">{order.memberName}</p>
                    <p className="text-ink-3 wrap-anywhere dark:text-snow-3">
                      <a
                        className="hover:text-ink hover:underline dark:hover:text-snow"
                        href={`mailto:${order.memberEmail}`}
                      >
                        {order.memberEmail}
                      </a>
                      {order.memberPhone ? (
                        <span className="tabular-nums">{` · ${order.memberPhone}`}</span>
                      ) : (
                        ''
                      )}
                    </p>
                    <ul className="pt-1 text-ink-2 dark:text-snow-2">
                      {order.items.map((it, i) => (
                        <li key={i}>
                          {it.quantity} × {it.equipmentName} · taille {it.size} ·{' '}
                          <span className="tabular-nums">
                            {formatEuro(it.unitPrice * it.quantity)}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {order.notes && (
                      <p className="text-ink-3 dark:text-snow-3">Remarque : {order.notes}</p>
                    )}
                  </div>

                  {/* Total and structured communication: what the treasurer checks against the bank. */}
                  <div className="tabular-nums sm:col-start-2 xl:col-start-auto">
                    <p className="font-semiwide text-sm font-bold text-ink dark:text-snow">
                      {formatEuro(order.totalPrice)}
                    </p>
                    {order.paymentReference && (
                      <p className="font-narrow font-semibold text-ink-3 dark:text-snow-3">
                        {formatPaymentReference(order.paymentReference)}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:col-start-2 xl:col-start-auto xl:block xl:space-y-1">
                    <Badge variant={STATUS_VARIANTS[order.status]} size="sm" className="whitespace-nowrap">
                      {STATUS_LABELS[order.status]}
                    </Badge>
                    {order.source && (
                      <p className="font-narrow font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                        {order.source === 'campaign' ? 'Commande groupée' : 'Stock'}
                      </p>
                    )}
                  </div>

                  <div className="action-row flex flex-wrap items-center gap-1.5 sm:col-start-3 sm:row-span-3 sm:row-start-1 sm:justify-end xl:col-start-auto xl:row-span-1 xl:row-start-auto">
                    {next.includes('paid') && (
                      <Button
                        size="sm"
                        variant="admin-secondary"
                        disabled={busy}
                        onClick={() => handlePaid(order)}
                      >
                        Marquer payé
                      </Button>
                    )}
                    {next.includes('delivered') && (
                      <Button
                        size="sm"
                        variant="admin-secondary"
                        disabled={busy}
                        onClick={() => handleDelivered(order)}
                      >
                        Remis
                      </Button>
                    )}
                    {next.includes('cancelled') && (
                      <Button
                        size="sm"
                        variant="admin-secondary"
                        disabled={busy}
                        onClick={() => handleCancel(order)}
                        className="hover:border-brand/30 hover:bg-brand-tint hover:text-brand-strong"
                      >
                        Annuler
                      </Button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(order)}
                      disabled={busy}
                      title="Supprimer"
                      aria-label={`Supprimer la commande de ${order.memberName}`}
                      className={cn(
                        adminRowActionClass,
                        'hover:border-brand/30 hover:bg-brand-tint hover:text-brand-strong'
                      )}
                    >
                      <TrashIcon className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </AdminSection>
    </div>
  );
}
