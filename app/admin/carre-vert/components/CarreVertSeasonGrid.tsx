'use client';

import React, { useMemo, useState } from 'react';
import { ProgressTick } from '@/app/components/carte/ProgressTick';
import { cn } from '@/app/utils/cn';
import { foldSearchText } from '@/app/lib/search-fold';
import type { CalendarEvent } from '@/app/types';
import {
  buildSeasonGrid,
  defaultSeasonYear,
  seasonCellText,
  seasonYears,
  type SeasonCellState,
  type SeasonMember,
} from '@/app/lib/carre-vert-season';
import { adminInputClass } from '@/app/admin/components/admin-field-classes';
import {
  adminBandClass,
  adminBandTitleClass,
  adminEyebrowClass,
  adminPanelHeadClass,
  adminPanelSubtitleClass,
} from '@/app/admin/components/admin-ui';

/**
 * The season at a glance on /admin/carre-vert: one row per member, one column per ride of the
 * year, a filled square where the member was there, a hairline where not, a dashed one for a
 * ride still to come. Each row carries the member's Carré Vert count against the year's
 * maximum. A ride's column head opens its attendance sheet in the panel above.
 * A real table: row and column headers, and every cell read in words.
 */
const CELL: Record<SeasonCellState, string> = {
  present: 'border-vert bg-vert dark:border-vert-vif dark:bg-vert-vif',
  absent: 'border-line bg-paper dark:border-night-line dark:bg-night-2',
  future: 'border-dashed border-ink-3 bg-transparent dark:border-snow-3',
};

