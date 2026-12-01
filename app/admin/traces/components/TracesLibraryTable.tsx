'use client';

import React, { useId, useMemo, useRef, useState } from 'react';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { cn } from '@/app/utils/cn';
import AdminSection from '../../components/AdminSection';
import { AdminInput } from '../../components/AdminFields';
import { AdminEditLink, AdminPublicLink, AdminRowActions } from '../../components/AdminRowActions';
import { useTableSort } from '../../components/useTableSort';
import { useTablePaging } from '../../components/useTablePaging';
import TablePagination from '../../components/TablePagination';
import { paginate } from '../../components/table-pagination';
import { SortableTh, TableSortPicker, TableSortStatus } from '../../components/SortableTable';
import type { SortColumns, SortState } from '../../components/table-sort';
import { filterTraceRows, TRACE_STATUS_LABELS, type TraceLibraryRow, type TraceLibraryStatus } from './trace-library';

type LibrarySortKey = 'parcours' | 'distance' | 'denivele' | 'terrain' | 'statut';

const STATUS_ORDER: TraceLibraryStatus[] = ['done', 'progress', 'rate', 'todo', 'archive', 'unknown'];

const LIBRARY_SORT_COLUMNS: SortColumns<TraceLibraryRow, LibrarySortKey> = {
  parcours: { label: 'Parcours', value: (t) => t.name },
  distance: { label: 'Distance', value: (t) => t.distanceKm },
  denivele: { label: 'D+', value: (t) => t.elevationM },
  terrain: { label: 'Terrain', value: (t) => [t.terrain, t.name] },
  statut: { label: 'Statut', value: (t) => [STATUS_ORDER.indexOf(t.status), t.name] },
};

/** The server page hands the rows sorted by name. */
const LIBRARY_DEFAULT_SORT: SortState<LibrarySortKey> = { key: 'parcours', direction: 'asc' };

const STATUS_TONE: Record<TraceLibraryStatus, string> = {
  done: 'bg-vert/10 text-vert border-vert/30',
  progress: 'bg-hydro/10 text-hydro border-hydro/30',
  rate: 'bg-ambre/10 text-ambre-ink border-ambre/30 dark:text-ambre',
  todo: 'bg-paper-2 text-ink-2 border-line dark:bg-night-3 dark:text-snow-2 dark:border-night-line',
  archive: 'bg-paper-2 text-ink-3 border-line dark:bg-night-3 dark:text-snow-3 dark:border-night-line',
  unknown: 'bg-paper-2 text-ink-3 border-line dark:bg-night-3 dark:text-snow-3 dark:border-night-line',
};

const th = 'px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3';
const td = 'whitespace-nowrap px-5 py-3.5';

const km = new Intl.NumberFormat('fr-BE', { maximumFractionDigits: 1 });
const metres = new Intl.NumberFormat('fr-BE', { maximumFractionDigits: 0 });

/**
 * Every trace of the catalogue on /admin/traces: search by name or place, sort by column,
 * 10, 20, 50 or all rows a page, open the public sheet or the back-office editor.
 */
