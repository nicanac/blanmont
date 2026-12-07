'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDaysIcon, ChevronLeftIcon, ChevronRightIcon, ListBulletIcon } from '@heroicons/react/24/outline';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';
import { cn } from '@/app/utils/cn';
import type { CalendarEvent } from '@/app/types';
import DaySheet from './DaySheet';
import PlannerDayCell, { TONE_MARK_CLASS } from './PlannerDayCell';
import {
  PLANNER_COLUMNS,
  PLANNER_GROUPS,
  WEEKDAY_LETTERS,
  buildPlannerYear,
  groupInitial,
  groupTone,
  isoOf,
  plannerMove,
  shortDayLabel,
  type PlannerLayout,
  type PlannerMonth,
} from './year-planner';

interface YearPlannerProps {
  year: number;
  /** Rides of `year`, from the server. */
  initialEvents: CalendarEvent[];
  /** Club day, Europe/Brussels. */
  todayIso: string;
}

const COLUMNS = Array.from({ length: PLANNER_COLUMNS }, (_, i) => i);

/** Linear grid: month name, 37 weekday-aligned days, rides of the month. */
const LINEAR_TRACK = 'grid-cols-[5.5rem_repeat(37,minmax(1.5rem,1fr))_3.5rem]';

/**
 * The year planner of /admin/events/planning: the twelve months at once, so the calendar manager
 * plans a whole season from one screen. One row per month on wide screens (Saturdays and Sundays
 * line up as columns), one card per month below. Every day opens the day sheet; arrows move
 * through the year (one tab stop, roving tabindex), Enter opens the day.
 */