const dayFormat = new Intl.DateTimeFormat('fr-BE', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
function rideDay(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  return dayFormat.format(new Date(Date.UTC(y, m - 1, d)));
}

export default function CarreVertSeasonGrid({
  events,
  members,
  attendanceMap,
  today,
  selectedEventId,
  onSelectEvent,
}: {
  events: CalendarEvent[];
  members: SeasonMember[];
  attendanceMap: Record<string, Record<string, unknown>>;
  /** The club's today (Brussels, YYYY-MM-DD). */
  today: string;
  selectedEventId: string | null;
  onSelectEvent: (eventId: string) => void;
}): React.ReactElement {
  const years = useMemo(() => seasonYears(events), [events]);
  const [year, setYear] = useState(() => defaultSeasonYear(events, today));
  const [query, setQuery] = useState('');
  const [attendedOnly, setAttendedOnly] = useState(true);

  const grid = useMemo(
    () => buildSeasonGrid(events, members, attendanceMap, year, today),
    [events, members, attendanceMap, year, today]
  );

  const rows = useMemo(() => {
    // Accent-insensitive: "sebastien" finds "Sébastien".
    const q = foldSearchText(query).trim();
    return grid.rows.filter(
      (r) => (!attendedOnly || r.rides > 0) && (!q || foldSearchText(r.name).includes(q))
    );
  }, [grid.rows, query, attendedOnly]);

  const titleId = 'carre-vert-season-title';

  return (
    <section aria-labelledby={titleId} className={cn(adminBandClass, 'space-y-4 p-5 sm:p-6')}>
      <div className={adminPanelHeadClass}>
        <div>
          <h2 id={titleId} className={adminBandTitleClass}>
            Saison {year} : grille des présences
          </h2>
          <p className={cn(adminPanelSubtitleClass, 'tabular-nums')}>
            {grid.rides.length} sortie{grid.rides.length > 1 ? 's' : ''} · {grid.max} carré
            {grid.max > 1 ? 's' : ''} possible{grid.max > 1 ? 's' : ''} sur l’année,{' '}
            {grid.maxToDate} à ce jour
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="carre-vert-season-year">
            Saison
          </label>
          <select
            id="carre-vert-season-year"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className={cn(adminInputClass, 'w-auto tabular-nums')}
          >
            {(years.length > 0 ? years : [year]).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <input
            type="search"
            aria-label="Filtrer les membres"
            placeholder="Filtrer les membres…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className={cn(adminInputClass, 'w-48')}
          />
          <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-xs text-ink-2 dark:text-snow-2">
            <input
              type="checkbox"
              checked={attendedOnly}
              onChange={(e) => setAttendedOnly(e.target.checked)}
              className="size-4 accent-vert"
            />
            Présents au moins une fois
          </label>
        </div>
      </div>

      {/* Legend: the shapes, so the grid never relies on colour alone. */}
      <ul
        className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-3 dark:text-snow-3"
        aria-label="Légende"
      >
        {(['present', 'absent', 'future'] as const).map((s) => (
          <li key={s} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={cn('inline-block size-3 rounded-xs border', CELL[s])}
            />
            {s === 'present' ? 'Présent' : s === 'absent' ? 'Absent' : 'À venir'}
          </li>
        ))}
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block h-0.5 w-3 bg-ambre" />
          Sortie en semaine
        </li>
      </ul>

      {grid.rides.length === 0 ? (
        <p className="text-xs text-ink-3 dark:text-snow-3">
          Aucune sortie au calendrier pour {year}.
        </p>
      ) : rows.length === 0 ? (
        <p className="text-xs text-ink-3 dark:text-snow-3">Aucun membre ne correspond.</p>
      ) : (
        // Positioned: the cells' screen-reader words are absolute, and would widen the page otherwise.
        <div className="relative max-h-[70vh] overflow-auto rounded-sm border border-line dark:border-night-line">
          <table className="border-separate border-spacing-0 text-xs">
            <caption className="sr-only">
              Présences de la saison {year} : une ligne par membre, une colonne par sortie
            </caption>
            <thead className="sticky top-0 z-20 bg-paper-2 dark:bg-night">
              <tr>
                <td
                  rowSpan={2}
                  className="sticky left-0 z-30 border-b border-line bg-paper-2 dark:border-night-line dark:bg-night"
                />
                <th
                  rowSpan={2}
                  scope="col"
                  className={cn(
                    adminEyebrowClass,
                    'border-b border-line px-3 text-left dark:border-night-line'
                  )}
                >
                  Carrés
                </th>
                {grid.months.map((m) => (
                  <th
                    key={m.month}
                    colSpan={m.span}
                    scope="colgroup"
                    className={cn(
                      adminEyebrowClass,
                      'border-l border-line px-1 pt-1.5 text-left dark:border-night-line'
                    )}
                  >
                    {m.label}
                  </th>
                ))}
              </tr>
              <tr>
                {grid.rides.map((ride, i) => {
                  const monthStart = i === 0 || grid.rides[i - 1].month !== ride.month;
                  const selected = ride.id === selectedEventId;
                  return (
                    <th
                      key={ride.id}
                      scope="col"
                      className={cn(
                        'border-b border-line p-0 dark:border-night-line',
                        monthStart && 'border-l'
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectEvent(ride.id)}
                        aria-pressed={selected}
                        aria-label={`${rideDay(ride.isoDate)}, ${ride.location}${ride.weekend ? '' : ' (semaine)'} : ouvrir la feuille de présence`}
                        title={`${rideDay(ride.isoDate)} · ${ride.location}`}
                        className={cn(
                          'flex h-7 w-6 cursor-pointer flex-col items-center justify-center font-narrow text-legend font-bold tabular-nums transition-colors duration-150',
                          selected
                            ? 'bg-vert/15 text-vert-strong dark:text-vert-vif'
                            : 'text-ink-2 hover:bg-paper dark:text-snow-2 dark:hover:bg-night-3'
                        )}
                      >
                        {ride.day}
                        {!ride.weekend && (
                          <span aria-hidden="true" className="mt-0.5 h-0.5 w-3 bg-ambre" />
                        )}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <th
                    scope="row"
                    className="sticky left-0 z-10 max-w-44 truncate border-b border-line bg-paper px-3 py-1 text-left font-bold text-ink dark:border-night-line dark:bg-night-2 dark:text-snow"
                  >
                    {row.name}
                  </th>
                  <td className="border-b border-line px-3 py-1 dark:border-night-line">
                    <div className="flex w-32 items-center gap-2">
                      <span className="w-12 shrink-0 font-narrow font-bold tabular-nums text-ink-2 dark:text-snow-2">
                        {row.carres}/{grid.max}
                      </span>
                      <ProgressTick
                        value={row.carres}
                        max={grid.max}
                        ticks={Math.min(10, Math.max(1, grid.max))}
                        label={`Carrés de ${row.name}`}
                        valueText={`${row.carres} carré${row.carres > 1 ? 's' : ''} sur ${grid.max} possibles`}
                      />
                    </div>
                  </td>
                  {row.cells.map((state, i) => {
                    const ride = grid.rides[i];
                    const monthStart = i === 0 || grid.rides[i - 1].month !== ride.month;
                    return (
                      <td
                        key={ride.id}
                        className={cn(
                          'border-b border-line p-0 text-center dark:border-night-line',
                          monthStart && 'border-l',
                          ride.id === selectedEventId && 'bg-vert/10'
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn('mx-auto block size-3.5 rounded-xs border', CELL[state])}
                        />
                        <span className="sr-only">{`${rideDay(ride.isoDate)} : ${seasonCellText(state)}`}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
