'use client';

import { useState, useMemo } from 'react';
import { CalendarEvent } from '@/app/types';
import { foldSearchText } from '@/app/lib/search-fold';
import { LeaderboardEntry } from '@/app/lib/firebase/leaderboard';
import { parseDateInfo } from '@/app/lib/carreVert';
import { getBrusselsTodayIso } from '@/app/utils/date';
import EventAttendancePanel from './EventAttendancePanel';
import CarreVertSeasonGrid from './CarreVertSeasonGrid';
import Badge from '@/app/components/ui/Badge';
import { cn } from '@/app/utils/cn';
import { adminInputClass } from '@/app/admin/components/admin-field-classes';
import {
  adminBandClass,
  adminCardClass,
  adminCardTitleClass,
  adminLedgerClass,
} from '@/app/admin/components/admin-ui';

import type { CarreVertAttendee } from '@/app/lib/carre-vert-attendance';

type AttendanceInfo = Omit<CarreVertAttendee, 'storedIds'> & { storedIds?: string[] };

interface CarreVertViewProps {
  events: CalendarEvent[];
  members: LeaderboardEntry[];
  attendanceMap: Record<string, Record<string, AttendanceInfo>>;
}

export default function CarreVertView({ events, members, attendanceMap }: CarreVertViewProps) {
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'past' | 'upcoming'>('past');
  const [searchQuery, setSearchQuery] = useState('');

  // Club day (Europe/Brussels), not UTC: a Saturday-night ride must not flip to « passé » at 01:00.
  const today = getBrusselsTodayIso();

  const filteredEvents = useMemo(() => {
    let filtered = events;

    if (filter === 'past') {
      filtered = filtered.filter((e) => e.isoDate <= today);
    } else if (filter === 'upcoming') {
      filtered = filtered.filter((e) => e.isoDate > today);
    }

    if (searchQuery.trim()) {
      // Accent-insensitive: "etienne" finds "Court-Saint-Étienne".
      const q = foldSearchText(searchQuery);
      filtered = filtered.filter(
        (e) => foldSearchText(e.location).includes(q) || e.isoDate.includes(q)
      );
    }

    return filtered;
  }, [events, filter, searchQuery, today]);

  const selectedEvent = events.find((e) => e.id === selectedEventId) || null;

  // Format date for display
  function formatDate(isoDate: string): string {
    const info = parseDateInfo(isoDate);
    if (!info) return isoDate;
    const date = new Date(Date.UTC(info.year, info.month - 1, info.day));
    return date.toLocaleDateString('fr-FR', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
  }

  function getDayOfWeek(isoDate: string): string {
    const info = parseDateInfo(isoDate);
    return info && info.isWeekend ? 'weekend' : 'weekday';
  }

  return (
    <div className="space-y-6">
      {/* Dashboard split: the ride picker as a side card, the attendance sheet as the main band. */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left panel: Event list */}
        <section
          id="carre-vert-events-list"
          aria-labelledby="carre-vert-events-title"
          className={cn(adminCardClass, 'overflow-hidden lg:col-span-4')}
        >
          <div className="space-y-3 border-b border-line px-5 py-4 dark:border-night-line">
            <h2 id="carre-vert-events-title" className={adminCardTitleClass}>
              Sorties
            </h2>
            <div className="flex gap-2" role="group" aria-label="Période">
              {(['past', 'upcoming', 'all'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  aria-pressed={filter === f}
                  className={cn(
                    'inline-flex min-h-9 cursor-pointer items-center rounded-full border px-3 font-narrow text-xs font-bold uppercase tracking-wider transition-colors duration-150',
                    filter === f
                      ? 'border-ink bg-ink text-white dark:border-snow dark:bg-snow dark:text-night'
                      : 'border-line bg-white text-ink-2 hover:border-ink dark:border-night-line dark:bg-night-2 dark:text-snow-2 dark:hover:border-snow-3'
                  )}
                >
                  {f === 'past' ? 'Passées' : f === 'upcoming' ? 'À venir' : 'Toutes'}
                </button>
              ))}
            </div>
            <input
              id="carre-vert-event-search"
              type="text"
              aria-label="Rechercher un lieu ou une date"
              placeholder="Rechercher un lieu ou une date…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={adminInputClass}
            />
          </div>

          {/* Event List: one ledger row per ride, date then place, riders counted on the right */}
          <div className={cn(adminLedgerClass, 'max-h-[calc(100vh-300px)] overflow-y-auto')}>
            {filteredEvents.length === 0 ? (
              <p className="px-5 py-4 text-xs text-ink-3 dark:text-snow-3">
                Aucun événement trouvé.
              </p>
            ) : (
              filteredEvents.map((event) => {
                const attendeeCount = attendanceMap[event.id]
                  ? Object.keys(attendanceMap[event.id]).length
                  : 0;
                const isPast = event.isoDate <= today;
                const isSelected = selectedEventId === event.id;
                const dayType = getDayOfWeek(event.isoDate);

                return (
                  <button
                    key={event.id}
                    type="button"
                    onClick={() => setSelectedEventId(event.id)}
                    aria-pressed={isSelected}
                    className={cn(
                      'flex w-full cursor-pointer items-center justify-between gap-3 border-l-2 px-5 py-2.5 text-left text-xs transition-colors duration-150',
                      isSelected
                        ? 'border-l-vert bg-vert/10 dark:bg-vert/15'
                        : 'border-l-transparent hover:bg-paper-2 dark:hover:bg-night-3'
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-narrow font-bold uppercase tracking-wider tabular-nums text-ink-2 dark:text-snow-2">
                          {formatDate(event.isoDate)}
                        </span>
                        <Badge variant={dayType === 'weekend' ? 'paper' : 'warning'} size="sm">
                          {dayType === 'weekend' ? 'WE' : 'Sem'}
                        </Badge>
                        {!isPast && (
                          <Badge variant="outline" size="sm">
                            À venir
                          </Badge>
                        )}
                      </span>
                      <span className="mt-0.5 block truncate font-bold text-ink dark:text-snow">
                        {event.location}
                      </span>
                    </span>
                    <span
                      className={cn(
                        'shrink-0 font-semiwide text-base font-bold tabular-nums',
                        attendeeCount > 0
                          ? 'text-vert-strong dark:text-vert-vif'
                          : 'text-ink-3 dark:text-snow-3'
                      )}
                      aria-label={`${attendeeCount} présent${attendeeCount > 1 ? 's' : ''}`}
                    >
                      {attendeeCount}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Right panel: Attendance management */}
        <div id="carre-vert-attendance-panel" className="lg:col-span-8">
          {selectedEvent ? (
            <EventAttendancePanel
              key={selectedEvent.id}
              event={selectedEvent}
              members={members}
              initialAttendees={attendanceMap[selectedEvent.id] || {}}
            />
          ) : (
            <section className={cn(adminBandClass, 'p-5 sm:p-6')}>
              <p className="text-xs text-ink-3 dark:text-snow-3">
                Sélectionnez une sortie pour gérer les présences.
              </p>
            </section>
          )}
        </div>
      </div>

      {/* The whole season, member by ride: a column head opens that ride's sheet above. */}
      <CarreVertSeasonGrid
        events={events}
        members={members}
        attendanceMap={attendanceMap}
        today={today}
        selectedEventId={selectedEventId}
        onSelectEvent={(id) => {
          setSelectedEventId(id);
          document
            .getElementById('carre-vert-attendance-panel')
            ?.scrollIntoView({ block: 'start' });
        }}
      />
    </div>
  );
}
