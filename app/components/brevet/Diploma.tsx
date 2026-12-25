import React from 'react';
import { HeartLineMark } from '@/app/components/brand/HeartLineMark';
import TerritoryMap from '@/app/components/carte/TerritoryMap';
import { CATALOGUE } from '@/app/lib/brevet/catalogue';
import { coursePath, ROUTE } from '@/app/lib/brevet/course';
import type { BrevetProgress } from '@/app/lib/brevet/progress';
import { cn } from '@/app/utils/cn';
import { formatKm } from '@/app/utils/format';
import { Stamp } from './Stamp';

const line = 'fill-none [stroke-linecap:round] [stroke-linejoin:round] [vector-effect:non-scaling-stroke]';
const longDate = (iso: string): string =>
  new Intl.DateTimeFormat('fr-BE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Brussels' }).format(new Date(iso));

/**
 * The diploma: an A4 sheet in landscape, every size in `cqw` so that the thumbnail of the hub, the page and the print
 * are the same drawing. It stays on white paper at night.
 */
export function Diploma({ name, progress, className }: { name: string; progress: BrevetProgress; className?: string }): React.ReactElement {
  const { exam } = progress;
  return (
    <div className={cn('@container aspect-[297/210] w-full', className)}>
      <div className="brevet-diploma relative size-full overflow-hidden bg-white text-ink">
        <div className="absolute inset-0 [--sheet:150cqw]">
          <TerritoryMap
            labels={0}
            marker="none"
            preloaded={false}
            className="bg-white"
            sheetClassName="w-(--sheet) left-[calc(63%-var(--sheet)*0.56)] top-[calc(50%-var(--sheet)*0.625)]"
            layersClassName="opacity-35"
            underlay={
              <svg viewBox="0 0 100 100" className="absolute inset-0 size-full">
                <path d={coursePath()} className={cn(line, 'stroke-white')} strokeWidth={8} />
                <path d={coursePath()} className={cn(line, 'stroke-brand-vif')} strokeWidth={3} />
              </svg>
            }
          />
        </div>
        <div className="neatline absolute inset-[2.2cqw]" aria-hidden="true" />
        <div className="absolute inset-y-[4.6cqw] left-[4.6cqw] flex w-[49cqw] flex-col bg-white p-[3cqw] pt-[2.6cqw]">
          <p className="flex items-center gap-[1cqw] font-narrow text-[1.5cqw] font-bold tracking-[0.04em]">
            <HeartLineMark className="size-[2.4cqw] shrink-0 text-brand-vif" />
            Cyclo Club Saint-Martin Blanmont
          </p>
          <p className="mt-[3.4cqw] font-wide text-[7.9cqw] font-extrabold uppercase leading-[0.86] tracking-[-0.02em]">Brevet</p>
          <p className="mt-[1cqw] font-semiwide text-[1.9cqw] font-bold">
            {formatKm(ROUTE.totalKm)} km autour de Blanmont, {CATALOGUE.length} contrôles
          </p>
          <p className="mt-[5cqw] text-[1.8cqw]">décerné à</p>
          <p className="mt-[0.5cqw] border-b border-ink pb-[1cqw] font-semiwide text-[4cqw] font-extrabold leading-tight wrap-break-word">{name}</p>
          <p className="mt-[2.2cqw] text-[1.85cqw] leading-[1.55]">
            qui sait trouver son départ, répondre au peloton, montrer son pass, suivre sa trace et dire merci après la route,
            et l’a prouvé au grand samedi{exam ? ` avec ${exam.score} % des objectifs atteints` : ''}.
          </p>
          <p className="mt-auto text-[1.8cqw] font-semibold tabular-nums">
            {exam ? `Blanmont, le ${longDate(exam.passedAt)}` : 'Blanmont, le jour où vous passerez la ligne'}
          </p>
        </div>
        <div className="absolute inset-y-0 right-[5cqw] flex w-[36cqw] items-center">
          <ul className="grid w-full grid-cols-3 gap-x-[1cqw] gap-y-[0.8cqw]" aria-label="Tampons">
            {CATALOGUE.map((m) => {
              const stamp = progress.stamps[m.id];
              return (
                <li key={m.id} className="aspect-square rounded-full bg-white/85">
                  {stamp ? (
                    <Stamp control={m.control} level={stamp.level} date={stamp.doneAt} onPaper className="size-full" />
                  ) : (
                    <span className="block size-full rounded-full border border-dashed border-line-strong" />
                  )}
                </li>
              );
            })}
            <li className="aspect-square rounded-full bg-white/85">
              {exam ? (
                <Stamp control={12} level={exam.score === 100 ? 3 : 2} date={exam.passedAt} onPaper className="size-full" />
              ) : (
                <span className="flex size-full items-center justify-center rounded-full border border-dashed border-line-strong text-[1.3cqw] font-semibold text-ink-3">
                  Arrivée
                </span>
              )}
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
