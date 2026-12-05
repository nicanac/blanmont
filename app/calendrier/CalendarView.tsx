'use client';

import { useState, useMemo, useEffect, useCallback, type ReactElement, type ReactNode } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CalendarEvent, EventReview } from '../types';
import type { EventAlbums } from '../lib/event-albums';
import CalendarDrawer, { isEventDone } from './CalendarDrawer';
import RideWeatherBadge from '../components/ui/RideWeatherBadge';
import { parseDateInfo } from '../lib/carreVert';
import { orderAgendaEvents } from '../lib/agendaOrder';
import type { CalendarAttendee } from '../lib/poll-attendance';
import { hasRideTrace, rideTraceLinks } from '../lib/ride-traces';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  Squares2X2Icon,
  ListBulletIcon,
  MagnifyingGlassIcon,
  PencilSquareIcon,
  MapPinIcon,
  ClockIcon,
  UserGroupIcon,
  CalendarDaysIcon,
  XMarkIcon,
  ChatBubbleLeftRightIcon,
  ArrowTurnDownRightIcon,
} from '@heroicons/react/24/outline';
import { BicycleIcon } from '@/app/components/ui/CyclingIcons';
import GpxLink from '@/app/components/ui/GpxLink';
import Badge from '@/app/components/ui/Badge';
import { buttonVariants } from '@/app/components/ui/Button';
import FilterChips from '@/app/components/ui/FilterChips';
import { cn } from '../utils/cn';
import { formatDistances, formatRating } from '../utils/format';
import { useAuth } from '../context/AuthContext';
import { useGroupLabels } from '../context/GroupLabelsContext';
import { useIsMounted } from '../utils/useIsMounted';

const MONTH_NAMES = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

const WEEKDAY_NAMES = [
  { short: 'Lun', full: 'Lundi' },
  { short: 'Mar', full: 'Mardi' },
  { short: 'Mer', full: 'Mercredi' },
  { short: 'Jeu', full: 'Jeudi' },
  { short: 'Ven', full: 'Vendredi' },
  { short: 'Sam', full: 'Samedi', isWeekend: true },
  { short: 'Dim', full: 'Dimanche', isWeekend: true },
];

function getDaysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfMonth(year: number, month: number) {
  const day = new Date(year, month, 1).getDay();
  // Monday start: Sun(0) -> 6, Mon(1) -> 0
  return day === 0 ? 6 : day - 1;
}

const normalizeText = (str: string) =>
  str
    ? str
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
    : '';

type AttendeeInfo = CalendarAttendee;
type ViewMode = 'grid' | 'agenda';
type FilterType = 'all' | 'saturday' | 'sunday' | 'gpx';

interface AgendaItemProps {
  event: CalendarEvent;
  attendees: AttendeeInfo[];
  reviews: EventReview[];
  isNextRide: boolean;
  isToday: boolean;
  isPast: boolean;
  onSelectEvent: (event: CalendarEvent) => void;
  isAdmin: boolean;
  mounted: boolean;
}

/** Segmented controls of the toolbar (month, view): same look as the view switch of /traces. */
const segmentGroup =
  'inline-flex shrink-0 rounded-md border border-line bg-white p-0.5 dark:border-night-line dark:bg-night-2';
const segment =
  'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-sm px-3 font-narrow text-xs font-bold uppercase tracking-[0.08em] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand sm:min-h-9 sm:min-w-9';
const segmentIdle =
  'text-ink-3 hover:bg-paper-2 hover:text-ink dark:text-snow-3 dark:hover:bg-night-3 dark:hover:text-snow';
const segmentOn = 'bg-ink text-white dark:bg-snow dark:text-night';

/** Live dot of the « Prochaine sortie » chip (Badge icon slot); still under reduced motion. */
function LiveDot({ className }: { className?: string }): ReactElement {
  return (
    <span aria-hidden="true" className={cn('flex items-center justify-center', className)}>
      <span className="size-1.5 rounded-full bg-current motion-safe:animate-pulse" />
    </span>
  );
}

/** Secondary actions of a ride footer (attendees, debriefings): quiet text buttons. */
const quietAction =
  'relative z-10 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-sm text-ink-2 transition-colors duration-150 hover:bg-paper-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:min-h-9 dark:text-snow-2 dark:hover:bg-night-3 dark:hover:text-snow';

/**
 * One ride of the agenda. Two columns: the date stamp, then the ride (chips and title, weather
 * top right, facts, shortcut, then a footer with the GPX downloads and the attendees). The title
 * button stretches over the whole card (::after) and opens the drawer; every other control sits
 * above it (relative z-10), so no control is nested in another.
 *
 * On a phone the date column is otherwise empty below the stamp, so it takes the weather (stacked
 * under the stamp) and the admin edit button (bottom left, on the footer row). The wrappers of the
 * desktop layout turn into `display: contents` there, so their children become grid items; the DOM
 * order (title, edit, GPX, attendees) still matches the visual and tab order on both layouts.
 */
