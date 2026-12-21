'use client';

import { useState, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { foldSearchText } from '@/app/lib/search-fold';
import { CalendarEvent } from '@/app/types';
import { LeaderboardEntry } from '@/app/lib/firebase/leaderboard';
import { toast } from 'sonner';
import { parseDateInfo } from '@/app/lib/carreVert';
import { getBrusselsTodayIso } from '@/app/utils/date';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import Badge from '@/app/components/ui/Badge';
import { cn } from '@/app/utils/cn';
import { adminInputClass } from '@/app/admin/components/admin-field-classes';
import {
  adminBandClass,
  adminBandTitleClass,
  adminEyebrowClass,
  adminLedgerClass,
  adminPanelHeadClass,
  adminPanelSubtitleClass,
} from '@/app/admin/components/admin-ui';

/** A rider of the ride; `storedIds` are the keys under `attendance/<eventId>/members` holding him (app/lib/carre-vert-attendance). */
type AttendanceInfo = { name: string; group: string; markedAt: string; storedIds?: string[] };

interface EventAttendancePanelProps {
  event: CalendarEvent;
  members: LeaderboardEntry[];
  initialAttendees: Record<string, AttendanceInfo>;
}

export default function EventAttendancePanel({
  event,
  members,
  initialAttendees,
}: EventAttendancePanelProps) {
  const router = useRouter();
  const [attendees, setAttendees] = useState<Record<string, AttendanceInfo>>(initialAttendees);
  const [loading, setLoading] = useState<Record<string, boolean>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const { label: groupLabel, compare: compareGroups, key: groupBucket } = useGroupLabels();

  // The Carré Vert ranking, plus the riders checked in on this ride who match no ranking entry
  // (a new member not on the sheet yet): they are listed too, so they can be seen and removed.
  const rows = useMemo<LeaderboardEntry[]>(() => {
    const listed = new Set(members.map((m) => m.id));
    const extra = Object.entries(initialAttendees)
      .filter(([id]) => !listed.has(id))
      .map(([id, info]) => ({ id, name: info.name || id, group: info.group, rides: 0 }) as LeaderboardEntry);
    return [...members, ...extra];
  }, [members, initialAttendees]);

  // Get unique groups from members
  const groups = useMemo(() => {
    // Merged codes (A, A-) collapse into one filter.
    const g = new Set(rows.map((m) => groupBucket(m.group)));
    return Array.from(g).sort(compareGroups);
  }, [rows, compareGroups, groupBucket]);

  // Filter members
  const filteredMembers = useMemo(() => {
    let filtered = rows;

    if (groupFilter !== 'all') {
      filtered = filtered.filter((m) => groupBucket(m.group) === groupFilter);
    }

    if (searchQuery.trim()) {
      // Accent-insensitive: "sebastien" finds "Sébastien".
      const q = foldSearchText(searchQuery);
      filtered = filtered.filter((m) => foldSearchText(m.name).includes(q));
    }

    // Sort: present members first, then alphabetical
    return [...filtered].sort((a, b) => {
      const aPresent = !!attendees[a.id];
      const bPresent = !!attendees[b.id];
      if (aPresent !== bPresent) return aPresent ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [rows, groupFilter, searchQuery, attendees, groupBucket]);

  const presentCount = Object.keys(attendees).length;

  // Format date
  const dateInfo = parseDateInfo(event.isoDate);
  let dateStr = event.isoDate;
  if (dateInfo) {
    const utcDate = new Date(Date.UTC(dateInfo.year, dateInfo.month - 1, dateInfo.day));
    dateStr = utcDate.toLocaleDateString('fr-FR', {
      timeZone: 'UTC',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }

  const isPast = event.isoDate <= getBrusselsTodayIso();

  const toggleAttendance = useCallback(
    async (member: LeaderboardEntry) => {
      const memberId = member.id;
      const isPresent = !!attendees[memberId];
      const action = isPresent ? 'remove' : 'add';

      setLoading((prev) => ({ ...prev, [memberId]: true }));

      try {
        const res = await fetch('/api/admin/attendance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventId: event.id,
            isoDate: event.isoDate,
            memberId,
            name: member.name,
            group: member.group,
            action,
            // Every stored copy of the rider (a poll or Pointage Express tick is kept under his member id).
            ...(isPresent ? { storedIds: attendees[memberId]?.storedIds ?? [] } : {}),
          }),
        });

        if (!res.ok) throw new Error('Failed to update attendance');

        setAttendees((prev) => {
          if (action === 'add') {
            return {
              ...prev,
              [memberId]: {
                name: member.name,
                group: member.group,
                markedAt: new Date().toISOString(),
                storedIds: [memberId],
              },
            };
          } else {
            const next = { ...prev };
            delete next[memberId];
            return next;
          }
        });

        toast.success(
          action === 'add'
            ? `${member.name} marqué présent !`
            : `${member.name} retiré des présences.`
        );

        // Refresh server data in background
        router.refresh();
      } catch (error) {
        console.error('Failed to toggle attendance:', error);
        toast.error('Erreur lors de la mise à jour de la présence.');
      } finally {
        setLoading((prev) => ({ ...prev, [memberId]: false }));
      }
    },
    [attendees, event, router]
  );

  const chipClass = (active: boolean): string =>
    cn(
      'inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 font-narrow text-xs font-bold uppercase tracking-wider transition-colors duration-150',
      active
        ? 'border-ink bg-ink text-white dark:border-snow dark:bg-snow dark:text-night'
        : 'border-line bg-white text-ink-2 hover:border-ink dark:border-night-line dark:bg-night-2 dark:text-snow-2 dark:hover:border-snow-3'
    );

  return (
    <section aria-labelledby="attendance-event-title" className={cn(adminBandClass, 'overflow-hidden')}>
      {/* Ride heading: place, date and distances, the count of riders present on the right. */}
      <div className={cn(adminPanelHeadClass, 'items-start px-5 py-4')}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="attendance-event-title" className={adminBandTitleClass}>
              {event.location}
            </h2>
            <Badge variant={isPast ? 'success' : 'paper'} size="sm">
              {isPast ? 'Passée' : 'À venir'}
            </Badge>
          </div>
          <p className={cn(adminPanelSubtitleClass, 'first-letter:uppercase')}>{dateStr}</p>
          {event.distances && (
            <p className="text-xs tabular-nums text-ink-3 dark:text-snow-3">
              {event.distances} km · Départ {event.departure}
            </p>
          )}
        </div>
        <div className="text-right">
          <p className="font-semiwide text-2xl font-bold tabular-nums text-vert-strong dark:text-vert-vif">{presentCount}</p>
          <p className={adminEyebrowClass}>présent{presentCount !== 1 ? 's' : ''}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-3 border-b border-line bg-paper-2 px-5 py-3 dark:border-night-line dark:bg-night">
        <input
          id="attendance-member-search"
          type="text"
          aria-label="Rechercher un membre"
          placeholder="Rechercher un membre…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className={adminInputClass}
        />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer par groupe">
          <button type="button" onClick={() => setGroupFilter('all')} aria-pressed={groupFilter === 'all'} className={chipClass(groupFilter === 'all')}>
            Tous <span className="tabular-nums opacity-70">{rows.length}</span>
          </button>
          {groups.map((g) => (
            <button key={g} type="button" onClick={() => setGroupFilter(g)} aria-pressed={groupFilter === g} className={chipClass(groupFilter === g)}>
              {groupLabel(g)}{' '}
              <span className="tabular-nums opacity-70">{rows.filter((m) => groupBucket(m.group) === g).length}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Members List: present first, ledger rows */}
      <div className={cn(adminLedgerClass, 'max-h-[calc(100vh-480px)] overflow-y-auto')}>
        {filteredMembers.length === 0 && (
          <p className="px-5 py-4 text-xs text-ink-3 dark:text-snow-3">Aucun membre ne correspond à la recherche.</p>
        )}
        {filteredMembers.map((member) => {
          const isPresent = !!attendees[member.id];
          const isLoading = !!loading[member.id];

          return (
            <div
              key={member.id}
              className={cn(
                'flex items-center justify-between gap-3 px-5 py-2 transition-colors duration-150',
                isPresent ? 'bg-vert/10 dark:bg-vert/15' : 'hover:bg-paper-2 dark:hover:bg-night-3'
              )}
            >
              <div className="flex min-w-0 items-center gap-3">
                {/* Checkbox */}
                <button
                  type="button"
                  onClick={() => toggleAttendance(member)}
                  disabled={isLoading}
                  aria-pressed={isPresent}
                  aria-label={`${isPresent ? 'Retirer' : 'Pointer'} ${member.name}`}
                  className="inline-flex min-h-11 min-w-11 flex-shrink-0 cursor-pointer items-center justify-center disabled:cursor-wait sm:min-h-9 sm:min-w-9"
                >
                  <span
                    className={cn(
                      'flex h-6 w-6 items-center justify-center rounded-xs border transition-colors duration-150',
                      isLoading
                        ? 'border-line bg-paper-2 dark:border-night-line dark:bg-night-3'
                        : isPresent
                          ? 'border-vert bg-vert'
                          : 'border-line-strong bg-white hover:border-vert dark:border-night-line dark:bg-night'
                    )}
                  >
                    {isLoading ? (
                      <svg className="h-3 w-3 animate-spin text-snow-3" viewBox="0 0 24 24" aria-hidden="true">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                    ) : isPresent ? (
                      <svg className="h-4 w-4 text-white" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                        <path
                          fillRule="evenodd"
                          d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                          clipRule="evenodd"
                        />
                      </svg>
                    ) : null}
                  </span>
                </button>

                {/* Name */}
                <p
                  className={cn(
                    'truncate text-xs',
                    isPresent ? 'font-bold text-ink dark:text-snow' : 'font-semibold text-ink-2 dark:text-snow-2'
                  )}
                >
                  {member.name}
                </p>
              </div>

              <span className="shrink-0 font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                {groupLabel(member.group)}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
