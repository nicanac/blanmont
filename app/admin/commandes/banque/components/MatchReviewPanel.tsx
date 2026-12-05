import React from 'react';
import { CheckIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { formatPaymentReference } from '@/app/lib/payments/ogm';
import type { BankTransaction } from '@/app/types/equipment';
import { cn } from '@/app/utils/cn';
import { formatCents, formatEuro } from '../../components/format';
import { reviewMatch, type MatchReviewOrder } from './match-review';

/**
 * The transfer and the order the admin picked, side by side (bank line | order), each row
 * marked identical or different, before « Associer ». Words carry the verdict, the ink only
 * repeats it. Display only.
 */
export default function MatchReviewPanel({
  tx,
  order,
}: {
  tx: Pick<BankTransaction, 'amountCents' | 'reference' | 'counterpartyName' | 'communication'>;
  order: MatchReviewOrder;
}): React.ReactElement {
  const r = reviewMatch(tx, order);
  const diff = formatCents(Math.abs(r.amountDiffCents));
  const rows: { term: string; bank: string; order: string; ok: boolean | null; verdict: string }[] = [
    {
      term: 'Montant',
      bank: formatCents(tx.amountCents),
      order: formatEuro(order.totalPrice),
      ok: r.amountMatches,
      verdict: r.amountMatches
        ? 'Montant identique'
        : r.amountDiffCents > 0
          ? `Virement supérieur de ${diff}`
          : `Virement inférieur de ${diff}`,
    },
    {
      term: 'Référence',
      bank: tx.reference ? formatPaymentReference(tx.reference) : tx.communication || '—',
      order: order.paymentReference ? formatPaymentReference(order.paymentReference) : '—',
      ok: r.referenceMatches,
      verdict:
        r.referenceMatches === null
          ? 'Pas de référence à comparer'
          : r.referenceMatches
            ? 'Référence identique'
            : 'Référence différente',
    },
    {
      term: 'Nom',
      bank: tx.counterpartyName,
      order: order.memberName,
      ok: r.nameMatches,
      verdict: r.nameMatches ? 'Nom concordant' : 'Nom différent',
    },
  ];
  return (
    <section
      aria-label="Comparaison du virement et de la commande"
      className="rounded-sm border border-line text-xs dark:border-night-line sm:ml-34"
    >
      <div className="grid grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,1fr)] border-b border-line bg-paper-2 font-narrow text-legend font-bold uppercase tracking-[0.06em] text-ink-3 dark:border-night-line dark:bg-night-3 dark:text-snow-3">
        <span className="px-2.5 py-1.5" aria-hidden="true" />
        <span className="px-2.5 py-1.5">Virement</span>
        <span className="px-2.5 py-1.5">Commande</span>
      </div>
      <dl className="divide-y divide-line dark:divide-night-line">
        {rows.map((row) => (
          <div key={row.term} className="grid grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,1fr)]">
            <dt className="px-2.5 py-2 font-narrow font-bold uppercase tracking-wider text-ink-2 dark:text-snow-2">
              {row.term}
            </dt>
            <dd className="px-2.5 py-2 tabular-nums text-ink wrap-anywhere dark:text-snow">{row.bank}</dd>
            <dd className="px-2.5 py-2 tabular-nums text-ink wrap-anywhere dark:text-snow">
              {row.order}
              <span
                className={cn(
                  'mt-0.5 flex items-center gap-1 font-semibold',
                  row.ok === true && 'text-vert-strong dark:text-vert-vif',
                  row.ok === false && 'text-ambre-ink dark:text-ambre',
                  row.ok === null && 'text-ink-3 dark:text-snow-3'
                )}
              >
                {row.ok === true && <CheckIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                {row.ok === false && (
                  <ExclamationTriangleIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                {row.verdict}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
