'use client';

import { useGroupLabels } from '@/app/context/GroupLabelsContext';

import React, { useState, useMemo, useEffect, useEffectEvent } from 'react';
import Link from 'next/link';
import type { CalendarEvent, Member } from '@/app/types';
import {
  PhoneIcon,
  ShieldCheckIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
  ClipboardDocumentListIcon,
  CalendarDaysIcon,
  ChevronUpDownIcon,
} from '@heroicons/react/24/outline';
import { CheckIcon } from '@heroicons/react/24/solid';
import { toast } from 'sonner';
import { getTodayIso } from '@/app/utils/date';
import { formatDateWeekday, formatDistances } from '@/app/utils/format';
import { pollPrefillCandidates, type PollRespondent } from '@/app/lib/poll-attendance';
import { normalizeMemberLookupName, resolveMemberGroupCode } from '@/app/lib/pointage-groups';
import FilterChips from '../components/FilterChips';

interface PointageExpressClientProps {
  initialEvents: CalendarEvent[];
  members: Member[];
  initialAttendanceMap: Record<
    string,
    Record<string, { name: string; group: string; markedAt: string }>
  >;
  /** Weekend poll respondents riding on each ride's day, by event id (rides around today). */
  pollRespondents?: Record<string, PollRespondent[]>;
  /** Members the poll already pre-checked, by event id (a ride listed here is never auto pre-checked again). */
  initialPollPrefilled?: Record<string, string[]>;
  /** Fallback cycling group codes from `/leaderboard` (Carré Vert sheet), keyed by member id. */
  leaderboardGroups?: Record<string, string>;
}

const EMPTY_LEADERBOARD_GROUPS: Record<string, string> = {};

type AttendanceEntry = { name: string; group: string; markedAt: string };

/** Answer of the `prefill-poll` action of /api/admin/attendance. */
interface PrefillAnswer {
  added: { memberId: string; name: string; group: string; markedAt: string }[];
  prefilled: string[];
  members: Record<string, { memberId: string; name: string; group: string; markedAt: string }>;
}

const plural = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

/**
 * Determines the default event ID for Pointage Express:
 * 1. An event occurring today (the day's ride)
 * 2. The next upcoming event in the calendar (chronologically >= today)
 * 3. Fallback: the most recent past event (if all events have passed)
 */
export function getDefaultPointageEventId(
  events: CalendarEvent[],
  today: string = getTodayIso()
): string {
  if (!events || events.length === 0) return '';

  // 1. Check for an event today
  const todayEvent = events.find((e) => e.isoDate === today);
  if (todayEvent) return todayEvent.id;

  // 2. Next upcoming event in the calendar (closest future date)
  const upcomingEvents = events
    .filter((e) => e.isoDate && e.isoDate > today)
    .sort((a, b) => a.isoDate.localeCompare(b.isoDate));

  if (upcomingEvents.length > 0) {
    return upcomingEvents[0].id;
  }

  // 3. Fallback: most recent past event (if all scheduled events are in the past)
  const pastEvents = events
    .filter((e) => e.isoDate && e.isoDate < today)
    .sort((a, b) => b.isoDate.localeCompare(a.isoDate));

  if (pastEvents.length > 0) {
    return pastEvents[0].id;
  }

  return events[0].id;
}

type PointageTab = 'all' | 'present' | 'absent' | 'poll' | 'A' | 'B' | 'BC' | 'C' | 'VTT' | 'unassigned';

