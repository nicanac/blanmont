'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import Badge from '@/app/components/ui/Badge';
import { Button } from '@/app/components/ui/Button';
import { formatPaymentReference } from '@/app/lib/payments/ogm';
import type { BankTransaction, BankTransactionReason } from '@/app/types/equipment';
import { AdminFileInput } from '@/app/admin/components/AdminFields';
import AdminSection from '@/app/admin/components/AdminSection';
import { adminLedgerClass } from '@/app/admin/components/admin-ui';
import { cn } from '@/app/utils/cn';
import {
  formatCents,
  formatDate,
  formatEuro,
  INPUT_CLASS,
  LABEL_CLASS,
} from '../../components/format';
import { assignTransactionAction, ignoreTransactionAction, importCodaAction } from '../actions';
import { Select } from '@/app/components/ui/Select';
import MatchReviewPanel from './MatchReviewPanel';

const REASON_LABELS: Record<BankTransactionReason, string> = {
  'no-reference': 'Sans référence',
  'unknown-reference': 'Référence inconnue',
  'not-pending': 'Déjà payée ou annulée',
  'amount-mismatch': 'Montant différent',
};

export interface PendingOrderOption {
  id: string;
  memberName: string;
  paymentReference?: string;
  totalPrice: number;
}

interface Summary {
  total: number;
  duplicates: number;
  matched: number;
  unmatched: number;
}

