import React from 'react';
import TerritoryMap from '@/app/components/carte/TerritoryMap';
import { PETALS, type PetalId } from '@/app/lib/comite/catalogue';
import { cn } from '@/app/utils/cn';

type CSSVars = React.CSSProperties & Record<`--${string}`, string>;
const line = 'fill-none [stroke-linecap:round] [stroke-linejoin:round] [vector-effect:non-scaling-stroke]';

/** The five inks of the sheet, one per office; the prologue is drawn in the ink of its frame. */
export const PETAL_STROKE: Record<PetalId, string> = {
  prologue: 'stroke-ink dark:stroke-snow',
  sorties: 'stroke-brand-vif',
  membres: 'stroke-hydro dark:stroke-hydro-soft',
  tresorerie: 'stroke-vert dark:stroke-vert-vif',
  vitrine: 'stroke-ambre',
  maison: 'stroke-bistre dark:stroke-bistre-soft',
};
export const PETAL_FILL: Record<PetalId, string> = {
  prologue: 'bg-ink dark:bg-snow',
  sorties: 'bg-brand-vif',
  membres: 'bg-hydro dark:bg-hydro-soft',
  tresorerie: 'bg-vert dark:bg-vert-vif',
  vitrine: 'bg-ambre',
  maison: 'bg-bistre dark:bg-bistre-soft',
};

/** The clover leaf of the committee on the club's sheet. `lit`: petals drawn in ink, the others in pencil. */
export function CloverMap({ lit, className, children }: { lit?: ReadonlySet<PetalId>; className?: string; children?: React.ReactNode }): React.ReactElement {
  return (
    <div
      className={cn('@container-[size] overflow-hidden', className)}
      style={{ '--sheet': 'calc(1.22 * max(100cqw, 100cqh))' } as CSSVars}
    >
      <div className="absolute left-[calc(50%-var(--sheet)*0.54)] top-[calc(50%-var(--sheet)*0.572)] aspect-square w-(--sheet)">
        <TerritoryMap
          labels={0}
          marker="none"
          preloaded={false}
          sheetClassName="inset-0 w-full"
          layersClassName="opacity-70 dark:opacity-60"
          underlay={
            <svg viewBox="0 0 100 100" className="absolute inset-0 size-full">
              {PETALS.map((p) => (
                <path key={p.id} d={p.route.coursePath()} className={cn(line, 'stroke-(--map-paper)')} strokeWidth={8} />
              ))}
              {PETALS.map((p) => (
                <path
                  key={p.id}
                  d={p.route.coursePath()}
                  className={cn(line, !lit || lit.has(p.id) ? PETAL_STROKE[p.id] : 'stroke-ink-3 dark:stroke-snow-3')}
                  strokeWidth={!lit || lit.has(p.id) ? 4 : 1.5}
                  strokeDasharray={!lit || lit.has(p.id) ? undefined : '1 6'}
                />
              ))}
            </svg>
          }
        />
        {children}
      </div>
    </div>
  );
}
