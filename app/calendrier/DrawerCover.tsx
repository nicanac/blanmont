'use client';

import React from 'react';
import Link from 'next/link';
import { XMarkIcon, ClockIcon, PencilSquareIcon, CheckCircleIcon, CalendarDaysIcon } from '@heroicons/react/24/outline';
import type { CalendarEvent } from '../types';
import { formatDistances } from '../utils/format';

/**
 * Head of the ride sheet: the night cover (status chips, place, French date, edit and close
 * buttons), then the strip of four figures (departure, distance, group, sign-ups).
 */
export default function DrawerCover({
  event,
  dateStr,
  isWeekend,
  eventDone,
  attendeeCount,
  canEdit,
  onClose,
}: {
  event: CalendarEvent;
  /** Full French date of the ride. */
  dateStr: string;
  isWeekend: boolean;
  eventDone: boolean;
  attendeeCount: number;
  /** Admin and mounted: the phone edit link by the close button. */
  canEdit: boolean;
  onClose: () => void;
}): React.ReactElement {
  return (
    <>
      {/* ──── Header: Editorial Peloton Cover ──── */}
      <div className="relative bg-ink text-white px-4 py-3 sm:p-6 border-b border-night-line overflow-hidden">
        {/* Ambient Watermark */}
        <div className="absolute right-3 -bottom-4 sm:right-4 sm:-bottom-6 pointer-events-none select-none opacity-[0.04] text-5xl sm:text-7xl lg:text-8xl font-black uppercase tracking-tighter text-white">
          PELOTON
        </div>

        <div className="relative z-10 flex items-start justify-between gap-2 sm:gap-4">
          <div className="space-y-1 sm:space-y-2 min-w-0 flex-1">
            {/* Status Badges */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand/20 text-brand-soft border border-brand/30 px-2 sm:px-2.5 py-0.5 text-xs font-bold uppercase tracking-[0.06em]">
                <span className="h-1.5 w-1.5 rounded-full bg-brand" />
                <span>{isWeekend ? 'Sortie club' : 'Événement'}</span>
                <span className="hidden sm:inline">{isWeekend ? 'officielle' : 'officiel'}</span>
              </span>

              {eventDone ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-vert/20 text-vert-vif border border-vert/30 px-2 sm:px-2.5 py-0.5 text-xs font-semibold">
                  <CheckCircleIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>Terminée</span>
                  <span className="hidden sm:inline">· Débriefings ouverts</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 text-white/80 border border-white/10 px-2 sm:px-2.5 py-0.5 text-xs font-medium">
                  <ClockIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>À venir</span>
                </span>
              )}
            </div>

            {/* Location Title */}
            <h2
              id="drawer-title"
              className="text-lg sm:text-2xl lg:text-3xl font-extrabold uppercase tracking-tight text-white font-display break-words line-clamp-2"
            >
              {event.location}
            </h2>

            {/* French Date Display */}
            <div className="flex items-center gap-1.5 text-xs font-semibold text-snow-3 capitalize">
              <CalendarDaysIcon className="h-3.5 w-3.5 text-brand shrink-0" />
              <span className="truncate">{dateStr}</span>
            </div>
          </div>

          <div className="flex items-center shrink-0">
            {/* Phones have no footer: the admin edit link sits by the close button. */}
            {canEdit && (
              <Link
                href={`/admin/events/${event.id}/edit`}
                className="sm:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md p-2 text-snow-3 hover:text-white hover:bg-white/10 transition-colors"
                aria-label="Modifier la sortie dans l'admin"
                title="Modifier dans l'admin"
              >
                <PencilSquareIcon className="h-5 w-5" />
              </Link>
            )}

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md p-2 text-snow-3 hover:text-white hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
              aria-label="Fermer la fiche de la sortie"
              title="Fermer la fiche"
            >
              <XMarkIcon className="h-6 w-6" />
            </button>
          </div>
        </div>
      </div>

      {/* ──── Key Telemetry Stat Strip (Hairline Divided) — one row of four on every screen ──── */}
      <dl className="bg-paper dark:bg-night-2 border-b border-line dark:border-night-line grid grid-cols-4 divide-x divide-line dark:divide-night-line text-center">
        {/* 1. Départ */}
        <div className="py-2 px-1 sm:py-3 sm:px-3 flex flex-col justify-center min-w-0">
          <dt className="font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 truncate">
            <span className="hidden sm:inline">Heure de départ</span>
            <span className="sm:hidden">Départ</span>
          </dt>
          <dd className="text-sm sm:text-lg font-extrabold text-ink dark:text-white tabular-nums truncate mt-0.5">
            {event.departure}
          </dd>
        </div>

        {/* 2. Distance */}
        <div className="py-2 px-1 sm:py-3 sm:px-3 flex flex-col justify-center min-w-0">
          <dt className="font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 truncate">
            <span className="hidden sm:inline">Distance prévue</span>
            <span className="sm:hidden">Distance</span>
          </dt>
          <dd className="text-sm sm:text-lg font-extrabold text-ink dark:text-white tabular-nums truncate mt-0.5">
            {formatDistances(event.distances) ?? '—'}
          </dd>
        </div>

        {/* 3. Peloton */}
        <div className="py-2 px-1 sm:py-3 sm:px-3 flex flex-col justify-center min-w-0">
          <dt className="font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 truncate">
            <span className="hidden sm:inline">Groupe / Peloton</span>
            <span className="sm:hidden">Peloton</span>
          </dt>
          <dd className="text-sm sm:text-lg font-extrabold text-ink dark:text-white truncate mt-0.5">
            {event.group || 'Club'}
          </dd>
        </div>

        {/* 4. Inscrits */}
        <div className="py-2 px-1 sm:py-3 sm:px-3 flex flex-col justify-center min-w-0">
          <dt className="font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 truncate">
            <span className="hidden sm:inline">Inscrits au départ</span>
            <span className="sm:hidden">Inscrits</span>
          </dt>
          <dd className="text-sm sm:text-lg font-extrabold text-ink dark:text-white tabular-nums truncate mt-0.5">
            {attendeeCount}{' '}
            <span className="hidden sm:inline text-xs font-normal text-ink-3 dark:text-snow-3">
              {attendeeCount === 1 ? 'cycliste' : 'cyclistes'}
            </span>
          </dd>
        </div>
      </dl>
    </>
  );
}
