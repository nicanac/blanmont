import React from 'react';
import Link from 'next/link';
import {
  ArrowDownTrayIcon,
  ArrowRightIcon,
  ClipboardDocumentCheckIcon,
  ClockIcon,
  MapPinIcon,
} from '@heroicons/react/24/outline';
import { RoutePlate } from '@/app/components/carte/RoutePlate';
import Badge from '@/app/components/ui/Badge';
import GroupName from '@/app/components/shared/GroupName';
import { CYCLING_GROUPS, PACE_GROUPS, type PaceGroupCode } from '@/app/constants/cycling';
import PelotonBriefingAction from '../../PelotonBriefingAction';
import { GroupRoadBars, PollSlotStrip } from '../PelotonBars';
import { formatDashboardDate, type AdminDashboardData } from '../../../lib/dashboard-data';

const GROUP_CODES: readonly PaceGroupCode[] = CYCLING_GROUPS;

function paceOf(code: PaceGroupCode): string {
  return PACE_GROUPS.find((g) => g.id === code)?.speed ?? '';
}

export default function PelotonSection({
  data,
}: {
  data: AdminDashboardData;
}): React.ReactElement {
  const {
    saturdayDeparture,
    activePoll,
    nextAvailablePoll,
    nextPollHref,
    activeAttendees,
    nextRide,
    nextRideTraces,
    groupCounts,
    dayCounts,
    slotCounts,
    briefingGroups,
    nextRideRoute,
  } = data;

  const pollStatusBadge = activePoll ? (
    <Badge variant="success" size="sm">
      Sondage ouvert
    </Badge>
  ) : nextAvailablePoll ? (
    <Badge variant="warning" size="sm">
      Brouillon
    </Badge>
  ) : (
    <Badge variant="paper" size="sm">
      Aucun sondage
    </Badge>
  );

  return (
    <section
      aria-labelledby="peloton-heading"
      className="border-t-2 border-ink dark:border-snow-2 border-x border-b border-x-line border-b-line dark:border-x-night-line dark:border-b-night-line bg-white dark:bg-night-2 p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-line dark:border-night-line pb-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2
            id="peloton-heading"
            className="font-wide text-lg sm:text-xl font-extrabold uppercase tracking-tight text-ink dark:text-snow"
          >
            {activePoll
              ? activePoll.title
              : nextRide
                ? nextRide.location
                : 'Peloton du week-end'}
          </h2>
          {pollStatusBadge}
        </div>

        <PelotonBriefingAction
          pollTitle={activePoll?.title}
          dateStr={
            nextRide
              ? formatDashboardDate(nextRide.isoDate)
              : activePoll?.weekendIsoDate
                ? formatDashboardDate(activePoll.weekendIsoDate)
                : undefined
          }
          attendeesCount={activeAttendees}
          groups={briefingGroups}
          departureLocation={nextRide?.location}
          departureTime={nextRide?.departure}
          distance={nextRide?.distances}
          traces={nextRideTraces}
        />
      </div>

      {/* Ride Logistics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night p-3.5 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <MapPinIcon className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="block font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
              Lieu de départ
            </span>
            <span className="block font-semibold text-ink dark:text-snow truncate">
              {nextRide?.location || 'Place de la Féchère, Blanmont'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 min-w-0">
          <ClockIcon className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="block font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
              Rendez-vous
            </span>
            <span className="block font-semibold text-ink dark:text-snow tabular-nums">
              {nextRide?.departure || saturdayDeparture}
              {nextRide?.isoDate && ` · ${formatDashboardDate(nextRide.isoDate)}`}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 min-w-0">
          <ArrowDownTrayIcon className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="block font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
              Parcours &amp; GPX
            </span>
            {nextRideTraces.length > 0 ? (
              <span className="flex flex-wrap gap-x-3">
                {nextRideTraces.map((trace) => (
                  <a
                    key={trace.index}
                    href={trace.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-brand-strong hover:underline dark:text-brand-soft truncate"
                  >
                    <span>{trace.title || nextRide?.distances || 'Télécharger la trace'}</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                ))}
              </span>
            ) : (
              <span className="text-ink-3 dark:text-snow-3 italic">
                {nextRide?.distances ? `${nextRide.distances} (GPX à venir)` : 'À définir'}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* The next ride's route plate: course, departure mark, elevation line. */}
      {nextRideRoute && (
        <RoutePlate
          route={nextRideRoute}
          caption={
            nextRide
              ? `Parcours · ${formatDashboardDate(nextRide.isoDate)}${nextRideTraces.length > 1 ? ` · ${nextRideTraces[0].title || 'Trace 1'}` : ''}`
              : 'Parcours'
          }
          layout="side"
        />
      )}

      {/* Group Breakdown Ledger Rows */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
            Composition des groupes ({activeAttendees} cycliste
            {activeAttendees > 1 ? 's' : ''})
          </h3>
          {activePoll && (
            <div className="flex items-center gap-3 font-narrow text-xs text-ink-3 dark:text-snow-3">
              <span>
                Samedi :{' '}
                <strong className="tabular-nums text-ink dark:text-snow">
                  {dayCounts.samedi}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Dimanche :{' '}
                <strong className="tabular-nums text-ink dark:text-snow">
                  {dayCounts.dimanche}
                </strong>
              </span>
            </div>
          )}
        </div>

        {activePoll && slotCounts && (
          <PollSlotStrip
            weekendIsoDate={activePoll.weekendIsoDate}
            counts={slotCounts}
            riders={activeAttendees}
          />
        )}

        <GroupRoadBars
          rows={GROUP_CODES.map((code) => ({
            code,
            name: <GroupName code={code} variant="full" />,
            pace: paceOf(code),
            count: groupCounts[`Groupe ${code}`] || 0,
          }))}
        />
      </div>

      {/* Footer Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 font-narrow text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <Link
            href={nextPollHref}
            className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-brand-strong hover:underline dark:text-brand-soft"
          >
            <span>Prochain sondage</span>
            <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <Link
            href="/admin/groupes"
            className="font-semibold uppercase tracking-wider text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow hover:underline"
          >
            Groupes &amp; pelotons
          </Link>
          <Link
            href="/admin/events"
            className="font-semibold uppercase tracking-wider text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow hover:underline"
          >
            Calendrier
          </Link>
        </div>

        <Link
          href="/admin/pointage-express"
          className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-ink hover:text-brand-strong dark:text-snow dark:hover:text-brand-soft transition-colors"
        >
          <ClipboardDocumentCheckIcon className="h-4 w-4 text-brand" aria-hidden="true" />
          <span>Pointage Express</span>
        </Link>
      </div>
    </section>
  );
}