export default function YearPlanner({ year, initialEvents, todayIso }: YearPlannerProps): React.ReactElement {
  const [events, setEvents] = useState<CalendarEvent[]>(initialEvents);
  const [openIso, setOpenIso] = useState<string | null>(null);
  const [activeIso, setActiveIso] = useState<string>(() =>
    todayIso.startsWith(`${year}-`) ? todayIso : isoOf(year, 0, 1),
  );
  const cells = useRef(new Map<string, HTMLDivElement>());
  const pendingFocus = useRef<PlannerLayout | null>(null);

  const planner = useMemo(() => buildPlannerYear(events, year, todayIso), [events, year, todayIso]);

  // Move the focus after the roving tab stop has moved (the cell is rendered with tabIndex 0 first).
  useEffect(() => {
    const layout = pendingFocus.current;
    if (!layout) return;
    pendingFocus.current = null;
    const cell = cells.current.get(`${layout}:${activeIso}`);
    cell?.focus();
    cell?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeIso]);

  const registerCell = useCallback(
    (layout: PlannerLayout, iso: string) =>
      (node: HTMLDivElement | null): void => {
        if (node) cells.current.set(`${layout}:${iso}`, node);
        else cells.current.delete(`${layout}:${iso}`);
      },
    [],
  );

  const openDay = useCallback((iso: string): void => {
    setActiveIso(iso);
    setOpenIso(iso);
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>, iso: string, layout: PlannerLayout): void => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'F2') {
        e.preventDefault();
        openDay(iso);
        return;
      }
      const next = plannerMove(iso, e.key, layout);
      // No day in that direction: leave the key to the browser, which scrolls the page.
      if (!next) return;
      e.preventDefault();
      pendingFocus.current = layout;
      setActiveIso(next);
    },
    [openDay],
  );

  const handleSaved = useCallback((saved: CalendarEvent): void => {
    setEvents((prev) => {
      const exists = prev.some((e) => e.id === saved.id);
      return exists ? prev.map((e) => (e.id === saved.id ? saved : e)) : [...prev, saved];
    });
  }, []);

  const handleDeleted = useCallback((id: string): void => {
    setEvents((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const closeDay = useCallback((): void => setOpenIso(null), []);

  const cellProps = {
    onOpen: openDay,
    onKeyDown: handleKeyDown,
    onFocusDay: setActiveIso,
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        id="planning-header-section"
        title={`Planning ${year}`}
        icon={CalendarDaysIcon}
        sheet="Planning annuel"
        description="Les douze mois sur une feuille : un clic sur un jour ajoute ou modifie ses sorties, le calendrier du club suit aussitôt."
        legend={[
          { term: 'Sorties', value: `${planner.rides} en ${year}` },
          {
            term: 'Samedis libres',
            value: String(planner.openSaturdays),
            hint: planner.openSaturdays > 0 ? 'à venir, sans sortie' : undefined,
          },
          {
            term: 'Dimanches libres',
            value: String(planner.openSundays),
            hint: planner.openSundays > 0 ? 'à venir, sans sortie' : undefined,
          },
        ]}
        actions={[
          {
            id: 'planning-prev-year',
            label: String(year - 1),
            href: `/admin/events/planning?annee=${year - 1}`,
            icon: ChevronLeftIcon,
            variant: 'secondary',
          },
          {
            id: 'planning-next-year',
            label: String(year + 1),
            href: `/admin/events/planning?annee=${year + 1}`,
            icon: ChevronRightIcon,
            variant: 'secondary',
          },
          {
            id: 'planning-list',
            label: 'Liste des sorties',
            href: '/admin/events',
            icon: ListBulletIcon,
            variant: 'secondary',
          },
        ]}
      />

      <section
        aria-labelledby="planning-grid-title"
        className="space-y-4 rounded-md border border-line bg-white p-4 sm:p-5 dark:border-night-line dark:bg-night-2"
      >
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div>
            <h2
              id="planning-grid-title"
              className="font-semiwide text-base font-extrabold uppercase tracking-wide text-ink dark:text-snow"
            >
              Saison {year}
            </h2>
            <p id="planning-grid-help" className="mt-1 max-w-prose text-sm text-ink-3 dark:text-snow-3">
              Choisissez un jour pour y planifier une sortie.
              {/* Keys only where a keyboard is likely: hidden on touch screens. */}
              <span className="pointer-coarse:hidden">
                {' '}
                Au clavier : flèches pour parcourir l’année, Entrée pour ouvrir le jour, Page ↑ ou ↓ pour changer de
                mois.
              </span>
            </p>
          </div>
          <ul aria-label="Groupes" className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {PLANNER_GROUPS.map((group) => (
              <li key={group} className="flex items-center gap-1.5 text-xs font-semibold text-ink-2 dark:text-snow-2">
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-5 items-center justify-center rounded-xs font-narrow text-legend font-bold',
                    TONE_MARK_CLASS[groupTone(group)],
                  )}
                >
                  {groupInitial(group)}
                </span>
                {group}
              </li>
            ))}
            <li className="flex items-center gap-1.5 text-xs font-semibold text-ink-2 dark:text-snow-2">
              <span aria-hidden="true" className="size-5 rounded-xs border border-line bg-paper-2 dark:border-night-line dark:bg-night-3" />
              Week-end
            </li>
            <li className="flex items-center gap-1.5 text-xs font-semibold text-ink-2 dark:text-snow-2">
              <span aria-hidden="true" className="relative size-5 rounded-xs border border-line bg-ambre/15 dark:border-night-line dark:bg-ambre/20">
                <span className="absolute right-0 top-0 size-2 rounded-bl-xs bg-ambre" />
              </span>
              Jour férié
            </li>
          </ul>
        </div>

        {/* Wide screens: one row per month, weekdays aligned so weekends form columns. */}
        <div className="hidden overflow-x-auto xl:block">
          <div
            role="grid"
            aria-label={`Planning ${year}, un mois par ligne`}
            aria-describedby="planning-grid-help"
            className={cn('grid min-w-[68rem] border-b border-line dark:border-night-line', LINEAR_TRACK)}
          >
            <div role="row" className="col-span-full grid grid-cols-subgrid">
              <div role="columnheader" className="sr-only">
                Mois
              </div>
              {COLUMNS.map((col) => (
                <div
                  key={col}
                  role="columnheader"
                  aria-hidden="true"
                  className={cn(
                    'pb-1 text-center font-narrow text-legend font-bold uppercase',
                    col % 7 >= 5 ? 'text-ink-2 dark:text-snow-2' : 'text-ink-3 dark:text-snow-3',
                  )}
                >
                  {WEEKDAY_LETTERS[col % 7]}
                </div>
              ))}
              <div
                role="columnheader"
                className="pb-1 text-right font-narrow text-legend font-bold uppercase text-ink-3 dark:text-snow-3"
              >
                Sorties
              </div>
            </div>
            {planner.months.map((month) => (
              <LinearRow
                key={month.month0}
                month={month}
                activeIso={activeIso}
                current={todayIso.slice(0, 7) === isoOf(year, month.month0, 1).slice(0, 7)}
                registerCell={registerCell}
                {...cellProps}
              />
            ))}
          </div>
        </div>

        {/* Phones and tablets: one card per month (1, 2 or 3 per row). */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:hidden">
          {planner.months.map((month) => (
            <MonthCard
              key={month.month0}
              year={year}
              month={month}
              activeIso={activeIso}
              registerCell={registerCell}
              {...cellProps}
            />
          ))}
        </div>

        <div className="border-t border-line pt-4 dark:border-night-line">
          <h3 className="font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
            Jours fériés {year}
          </h3>
          <ul className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
            {planner.holidays.map((holiday) => (
              <li key={holiday.iso} className="flex items-baseline gap-2 text-sm">
                <button
                  type="button"
                  onClick={() => openDay(holiday.iso)}
                  className="cursor-pointer text-left font-narrow font-bold tabular-nums text-ambre-ink underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:text-ambre"
                >
                  {shortDayLabel(holiday.iso)}
                </button>
                <span className="text-ink-2 dark:text-snow-2">{holiday.name}</span>
                {holiday.rides > 0 ? (
                  <span className="ml-auto font-narrow text-xs font-bold tabular-nums text-ink-3 dark:text-snow-3">
                    {holiday.rides} sortie{holiday.rides > 1 ? 's' : ''}
                  </span>
                ) : holiday.isPast ? null : (
                  <span className="ml-auto font-narrow text-xs text-ink-3 dark:text-snow-3">libre</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <DaySheet
        iso={openIso}
        events={events}
        onClose={closeDay}
        onSaved={handleSaved}
        onDeleted={handleDeleted}
      />
    </div>
  );
}

interface RowProps {
  month: PlannerMonth;
  activeIso: string;
  registerCell: (layout: PlannerLayout, iso: string) => (node: HTMLDivElement | null) => void;
  onOpen: (iso: string) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>, iso: string, layout: PlannerLayout) => void;
  onFocusDay: (iso: string) => void;
}

/** Empty columns before the 1st and after the last day keep the weekend stripes continuous. */
function Filler({ column }: { column: number }): React.ReactElement {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'h-12 border-l border-line dark:border-night-line',
        column % 7 >= 5 ? 'bg-paper-2/60 dark:bg-night-3/60' : 'bg-transparent',
      )}
    />
  );
}

function LinearRow({
  month,
  activeIso,
  current,
  registerCell,
  ...cellProps
}: RowProps & { current: boolean }): React.ReactElement {
  const trailing = PLANNER_COLUMNS - month.offset - month.days.length;
  return (
    <div role="row" className="col-span-full grid grid-cols-subgrid border-t border-line dark:border-night-line">
      <div
        role="rowheader"
        className={cn(
          'flex items-center pr-2 font-narrow text-xs font-bold uppercase tracking-wider',
          current ? 'text-brand-strong dark:text-brand-soft' : 'text-ink-2 dark:text-snow-2',
        )}
      >
        {month.label}
      </div>
      {Array.from({ length: month.offset }, (_, i) => (
        <Filler key={`lead-${i}`} column={i} />
      ))}
      {month.days.map((day) => (
        <PlannerDayCell
          key={day.iso}
          day={day}
          layout="linear"
          isActive={day.iso === activeIso}
          cellRef={registerCell('linear', day.iso)}
          {...cellProps}
        />
      ))}
      {Array.from({ length: trailing }, (_, i) => (
        <Filler key={`trail-${i}`} column={month.offset + month.days.length + i} />
      ))}
      <div
        role="gridcell"
        className="flex items-center justify-end border-l border-line font-narrow text-sm font-bold tabular-nums text-ink-2 dark:border-night-line dark:text-snow-2"
      >
        {month.rides > 0 ? month.rides : <span className="text-ink-3 dark:text-snow-3">–</span>}
      </div>
    </div>
  );
}

function MonthCard({ year, month, activeIso, registerCell, ...cellProps }: RowProps & { year: number }): React.ReactElement {
  const titleId = `planning-month-${year}-${month.month0}`;
  // Weeks of the card: leading blanks, then the days, cut every seven cells.
  const slots: Array<PlannerMonth['days'][number] | null> = [
    ...Array.from({ length: month.offset }, () => null),
    ...month.days,
  ];
  while (slots.length % 7 !== 0) slots.push(null);
  const weeks = Array.from({ length: slots.length / 7 }, (_, w) => slots.slice(w * 7, w * 7 + 7));

  return (
    <div className="rounded-md border border-line p-3 dark:border-night-line">
      <div className="mb-2 flex items-baseline justify-between">
        <h3 id={titleId} className="font-semiwide text-sm font-extrabold uppercase tracking-wide text-ink dark:text-snow">
          {month.label}
        </h3>
        <span className="font-narrow text-xs font-bold tabular-nums text-ink-3 dark:text-snow-3">
          {month.rides} sortie{month.rides > 1 ? 's' : ''}
        </span>
      </div>
      <div role="grid" aria-labelledby={titleId} className="space-y-1">
        <div role="row" className="grid grid-cols-7 gap-1">
          {WEEKDAY_LETTERS.map((letter, i) => (
            <div
              key={i}
              role="columnheader"
              aria-hidden="true"
              className="text-center font-narrow text-legend font-bold uppercase text-ink-3 dark:text-snow-3"
            >
              {letter}
            </div>
          ))}
        </div>
        {weeks.map((week, w) => (
          <div key={w} role="row" className="grid grid-cols-7 gap-1">
            {week.map((day, i) =>
              day ? (
                <PlannerDayCell
                  key={day.iso}
                  day={day}
                  layout="months"
                  isActive={day.iso === activeIso}
                  cellRef={registerCell('months', day.iso)}
                  {...cellProps}
                />
              ) : (
                <div key={`blank-${i}`} aria-hidden="true" />
              ),
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