export default function PointageExpressClient({
  initialEvents,
  members,
  initialAttendanceMap,
  pollRespondents = {},
  initialPollPrefilled = {},
  leaderboardGroups = EMPTY_LEADERBOARD_GROUPS,
}: PointageExpressClientProps): React.ReactElement {
  const todayIso = useMemo(() => getTodayIso(), []);

  // Find default event: today or nearest upcoming/recent event
  const defaultEventId = useMemo(() => {
    return getDefaultPointageEventId(initialEvents, todayIso);
  }, [initialEvents, todayIso]);

  const [selectedEventId, setSelectedEventId] = useState<string>(defaultEventId);
  const { fullName: groupFullName, key: groupBucket } = useGroupLabels();

  // Sync selectedEventId if query param ?eventId=... is passed or if initial selection needs refresh
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const eventIdFromUrl = params.get('eventId');
    if (eventIdFromUrl && initialEvents.some((e) => e.id === eventIdFromUrl)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs selection from the URL query on mount
      setSelectedEventId(eventIdFromUrl);
    } else if (!selectedEventId && defaultEventId) {
      setSelectedEventId(defaultEventId);
    }
  }, [defaultEventId, initialEvents, selectedEventId]);

  // Group events for the dropdown: upcoming/today (ascending) and past (descending)
  const { upcomingEvents, pastEvents, otherEvents } = useMemo(() => {
    const upcoming: CalendarEvent[] = [];
    const past: CalendarEvent[] = [];
    const others: CalendarEvent[] = [];

    initialEvents.forEach((evt) => {
      if (!evt.isoDate) {
        others.push(evt);
      } else if (evt.isoDate >= todayIso) {
        upcoming.push(evt);
      } else {
        past.push(evt);
      }
    });

    upcoming.sort((a, b) => (a.isoDate || '').localeCompare(b.isoDate || ''));
    past.sort((a, b) => (b.isoDate || '').localeCompare(a.isoDate || ''));

    return { upcomingEvents: upcoming, pastEvents: past, otherEvents: others };
  }, [initialEvents, todayIso]);
  const [attendanceMap, setAttendanceMap] = useState(initialAttendanceMap);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTab, setSelectedTab] = useState<PointageTab>('all');
  const [pollPrefilled, setPollPrefilled] = useState(initialPollPrefilled);
  const [isPrefilling, setIsPrefilling] = useState(false);
  const [activeIceMember, setActiveIceMember] = useState<Member | null>(null);
  const [isUpdating, setIsUpdating] = useState<Record<string, boolean>>({});

  const currentEvent = useMemo(
    () => initialEvents.find((e) => e.id === selectedEventId),
    [initialEvents, selectedEventId]
  );

  const eventAttendance = useMemo(
    () => (selectedEventId ? attendanceMap[selectedEventId] || {} : {}),
    [attendanceMap, selectedEventId]
  );

  const presentMemberIds = useMemo(
    () => new Set(Object.keys(eventAttendance)),
    [eventAttendance]
  );

  // Weekend poll respondents of the selected ride (club members only), by member id.
  const respondentById = useMemo(() => {
    const known = new Set(members.map((m) => m.id));
    return new Map(
      (pollRespondents[selectedEventId] ?? [])
        .filter((r) => known.has(r.memberId))
        .map((r) => [r.memberId, r])
    );
  }, [pollRespondents, selectedEventId, members]);

  // Respondents still to tick: not present and never ticked by the poll (an unticked no-show stays unticked).
  const prefillCandidates = useMemo(
    () =>
      pollPrefillCandidates([...respondentById.values()], presentMemberIds, pollPrefilled[selectedEventId] ?? []),
    [respondentById, presentMemberIds, pollPrefilled, selectedEventId]
  );

  // Effective group code per member for the selected ride:
  // current attendance -> weekend poll answer -> member preferredGroup -> /leaderboard fallback -> unset.
  const resolvedGroupByMemberId = useMemo(() => {
    const map = new Map<string, string>();
    for (const member of members) {
      map.set(
        member.id,
        resolveMemberGroupCode({
          attendanceGroup: eventAttendance[member.id]?.group,
          pollGroup: respondentById.get(member.id)?.group,
          preferredGroup: member.preferredGroup,
          leaderboardGroup: leaderboardGroups[member.id],
        })
      );
    }
    return map;
  }, [members, eventAttendance, respondentById, leaderboardGroups]);

  // Group counts (present riders for the header strip, and all roster riders for the filter chips)
  const { stats, groupCounts } = useMemo(() => {
    const bucketA = groupBucket('A');
    const bucketB = groupBucket('B');
    const bucketBC = groupBucket('BC');
    const bucketC = groupBucket('C');
    const bucketVTT = groupBucket('VTT');

    let groupACount = 0;
    let groupBCount = 0;
    let groupBCCount = 0;
    let groupCCount = 0;
    let groupVTTCount = 0;

    const totalByGroup = { A: 0, B: 0, BC: 0, C: 0, VTT: 0, unassigned: 0 };

    members.forEach((m) => {
      const grp = resolvedGroupByMemberId.get(m.id) || '';
      const bucket = grp ? groupBucket(grp) : '';

      if (!bucket) totalByGroup.unassigned++;
      else if (bucket === bucketA) totalByGroup.A++;
      else if (bucket === bucketB) totalByGroup.B++;
      else if (bucket === bucketBC) totalByGroup.BC++;
      else if (bucket === bucketC) totalByGroup.C++;
      else if (bucket === bucketVTT) totalByGroup.VTT++;

      if (presentMemberIds.has(m.id)) {
        if (bucket === bucketA) groupACount++;
        else if (bucket === bucketB) groupBCount++;
        else if (bucket === bucketBC) groupBCCount++;
        else if (bucket === bucketC) groupCCount++;
        else if (bucket === bucketVTT) groupVTTCount++;
      }
    });

    return {
      stats: {
        present: presentMemberIds.size,
        total: members.length,
        groupA: groupACount,
        groupB: groupBCount,
        groupBC: groupBCCount,
        groupC: groupCCount,
        groupVTT: groupVTTCount,
      },
      groupCounts: totalByGroup,
    };
  }, [presentMemberIds, members, resolvedGroupByMemberId, groupBucket]);

  // Filtered members list
  const filteredMembers = useMemo(() => {
    const normalizedQuery = normalizeMemberLookupName(searchQuery);
    const rawQuery = searchQuery.toLowerCase().trim();

    return members.filter((member) => {
      const isPresent = presentMemberIds.has(member.id);

      // Search match (accent-insensitive on name, substring on phone)
      if (rawQuery) {
        const matchesName = normalizeMemberLookupName(member.name).includes(normalizedQuery);
        const matchesPhone = member.phone?.toLowerCase().includes(rawQuery);
        if (!matchesName && !matchesPhone) return false;
      }

      // Tab filter
      if (selectedTab === 'present') return isPresent;
      if (selectedTab === 'absent') return !isPresent;
      if (selectedTab === 'poll') return respondentById.has(member.id);

      const resolved = resolvedGroupByMemberId.get(member.id) || '';
      if (selectedTab === 'unassigned') return !resolved;
      if (selectedTab === 'all') return true;

      return Boolean(resolved) && groupBucket(resolved) === groupBucket(selectedTab);
    });
  }, [members, presentMemberIds, searchQuery, selectedTab, respondentById, resolvedGroupByMemberId, groupBucket]);

  // Toggle pointage handler
  const handleToggleAttendance = async (member: Member) => {
    if (!currentEvent) {
      toast.error('Veuillez sélectionner une sortie cycliste.');
      return;
    }

    const isCurrentlyPresent = presentMemberIds.has(member.id);
    const action = isCurrentlyPresent ? 'remove' : 'add';
    const resolved = resolvedGroupByMemberId.get(member.id) || '';
    const memberGroup = resolved ? groupBucket(resolved) : '';
    const previousEntry: AttendanceEntry | undefined = eventAttendance[member.id];

    // Optional haptic feedback on mobile
    if (typeof window !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(25);
      } catch {
        // ignore
      }
    }

    // Optimistic update
    setAttendanceMap((prev) => {
      const next = { ...prev };
      const currentEvMap = { ...(next[currentEvent.id] || {}) };

      if (action === 'add') {
        currentEvMap[member.id] = {
          name: member.name,
          group: memberGroup,
          markedAt: new Date().toISOString(),
        };
      } else {
        delete currentEvMap[member.id];
      }

      next[currentEvent.id] = currentEvMap;
      return next;
    });

    setIsUpdating((prev) => ({ ...prev, [member.id]: true }));

    try {
      const res = await fetch('/api/admin/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: currentEvent.id,
          isoDate: currentEvent.isoDate,
          memberId: member.id,
          name: member.name,
          group: memberGroup,
          action,
        }),
      });

      if (!res.ok) {
        throw new Error('Erreur lors de la mise à jour');
      }

      toast.success(
        action === 'add'
          ? `${member.name} pointé présent`
          : `${member.name} retiré du pointage`,
        { duration: 1500 }
      );
    } catch {
      toast.error('Erreur de connexion. Veuillez réessayer.');
      // Rollback this member only: other ticks (and the poll pre-check) stay as they are.
      setAttendanceMap((prev) => {
        const currentEvMap = { ...(prev[currentEvent.id] || {}) };
        if (previousEntry) currentEvMap[member.id] = previousEntry;
        else delete currentEvMap[member.id];
        return { ...prev, [currentEvent.id]: currentEvMap };
      });
    } finally {
      setIsUpdating((prev) => ({ ...prev, [member.id]: false }));
    }
  };

  // Unticks what a pre-check ticked (the toast's "Annuler").
  const undoPollPrefill = async (eventId: string, memberIds: string[]): Promise<void> => {
    try {
      const res = await fetch('/api/admin/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId, action: 'undo-prefill', memberIds }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { removed: string[]; prefilled: string[] };
      setAttendanceMap((prev) => {
        const evMap = { ...(prev[eventId] || {}) };
        data.removed.forEach((id) => delete evMap[id]);
        return { ...prev, [eventId]: evMap };
      });
      setPollPrefilled((prev) => ({ ...prev, [eventId]: data.prefilled }));
      toast.info(`Pré-cochage annulé (${plural(data.removed.length, 'membre', 'membres')})`);
    } catch {
      toast.error("Impossible d'annuler le pré-cochage. Décochez les membres à la main.");
    }
  };

  /**
   * Ticks the weekend poll's respondents for the selected ride. `auto`: the automatic pre-check
   * on the ride's day, which the server runs once per ride (whatever the phone).
   */
  const prefillFromPoll = async (auto: boolean): Promise<void> => {
    if (!currentEvent) return;
    const eventId = currentEvent.id;
    setIsPrefilling(true);
    try {
      const res = await fetch('/api/admin/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId, action: 'prefill-poll', onlyIfFirst: auto }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as PrefillAnswer;

      // The server's view of the ride: also shows ticks made meanwhile on another phone.
      setAttendanceMap((prev) => ({
        ...prev,
        [eventId]: Object.fromEntries(
          Object.entries(data.members ?? {}).map(([id, m]) => [id, { name: m.name, group: m.group, markedAt: m.markedAt }])
        ),
      }));
      setPollPrefilled((prev) => ({ ...prev, [eventId]: data.prefilled ?? [] }));

      const ids = data.added.map((m) => m.memberId);
      if (ids.length > 0) {
        toast.success(
          `${plural(ids.length, 'répondant du sondage pré-coché', 'répondants du sondage pré-cochés')}. Décochez les absents.`,
          { duration: 10000, action: { label: 'Annuler', onClick: () => void undoPollPrefill(eventId, ids) } }
        );
      } else if (!auto) {
        toast.info('Aucun nouveau répondant à cocher.');
      }
    } catch {
      toast.error(
        auto
          ? 'Pré-cochage du sondage impossible. Utilisez « Cocher les répondants ».'
          : 'Erreur de connexion. Veuillez réessayer.'
      );
    } finally {
      setIsPrefilling(false);
    }
  };

  // The poll's respondents start ticked on today's and upcoming rides: once per ride, the first
  // time it opens. A past ride is not touched automatically (the button ticks it on demand).
  const autoPrefillTried = React.useRef(new Set<string>());
  const isAutoPrefillRide = Boolean(currentEvent?.isoDate) && (currentEvent?.isoDate ?? '') >= todayIso;
  const neverPrefilled = Boolean(currentEvent) && !(selectedEventId in pollPrefilled);
  const prefillOnOpen = useEffectEvent(() => void prefillFromPoll(true));
  useEffect(() => {
    if (!currentEvent || !isAutoPrefillRide || !neverPrefilled || prefillCandidates.length === 0) return;
    if (autoPrefillTried.current.has(currentEvent.id)) return;
    autoPrefillTried.current.add(currentEvent.id);
    prefillOnOpen();
  }, [currentEvent, isAutoPrefillRide, neverPrefilled, prefillCandidates.length]);

  // Handle express QR scan parameter (?memberId=...)
  const hasHandledQrRef = React.useRef(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !currentEvent || hasHandledQrRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const memberIdFromUrl = params.get('memberId');
    if (!memberIdFromUrl) return;

    const targetMember = members.find((m) => m.id === memberIdFromUrl);
    if (targetMember) {
      hasHandledQrRef.current = true;
      if (!presentMemberIds.has(targetMember.id)) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot attendance toggle from a scanned QR code in the URL
        handleToggleAttendance(targetMember);
        toast.success(`Pointage QR validé : ${targetMember.name} !`);
      } else {
        toast.info(`${targetMember.name} est déjà pointé(e) présent(e).`);
      }
      // Clean query parameter from URL
      const cleanUrl = window.location.pathname;
      window.history.replaceState({}, '', cleanUrl);
    }
  }, [currentEvent, members, presentMemberIds]);

  return (
    <div className="space-y-5">
      {/* Event Selector & Stats Strip */}
      <div className="bg-paper dark:bg-night-2 rounded-md border border-line dark:border-night-line p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <label htmlFor="express-event-select" className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink-2 dark:text-snow-2 cursor-pointer font-narrow tabular-nums">
              <CalendarDaysIcon className="h-4 w-4 text-brand" />
              <span>Sortie sélectionnée</span>
            </label>
            {currentEvent?.isoDate === todayIso && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-micro font-bold tracking-wide uppercase bg-vert/10 text-vert border border-vert/30 font-narrow tabular-nums">
                Aujourd&apos;hui
              </span>
            )}
            {currentEvent?.isoDate && currentEvent.isoDate > todayIso && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-micro font-bold tracking-wide uppercase bg-brand/10 text-brand border border-brand/30 font-narrow tabular-nums">
                À venir
              </span>
            )}
            {currentEvent?.isoDate && currentEvent.isoDate < todayIso && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-micro font-bold tracking-wide uppercase bg-paper-2 dark:bg-night text-ink-3 dark:text-snow-3 border border-line dark:border-night-line font-narrow tabular-nums">
                Passée
              </span>
            )}
          </div>

          <div className="relative flex-1 max-w-md">
            <select
              id="express-event-select"
              aria-label="Sortie sélectionnée pour le pointage"
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              disabled={initialEvents.length === 0}
              className="w-full appearance-none rounded-sm border border-line dark:border-night-line bg-paper-2 dark:bg-night py-2 pl-3 pr-8 text-xs font-medium text-ink dark:text-snow focus:border-brand focus:outline-hidden font-narrow tabular-nums disabled:opacity-50"
            >
              {upcomingEvents.length > 0 && (
                <optgroup label="Sorties du jour & à venir">
                  {upcomingEvents.map((evt) => (
                    <option key={evt.id} value={evt.id}>
                      {formatDateWeekday(evt.isoDate)} — {evt.location || evt.group || 'Sortie Club'}{' '}
                      {evt.distances ? `(${formatDistances(evt.distances)})` : ''}
                    </option>
                  ))}
                </optgroup>
              )}
              {pastEvents.length > 0 && (
                <optgroup label="Sorties passées">
                  {pastEvents.map((evt) => (
                    <option key={evt.id} value={evt.id}>
                      {formatDateWeekday(evt.isoDate)} — {evt.location || evt.group || 'Sortie Club'}{' '}
                      {evt.distances ? `(${formatDistances(evt.distances)})` : ''}
                    </option>
                  ))}
                </optgroup>
              )}
              {otherEvents.length > 0 && (
                <optgroup label="Autres événements">
                  {otherEvents.map((evt) => (
                    <option key={evt.id} value={evt.id}>
                      {formatDateWeekday(evt.isoDate) || 'Date indéfinie'} — {evt.location || evt.group || 'Sortie Club'}{' '}
                      {evt.distances ? `(${formatDistances(evt.distances)})` : ''}
                    </option>
                  ))}
                </optgroup>
              )}
              {initialEvents.length === 0 && (
                <option value="">Aucune sortie disponible</option>
              )}
            </select>
            <ChevronUpDownIcon className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-ink-3 dark:text-snow-3" />
          </div>
        </div>

        {/* Live Counters */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-2 border-t border-line/40 dark:border-night-line">
          <div className="p-2.5 rounded-sm bg-vert/10 border border-vert/30 text-center col-span-2 sm:col-span-1">
            <div className="text-lg font-bold text-vert dark:text-vert-vif tabular-nums font-narrow">
              {stats.present} / {stats.total}
            </div>
            <div className="text-xs font-semibold uppercase tracking-wider text-vert dark:text-vert-vif font-narrow tabular-nums">
              Présents
            </div>
          </div>
          <div className="p-2.5 rounded-sm bg-paper-2 dark:bg-night border border-line dark:border-night-line text-center">
            <div className="text-base font-bold text-ink dark:text-snow tabular-nums font-narrow">{stats.groupA}</div>
            <div className="text-xs font-medium text-ink-3 dark:text-snow-3 font-narrow tabular-nums">{groupFullName('A')}</div>
          </div>
          <div className="p-2.5 rounded-sm bg-paper-2 dark:bg-night border border-line dark:border-night-line text-center">
            <div className="text-base font-bold text-ink dark:text-snow tabular-nums font-narrow">{stats.groupB}</div>
            <div className="text-xs font-medium text-ink-3 dark:text-snow-3 font-narrow tabular-nums">{groupFullName('B')}</div>
          </div>
          <div className="p-2.5 rounded-sm bg-paper-2 dark:bg-night border border-line dark:border-night-line text-center">
            <div className="text-base font-bold text-ink dark:text-snow tabular-nums font-narrow">{stats.groupBC}</div>
            <div className="text-xs font-medium text-ink-3 dark:text-snow-3 font-narrow tabular-nums">{groupFullName('BC')}</div>
          </div>
          <div className="p-2.5 rounded-sm bg-paper-2 dark:bg-night border border-line dark:border-night-line text-center">
            <div className="text-base font-bold text-ink dark:text-snow tabular-nums font-narrow">{stats.groupC}</div>
            <div className="text-xs font-medium text-ink-3 dark:text-snow-3 font-narrow tabular-nums">{groupFullName('C')}</div>
          </div>
          <div className="p-2.5 rounded-sm bg-paper-2 dark:bg-night border border-line dark:border-night-line text-center">
            <div className="text-base font-bold text-ink dark:text-snow tabular-nums font-narrow">{stats.groupVTT}</div>
            <div className="text-xs font-medium text-ink-3 dark:text-snow-3 font-narrow tabular-nums">VTT / Gravel</div>
          </div>
        </div>
      </div>

      {/* Weekend poll: its respondents start ticked on today's and upcoming rides */}
      {respondentById.size > 0 && currentEvent && (
        <section
          aria-labelledby="poll-prefill-title"
          className="flex flex-col gap-3 rounded-md border border-hydro/30 bg-hydro/5 p-3.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <ClipboardDocumentListIcon className="mt-0.5 h-5 w-5 shrink-0 text-hydro dark:text-hydro-soft" aria-hidden="true" />
            <div className="space-y-0.5">
              <h2
                id="poll-prefill-title"
                className="font-narrow tabular-nums text-xs font-bold uppercase tracking-wider text-ink dark:text-snow"
              >
                Sondage du week-end
              </h2>
              <p className="text-xs text-ink-2 dark:text-snow-2" aria-live="polite">
                <span className="tabular-nums">
                  {plural(respondentById.size, 'répondant roule', 'répondants roulent')} ce jour-là
                  {' · '}
                  {plural(
                    [...respondentById.keys()].filter((id) => presentMemberIds.has(id)).length,
                    'pointé',
                    'pointés'
                  )}
                </span>
                {prefillCandidates.length > 0
                  ? `. ${plural(prefillCandidates.length, 'pas encore coché', 'pas encore cochés')}.`
                  : '. Décochez les absents, cochez les autres coureurs présents.'}
              </p>
            </div>
          </div>
          {prefillCandidates.length > 0 && (
            <button
              type="button"
              onClick={() => void prefillFromPoll(false)}
              disabled={isPrefilling}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-sm bg-hydro px-4 py-2 font-narrow tabular-nums text-xs font-semibold uppercase tracking-wider text-white transition-colors hover:bg-hydro/90 disabled:opacity-60 cursor-pointer"
            >
              <CheckIcon className="h-4 w-4" aria-hidden="true" />
              {isPrefilling
                ? 'Pré-cochage…'
                : prefillCandidates.length > 1
                  ? `Cocher les ${prefillCandidates.length} répondants`
                  : 'Cocher le répondant'}
            </button>
          )}
        </section>
      )}

      {/* Search & Filter Bar */}
      <search className="space-y-3">
        {/* Search Input */}
        <div className="relative">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-3 dark:text-snow-3" />
          <input
            id="express-member-search"
            type="text"
            aria-label="Rechercher un coureur pour le pointage"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher un coureur (nom, prénom, GSM)..."
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            className="w-full rounded-sm border border-line dark:border-night-line bg-paper dark:bg-night-2 py-2.5 pl-9 pr-8 text-xs text-ink dark:text-snow placeholder:text-ink-3 dark:placeholder:text-snow-3 focus:border-brand focus:outline-hidden min-h-[44px]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-2.5 p-1 text-ink-3 hover:text-ink dark:hover:text-white"
            >
              <XMarkIcon className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Filter chips */}
        <FilterChips<PointageTab>
          label="Filtrer les coureurs"
          value={selectedTab}
          onChange={setSelectedTab}
          className="flex-nowrap overflow-x-auto pb-1"
          options={[
            { value: 'all', label: 'Tous', count: members.length },
            { value: 'present', label: 'Pointés', count: stats.present },
            { value: 'absent', label: 'Non pointés', count: members.length - stats.present },
            ...(respondentById.size > 0
              ? [{ value: 'poll' as const, label: 'Sondage', count: respondentById.size }]
              : []),
            { value: 'A', label: groupFullName('A'), count: groupCounts.A },
            { value: 'B', label: groupFullName('B'), count: groupCounts.B },
            { value: 'BC', label: groupFullName('BC'), count: groupCounts.BC },
            { value: 'C', label: groupFullName('C'), count: groupCounts.C },
            { value: 'VTT', label: groupFullName('VTT'), count: groupCounts.VTT },
            ...(groupCounts.unassigned > 0
              ? [{ value: 'unassigned' as const, label: 'Sans groupe', count: groupCounts.unassigned }]
              : []),
          ]}
        />
      </search>

      {/* Key to the green dot after a name (a hover title is no use on a tablet) */}
      <p className="flex items-center gap-2 text-xs text-ink-3 dark:text-snow-3">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-vert" aria-hidden="true" />
        Point vert après le nom : cotisation en règle
      </p>

      {/* Member Cards Grid */}
      <div id="pointage-express-roster" className="space-y-2">
        {filteredMembers.length === 0 ? (
          <div className="bg-paper dark:bg-night-2 rounded-sm border border-line dark:border-night-line p-8 text-center text-xs text-ink-3 dark:text-snow-3 font-narrow tabular-nums">
            Aucun coureur ne correspond à votre filtre.
          </div>
        ) : (
          filteredMembers.map((member) => {
            const isPresent = presentMemberIds.has(member.id);
            const isPending = isUpdating[member.id];
            const hasIce = Boolean(member.iceContactName && member.iceContactPhone);
            const respondent = respondentById.get(member.id);
            const memberGroup = resolvedGroupByMemberId.get(member.id) || '';

            return (
              <div
                key={member.id}
                className={`flex items-center justify-between gap-3 p-3.5 rounded-sm border transition-all select-none ${
                  isPresent
                    ? 'bg-vert/10 border-vert/40 text-ink dark:text-snow'
                    : 'bg-paper dark:bg-night-2 border-line dark:border-night-line hover:border-line-strong'
                }`}
              >
                {/* Clickable Area for Pointage */}
                <button
                  type="button"
                  onClick={() => handleToggleAttendance(member)}
                  disabled={isPending}
                  className="flex-1 flex items-center gap-3 text-left focus:outline-hidden min-h-[48px] cursor-pointer"
                >
                  {/* Presence Checkbox Box */}
                  <div
                    className={`flex h-8 w-8 md:h-8 md:w-8 shrink-0 items-center justify-center rounded-xs border transition-all ${
                      isPresent
                        ? 'bg-vert border-vert text-white'
                        : 'border-line-strong bg-paper-2 dark:bg-night text-transparent hover:border-snow-3'
                    }`}
                  >
                    <CheckIcon className="h-5 w-5 stroke-[3]" />
                  </div>

                  {/* Member Identity */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-sm font-bold tracking-tight truncate ${
                          isPresent ? 'text-vert dark:text-vert-vif' : 'text-ink dark:text-snow'
                        }`}
                      >
                        {member.name}
                      </span>
                      {member.cotisation2026Status === 'paid' && (
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-vert shrink-0"
                          role="img"
                          aria-label="Cotisation en règle"
                        />
                      )}
                      {respondent && (
                        <span
                          className="shrink-0 rounded-full border border-hydro/30 bg-hydro/10 px-1.5 py-px font-narrow tabular-nums text-micro font-bold uppercase tracking-wide text-hydro dark:text-hydro-soft"
                          title={`A répondu au sondage : ${respondent.slotsLabel}`}
                        >
                          Sondage
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5 text-xs font-narrow tabular-nums">
                      <span className="font-semibold text-ink-3 dark:text-snow-3">
                        {memberGroup ? groupFullName(memberGroup) : 'Groupe non défini'}
                      </span>
                      {member.phone && (
                        <span className="text-ink-3 dark:text-snow-3 font-narrow tabular-nums text-xs">
                          {member.phone}
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                {/* Quick ICE Button */}
                <button
                  type="button"
                  onClick={() => setActiveIceMember(member)}
                  className={`shrink-0 p-2.5 rounded-sm border transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer ${
                    hasIce
                      ? 'border-line dark:border-night-line bg-paper-2 dark:bg-night text-ink-2 dark:text-snow-2 hover:bg-line'
                      : 'border-ambre/30 bg-ambre/10 text-ambre-ink dark:text-ambre hover:bg-ambre/20 font-narrow tabular-nums'
                  }`}
                  title={hasIce ? 'Fiche urgence ICE' : 'Aucun contact ICE renseigné'}
                >
                  <ShieldCheckIcon className="h-4 w-4" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Sticky summary bar: sticks inside the content column (never over the sidebar), hairline only */}
      <div className="sticky bottom-0 z-30 rounded-sm bg-paper dark:bg-night border border-line dark:border-night-line p-3">
        <div className="flex items-center justify-between gap-4 font-narrow tabular-nums">
          <div className="flex items-center gap-2">
            <span className="flex h-2.5 w-2.5 rounded-full bg-vert animate-pulse" />
            <span className="text-xs font-bold text-ink dark:text-snow tabular-nums">
              {stats.present} au départ ({Math.round((stats.present / (stats.total || 1)) * 100)}%)
            </span>
          </div>
          <Link
            href="/admin/carre-vert"
            className="px-4 py-2 bg-brand hover:bg-brand-strong text-white text-xs font-semibold uppercase tracking-wider rounded-sm transition-colors min-h-[40px] flex items-center"
          >
            Valider au Carré Vert
          </Link>
        </div>
      </div>

      {/* ICE Emergency Modal */}
      {activeIceMember && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/70 dark:bg-black/80 p-4"
        >
          <div className="bg-paper dark:bg-night-2 rounded-md border border-line dark:border-night-line w-full max-w-md overflow-hidden shadow-2xl animate-in slide-in-from-bottom-6 sm:zoom-in-95">
            <div className="p-4 border-b border-line dark:border-night-line bg-paper-2 dark:bg-night flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheckIcon className="h-5 w-5 text-brand" />
                <h3 className="text-sm font-bold text-ink dark:text-snow uppercase tracking-wider font-narrow tabular-nums">
                  Contact Urgence ICE — {activeIceMember.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveIceMember(null)}
                className="p-1 rounded-sm text-ink-3 hover:text-ink dark:hover:text-snow"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {activeIceMember.iceContactPhone ? (
                <>
                  <div className="rounded-sm bg-paper-2 dark:bg-night p-4 border border-line dark:border-night-line space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-ink-3 dark:text-snow-3 font-narrow tabular-nums">Contact ICE</span>
                      <span className="font-bold text-ink dark:text-snow">
                        {activeIceMember.iceContactName || 'Non spécifié'}
                      </span>
                    </div>
                    {activeIceMember.iceRelationship && (
                      <div className="flex justify-between text-xs">
                        <span className="text-ink-3 dark:text-snow-3 font-narrow tabular-nums">Lien de parenté</span>
                        <span className="text-ink dark:text-snow">{activeIceMember.iceRelationship}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-xs font-narrow tabular-nums">
                      <span className="text-ink-3 dark:text-snow-3">Téléphone ICE</span>
                      <span className="font-bold text-brand tabular-nums">
                        {activeIceMember.iceContactPhone}
                      </span>
                    </div>
                  </div>

                  <a
                    href={`tel:${activeIceMember.iceContactPhone}`}
                    className="w-full flex items-center justify-center gap-2 py-3 bg-brand hover:bg-brand-strong text-white rounded-sm font-bold text-xs uppercase tracking-wider transition-colors min-h-[48px] font-narrow tabular-nums"
                  >
                    <PhoneIcon className="h-4 w-4" />
                    <span>Appeler le contact ICE ({activeIceMember.iceContactPhone})</span>
                  </a>
                </>
              ) : (
                <div className="rounded-sm bg-ambre/10 border border-ambre/30 p-4 text-xs text-ambre-ink dark:text-ambre font-narrow tabular-nums">
                  <p className="font-bold">Aucun contact ICE renseigné pour ce coureur.</p>
                  <p className="mt-1">
                    Invitez le membre à compléter son profil dans l&apos;espace membre ou mettez-le à jour
                    dans la gestion des membres.
                  </p>
                </div>
              )}

              {/* Rider's own phone */}
              {activeIceMember.phone && (
                <a
                  href={`tel:${activeIceMember.phone}`}
                  className="w-full flex items-center justify-center gap-2 py-2.5 bg-paper-2 dark:bg-night hover:bg-line dark:hover:bg-night-line text-ink dark:text-snow rounded-sm font-semibold text-xs transition-colors min-h-[44px] font-narrow tabular-nums"
                >
                  <PhoneIcon className="h-4 w-4 text-ink-3 dark:text-snow-3" />
                  <span>Appeler le coureur ({activeIceMember.phone})</span>
                </a>
              )}

              <button
                type="button"
                onClick={() => setActiveIceMember(null)}
                className="w-full py-2.5 text-xs font-semibold text-ink-3 hover:text-ink dark:hover:text-snow font-narrow tabular-nums cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