export default function BankClient({
  unmatched,
  matched,
  pendingOrders,
}: {
  unmatched: BankTransaction[];
  matched: (BankTransaction & { memberName?: string })[];
  pendingOrders: PendingOrderOption[];
}): React.ReactElement {
  const router = useRouter();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [importError, setImportError] = useState('');
  const [importing, setImporting] = useState(false);
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [busyTx, setBusyTx] = useState<string | null>(null);

  const upload = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    const form = e.currentTarget;
    setSummary(null);
    setImportError('');
    setImporting(true);
    const res = await importCodaAction(new FormData(form));
    setImporting(false);
    if (!res.success) {
      setImportError(res.error);
      return;
    }
    setSummary(res.summary);
    form.reset();
    router.refresh();
  };

  const resolve = async (
    tx: BankTransaction,
    call: () => Promise<{ success: boolean; error?: string }>,
    done: string
  ): Promise<void> => {
    setBusyTx(tx.id);
    const res = await call();
    setBusyTx(null);
    if (!res.success) {
      toast.error(res.error || 'Action impossible');
      return;
    }
    toast.success(done);
    router.refresh();
  };

  return (
    // Dashboard split: the payments to reconcile are the sheet; the CODA import and the recent
    // matches sit beside it.
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <AdminSection
        tone="band"
        title="Paiements à traiter"
        description="Virements que l’import n’a pas pu rattacher à une commande."
        className="lg:col-span-8"
      >
        {unmatched.length === 0 ? (
          <p className="text-xs text-ink-3 dark:text-snow-3">
            Aucun paiement en attente de rapprochement.
          </p>
        ) : (
          <ul className={adminLedgerClass}>
            {unmatched.map((tx) => {
              const busy = busyTx === tx.id;
              const selectId = `assign-${tx.id}`;
              const picked = pendingOrders.find((o) => o.id === choice[tx.id]);
              return (
                <li key={tx.id} className="space-y-2.5 py-3 text-xs">
                  <div className="grid grid-cols-1 gap-1 sm:grid-cols-[7.5rem_minmax(0,1fr)_auto] sm:gap-4">
                    <p className="font-narrow font-bold uppercase tracking-wider tabular-nums text-ink-2 dark:text-snow-2">
                      {formatDate(tx.valueDate)}
                    </p>
                    <div className="min-w-0">
                      <p className="font-bold text-ink dark:text-snow">
                        {tx.counterpartyName}
                        <span className="font-normal tabular-nums text-ink-3 dark:text-snow-3">
                          {' '}
                          · ****{tx.counterpartyIbanLast4}
                        </span>
                      </p>
                      {tx.communication && (
                        <p className="text-ink-3 wrap-anywhere dark:text-snow-3">
                          {tx.communication}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                      {tx.reason && (
                        <Badge variant="warning" size="sm">
                          {REASON_LABELS[tx.reason]}
                        </Badge>
                      )}
                      <span className="font-semiwide text-sm font-bold tabular-nums text-ink dark:text-snow">
                        {formatCents(tx.amountCents)}
                      </span>
                    </div>
                  </div>
                  {/* Reconcile: pick the pending order this transfer pays, or drop the transfer. */}
                  <div className="action-row flex flex-wrap items-center gap-2 sm:pl-34">
                    <label htmlFor={selectId} className="sr-only">
                      Commande à associer au paiement de {tx.counterpartyName}
                    </label>
                    <Select
                      id={selectId}
                      className={cn(INPUT_CLASS, 'min-w-0 flex-1 basis-56 sm:min-h-9 sm:py-1.5')}
                      value={choice[tx.id] ?? ''}
                      onChange={(e) => setChoice((prev) => ({ ...prev, [tx.id]: e.target.value }))}
                    >
                      <option value="">Choisir une commande…</option>
                      {pendingOrders.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.memberName}
                          {o.paymentReference
                            ? ` · ${formatPaymentReference(o.paymentReference)}`
                            : ''}{' '}
                          · {formatEuro(o.totalPrice)}
                        </option>
                      ))}
                    </Select>
                    <Button
                      size="sm"
                      variant="admin-secondary"
                      disabled={busy || !choice[tx.id]}
                      onClick={() =>
                        resolve(
                          tx,
                          () => assignTransactionAction(tx.id, choice[tx.id]),
                          'Paiement associé'
                        )
                      }
                    >
                      Associer à une commande
                    </Button>
                    <Button
                      size="sm"
                      variant="admin-secondary"
                      disabled={busy}
                      onClick={() => {
                        if (
                          !window.confirm(
                            'Ignorer ce virement ? Il ne sera plus proposé au rapprochement.'
                          )
                        )
                          return;
                        void resolve(tx, () => ignoreTransactionAction(tx.id), 'Paiement ignoré');
                      }}
                    >
                      Ignorer
                    </Button>
                  </div>
                  {/* Bank line | picked order, side by side, before the admin confirms the match. */}
                  {picked && <MatchReviewPanel tx={tx} order={picked} />}
                </li>
              );
            })}
          </ul>
        )}
      </AdminSection>

      <div className="space-y-6 lg:col-span-4">
        <AdminSection title="Importer un extrait CODA">
          <form onSubmit={upload} className="space-y-4">
            <div>
              <label htmlFor="coda-file" className={LABEL_CLASS}>
                Fichier CODA (.cod, .coda, .txt, 1 Mo maximum)
              </label>
              <AdminFileInput id="coda-file" name="file" accept=".cod,.coda,.txt" required />
            </div>
            <Button type="submit" variant="admin-primary" isLoading={importing} className="w-full">
              Importer
            </Button>
            <div aria-live="polite" className="text-xs text-ink dark:text-snow">
              {importError && <p className="font-semibold text-brand-strong">{importError}</p>}
              {summary && (
                <p className="tabular-nums">
                  {summary.total} mouvement{summary.total > 1 ? 's' : ''} lu
                  {summary.total > 1 ? 's' : ''} · {summary.duplicates} doublon
                  {summary.duplicates > 1 ? 's' : ''} ignoré{summary.duplicates > 1 ? 's' : ''} ·{' '}
                  {summary.matched} rapprochée{summary.matched > 1 ? 's' : ''} · {summary.unmatched}{' '}
                  à traiter
                </p>
              )}
            </div>
          </form>
        </AdminSection>

        <AdminSection title="Derniers rapprochements">
          {matched.length === 0 ? (
            <p className="text-xs text-ink-3 dark:text-snow-3">
              Aucun paiement rapproché pour le moment.
            </p>
          ) : (
            <ul className={cn(adminLedgerClass, 'text-xs')}>
              {matched.map((tx) => (
                <li
                  key={tx.id}
                  className="flex items-start justify-between gap-3 py-2.5 tabular-nums"
                >
                  <span className="min-w-0">
                    <span className="block font-bold text-ink dark:text-snow">
                      {tx.memberName ?? tx.counterpartyName}
                    </span>
                    <span className="block text-ink-3 dark:text-snow-3">
                      {formatDate(tx.valueDate)}
                      {tx.memberName && tx.memberName.toLowerCase() !== tx.counterpartyName.toLowerCase()
                        ? ` · ${tx.counterpartyName}`
                        : ''}
                    </span>
                  </span>
                  <span className="font-bold text-ink dark:text-snow">
                    {formatCents(tx.amountCents)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </AdminSection>
      </div>
    </div>
  );
}
