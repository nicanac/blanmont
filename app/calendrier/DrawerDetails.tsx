'use client';

import React from 'react';
import Link from 'next/link';
import {
  MapPinIcon,
  UserGroupIcon,
  InformationCircleIcon,
  ArrowDownTrayIcon,
  ArrowTopRightOnSquareIcon,
  CheckCircleIcon,
  ArrowRightIcon,
} from '@heroicons/react/24/outline';
import type { CalendarEvent } from '../types';
import { useGroupLabels } from '../context/GroupLabelsContext';
import { MemberAvatar } from '../components/ui/MemberAvatar';
import { PHOTO_WIDTH } from '../lib/cloudinary-url';
import type { CalendarAttendee } from '../lib/poll-attendance';
import RideWeatherBadge from '../components/ui/RideWeatherBadge';
import RideOutfitGuide from '../components/outfit/RideOutfitGuide';
import EventPhotos from './EventPhotos';
import type { EventAlbum } from '../lib/event-albums';
import { rideHoursFromDistances } from '../lib/ride-outfit';
import { rideTraceLinks, traceDownloadLabel } from '../lib/ride-traces';
import { RouteThumb } from '../components/carte/RouteThumb';
import type { RideRoute } from './ride-routes';

type AttendeeInfo = CalendarAttendee;

/**
 * « Parcours » tab of the ride sheet: forecast and outfit, trace downloads and the meeting
 * point on Maps, the ride's albums, the meeting point, remarks and shortcut, then who rides.
 */
