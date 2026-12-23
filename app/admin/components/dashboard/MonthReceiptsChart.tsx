import React from 'react';
import { cn } from '@/app/utils/cn';
import { formatCents } from '@/app/utils/format';
import { monthLong, monthShort, type MonthReceipts } from '../../lib/treasury-summary';

/**
 * Receipts per month as one row of columns, drawn in SVG so heights are attributes (no inline
 * style). The current month is the only red column; a hairline marks the base. The figure carries
 * the full reading (every month and amount) for screen readers and prints the 12-month total and
 * the best month, so the bars never carry the numbers alone. Server-safe.
 */
export function MonthReceiptsChart({
  months,
  className,
}: {
  months: ReadonlyArray<MonthReceipts>;
  className?: string;
}): React.ReactElement {
  const top = Math.max(1, ...months.map((m) => m.cents));
  const total = months.reduce((acc, m) => acc + m.cents, 0);
  const best = months.reduce<MonthReceipts | null>((b, m) => (m.cents > 0 && (!b || m.cents > b.cents) ? m : b), null);
  const width = 100 / months.length;
  const reading =
    total > 0
      ? `Encaissements des 12 derniers mois : ${months
          .filter((m) => m.cents > 0)
          .map((m) => `${monthLong(m.month)} ${formatCents(m.cents)}`)
          .join(', ')}`
      : 'Aucun encaissement sur les 12 derniers mois';

  return (
    <figure className={cn('space-y-2', className)}>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label={reading} className="block h-28 w-full">
        {months.map((m, i) => {
          const h = m.cents > 0 ? Math.max(1.5, (m.cents / top) * 38) : 0;
          const current = i === months.length - 1;
          return (
            <rect
              key={m.month}
              x={i * width + width * 0.18}
              y={40 - h}
              width={width * 0.64}
              height={h}
              className={current ? 'fill-brand' : 'fill-ink-3/55 dark:fill-snow-3/55'}
            />
          );
        })}
        <line x1={0} x2={100} y1={39.75} y2={39.75} className="stroke-line-strong dark:stroke-night-line-strong" strokeWidth={0.5} vectorEffect="non-scaling-stroke" />
      </svg>
      {/* Month initials under their column: 12 equal cells, the same grid as the bars. */}
      <div aria-hidden="true" className="grid grid-cols-12 text-center font-narrow text-legend font-bold uppercase tracking-wide text-ink-3 dark:text-snow-3">
        {months.map((m, i) => (
          <span key={m.month} className={cn(i === months.length - 1 && 'text-brand-strong dark:text-brand-soft')}>
            {/* One letter on phones: the short names (« juil », « sept ») do not fit twelve columns. */}
            <span className="sm:hidden">{monthShort(m.month).charAt(0)}</span>
            <span className="hidden sm:inline">{monthShort(m.month).replace('.', '')}</span>
          </span>
        ))}
      </div>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs text-ink-3 dark:text-snow-3">
        <span>
          12 mois : <strong className="font-semibold tabular-nums text-ink dark:text-snow">{formatCents(total)}</strong>
        </span>
        {best && (
          <span>
            Meilleur mois : <span className="tabular-nums text-ink dark:text-snow">{monthLong(best.month)}</span>
          </span>
        )}
      </figcaption>
    </figure>
  );
}
