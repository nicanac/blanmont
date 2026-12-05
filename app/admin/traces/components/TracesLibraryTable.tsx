'use client';

import React, { useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import Badge, { type BadgeVariant } from '@/app/components/ui/Badge';
import { RouteThumb } from '@/app/components/carte/RouteThumb';
import { Sparkline } from '@/app/components/carte/Sparkline';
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
import {
  adminEyebrowClass,
  adminRowClass,
  adminTableClass,
  adminTbodyClass,
  adminTdClass,
  adminThClass,
  adminTheadClass,
} from '../../components/admin-ui';
import {
  filterTraceRows,
  relativeProfile,
  TRACE_STATUS_LABELS,
  type TraceLibraryRow,
  type TraceLibraryStatus,
} from './trace-library';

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

/** Status chips as on the dashboard: validated in green, to rate in amber, the rest on paper. */
const STATUS_BADGE: Record<TraceLibraryStatus, BadgeVariant> = {
  done: 'success',
  progress: 'outline',
  rate: 'warning',
  todo: 'paper',
  archive: 'paper',
  unknown: 'paper',
};

const th = adminThClass;
const td = cn(adminTdClass, 'whitespace-nowrap');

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
      tone="band"
      flush
      title="Bibliothèque des traces"
      description="Nom, profil, terrain, liens ou tracé GPX de chaque fiche."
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
      <p className={cn(adminEyebrowClass, 'border-b border-line px-5 py-2.5 tabular-nums dark:border-night-line')} aria-live="polite">
        {summary}
      </p>

      {visible.length === 0 ? (
        count === 0 ? (
          <p className="px-5 py-4 text-xs text-ink-3 dark:text-snow-3">
            Aucun parcours au catalogue.{' '}
            <Link href="/admin/traces/import" className="font-semibold text-brand-strong hover:underline dark:text-brand-soft">
              Importez-en un
            </Link>{' '}
            ou{' '}
            <Link href="/admin/add-trace" className="font-semibold text-brand-strong hover:underline dark:text-brand-soft">
              ajoutez-le à la main
            </Link>
            .
          </p>
        ) : (
          <p className="px-5 py-4 text-xs text-ink-3 dark:text-snow-3">{`Aucun parcours ne correspond à « ${query.trim()} ».`}</p>
        )
      ) : (
        <div ref={tableBox}>
          <div className="table-stack overflow-x-auto">
            <TableSortPicker table={table} />
            <table className={adminTableClass}>
              <thead className={adminTheadClass}>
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
              <tbody className={adminTbodyClass}>
                {page.rows.map((trace) => (
                  <tr key={trace.id} className={adminRowClass}>
                    <td className={adminTdClass}>
                      <div className="flex items-center gap-3">
                        {/* The route as drawn on its sheet; an empty frame when the trace has no track. */}
                        <span
                          aria-hidden="true"
                          className="flex h-10 w-14 shrink-0 items-center justify-center rounded-xs border border-line bg-paper-2 dark:border-night-line dark:bg-night"
                        >
                          {trace.polyline && (
                            <RouteThumb
                              polyline={trace.polyline}
                              name={trace.name}
                              width={56}
                              height={40}
                              className="h-full w-full"
                              decorative
                            />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="max-w-sm truncate font-bold text-ink dark:text-snow">{trace.name}</p>
                          {trace.route && <p className="max-w-sm truncate text-xs text-ink-3 dark:text-snow-3">{trace.route}</p>}
                        </div>
                      </div>
                    </td>
                    <td data-label="Distance" className={cn(td, 'text-right tabular-nums text-ink-2 dark:text-snow-2')}>
                      {trace.distanceKm === null ? '—' : `${km.format(trace.distanceKm)} km`}
                    </td>
                    <td data-label="D+" className={cn(td, 'text-right tabular-nums text-ink-2 dark:text-snow-2')}>
                      <span className="inline-flex items-center justify-end gap-2">
                        {trace.elevationSpark && (
                          <Sparkline
                            values={relativeProfile(trace.elevationSpark)}
                            label={`Profil d’altitude de ${trace.name}`}
                            className="h-5 w-16 text-bistre"
                          />
                        )}
                        <span>{trace.elevationM === null ? '—' : `${metres.format(trace.elevationM)} m`}</span>
                      </span>
                    </td>
                    <td data-label="Terrain" className={cn(td, 'text-ink-2 dark:text-snow-2')}>
                      {trace.terrain || '—'}
                    </td>
                    <td data-label="Statut" className={td}>
                      <Badge variant={STATUS_BADGE[trace.status]} size="sm">
                        {TRACE_STATUS_LABELS[trace.status]}
                      </Badge>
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