export default function DrawerDetails({
  event,
  attendees,
  albums,
  albumCandidates,
  route,
  eventDone,
  hasVoted,
  isAuthenticated,
  isAdmin,
}: {
  event: CalendarEvent;
  attendees: AttendeeInfo[];
  albums?: EventAlbum[];
  albumCandidates?: EventAlbum[];
  /** Catalogue route the ride follows (traces are for members, #252). */
  route?: RideRoute;
  eventDone: boolean;
  hasVoted: boolean;
  isAuthenticated: boolean;
  /** Admin and mounted: may link albums. */
  isAdmin: boolean;
}): React.ReactElement {
  const { fullName: groupFullName, compare: compareGroups, key: groupBucket } = useGroupLabels();

  const mapsLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${event.location} ${event.address || ''}`
  )}`;

  // Attendees grouped by cycling group
  const groupedAttendees = attendees.reduce<Record<string, AttendeeInfo[]>>((acc, curr) => {
    // Merged codes (A, A-) share one heading.
    const grp = groupBucket(curr.group) || 'Sans groupe';
    if (!acc[grp]) acc[grp] = [];
    acc[grp].push(curr);
    return acc;
  }, {});

  return (
    <div className="space-y-3 sm:space-y-6 animate-in fade-in duration-200">
      {/* Weather forecast, then the outfit it calls for (folded: one line until opened). */}
      <div className="space-y-2">
        <RideWeatherBadge isoDate={event.isoDate} departure={event.departure} />
        <RideOutfitGuide
          isoDate={event.isoDate}
          departure={event.departure}
          hours={rideHoursFromDistances(event.distances)}
        />
      </div>

      {/* The route drawn from the catalogue, for members; opens its sheet on /traces. */}
      {isAuthenticated && route && event.traceId && (
        <Link
          href={`/traces/${encodeURIComponent(event.traceId)}`}
          className="group flex items-center gap-3 rounded-lg border border-line bg-paper p-2 transition-colors hover:border-ink/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:gap-4 sm:p-3 dark:border-night-line dark:bg-night-3 dark:hover:border-white/30"
        >
          <RouteThumb
            polyline={route.polyline}
            name={route.name}
            width={160}
            height={120}
            decorative
            className="h-20 w-28 shrink-0 rounded-sm border border-line bg-white sm:h-24 sm:w-32 dark:border-night-line dark:bg-night-2"
          />
          <span className="min-w-0 space-y-0.5">
            <span className="block font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
              Tracé de la sortie
            </span>
            <span className="block truncate text-sm font-bold text-ink dark:text-white">{route.name}</span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-strong group-hover:underline dark:text-brand-soft">
              Voir le parcours
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </span>
          </span>
        </Link>
      )}

      {/* Primary Route Action Bar */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5 sm:gap-3">
        {/* One button per trace when the ride has one per group or distance (FFBC rides). */}
        {rideTraceLinks(event).map((trace) => (
          <a
            key={trace.index}
            href={trace.href}
            className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-md bg-brand hover:bg-brand-strong text-white px-4 py-2.5 text-xs font-bold uppercase tracking-[0.06em] shadow-xs transition-colors text-center"
            title="Télécharger ou ouvrir l'itinéraire officiel"
          >
            <ArrowDownTrayIcon className="h-4 w-4 shrink-0" />
            <span className="truncate">{traceDownloadLabel(trace.title)}</span>
          </a>
        ))}

        <a
          href={mapsLink}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-3 hover:border-ink/30 dark:hover:border-white/30 text-ink dark:text-white px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.06em] transition-colors"
          title="Localiser le point de départ dans Google Maps"
        >
          <MapPinIcon className="h-4 w-4 text-brand shrink-0" />
          <span>Point GPS Maps</span>
          <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5 text-ink-3 dark:text-snow-3 shrink-0" />
        </a>
      </div>

      {/* Gallery albums of the ride; admins link same-day albums or add one. */}
      <EventPhotos
        key={event.id}
        eventId={event.id}
        isoDate={event.isoDate}
        albums={albums}
        candidates={albumCandidates}
        isAdmin={isAdmin}
        eventDone={eventDone}
      />

      {/* Meeting Point Card */}
      <div className="rounded-lg border border-line dark:border-night-line bg-paper dark:bg-night-3 p-3 sm:p-5 space-y-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 md:h-8 md:w-8 items-center justify-center rounded-md bg-white dark:bg-night-2 border border-line dark:border-night-line text-brand shadow-2xs shrink-0">
            <MapPinIcon className="h-4 w-4" />
          </div>
          <span className="text-xs font-bold uppercase tracking-wider text-ink dark:text-white">
            Point de Rassemblement &amp; Départ
          </span>
        </div>

        <div className="space-y-1 text-xs sm:pl-10.5">
          <div className="font-bold text-ink dark:text-white text-sm">
            {event.location}
          </div>
          {event.address ? (
            <div className="text-ink-3 dark:text-snow-3 leading-relaxed">
              {event.address}
            </div>
          ) : (
            <div className="text-ink-3 dark:text-snow-3 italic">
              Rendez-vous habituel sur la Place de Blanmont ou selon les consignes du capitaine de route.
            </div>
          )}
        </div>
      </div>

      {/* Remarks & Alternatives */}
      {(event.remarks || event.alternative) && (
        <div className="space-y-2.5 sm:space-y-3">
          {event.remarks && (
            <div className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-3 p-4 sm:p-5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-ink dark:text-white uppercase tracking-wider">
                <InformationCircleIcon className="h-4 w-4 text-brand shrink-0" />
                <span>Consignes &amp; Remarques du club</span>
              </div>
              <p className="text-xs text-ink-2 dark:text-snow-3 leading-relaxed sm:pl-6">
                {event.remarks}
              </p>
            </div>
          )}

          {event.alternative && (
            <div className="rounded-lg border border-ambre/40 dark:border-ambre/40 bg-ambre/50 dark:bg-ambre-ink/20 p-4 sm:p-5 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-ambre-ink dark:text-ambre flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-ambre shrink-0" />
                <span>Option Alternative / Raccourci proposé</span>
              </div>
              <p className="text-xs text-ink-2 dark:text-ambre/80 leading-relaxed sm:pl-4">
                {event.alternative}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Attendees Roster */}
      <div className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-3 p-3 sm:p-5 space-y-3 sm:space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line dark:border-night-line pb-2 sm:pb-3">
          <div className="flex items-center gap-2">
            <UserGroupIcon className="h-4 w-4 text-ink dark:text-white shrink-0" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink dark:text-white">
              Peloton au Départ ({attendees.length})
            </h3>
          </div>

          <Link
            href="/sondage"
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline"
          >
            <CheckCircleIcon className="h-4 w-4 shrink-0" />
            <span>
              {eventDone ? 'Consulter le sondage' : hasVoted ? "J'ai déjà voté" : 'Gérer ma présence'}
            </span>
          </Link>
        </div>

        {attendees.length > 0 ? (
          <div className="space-y-3 sm:space-y-4">
            {Object.entries(groupedAttendees)
              .sort(([a], [b]) => compareGroups(a, b))
              .map(([groupName, members]) => (
              <div key={groupName} className="space-y-1.5 sm:space-y-2">
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-brand" />
                  <span className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                    {groupName === 'Sans groupe' ? groupName : groupFullName(groupName)} ({members.length})
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                  {members
                    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }))
                    .map((att, idx) => (
                      <div
                        key={idx}
                        className="flex min-w-0 items-center gap-2 sm:gap-2.5 rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 px-2 py-1.5 sm:px-3 sm:py-2 text-xs text-ink dark:text-white shadow-2xs"
                      >
                        <MemberAvatar
                          name={att.name}
                          // shortcut: hides photos from visitors on screen only; the URLs stay in the public cached page. Load them after sign-in if that matters.
                          photoUrl={isAuthenticated ? att.photoUrl : undefined}
                          width={PHOTO_WIDTH.avatar}
                          sizes="24px"
                          className="size-6 rounded-full text-xs"
                        />
                        <span className="font-semibold truncate" title={att.name}>{att.name}</span>
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-ink-3 dark:text-snow-3 italic py-2">
            Aucun membre n&apos;a encore confirmé sa participation pour cette sortie. Rendez-vous sur le sondage hebdomadaire pour vous inscrire !
          </p>
        )}
      </div>
    </div>
  );
}
