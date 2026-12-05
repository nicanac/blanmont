import React from 'react';
import { cn } from '@/app/utils/cn';
import { sizeCellText, type SizeCell } from '@/app/lib/shop/size-run';

/**
 * The size run of a catalogue card: one cell per size of the fixed XS → 3XL run, aligned on
 * every card. On the shelf = vert with the count; in the group order = route-red outline;
 * made but unavailable = hatched; not made = a faint empty cell. The state is never colour
 * alone: each cell reads its size and state for screen readers, and a legend sits under it.
 */
const CELL = 'relative flex h-9 flex-col items-center justify-center overflow-hidden rounded-xs border font-narrow text-micro font-bold leading-none tabular-nums';

function Hatch(): React.ReactElement {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
      {[-10, -4, 2, 8, 14, 20].map((x) => (
        <line key={x} x1={x} y1={20} x2={x + 20} y2={0} className="stroke-ink-3 dark:stroke-snow-3" strokeOpacity={0.5} strokeWidth={1} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}

export function SizeRun({ cells }: { cells: SizeCell[] }): React.ReactElement {
  return (
    <ul aria-label="Tailles" className="grid grid-flow-col auto-cols-fr gap-1">
      {cells.map((cell) => (
        <li
          key={cell.size}
          className={cn(
            CELL,
            cell.state === 'stock' && 'border-vert bg-vert-tint text-vert-strong dark:border-vert-vif dark:bg-night-line dark:text-vert-vif',
            cell.state === 'order' && 'border-brand text-brand-strong dark:text-brand-soft',
            cell.state === 'out' && 'border-line text-ink-3 dark:border-night-line dark:text-snow-3',
            cell.state === 'none' && 'border-dashed border-line text-ink-3/50 dark:border-night-line dark:text-snow-3/50'
          )}
        >
          {cell.state === 'out' && <Hatch />}
          <span aria-hidden="true" className="relative">
            {cell.size}
          </span>
          {cell.state === 'stock' && (
            <span aria-hidden="true" className="relative pt-0.5 text-micro font-semibold">
              {cell.stock}
            </span>
          )}
          <span className="sr-only">{sizeCellText(cell)}</span>
        </li>
      ))}
    </ul>
  );
}
