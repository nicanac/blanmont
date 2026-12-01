'use client';

import Link from 'next/link';
import { StarIcon } from '@heroicons/react/20/solid';
import { formatKm, formatMeters } from '@/app/utils/format';
import { formatShortDate } from '@/app/utils/date';
import type { CatalogueEntry } from '../lib/catalogue';
import { BearingArrow } from './TraceCard';

function Unknown(): React.ReactElement {
  return (
    <>
      <span aria-hidden="true" className="text-ink-3 dark:text-snow-3">—</span>
      <span className="sr-only">non renseigné</span>
    </>
  );
}

const th = 'px-3 py-3 text-left font-narrow text-legend font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3';
const td = 'px-3 py-3 align-middle';

/** The catalogue as a table: one row per route, sortable from the toolbar. */
export default function TraceTable({ entries }: { entries: CatalogueEntry[] }): React.ReactElement {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-labelledby="traces-table-caption"
      className="table-stack overflow-x-auto rounded-md border border-line bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:border-night-line dark:bg-night-2"
    >
      <table className="w-full border-collapse text-sm">
        <caption id="traces-table-caption" className="sr-only">
          Parcours du catalogue
        </caption>
        <thead className="sticky top-0 z-10 border-b border-ink bg-white dark:border-snow-3 dark:bg-night-2">
          <tr>
            <th scope="col" className={th}>Parcours</th>
            <th scope="col" className={`${th} text-right`}>Distance</th>
            <th scope="col" className={`${th} text-right`}>Dénivelé</th>
            <th scope="col" className={th}>Direction</th>
            <th scope="col" className={`${th} hidden xl:table-cell`}>Revêtement</th>
            <th scope="col" className={`${th} text-right`}>Note</th>
            <th scope="col" className={th}>Dernière sortie</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line dark:divide-night-line">
          {entries.map((e) => {
            const km = formatKm(e.distance);
            const dplus = formatMeters(e.elevation);
            return (
              <tr key={e.trace.id} className="group relative transition-colors duration-150 hover:bg-paper-2 dark:hover:bg-night-3">
                <th scope="row" className={`${td} max-w-[16rem] text-left font-normal`}>
                  <Link
                    href={`/traces/${e.trace.id}`}
                    prefetch={false}
                    className="block font-semibold text-ink group-hover:text-brand focus-visible:outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand dark:text-snow dark:group-hover:text-brand-soft"
                  >
                    {e.name}
                  </Link>
                  {e.endpoints && <span className="block truncate text-xs text-ink-3 dark:text-snow-3">{e.endpoints}</span>}
                </th>
                <td data-label="Distance" className={`${td} whitespace-nowrap text-right font-narrow font-bold tabular-nums text-ink dark:text-snow`}>
                  {km ? <span>{km}&nbsp;km</span> : <Unknown />}
                </td>
                <td data-label="Dénivelé" className={`${td} whitespace-nowrap text-right font-narrow font-bold tabular-nums text-bistre-ink dark:text-bistre-soft`}>
                  {dplus ? <span>{dplus}&nbsp;m&nbsp;D+</span> : <Unknown />}
                </td>
                <td data-label="Direction" className={`${td} whitespace-nowrap text-ink-2 dark:text-snow-2`}>
                  {e.direction ? (
                    <span className="inline-flex items-center gap-1.5">
                      <BearingArrow bearing={e.direction.bearing} />
                      {e.direction.label}
                    </span>
                  ) : (
                    <Unknown />
                  )}
                </td>
                <td data-label="Revêtement" className={`${td} hidden text-ink-2 xl:table-cell dark:text-snow-2`}>
                  {e.surface ? <span>{e.surface.label}</span> : <Unknown />}
                </td>
                <td data-label="Note" className={`${td} whitespace-nowrap text-right tabular-nums`}>
                  {e.rating !== null ? (
                    <span className="inline-flex items-center gap-1 font-narrow font-bold text-ink dark:text-snow">
                      <StarIcon className="size-3.5 text-ambre" aria-hidden="true" />
                      {e.rating}
                      <span className="sr-only"> sur 5</span>
                    </span>
                  ) : (
                    <span className="text-xs text-ink-3 dark:text-snow-3">À noter</span>
                  )}
                </td>
                <td data-label="Dernière sortie" className={`${td} whitespace-nowrap text-ink-2 tabular-nums dark:text-snow-2`}>
                  {e.trace.lastDone ? <span>{formatShortDate(e.trace.lastDone)}</span> : <Unknown />}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
