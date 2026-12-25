import React from 'react';
import { HeartLineMark } from '@/app/components/brand/HeartLineMark';
import TerritoryMap from '@/app/components/carte/TerritoryMap';
import { CATALOGUE } from '@/app/lib/brevet/catalogue';
import { ROUTE } from '@/app/lib/brevet/course';
import type { CourseProgress } from '@/app/lib/brevet/progress';
import { cn } from '@/app/utils/cn';
import { formatKm } from '@/app/utils/format';
import { Stamp } from './Stamp';

export const diplomaLine = 'fill-none [stroke-linecap:round] [stroke-linejoin:round] [vector-effect:non-scaling-stroke]';
const longDate = (iso: string): string =>
  new Intl.DateTimeFormat('fr-BE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Brussels' }).format(new Date(iso));

/**
 * The diploma: an A4 sheet in landscape, every size in `cqw` so that the thumbnail of the hub, the page and the print
 * are the same drawing. It stays on white paper at night.
 */
export function DiplomaSheet({
  name,
  title,
  facts,
  says,
  passedAt,
  sheetClassName,
  roads,
  stamps,
  columns,
  className,
}: {
  name: string;
  title: React.ReactNode;
  /** One line under the title. */
  facts: string;
  /** What its holder can do. */
  says: string;
  /** ISO; none for a diploma still to be won. */
  passedAt?: string;
  /** Size and place of the map sheet. */
  sheetClassName: string;
  /** The road of the course, in the frame of the sheet. */
  roads: React.ReactNode;
  /** A stamp per control and the one of the arrival; null where there is none yet. */
  stamps: { id: string; stamp: React.ReactNode | null; label?: string }[];
  columns: string;
  className?: string;
}): React.ReactElement {
  return (
    <div className={cn('@container aspect-[297/210] w-full', className)}>
      <div className="brevet-diploma relative size-full overflow-hidden bg-white text-ink">
        <div className="absolute inset-0">
          <TerritoryMap
            labels={0}
            marker="none"
            preloaded={false}
            className="bg-white"
            sheetClassName={sheetClassName}
            layersClassName="opacity-35"
            underlay={
              <svg viewBox="0 0 100 100" className="absolute inset-0 size-full">
                {roads}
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
          <p className="mt-[3.4cqw] font-wide text-[7.9cqw] font-extrabold uppercase leading-[0.86] tracking-[-0.02em]">{title}</p>
          <p className="mt-[1cqw] font-semiwide text-[1.9cqw] font-bold">
            {facts}
          </p>
          <p className="mt-[5cqw] text-[1.8cqw]">décerné à</p>
          <p className="mt-[0.5cqw] border-b border-ink pb-[1cqw] font-semiwide text-[4cqw] font-extrabold leading-tight wrap-break-word">{name}</p>
          <p className="mt-[2.2cqw] text-[1.85cqw] leading-[1.55]">
            {says}
          </p>
          <p className="mt-auto text-[1.8cqw] font-semibold tabular-nums">
            {passedAt ? `Blanmont, le ${longDate(passedAt)}` : 'Blanmont, le jour où vous passerez la ligne'}
          </p>
        </div>
        <div className="absolute inset-y-0 right-[5cqw] flex w-[36cqw] items-center">
          <ul className={cn('grid w-full gap-x-[1cqw] gap-y-[0.8cqw]', columns)} aria-label="Tampons">
            {stamps.map(({ id, stamp, label }) => (
              <li key={id} className="aspect-square rounded-full bg-white/85">
                {stamp ?? (
                  <span className="flex size-full items-center justify-center rounded-full border border-dashed border-line-strong text-[1.3cqw] font-semibold text-ink-3">
                    {label}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export function Diploma({ name, progress, className }: { name: string; progress: CourseProgress; className?: string }): React.ReactElement {
  const { exam } = progress;
  return (
    <DiplomaSheet
      name={name}
      className={className}
      title="Brevet"
      facts={`${formatKm(ROUTE.totalKm)} km autour de Blanmont, ${CATALOGUE.length} contrôles`}
      says={`qui sait trouver son départ, répondre au peloton, montrer son pass, suivre sa trace et dire merci après la route, et l’a prouvé au grand samedi${exam ? ` avec ${exam.score} % des objectifs atteints` : ''}.`}
      passedAt={exam?.passedAt}
      sheetClassName="w-[150cqw] left-[calc(63%-84cqw)] top-[calc(50%-93.75cqw)]"
      roads={
        <>
          <path d={ROUTE.coursePath()} className={cn(diplomaLine, 'stroke-white')} strokeWidth={8} />
          <path d={ROUTE.coursePath()} className={cn(diplomaLine, 'stroke-brand-vif')} strokeWidth={3} />
        </>
      }
      columns="grid-cols-3"
      stamps={[
        ...CATALOGUE.map((m) => {
          const stamp = progress.stamps[m.id];
          return { id: m.id, stamp: stamp ? <Stamp control={m.control} level={stamp.level} date={stamp.doneAt} onPaper className="size-full" /> : null };
        }),
        { id: 'arrivee', label: 'Arrivée', stamp: exam ? <Stamp control={12} level={exam.score === 100 ? 3 : 2} date={exam.passedAt} onPaper className="size-full" /> : null },
      ]}
    />
  );
}
