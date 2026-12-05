'use client';

import { type ReactElement, type ReactNode } from 'react';
import Link from 'next/link';
import type { CalendarEvent, EventReview } from '../types';
import RideWeatherBadge from '../components/ui/RideWeatherBadge';
import { parseDateInfo } from '../lib/carreVert';
import type { CalendarAttendee } from '../lib/poll-attendance';
import { rideTraceLinks } from '../lib/ride-traces';
import {
  PencilSquareIcon,
  MapPinIcon,
  ClockIcon,
  ChatBubbleLeftRightIcon,
  ArrowTurnDownRightIcon,
} from '@heroicons/react/24/outline';
import { BicycleIcon } from '@/app/components/ui/CyclingIcons';
import GpxLink from '@/app/components/ui/GpxLink';
import Badge from '@/app/components/ui/Badge';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '../utils/cn';
import { formatDistances, formatRating } from '../utils/format';
import { useGroupLabels } from '../context/GroupLabelsContext';

type AttendeeInfo = CalendarAttendee;

export interface AgendaItemProps {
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
export default function AgendaItem({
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
