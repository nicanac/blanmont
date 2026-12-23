'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  CalendarDaysIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClipboardDocumentIcon,
  DocumentDuplicateIcon,
  ListBulletIcon,
  PencilSquareIcon,
} from '@heroicons/react/24/outline';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';
import { cn } from '@/app/utils/cn';
import type { CalendarEvent } from '@/app/types';
import DaySheet, { type SheetNote } from './DaySheet';
import PlannerContextMenu, { type PlannerMenuItem } from './PlannerContextMenu';
import PlannerDayCell, { TONE_MARK_CLASS } from './PlannerDayCell';
import { usePlannerClip } from './planner-clipboard';
import {
  PLANNER_COLUMNS,
  PLANNER_GROUPS,
  WEEKDAY_LETTERS,
  buildPlannerYear,
  clipDay,
  clipRideLine,
  clipToBody,
  clipToEvent,
  groupInitial,
  groupTone,
  isoOf,
  longDayLabel,
  plannerMove,
  ridesCount,
  ridesToPaste,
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

/** A right-click menu on one day: where it opened and the cell it returns the focus to. */
interface DayMenu {
  iso: string;
  x: number;
  y: number;
  origin: HTMLElement;
  fromKeyboard: boolean;
}

/**
 * The year planner of /admin/events/planning: the twelve months at once, so the calendar manager
 * plans a whole season from one screen. One row per month on wide screens (Saturdays and Sundays
 * line up as columns), one card per month below. Every day opens the day sheet; arrows move
 * through the year (one tab stop, roving tabindex), Enter opens the day.
 *
 * A day also copies and pastes: right click (long press on touch, Shift+F10 or the menu key on a
 * keyboard) opens its menu, Ctrl+C / Ctrl+V work on the focused day, and the day sheet carries the
 * same two buttons. A paste creates the copied rides (hour, place, distances, group, remarks,
 * address, traces) on the target day, never twice the same ride.
 */
export default function YearPlanner({ year, initialEvents, todayIso }: YearPlannerProps): React.ReactElement {
  const [events, setEvents] = useState<CalendarEvent[]>(initialEvents);
  const [openIso, setOpenIso] = useState<string | null>(null);
  const [activeIso, setActiveIso] = useState<string>(() =>
    todayIso.startsWith(`${year}-`) ? todayIso : isoOf(year, 0, 1),
  );
  const [clip, setClip] = usePlannerClip();
  const [menu, setMenu] = useState<DayMenu | null>(null);
  const [pastingIso, setPastingIso] = useState<string | null>(null);
  // Result of a copy or paste made from the open day sheet: shown inside it, since a toast would sit under the modal.
  const [sheetNote, setSheetNote] = useState<SheetNote | null>(null);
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
    setSheetNote(null);
    setOpenIso(iso);
  }, []);

  /** A result for the user: inside the day sheet when it is open (under its backdrop a toast is lost), else a toast. */
  const notify = useCallback((kind: SheetNote['kind'], text: string, inSheet: boolean): void => {
    if (inSheet) setSheetNote({ kind, text });
    else toast[kind](text);
  }, []);

  const handleSaved = useCallback((saved: CalendarEvent): void => {
    setEvents((prev) => {
      const exists = prev.some((e) => e.id === saved.id);
      return exists ? prev.map((e) => (e.id === saved.id ? saved : e)) : [...prev, saved];
    });
  }, []);

  const copyDay = useCallback(
    (iso: string, inSheet = false): void => {
      const next = clipDay(iso, events);
      if (!next) {
        notify('info', `Aucune sortie à copier le ${shortDayLabel(iso)}`, inSheet);
        return;
      }
      setClip(next);
      const count = next.rides.length;
      notify('success', `${ridesCount(count)} copiée${count > 1 ? 's' : ''} · ${shortDayLabel(iso)}`, inSheet);
    },
    [events, setClip, notify],
  );

  const pasteDay = useCallback(
    async (iso: string, inSheet = false): Promise<void> => {
      if (pastingIso) return;
      if (!clip) {
        notify('info', 'Rien à coller : copiez d’abord un jour avec sorties (clic droit › Copier)', inSheet);
        return;
      }
      const rides = ridesToPaste(clip, iso, events);
      if (rides.length === 0) {
        notify(
          'info',
          `${shortDayLabel(iso)} a déjà ${clip.rides.length > 1 ? 'ces sorties' : 'cette sortie'} : rien à coller`,
          inSheet,
        );
        return;
      }
      if (inSheet) setSheetNote(null);
      setPastingIso(iso);
      let done = 0;
      try {
        for (const ride of rides) {
          const response = await fetch('/api/admin/events', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            // The grid shows what the day already holds: a second ride there is a choice.
            body: JSON.stringify({ ...clipToBody(ride, iso), allowSameDay: true }),
          });
          const result = (await response.json().catch(() => null)) as { id?: string; error?: string } | null;
          if (!response.ok || !result?.id) {
            const progress = done > 0 ? ` (${done} sur ${rides.length} collée${done > 1 ? 's' : ''})` : '';
            notify('error', `${result?.error || 'Impossible de coller la sortie'}${progress}`, inSheet);
            return;
          }
          handleSaved(clipToEvent(result.id, ride, iso));
          done++;
        }
        notify('success', `${ridesCount(done)} collée${done > 1 ? 's' : ''} · ${longDayLabel(iso)}`, inSheet);
      } catch {
        notify('error', 'Connexion perdue : la sortie n’est pas collée', inSheet);
      } finally {
        setPastingIso(null);
      }
    },
    [clip, events, handleSaved, pastingIso, notify],
  );

  const openMenu = useCallback((e: React.MouseEvent<HTMLDivElement>, iso: string): void => {
    e.preventDefault();
    const cell = e.currentTarget;
    let { clientX: x, clientY: y } = e;
    // Shift+F10 and the menu key send a contextmenu event with no pointer: open under the day.
    const pointerType = (e.nativeEvent as Partial<PointerEvent>).pointerType;
    const fromKeyboard = (x === 0 && y === 0) || pointerType === '';
    if (x === 0 && y === 0) {
      const box = cell.getBoundingClientRect();
      x = box.left + box.width / 2;
      y = box.bottom;
    }
    setActiveIso(iso);
    setMenu({ iso, x, y, origin: cell, fromKeyboard });
  }, []);

  const closeMenu = useCallback(
    (restoreFocus: boolean): void => {
      if (restoreFocus && menu?.origin.isConnected) menu.origin.focus({ preventScroll: true });
      setMenu(null);
    },
    [menu],
  );

  const menuItems = useMemo<PlannerMenuItem[]>(() => {
    if (!menu) return [];
    const { iso } = menu;
    const own = clipDay(iso, events);
    const count = own?.rides.length ?? 0;
    const pasteCount = clip ? ridesToPaste(clip, iso, events).length : 0;
    return [
      {
        id: 'open',
        label: count > 0 ? 'Modifier le jour' : 'Planifier une sortie',
        hint: count > 0 ? ridesCount(count) : undefined,
        icon: PencilSquareIcon,
        shortcut: 'Entrée',
        onSelect: () => openDay(iso),
      },
      {
        id: 'copy',
        label: count > 1 ? `Copier les ${count} sorties` : 'Copier la sortie',
        hint: own ? clipRideLine(own.rides[0]) : 'Aucune sortie ce jour',
        icon: DocumentDuplicateIcon,
        shortcut: 'Ctrl C',
        disabled: count === 0,
        onSelect: () => copyDay(iso),
      },
      {
        id: 'paste',
        label: 'Coller ici',
        hint: !clip
          ? 'Copiez d’abord un jour'
          : pasteCount === 0
            ? 'Déjà sur ce jour'
            : `${ridesCount(pasteCount)} de ${shortDayLabel(clip.from)}${count > 0 ? ', en plus de celles du jour' : ''}`,
        icon: ClipboardDocumentIcon,
        shortcut: 'Ctrl V',
        disabled: !clip || pasteCount === 0 || pastingIso !== null,
        onSelect: () => void pasteDay(iso),
      },
    ];
  }, [menu, events, clip, pastingIso, openDay, copyDay, pasteDay]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>, iso: string, layout: PlannerLayout): void => {
      // Ctrl/Cmd + C or V on a day copies or pastes its rides (not while text is selected on the page).
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && !e.defaultPrevented) {
        const key = e.key.toLowerCase();
        if ((key === 'c' || key === 'v') && !window.getSelection()?.toString()) {
          // A day without ride has nothing to copy: leave Ctrl+C to the browser instead of swallowing it.
          if (key === 'c' && !events.some((event) => event.isoDate === iso)) return;
          e.preventDefault();
          // Holding the keys down must not copy or paste again and again.
          if (e.repeat) return;
          if (key === 'c') copyDay(iso);
          else void pasteDay(iso);
          return;
        }
      }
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
    [openDay, copyDay, pasteDay, events],
  );

  const handleDeleted = useCallback((id: string): void => {
    setEvents((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const closeDay = useCallback((): void => {
    setSheetNote(null);
    setOpenIso(null);
  }, []);

  // Rides a paste on the open day would create: none when the day already holds what the clipboard has.
  const sheetPasteCount = useMemo(
    () => (openIso && clip ? ridesToPaste(clip, openIso, events).length : 0),
    [openIso, clip, events],
  );

  const cellProps = {
    onOpen: openDay,
    onKeyDown: handleKeyDown,
    onFocusDay: setActiveIso,
    onContextMenu: openMenu,
    copiedIso: clip?.from ?? null,
    busyIso: pastingIso,
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        id="planning-header-section"
        title={`Planning ${year}`}
        icon={CalendarDaysIcon}
        sheet="Planning annuel"
        description="Les douze mois sur une feuille : un clic sur un jour ajoute ou modifie ses sorties, un clic droit les copie ou les colle, le calendrier du club suit aussitôt."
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
                mois, Ctrl C et Ctrl V pour copier et coller, Maj F10 pour le menu.
              </span>
            </p>
            <p className="mt-1 flex max-w-prose items-start gap-1.5 text-sm font-semibold text-ink-2 dark:text-snow-2">
              <DocumentDuplicateIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-strong dark:text-brand-soft" />
              <span>
                Deux jours identiques ? Clic droit sur un jour, « Copier », puis clic droit sur un autre, « Coller ici » : heure, lieu,
                distances, groupe et traces suivent.
                <span className="hidden pointer-coarse:inline"> Sur mobile : boutons de la fiche du jour, ou appui long sur Android.</span>
              </span>
            </p>
            {clip ? (
              <div
                aria-live="polite"
                className="mt-2 flex max-w-prose items-center gap-2 rounded-xs border border-dashed border-brand/60 px-2 py-1 text-xs text-ink-2 dark:border-brand-soft/60 dark:text-snow-2"
              >
                <ClipboardDocumentIcon aria-hidden="true" className="size-4 shrink-0 text-brand-strong dark:text-brand-soft" />
                <span className="min-w-0 flex-1 truncate">
                  <strong className="font-narrow font-bold uppercase tracking-wide">Copié</strong> · {shortDayLabel(clip.from)} ·{' '}
                  {ridesCount(clip.rides.length)} ({clip.rides.map(clipRideLine).join(' ; ')})
                </span>
                <button
                  type="button"
                  onClick={() => setClip(null)}
                  className="shrink-0 cursor-pointer font-semibold text-brand-strong underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:text-brand-soft"
                >
                  Vider
                </button>
              </div>
            ) : null}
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
              {/* The cell stays in the grid flow (only its text is hidden): an `sr-only` cell is
                  absolutely positioned and would pull every weekday letter one column left. */}
              <div role="columnheader">
                <span className="sr-only">Mois</span>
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
        clip={clip}
        pasteCount={sheetPasteCount}
        note={sheetNote}
        onCopy={() => openIso && copyDay(openIso, true)}
        onPaste={() => openIso && void pasteDay(openIso, true)}
        pasting={pastingIso !== null}
      />

      {menu ? (
        <PlannerContextMenu
          // A right click elsewhere remounts the menu: fresh position, fresh glide.
          key={`${menu.iso}:${menu.x}:${menu.y}`}
          title={longDayLabel(menu.iso)}
          x={menu.x}
          y={menu.y}
          items={menuItems}
          fromKeyboard={menu.fromKeyboard}
          onClose={closeMenu}
        />
      ) : null}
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
  onContextMenu: (event: React.MouseEvent<HTMLDivElement>, iso: string) => void;
  /** Day held by the planner clipboard, drawn with a dashed neatline. */
  copiedIso: string | null;
  /** Day a paste is writing to. */
  busyIso: string | null;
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
  copiedIso,
  busyIso,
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
          isCopied={day.iso === copiedIso}
          isBusy={day.iso === busyIso}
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

function MonthCard({
  year,
  month,
  activeIso,
  registerCell,
  copiedIso,
  busyIso,
  ...cellProps
}: RowProps & { year: number }): React.ReactElement {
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
        {/* Single letters mean nothing read aloud, and each day's name is in its own label. */}
        <div aria-hidden="true" className="grid grid-cols-7 gap-1">
          {WEEKDAY_LETTERS.map((letter, i) => (
            <div
              key={i}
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
                  isCopied={day.iso === copiedIso}
                  isBusy={day.iso === busyIso}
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
