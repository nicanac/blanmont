import React from 'react';
import { SegmentBar } from '@/app/components/carte/SegmentBar';
import { INK_BG_CLASS } from '@/app/lib/inks';
import { cn } from '@/app/utils/cn';
import type { EquipmentOrder } from '@/app/types/equipment';
import { formatEuro, STATUS_LABELS } from './format';
import { orderPipeline, PIPELINE_INKS } from './order-pipeline';

/**
 * The order register as one pipeline bar (orders per status, kit SegmentBar) with a legend
 * that gives each stage its count and its euro total, so the treasurer reads "what is still
 * to collect" and "what is paid but not handed over" without filtering. Display only.
 */
export default function OrderPipeline({
  orders,
  className,
}: {
  orders: ReadonlyArray<Pick<EquipmentOrder, 'status' | 'totalPrice'>>;
  className?: string;
}): React.ReactElement | null {
  const stages = orderPipeline(orders);
  if (orders.length === 0) return null;
  return (
    <div className={cn('space-y-2', className)}>
      <SegmentBar
        label="Commandes par statut"
        barClassName="h-2.5"
        segments={stages.map((s) => ({
          key: s.status,
          label: STATUS_LABELS[s.status],
          value: s.count,
          ink: PIPELINE_INKS[s.status],
          muted: s.status === 'cancelled',
        }))}
      />
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:flex sm:flex-wrap sm:gap-x-6">
        {stages.map((s) => (
          <div key={s.status} className="min-w-0">
            <dt className="flex items-center gap-1.5 font-narrow text-legend font-bold uppercase tracking-[0.06em] text-ink-2 dark:text-snow-2">
              <span
                aria-hidden="true"
                className={cn(
                  'size-2 shrink-0 rounded-xs',
                  INK_BG_CLASS[PIPELINE_INKS[s.status]],
                  s.status === 'cancelled' && 'opacity-45'
                )}
              />
              {STATUS_LABELS[s.status]}
            </dt>
            <dd className="pl-3.5 text-xs tabular-nums text-ink dark:text-snow">
              <span className="font-bold">{s.count}</span>
              <span className="text-ink-3 dark:text-snow-3"> · {formatEuro(s.total)}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