export default function TracesLibraryTable({ rows }: { rows: TraceLibraryRow[] }): React.ReactElement {
  const searchId = useId();
  const [query, setQuery] = useState('');
  const visible = useMemo(() => filterTraceRows(rows, query), [rows, query]);
  const paging = useTablePaging();
  const table = useTableSort({
    rows: visible,
    columns: LIBRARY_SORT_COLUMNS,
    defaultSort: LIBRARY_DEFAULT_SORT,
    onSort: paging.firstPage,
  });
  const page = useMemo(() => paginate(table.rows, paging.state), [table.rows, paging.state]);
  const tableBox = useRef<HTMLDivElement>(null);

  const count = rows.length;
  const summary = query.trim() ? `${visible.length} sur ${count} parcours` : `${count} parcours au catalogue`;

  return (
    <AdminSection
      id="traces-library"
      title="Bibliothèque des traces"
      description="Modifiez une fiche : nom, profil, terrain, liens ou tracé GPX."
      aside={
        <div className="w-full sm:w-72">
          <label htmlFor={searchId} className="sr-only">
            Rechercher un parcours
          </label>
          <div className="relative">
            <MagnifyingGlassIcon
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
              aria-hidden="true"
            />
            <AdminInput
              id={searchId}
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                paging.firstPage();
              }}
              placeholder="Nom, départ ou arrivée"
              className="pl-9"
            />
          </div>
        </div>
      }
    >
      <p
        className="mb-3 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 tabular-nums dark:text-snow-3"
        aria-live="polite"
      >
        {summary}
      </p>

      {visible.length === 0 ? (
        <p className="rounded-sm border border-dashed border-line px-4 py-8 text-center text-sm text-ink-3 dark:border-night-line dark:text-snow-3">
          {count === 0
            ? 'Aucun parcours au catalogue. Importez-en un ou ajoutez-le à la main.'
            : `Aucun parcours ne correspond à « ${query.trim()} ».`}
        </p>
      ) : (
        <div ref={tableBox} className="overflow-hidden rounded-sm border border-line dark:border-night-line">
          <div className="table-stack overflow-x-auto">
            <TableSortPicker table={table} />
            <table className="min-w-full divide-y divide-line dark:divide-night-line">
              <thead className="bg-paper-2 dark:bg-night-3">
                <tr>
                  <SortableTh table={table} column="parcours" className={th} />
                  <SortableTh table={table} column="distance" className={cn(th, 'text-right')} />
                  <SortableTh table={table} column="denivele" className={cn(th, 'text-right')} />
                  <SortableTh table={table} column="terrain" className={th} />
                  <SortableTh table={table} column="statut" className={th} />
                  <th scope="col" className={cn(th, 'text-right')}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-white text-sm dark:divide-night-line dark:bg-night-2">
                {page.rows.map((trace) => (
                  <tr key={trace.id} className="transition-colors hover:bg-paper-2/60 dark:hover:bg-night-3/60">
                    <td className="px-5 py-3.5">
                      <p className="max-w-sm truncate font-semibold text-ink dark:text-snow">{trace.name}</p>
                      {trace.route && <p className="max-w-sm truncate text-xs text-ink-3 dark:text-snow-3">{trace.route}</p>}
                    </td>
                    <td data-label="Distance" className={cn(td, 'text-right tabular-nums text-ink-2 dark:text-snow-2')}>
                      {trace.distanceKm === null ? '—' : `${km.format(trace.distanceKm)} km`}
                    </td>
                    <td data-label="D+" className={cn(td, 'text-right tabular-nums text-ink-2 dark:text-snow-2')}>
                      {trace.elevationM === null ? '—' : `${metres.format(trace.elevationM)} m`}
                    </td>
                    <td data-label="Terrain" className={cn(td, 'text-ink-2 dark:text-snow-2')}>
                      {trace.terrain || '—'}
                    </td>
                    <td data-label="Statut" className={td}>
                      <span
                        className={cn(
                          'inline-flex rounded-full border px-2.5 py-0.5 font-narrow text-xs font-bold uppercase tracking-wider',
                          STATUS_TONE[trace.status]
                        )}
                      >
                        {TRACE_STATUS_LABELS[trace.status]}
                      </span>
                    </td>
                    <td data-label="Actions" className={cn(td, 'text-right')}>
                      <AdminRowActions>
                        <AdminPublicLink href={`/traces/${trace.id}`} itemName={trace.name} />
                        <AdminEditLink href={`/admin/traces/${trace.id}/edit`} itemName={trace.name} />
                      </AdminRowActions>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <TableSortStatus table={table} />
          </div>
          <TablePagination paging={paging} range={page} label="Pages de la bibliothèque" scrollTarget={tableBox} />
        </div>
      )}
    </AdminSection>
  );
}