function AgendaItem({
  event,
  attendees,
  reviews,
  isNextRide,
  isToday,
  isPast,
  onSelectEvent,
  isAdmin,
  mounted,
}: AgendaItemProps): ReactElement {
  const { label: groupLabel, key: groupKey, compare: compareGroups } = useGroupLabels();
  const dateInfo = parseDateInfo(event.isoDate);
  const isWeekend = dateInfo?.isWeekend ?? false;
  let weekdayStr = '';
  let monthStr = '';
  let fullDateStr = event.isoDate;

  if (dateInfo) {
    const utcDate = new Date(Date.UTC(dateInfo.year, dateInfo.month - 1, dateInfo.day));
    weekdayStr = utcDate.toLocaleDateString('fr-FR', { timeZone: 'UTC', weekday: 'long' });
    monthStr = utcDate.toLocaleDateString('fr-FR', { timeZone: 'UTC', month: 'short' });
    fullDateStr = utcDate.toLocaleDateString('fr-FR', {
      timeZone: 'UTC',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }

  const traces = rideTraceLinks(event);
  const attendeeCount = attendees.length;
  // French decimal comma, like every figure of the site: « 4,5/5 ».
  const avgRating = reviews.length
    ? formatRating(reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length)
    : null;
  const hasStats = attendeeCount > 0 || avgRating !== null;
  const hasFooter = traces.length > 0 || hasStats;
  // On a phone the sign-ups move into the group badges, so the footer keeps the GPX and debriefings.
  const hasPhoneFooter = traces.length > 0 || avgRating !== null;
  const groupName = event.group ? groupLabel(event.group) : '';
  const openDetails = (): void => onSelectEvent(event);

  // Sign-ups per group for the phone badges (« GR1 : 6 »), in the admin order, like the drawer:
  // merged codes (A, A-) count together, members without a group come last. The ride's own group
  // keeps its badge with no count while nobody from it has signed up.
  const signUps = new Map<string, number>();
  if (event.group) signUps.set(groupKey(event.group), 0);
  for (const attendee of attendees) {
    const bucket = groupKey(attendee.group);
    signUps.set(bucket, (signUps.get(bucket) ?? 0) + 1);
  }
  const groupTallies = [...signUps].sort(([a], [b]) => (a && b ? compareGroups(a, b) : a ? -1 : b ? 1 : 0));

  // Status chips: only what sets a ride apart. Every weekend ride is a club ride, so no chip says so.
  const chips: ReactNode[] = [];
  if (isNextRide) {
    chips.push(
      <Badge key="next" variant="brand-solid" size="sm" icon={LiveDot}>
        Prochaine sortie
      </Badge>
    );
  } else if (isToday) {
    chips.push(
      <Badge key="today" variant="neutral" size="sm">
        Aujourd&apos;hui
      </Badge>
    );
  }
  if (isPast) {
    chips.push(
      <Badge key="past" variant="paper" size="sm">
        Sortie terminée
      </Badge>
    );
  } else if (!isWeekend) {
    chips.push(
      <Badge key="event" variant="brand" size="sm">
        Événement
      </Badge>
    );
  }
  if (groupName) {
    chips.push(
      // From sm the sign-ups stay in the footer (« 6 inscrits »), so this badge only names the group.
      <Badge key="group" variant="paper" size="sm" className="max-sm:hidden">
        {groupName}
      </Badge>
    );
  }
  for (const [bucket, count] of groupTallies) {
    chips.push(
      <Badge key={`signups-${bucket}`} variant="paper" size="sm" className="sm:hidden">
        {bucket ? groupLabel(bucket) : 'Sans groupe'}
        {count > 0 && (
          <>
            &nbsp;: <span className="tabular-nums">{count}</span>
            <span className="sr-only"> {count === 1 ? 'inscrit' : 'inscrits'}</span>
          </>
        )}
      </Badge>
    );
  }

  return (
    <li>
      <article
        className={cn(
          'group/ride relative grid gap-x-4 rounded-md border p-4 transition-colors duration-150 sm:gap-x-5 sm:p-5',
          // Phone: the date column stacks stamp, then weather; the 1fr row takes the height the ride
          // text adds. The edit button sits on the footer row (row 4), or at the bottom of that free
          // row when the ride has no footer, so it never adds height of its own.
          "grid-cols-[3.5rem_minmax(0,1fr)] grid-rows-[auto_auto_1fr_auto] [grid-template-areas:'date_main'_'wx_main'_'._main'_'edit_foot']",
          // From sm: stamp, then the ride row (text + weather + edit), then the footer under the ride.
          "sm:grid-cols-[4.5rem_minmax(0,1fr)] sm:grid-rows-none sm:[grid-template-areas:'date_main'_'._foot']",
          isNextRide
            ? 'border-brand/50 bg-white hover:border-brand dark:border-brand/50 dark:bg-night-2 dark:hover:border-brand'
            : isPast
              ? 'border-line bg-paper hover:border-line-strong dark:border-night-line dark:bg-night dark:hover:border-night-line-strong'
              : 'border-line bg-white hover:border-line-strong dark:border-night-line dark:bg-night-2 dark:hover:border-night-line-strong'
        )}
      >
        {/* Date stamp: the title button already says the full date to screen readers. */}
        <div
          aria-hidden="true"
          className={cn(
            'flex flex-col items-center justify-center self-start rounded-sm border px-1 py-2 text-center [grid-area:date]',
            isNextRide
              ? 'border-brand/30 bg-brand-tint text-ink dark:bg-brand/15 dark:text-snow'
              : isToday
                ? 'border-ink bg-ink text-white dark:border-snow dark:bg-snow dark:text-night'
                : isWeekend
                  ? 'border-line bg-paper-2 text-ink dark:border-night-line dark:bg-night-3 dark:text-snow'
                  : 'border-line bg-paper text-ink-3 dark:border-night-line dark:bg-night-2 dark:text-snow-3'
          )}
        >
          <span
            className={cn(
              'font-narrow text-xs font-bold uppercase tracking-[0.1em]',
              isToday && !isNextRide
                ? 'text-brand-strong dark:text-brand-soft'
                : isNextRide || isWeekend
                  ? 'text-brand-strong dark:text-brand-soft'
                  : 'text-ink-3 dark:text-snow-3'
            )}
          >
            {weekdayStr.slice(0, 3)}
          </span>
          <span className="my-0.5 font-semiwide text-2xl font-extrabold leading-none tabular-nums sm:text-3xl">
            {dateInfo?.day ?? ''}
          </span>
          <span
            className={cn(
              'font-narrow text-xs font-bold uppercase tracking-[0.1em]',
              isToday && !isNextRide ? 'opacity-90' : 'text-ink-3 dark:text-snow-3'
            )}
          >
            {monthStr}
          </span>
        </div>

        {/* Ride row: a wrapping flex row from sm; on a phone its parts are placed by the card grid. */}
        <div className="contents sm:flex sm:flex-wrap sm:items-start sm:justify-between sm:gap-x-4 sm:gap-y-3 sm:[grid-area:main]">
          <div className="min-w-0 [grid-area:main] sm:flex-1 sm:basis-56">
            {chips.length > 0 && <div className="mb-1.5 flex flex-wrap items-center gap-1.5">{chips}</div>}
            <h3 className="text-base font-bold leading-snug text-ink sm:text-lg dark:text-snow">
              <button
                type="button"
                onClick={openDetails}
                aria-haspopup="dialog"
                className="cursor-pointer text-left transition-colors duration-150 group-hover/ride:text-brand-strong focus-visible:outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-brand dark:group-hover/ride:text-brand-soft"
              >
                {event.location}
                <span className="sr-only">, {fullDateStr}</span>
              </button>
            </h3>

            <ul className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-ink-2 dark:text-snow-2">
              {event.departure && (
                <li className="inline-flex items-center gap-1.5">
                  <ClockIcon className="size-4 shrink-0 text-ink-3 dark:text-snow-3" aria-hidden="true" />
                  <span>
                    Départ à{' '}
                    <strong className="font-semibold tabular-nums text-ink dark:text-snow">{event.departure}</strong>
                  </span>
                </li>
              )}
              {event.distances && (
                <li className="inline-flex items-center gap-1.5">
                  <BicycleIcon className="size-4 shrink-0 text-ink-3 dark:text-snow-3" aria-hidden="true" />
                  <strong className="font-semibold tabular-nums text-ink dark:text-snow">{formatDistances(event.distances)}</strong>
                </li>
              )}
              {event.address && (
                <li className="inline-flex min-w-0 items-start gap-1.5">
                  <MapPinIcon className="mt-0.5 size-4 shrink-0 text-ink-3 dark:text-snow-3" aria-hidden="true" />
                  <span className="min-w-0 break-words">{event.address}</span>
                </li>
              )}
            </ul>

            {/* Hidden on a phone to keep the card short; the drawer still shows the shortcut. */}
            {event.alternative && (
              <p className="mt-1.5 flex items-start gap-1.5 text-sm text-ink-2 max-sm:hidden dark:text-snow-2">
                <ArrowTurnDownRightIcon className="mt-0.5 size-4 shrink-0 text-ambre-ink dark:text-ambre" aria-hidden="true" />
                {/* Wraps: the rain plan is a key fact, never cut by an ellipsis (#346). */}
                <span className="min-w-0 text-pretty">
                  <span className="font-semibold text-ink dark:text-snow">Raccourci&nbsp;:</span> {event.alternative}
                </span>
              </p>
            )}
          </div>

          <div className="contents sm:flex sm:shrink-0 sm:items-center sm:gap-2">
            <RideWeatherBadge
              isoDate={event.isoDate}
              departure={event.departure}
              compact
              stackOnPhone
              className="mt-2 [grid-area:wx] sm:mt-0"
            />
            {mounted && isAdmin && (
              <Link
                href={`/admin/events/${event.id}/edit`}
                className={cn(
                  buttonVariants({ variant: 'admin-secondary', size: 'icon' }),
                  'relative z-10 mt-3 self-end justify-self-center sm:mt-0 sm:self-auto',
                  hasPhoneFooter ? '[grid-area:edit]' : '[grid-area:3/1]'
                )}
                title="Modifier la sortie"
                aria-label={`Modifier la sortie ${event.location}`}
              >
                <PencilSquareIcon className="size-4" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>

        {hasFooter && (
          <footer
            className={cn(
              'mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-3 [grid-area:foot] dark:border-night-line',
              !hasPhoneFooter && 'max-sm:hidden'
            )}
          >
            {traces.length > 0 && (
              <div className="action-row flex grow flex-wrap gap-2 sm:grow-0">
                {traces.map((trace) => (
                  // One link per trace when the ride has one per group or distance: « GPX · GR1 » then.
                  <GpxLink
                    key={trace.index}
                    href={trace.href}
                    title={trace.title}
                    compact={traces.length > 1}
                    size="sm"
                    className="relative z-10"
                  />
                ))}
              </div>
            )}

            {hasStats && (
              <div className={cn('ml-auto flex flex-wrap items-center justify-end gap-1', !avgRating && 'max-sm:hidden')}>
                {attendeeCount > 0 && (
                  // On a phone the group badges carry the sign-ups.
                  <button type="button" onClick={openDetails} aria-haspopup="dialog" className={cn(quietAction, 'max-sm:hidden')}>
                    <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-vert" />
                    <span>
                      <strong className="font-semibold tabular-nums text-ink dark:text-snow">{attendeeCount}</strong>{' '}
                      {attendeeCount === 1 ? 'inscrit' : 'inscrits'}
                    </span>
                  </button>
                )}

                {avgRating && (
                  <button type="button" onClick={openDetails} aria-haspopup="dialog" className={quietAction}>
                    <ChatBubbleLeftRightIcon className="size-4 shrink-0 text-ink-3 dark:text-snow-3" aria-hidden="true" />
                    <span>
                      <strong className="font-semibold tabular-nums text-ink dark:text-snow">{avgRating}/5</strong>
                      {' · '}
                      {reviews.length} {reviews.length > 1 ? 'débriefings' : 'débriefing'}
                    </span>
                  </button>
                )}
              </div>
            )}
          </footer>
        )}
      </article>
    </li>
  );
}

export default function CalendarView({
  events,
  attendanceMap = {},
  initialReviewsMap = {},
  albums = { linked: {}, candidates: {} },
}: {
  events: CalendarEvent[];
  attendanceMap?: Record<string, AttendeeInfo[]>;
  initialReviewsMap?: Record<string, EventReview[]>;
  /** Gallery albums of each ride: linked ones, and same-day candidates for admins. */
  albums?: EventAlbums;
}) {
  const { isAdmin } = useAuth();
  const mounted = useIsMounted();
  const searchParams = useSearchParams();

  const paramDate = searchParams?.get('date');
  const paramEventId = searchParams?.get('event') || searchParams?.get('eventId');

  const initialSelection = useMemo(() => {
    let targetEvent: CalendarEvent | null = null;
    let initialDate = new Date();

    if (paramEventId) {
      targetEvent = events.find((e) => e.id === paramEventId) || null;
    }
    if (!targetEvent && paramDate) {
      const dateInfo = parseDateInfo(paramDate);
      const targetIso = dateInfo ? dateInfo.isoDate : paramDate;
      targetEvent = events.find((e) => e.isoDate === targetIso) || null;
    }

    if (targetEvent) {
      const dateInfo = parseDateInfo(targetEvent.isoDate);
      if (dateInfo) {
        initialDate = new Date(dateInfo.year, dateInfo.month - 1, dateInfo.day);
      }
    } else if (paramDate) {
      const dateInfo = parseDateInfo(paramDate);
      if (dateInfo) {
        initialDate = new Date(dateInfo.year, dateInfo.month - 1, dateInfo.day);
      }
    }

    return { initialDate, targetEvent };
  }, [paramDate, paramEventId, events]);

  const [currentDate, setCurrentDate] = useState<Date>(() => initialSelection.initialDate);
  const [viewMode, setViewMode] = useState<ViewMode>('agenda');
  const [filterType, setFilterType] = useState<FilterType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(() => initialSelection.targetEvent);
  const [reviewsMap, setReviewsMap] = useState<Record<string, EventReview[]>>(initialReviewsMap);

  const [prevParamKey, setPrevParamKey] = useState(`${paramDate || ''}:${paramEventId || ''}`);
  const currentParamKey = `${paramDate || ''}:${paramEventId || ''}`;

  if (currentParamKey !== prevParamKey) {
    setPrevParamKey(currentParamKey);
    if (initialSelection.targetEvent) {
      setSelectedEvent(initialSelection.targetEvent);
      setCurrentDate(initialSelection.initialDate);
    } else if (paramDate) {
      setCurrentDate(initialSelection.initialDate);
    }
  }

  const handleReviewsUpdated = useCallback((eventId: string, newReviews: EventReview[]) => {
    setReviewsMap((prev) => ({
      ...prev,
      [eventId]: newReviews,
    }));
  }, []);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  const isSearching = Boolean(searchQuery.trim());

  // Global search across ALL months and years (past & future) with diacritic normalization
  const searchedEvents = useMemo(() => {
    if (!isSearching) return [];
    const query = normalizeText(searchQuery);

    const matches = events
      .filter((e) => {
        if (!e.isoDate) return false;
        const dateInfo = parseDateInfo(e.isoDate);

        // Category Filter during search
        if (filterType === 'saturday') {
          if (!dateInfo || dateInfo.dayOfWeek !== 6) return false;
        } else if (filterType === 'sunday') {
          if (!dateInfo || dateInfo.dayOfWeek !== 0) return false;
        } else if (filterType === 'gpx') {
          if (!hasRideTrace(e)) return false;
        }

        const matchesLocation = normalizeText(e.location || '').includes(query);
        const matchesAddress = normalizeText(e.address || '').includes(query);
        const matchesRemarks = normalizeText(e.remarks || '').includes(query);
        const matchesDistances = normalizeText(e.distances || '').includes(query);
        const matchesAlternative = normalizeText(e.alternative || '').includes(query);
        const matchesGroup = normalizeText(e.group || '').includes(query);
        const matchesDate = (e.isoDate || '').toLowerCase().includes(query);
        const monthName = dateInfo ? normalizeText(MONTH_NAMES[dateInfo.month - 1] || '') : '';
        const matchesMonthName = monthName.includes(query);

        return (
          matchesLocation ||
          matchesAddress ||
          matchesRemarks ||
          matchesDistances ||
          matchesAlternative ||
          matchesGroup ||
          matchesDate ||
          matchesMonthName
        );
      });
    return orderAgendaEvents(matches, (e) => isEventDone(e.isoDate, e.departure));
  }, [events, searchQuery, filterType, isSearching]);

  // Current Month Days
  const daysInMonth = getDaysInMonth(year, month);
  const firstDayOfWeek = getFirstDayOfMonth(year, month);
  const daysInPrevMonth = getDaysInMonth(year, month - 1);

  // Previous month padding
  const prevMonthPadding = Array.from({ length: firstDayOfWeek }, (_, i) => {
    const day = daysInPrevMonth - firstDayOfWeek + i + 1;
    const d = new Date(year, month - 1, day);
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { day, currentMonth: false, dateStr, isWeekend: false };
  });

  // Current month days
  const currentMonthDays = Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1;
    const d = new Date(year, month, day);
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayOfWeek = d.getDay(); // 0 = Sun, 6 = Sat
    return { day, currentMonth: true, dateStr, isWeekend: dayOfWeek === 0 || dayOfWeek === 6 };
  });

  // Next month padding (up to 35 or 42 slots)
  const totalSlotsNeeded = prevMonthPadding.length + currentMonthDays.length > 35 ? 42 : 35;
  const remainingSlots = totalSlotsNeeded - (prevMonthPadding.length + currentMonthDays.length);
  const nextMonthPadding = Array.from({ length: remainingSlots }, (_, i) => {
    const day = i + 1;
    const d = new Date(year, month + 1, day);
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { day, currentMonth: false, dateStr, isWeekend: false };
  });

  const allCalendarDays = [...prevMonthPadding, ...currentMonthDays, ...nextMonthPadding];

  // Month Events (for standard month-by-month navigation)
  const monthEvents = useMemo(() => {
    const inMonth = events.filter((e) => {
      if (!e.isoDate) return false;
      const dateInfo = parseDateInfo(e.isoDate);
      if (!dateInfo || dateInfo.year !== year || dateInfo.month - 1 !== month) return false;

      // Category Filter
      if (filterType === 'saturday') {
        if (dateInfo.dayOfWeek !== 6) return false;
      } else if (filterType === 'sunday') {
        if (dateInfo.dayOfWeek !== 0) return false;
      } else if (filterType === 'gpx') {
        if (!hasRideTrace(e)) return false;
      }

      return true;
    });
    // Agenda order (next ride on top); the grid places events by date so it is unaffected
    return orderAgendaEvents(inMonth, (e) => isEventDone(e.isoDate, e.departure));
  }, [events, year, month, filterType]);

  // Next immediate scheduled event for highlighting
  const nextScheduledEventId = useMemo(() => {
    const future = events
      .filter((e) => e.isoDate >= todayStr)
      .sort((a, b) => a.isoDate.localeCompare(b.isoDate));
    return future.length > 0 ? future[0].id : null;
  }, [events, todayStr]);

  // Group searched events by month for clear scanability
  const groupedSearchedEvents = useMemo(() => {
    if (!isSearching) return [];
    const groups: { monthKey: string; monthLabel: string; events: CalendarEvent[] }[] = [];
    searchedEvents.forEach((ev) => {
      const [y, m] = ev.isoDate.split('-').map(Number);
      const monthLabel = `${MONTH_NAMES[m - 1]} ${y}`;
      // Only merge with the previous group: a month can appear twice (upcoming, then past)
      let grp = groups[groups.length - 1];
      if (!grp || grp.monthLabel !== monthLabel) {
        grp = { monthKey: `${y}-${m}-${groups.length}`, monthLabel, events: [] };
        groups.push(grp);
      }
      grp.events.push(ev);
    });
    return groups;
  }, [searchedEvents, isSearching]);

  // Base events for count badges (month or search, unfiltered by category)
  const baseEventsForCounts = useMemo(() => {
    if (isSearching) {
      const query = normalizeText(searchQuery);
      return events.filter((e) => {
        if (!e.isoDate) return false;
        const [, m] = e.isoDate.split('-').map(Number);
        const matchesLocation = normalizeText(e.location || '').includes(query);
        const matchesAddress = normalizeText(e.address || '').includes(query);
        const matchesRemarks = normalizeText(e.remarks || '').includes(query);
        const matchesDistances = normalizeText(e.distances || '').includes(query);
        const matchesAlternative = normalizeText(e.alternative || '').includes(query);
        const matchesGroup = normalizeText(e.group || '').includes(query);
        const matchesDate = (e.isoDate || '').toLowerCase().includes(query);
        const monthName = normalizeText(MONTH_NAMES[m - 1] || '');
        const matchesMonthName = monthName.includes(query);
        return (
          matchesLocation ||
          matchesAddress ||
          matchesRemarks ||
          matchesDistances ||
          matchesAlternative ||
          matchesGroup ||
          matchesDate ||
          matchesMonthName
        );
      });
    }

    return events.filter((e) => {
      if (!e.isoDate) return false;
      const dateInfo = parseDateInfo(e.isoDate);
      return dateInfo?.year === year && dateInfo?.month - 1 === month;
    });
  }, [events, isSearching, searchQuery, year, month]);

  const filterCounts = useMemo(() => {
    let saturday = 0;
    let sunday = 0;
    let gpx = 0;

    baseEventsForCounts.forEach((e) => {
      const dateInfo = parseDateInfo(e.isoDate);
      if (dateInfo?.dayOfWeek === 6) saturday++;
      if (dateInfo?.dayOfWeek === 0) sunday++;
      if (hasRideTrace(e)) gpx++;
    });

    return {
      all: baseEventsForCounts.length,
      saturday,
      sunday,
      gpx,
    };
  }, [baseEventsForCounts]);

  // Navigation handlers
  const goToPreviousMonth = useCallback(() => setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)), []);
  const goToNextMonth = useCallback(() => setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)), []);
  const goToToday = useCallback(() => setCurrentDate(new Date()), []);

  const handleJumpToMonth = (isoDate: string) => {
    const [y, m] = isoDate.split('-').map(Number);
    setCurrentDate(new Date(y, m - 1, 1));
    setSearchQuery('');
  };

  // Keyboard navigation for previous/next months when not typing in inputs
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName.toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea') return;

      if (e.key === 'ArrowLeft') {
        goToPreviousMonth();
      } else if (e.key === 'ArrowRight') {
        goToNextMonth();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goToPreviousMonth, goToNextMonth]);

  return (
    <div className="space-y-6">
      {/* ──── Month, search, view and filters ──── */}
      <div className="space-y-3 rounded-md border border-line bg-white p-3 sm:p-4 dark:border-night-line dark:bg-night-2">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* The title is wide enough for the longest month, so the arrows never move under the pointer. */}
          <div className="flex items-center justify-between gap-3 sm:justify-start sm:gap-4">
            <h2
              aria-live="polite"
              className="font-semiwide text-lg font-extrabold leading-tight tracking-tight text-ink sm:min-w-[13.5rem] sm:text-2xl dark:text-snow"
            >
              {MONTH_NAMES[month]}{' '}
              <span className="font-semibold tabular-nums text-ink-3 dark:text-snow-3">{year}</span>
            </h2>

            <div role="group" aria-label="Changer de mois" className={segmentGroup}>
              <button
                type="button"
                onClick={goToPreviousMonth}
                className={cn(segment, segmentIdle, 'px-0')}
                title="Mois précédent (touche ←)"
                aria-label="Mois précédent"
              >
                <ChevronLeftIcon className="size-4" aria-hidden="true" />
              </button>
              <button type="button" onClick={goToToday} className={cn(segment, segmentIdle)} title="Revenir au mois en cours">
                <span className="sm:hidden" aria-hidden="true">
                  Auj.
                </span>
                <span className="sr-only sm:not-sr-only">Aujourd&apos;hui</span>
              </button>
              <button
                type="button"
                onClick={goToNextMonth}
                className={cn(segment, segmentIdle, 'px-0')}
                title="Mois suivant (touche →)"
                aria-label="Mois suivant"
              >
                <ChevronRightIcon className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex items-stretch gap-2">
            {/* Searches the whole season, not only the month shown */}
            <div className="relative min-w-0 flex-1 lg:w-72 lg:flex-none">
              <MagnifyingGlassIcon
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setSearchQuery('');
                }}
                placeholder="Lieu, distance, mois…"
                aria-label="Rechercher une sortie sur toute la saison (lieu, distance ou mois)"
                autoComplete="off"
                enterKeyHint="search"
                className="h-full min-h-11 w-full rounded-md border border-line bg-white pl-9 pr-10 text-sm text-ink transition-colors duration-150 placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand sm:min-h-0 dark:border-night-line dark:bg-night-2 dark:text-snow dark:placeholder:text-snow-3 [&::-webkit-search-cancel-button]:hidden"
              />
              {isSearching && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow"
                  aria-label="Effacer la recherche"
                >
                  <XMarkIcon className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <div role="group" aria-label="Affichage" className={segmentGroup}>
              <button
                type="button"
                onClick={() => setViewMode('agenda')}
                aria-pressed={viewMode === 'agenda' || isSearching}
                title="Liste chronologique des sorties"
                className={cn(segment, viewMode === 'agenda' || isSearching ? segmentOn : segmentIdle)}
              >
                <ListBulletIcon className="size-4" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">Agenda</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-pressed={viewMode === 'grid' && !isSearching}
                title="Grille du mois"
                className={cn(segment, viewMode === 'grid' && !isSearching ? segmentOn : segmentIdle)}
              >
                <Squares2X2Icon className="size-4" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">Grille</span>
              </button>
            </div>
          </div>
        </div>

        {/* Same filter row as the back-office: the selected chip is ink, the counts follow the month or the search. */}
        <div className="border-t border-line pt-3 dark:border-night-line">
          <FilterChips<FilterType>
            label="Filtrer les sorties"
            // Two even rows of two on a phone instead of three chips and an orphan.
            className="grid grid-cols-2 sm:flex [&>button]:justify-center sm:[&>button]:justify-start"
            value={filterType}
            onChange={setFilterType}
            options={[
              { value: 'all', label: 'Toutes', count: filterCounts.all },
              { value: 'saturday', label: 'Samedi', count: filterCounts.saturday },
              { value: 'sunday', label: 'Dimanche', count: filterCounts.sunday },
              { value: 'gpx', label: 'Avec GPX', count: filterCounts.gpx },
            ]}
          />
        </div>
      </div>

      {/* ──── Active Search Mode: Global Results Across All Months ──── */}
      {isSearching ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-md border border-line bg-white py-1 pl-4 pr-2 dark:border-night-line dark:bg-night-2">
            <p aria-live="polite" className="py-2 text-sm text-ink-2 dark:text-snow-2">
              <strong className="font-semibold tabular-nums text-ink dark:text-snow">
                {searchedEvents.length} résultat{searchedEvents.length !== 1 ? 's' : ''}
              </strong>{' '}
              pour « <span className="font-semibold text-ink dark:text-snow">{searchQuery}</span> » sur toute la saison
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-md px-2 text-sm font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-ink sm:min-h-9 dark:text-snow dark:decoration-night-line dark:hover:decoration-snow"
            >
              Effacer la recherche
            </button>
          </div>

          {groupedSearchedEvents.length > 0 ? (
            <div className="space-y-8">
              {groupedSearchedEvents.map((grp) => (
                <div key={grp.monthKey} className="space-y-3">
                  <div className="flex items-center justify-between border-b border-line dark:border-night-line pb-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink dark:text-white flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-brand" />
                      <span>{grp.monthLabel}</span>
                    </h3>
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-semibold text-ink-3 dark:text-snow-3 tabular-nums">
                        {grp.events.length} {grp.events.length === 1 ? 'sortie' : 'sorties'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleJumpToMonth(grp.events[0].isoDate)}
                        className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-ink sm:min-h-8 dark:text-snow dark:decoration-night-line dark:hover:decoration-snow"
                      >
                        Voir le mois{' '}
                        <span className="sr-only">de {grp.monthLabel}</span>
                      </button>
                    </div>
                  </div>

                  <ul className="space-y-3" role="list">
                    {grp.events.map((event) => (
                      <AgendaItem
                        key={event.id}
                        event={event}
                        attendees={attendanceMap[event.id] || []}
                        reviews={reviewsMap[event.id] || []}
                        isNextRide={event.id === nextScheduledEventId}
                        isToday={event.isoDate === todayStr}
                        isPast={isEventDone(event.isoDate, event.departure)}
                        onSelectEvent={setSelectedEvent}
                        isAdmin={isAdmin}
                        mounted={mounted}
                      />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-md border border-line dark:border-night-line bg-white dark:bg-night-2 p-10 sm:p-12 text-center space-y-3">
              <CalendarDaysIcon className="mx-auto h-10 w-10 text-ink-3 dark:text-snow-3" />
              <h3 className="text-base font-bold text-ink dark:text-white">
                Aucune sortie ne correspond à votre recherche
              </h3>
              <p className="text-xs sm:text-sm text-ink-3 dark:text-snow-3 max-w-md mx-auto leading-relaxed">
                Aucune sortie ne correspond à « <strong className="text-ink dark:text-white font-semibold">{searchQuery}</strong> » sur l&apos;ensemble de la saison 2026. Essayez de chercher un nom de commune (ex : Villers, Namur, Wavre), une distance en km, ou vérifiez l&apos;orthographe.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className={buttonVariants()}
                >
                  <XMarkIcon className="h-4 w-4" />
                  <span>Effacer la recherche</span>
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* ──── Regular Month View (Grid or Agenda) ──── */
        <>
          {viewMode === 'grid' && (
            <div className="rounded-md border border-line dark:border-night-line bg-white dark:bg-night-2 overflow-hidden">
              {/* Weekday Header Row */}
              <div className="grid grid-cols-7 border-b border-line dark:border-night-line bg-paper-2 dark:bg-night-3 text-center text-xs font-bold uppercase tracking-[0.06em] text-ink-3 dark:text-snow-3">
                {WEEKDAY_NAMES.map((wd, i) => (
                  <div
                    key={i}
                    className={cn(
                      'py-2 sm:py-3 border-r border-line dark:border-night-line last:border-r-0',
                      wd.isWeekend ? 'text-brand-strong dark:text-brand-soft bg-paper-2 dark:bg-night-3' : ''
                    )}
                  >
                    <span className="hidden sm:inline">{wd.full}</span>
                    <span className="sm:hidden">{wd.short}</span>
                  </div>
                ))}
              </div>

              {/* Month Calendar Grid (7 columns) */}
              <div className="grid grid-cols-7 divide-x divide-y divide-line dark:divide-night-line">
                {allCalendarDays.map((cell, idx) => {
                  const dayEvents = cell.currentMonth
                    ? monthEvents.filter((e) => e.isoDate === cell.dateStr)
                    : [];
                  const isToday = cell.dateStr === todayStr;

                  return (
                    <div
                      key={idx}
                      className={cn(
                        'min-h-[85px] sm:min-h-[135px] p-1 sm:p-2.5 transition-colors flex flex-col justify-between',
                        cell.currentMonth
                          ? cell.isWeekend
                            ? 'bg-paper dark:bg-night-2/90'
                            : 'bg-white dark:bg-night-2'
                          : 'bg-paper/60 dark:bg-night/50 opacity-40 select-none'
                      )}
                    >
                      {/* Day number header */}
                      <div className="flex items-center justify-between mb-1 sm:mb-1.5">
                        <span
                          className={cn(
                            'text-xs font-bold tabular-nums inline-flex items-center justify-center',
                            isToday
                              ? 'h-5 w-5 sm:h-6 sm:w-6 rounded-full bg-brand text-white text-xs'
                              : cell.isWeekend
                              ? 'text-ink dark:text-white'
                              : 'text-ink-3 dark:text-snow-3'
                          )}
                        >
                          {cell.day}
                        </span>

                        {dayEvents.length > 0 && (
                          <span className="h-1.5 w-1.5 rounded-full bg-brand" />
                        )}
                      </div>

                      {/* Event Cards inside cell */}
                      <div className="space-y-1 sm:space-y-1.5 flex-1">
                        {dayEvents.map((event) => {
                          const attendees = attendanceMap[event.id] || [];
                          return (
                            <button
                              key={event.id}
                              type="button"
                              onClick={() => setSelectedEvent(event)}
                              aria-label={`Détails de la sortie ${event.location} à ${event.departure}`}
                              className="w-full text-left rounded p-2 sm:p-1.5 min-h-[44px] sm:min-h-0 bg-paper-2 dark:bg-night-3 text-ink dark:text-white border border-line dark:border-night-line hover:bg-brand hover:text-white hover:border-brand transition-colors group/ev flex flex-col justify-center focus:outline-hidden focus-visible:ring-2 focus-visible:ring-brand cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-bold text-xs sm:text-xs truncate leading-tight">
                                  {event.location}
                                </span>
                                {event.departure && (
                                  <span className="hidden sm:inline text-xs font-semibold tabular-nums opacity-90 shrink-0">
                                    {event.departure}
                                  </span>
                                )}
                              </div>

                              {event.distances && (
                                <p className="text-xs sm:text-xs opacity-80 truncate mt-0.5 tabular-nums">
                                  {formatDistances(event.distances)}
                                </p>
                              )}

                              {attendees.length > 0 && (
                                <div className="mt-0.5 sm:mt-1 flex items-center gap-1 text-xs sm:text-xs text-vert dark:text-vert-vif">
                                  <UserGroupIcon className="h-3 w-3 shrink-0" />
                                  <span className="tabular-nums">{attendees.length}</span>
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {viewMode === 'agenda' && (
            <div>
              {monthEvents.length > 0 ? (
                <ul className="space-y-3" role="list">
                  {monthEvents.map((event) => (
                    <AgendaItem
                      key={event.id}
                      event={event}
                      attendees={attendanceMap[event.id] || []}
                      reviews={reviewsMap[event.id] || []}
                      isNextRide={event.id === nextScheduledEventId}
                      isToday={event.isoDate === todayStr}
                      isPast={isEventDone(event.isoDate, event.departure)}
                      onSelectEvent={setSelectedEvent}
                      isAdmin={isAdmin}
                      mounted={mounted}
                    />
                  ))}
                </ul>
              ) : (
                <div className="rounded-md border border-line dark:border-night-line bg-white dark:bg-night-2 p-10 sm:p-12 text-center space-y-3">
                  <CalendarDaysIcon className="mx-auto h-10 w-10 text-ink-3 dark:text-snow-3" />
                  <h3 className="text-base font-bold text-ink dark:text-white">
                    {filterType !== 'all' ? 'Aucune sortie pour ce filtre' : 'Aucune sortie programmée ce mois-ci'}
                  </h3>
                  <p className="text-xs sm:text-sm text-ink-3 dark:text-snow-3 max-w-md mx-auto leading-relaxed">
                    {filterType !== 'all'
                      ? `Aucune sortie ne correspond au filtre sélectionné pour ${MONTH_NAMES[month]} ${year}. Réinitialisez les filtres pour consulter l'ensemble des rendez-vous.`
                      : `Aucun rassemblement n'est encore inscrit au calendrier officiel pour ${MONTH_NAMES[month]} ${year}.`}
                  </p>
                  {filterType !== 'all' ? (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => setFilterType('all')}
                        className={buttonVariants({ variant: 'outline' })}
                      >
                        Afficher toutes les sorties de {MONTH_NAMES[month]} {year}
                      </button>
                    </div>
                  ) : (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={goToToday}
                        className={buttonVariants({ variant: 'outline' })}
                      >
                        Revenir au mois en cours
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ──── Slide-out Detail Drawer ──── */}
      <CalendarDrawer
        event={selectedEvent}
        open={!!selectedEvent}
        onClose={() => setSelectedEvent(null)}
        attendees={selectedEvent ? attendanceMap[selectedEvent.id] || [] : []}
        reviews={selectedEvent ? reviewsMap[selectedEvent.id] || [] : []}
        albums={selectedEvent ? albums.linked[selectedEvent.id] : undefined}
        albumCandidates={selectedEvent ? albums.candidates[selectedEvent.id] : undefined}
        onReviewsUpdated={(newReviews) => {
          if (selectedEvent) {
            handleReviewsUpdated(selectedEvent.id, newReviews);
          }
        }}
      />
    </div>
  );
}

