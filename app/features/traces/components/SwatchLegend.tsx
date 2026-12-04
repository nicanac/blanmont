import { cn } from '@/app/utils/cn';

/** A key of coloured swatches (map recency, grade bands) printed under or on a chart. */
export default function SwatchLegend({
  title,
  items,
  className,
}: {
  title: string;
  items: ReadonlyArray<{ id: string; label: string; swatch: string; hint?: string; count?: number }>;
  className?: string;
}): React.ReactElement {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs', className)}>
      <span className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
        {title}
      </span>
      <ul className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
        {items.map((item) => (
          <li key={item.id} className="inline-flex items-center gap-1.5 text-ink-2 dark:text-snow-2">
            <span className={cn('h-1 w-4 shrink-0 rounded-[1px]', item.swatch)} aria-hidden="true" />
            {item.label}
            {item.hint && <span className="tabular-nums text-ink-3 dark:text-snow-3">{item.hint}</span>}
            {typeof item.count === 'number' && (
              <span className="tabular-nums text-ink-3 dark:text-snow-3">({item.count})</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
