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
  ChevronUpDownIcon,
} from '@heroicons/react/24/outline';
import { CheckIcon } from '@heroicons/react/24/solid';
import { toast } from 'sonner';
import { getTodayIso } from '@/app/utils/date';
import { formatDateWeekday, formatDistances } from '@/app/utils/format';
import { pollPrefillCandidates, type PollRespondent } from '@/app/lib/poll-attendance';
import FilterChips from '../components/FilterChips';
import Badge from '@/app/components/ui/Badge';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import { adminInputClass } from '../components/admin-field-classes';
import {
  adminBandClass,
  adminBandTitleClass,
  adminEyebrowClass,
  adminInsetClass,
  adminLedgerClass,
  adminPanelHeadClass,
} from '../components/admin-ui';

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
}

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

type PointageTab = 'all' | 'present' | 'absent' | 'poll' | 'A' | 'B' | 'BC' | 'C' | 'VTT';

export default function PointageExpressClient({
  initialEvents,
  members,
  initialAttendanceMap,
  pollRespondents = {},
  initialPollPrefilled = {},
}: PointageExpressClientProps): React.ReactElement {
  const todayIso = useMemo(() => getTodayIso(), []);

  // Find default event: today or nearest upcoming/recent event
  const defaultEventId = useMemo(() => {
    return getDefaultPointageEventId(initialEvents, todayIso);
  }, [initialEvents, todayIso]);

  const [selectedEventId, setSelectedEventId] = useState<string>(defaultEventId);
  const { fullName: groupFullName } = useGroupLabels();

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

  // Group counts
  const stats = useMemo(() => {
    const presentCount = presentMemberIds.size;
    let groupACount = 0;
    let groupBCount = 0;
    let groupBCCount = 0;
    let groupCCount = 0;
    let groupVTTCount = 0;

    members.forEach((m) => {
      if (presentMemberIds.has(m.id)) {
        const grp = eventAttendance[m.id]?.group || m.preferredGroup || 'B';
        if (grp === 'A') groupACount++;
        else if (grp === 'B') groupBCount++;
        else if (grp === 'BC') groupBCCount++;
        else if (grp === 'C') groupCCount++;
        else if (grp === 'VTT') groupVTTCount++;
      }
    });

    return {
      present: presentCount,
      total: members.length,
      groupA: groupACount,
      groupB: groupBCount,
      groupBC: groupBCCount,
      groupC: groupCCount,
      groupVTT: groupVTTCount,
    };
  }, [presentMemberIds, members, eventAttendance]);

  // Filtered members list
  const filteredMembers = useMemo(() => {
    return members.filter((member) => {
      const isPresent = presentMemberIds.has(member.id);

      // Search match
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const matchesName = member.name.toLowerCase().includes(query);
        const matchesPhone = member.phone?.toLowerCase().includes(query);
        if (!matchesName && !matchesPhone) return false;
      }

      // Tab filter
      if (selectedTab === 'present') return isPresent;
      if (selectedTab === 'absent') return !isPresent;
      if (selectedTab === 'poll') return respondentById.has(member.id);
      if (selectedTab === 'A') return (member.preferredGroup || 'B') === 'A';
      if (selectedTab === 'B') return (member.preferredGroup || 'B') === 'B';
      if (selectedTab === 'BC') return member.preferredGroup === 'BC';
      if (selectedTab === 'C') return (member.preferredGroup || 'B') === 'C';
      if (selectedTab === 'VTT') return member.preferredGroup === 'VTT';

      return true;
    });
  }, [members, presentMemberIds, searchQuery, selectedTab, respondentById]);

  // Toggle pointage handler
  const handleToggleAttendance = async (member: Member) => {
    if (!currentEvent) {
      toast.error('Veuillez sélectionner une sortie cycliste.');
      return;
    }

    const isCurrentlyPresent = presentMemberIds.has(member.id);
    const action = isCurrentlyPresent ? 'remove' : 'add';
    // The group answered in this weekend's poll, else the member's usual group.
    const memberGroup = respondentById.get(member.id)?.group || member.preferredGroup || 'B';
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

  // Status chip of the selected ride: today, upcoming or past.
  const rideBadge =
    currentEvent?.isoDate === todayIso ? (
      <Badge variant="success" size="sm">
        Aujourd&apos;hui
      </Badge>
    ) : currentEvent?.isoDate && currentEvent.isoDate > todayIso ? (
      <Badge variant="brand" size="sm">
        À venir
      </Badge>
    ) : currentEvent?.isoDate && currentEvent.isoDate < todayIso ? (
      <Badge variant="paper" size="sm">
        Passée
      </Badge>
    ) : null;

  const groupCounters = [
    { key: 'A', label: groupFullName('A'), value: stats.groupA },
    { key: 'B', label: groupFullName('B'), value: stats.groupB },
    { key: 'BC', label: groupFullName('BC'), value: stats.groupBC },
    { key: 'C', label: groupFullName('C'), value: stats.groupC },
    { key: 'VTT', label: 'VTT / Gravel', value: stats.groupVTT },
  ];

  return (
    <div className="space-y-6">
      {/* Selected ride and live counters: the main band, as the dashboard peloton block. */}
      <section aria-labelledby="express-ride-title" className={cn(adminBandClass, 'space-y-4 p-5 sm:p-6')}>
        <div className={adminPanelHeadClass}>
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="express-ride-title" className={adminBandTitleClass}>
              Feuille de départ
            </h2>
            {rideBadge}
          </div>
          <div className="relative w-full sm:max-w-md">
            <select
              id="express-event-select"
              aria-label="Sortie sélectionnée pour le pointage"
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              disabled={initialEvents.length === 0}
              className={cn(adminInputClass, 'appearance-none pr-9 font-semibold tabular-nums')}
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
              {initialEvents.length === 0 && <option value="">Aucune sortie disponible</option>}
            </select>
            <ChevronUpDownIcon
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
              aria-hidden="true"
            />
          </div>
        </div>

        {/* Live counters: one figures strip, riders present first. */}
        <dl className={cn(adminInsetClass, 'grid grid-cols-3 gap-x-4 gap-y-3 p-3.5 text-xs sm:grid-cols-6')}>
          <div className="col-span-3 min-w-0 sm:col-span-1">
            <dt className={cn(adminEyebrowClass, 'text-vert-strong dark:text-vert-vif')}>Présents</dt>
            <dd className="font-semiwide text-xl font-bold tabular-nums text-vert-strong dark:text-vert-vif">
              {stats.present} / {stats.total}
            </dd>
          </div>
          {groupCounters.map((g) => (
            <div key={g.key} className="min-w-0">
              <dt className={cn(adminEyebrowClass, 'truncate')}>{g.label}</dt>
              <dd className="font-semiwide text-xl font-bold tabular-nums text-ink dark:text-snow">{g.value}</dd>
            </div>
          ))}
        </dl>

        {/* Weekend poll: its respondents start ticked on today's and upcoming rides */}
        {respondentById.size > 0 && currentEvent && (
          <section
            aria-labelledby="poll-prefill-title"
            className="flex flex-col gap-3 border-t border-line pt-4 dark:border-night-line sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5">
              <ClipboardDocumentListIcon className="mt-0.5 h-4 w-4 shrink-0 text-hydro dark:text-hydro-soft" aria-hidden="true" />
              <div className="space-y-0.5">
                <h3 id="poll-prefill-title" className={cn(adminEyebrowClass, 'text-ink dark:text-snow')}>
                  Sondage du week-end
                </h3>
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
                className={cn(buttonVariants({ variant: 'admin-secondary', size: 'sm' }), 'shrink-0 disabled:opacity-60')}
              >
                <CheckIcon className="h-4 w-4 text-hydro dark:text-hydro-soft" aria-hidden="true" />
                {isPrefilling
                  ? 'Pré-cochage…'
                  : prefillCandidates.length > 1
                    ? `Cocher les ${prefillCandidates.length} répondants`
                    : 'Cocher le répondant'}
              </button>
            )}
          </section>
        )}
      </section>

      {/* Roster: search and filters sit in the list's own band, riders as ledger rows. */}
      <section aria-labelledby="express-roster-title" className={cn(adminBandClass, 'overflow-hidden')}>
        <div className="space-y-3 border-b border-line px-5 py-4 dark:border-night-line">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="express-roster-title" className={adminBandTitleClass}>
              Coureurs
            </h2>
            {/* Key to the green dot after a name (a hover title is no use on a tablet) */}
            <p className="flex items-center gap-2 text-xs text-ink-3 dark:text-snow-3">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-vert" aria-hidden="true" />
              Point vert après le nom : cotisation en règle
            </p>
          </div>

          {/* Search Input */}
          <div className="relative">
            <MagnifyingGlassIcon
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
              aria-hidden="true"
            />
            <input
              id="express-member-search"
              type="text"
              aria-label="Rechercher un coureur pour le pointage"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un coureur (nom, prénom, GSM)…"
              className={cn(adminInputClass, 'pl-9 pr-11')}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Effacer la recherche"
                className="absolute right-1 top-1/2 inline-flex min-h-9 min-w-9 -translate-y-1/2 items-center justify-center text-ink-3 hover:text-ink dark:hover:text-snow"
              >
                <XMarkIcon className="h-4 w-4" aria-hidden="true" />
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
              { value: 'A', label: groupFullName('A') },
              { value: 'B', label: groupFullName('B') },
              { value: 'BC', label: groupFullName('BC') },
              { value: 'C', label: groupFullName('C') },
            ]}
          />
        </div>

        <div id="pointage-express-roster" className={adminLedgerClass}>
          {filteredMembers.length === 0 ? (
            <p className="px-5 py-4 text-xs text-ink-3 dark:text-snow-3">Aucun coureur ne correspond à votre filtre.</p>
          ) : (
            filteredMembers.map((member) => {
              const isPresent = presentMemberIds.has(member.id);
              const isPending = isUpdating[member.id];
              const hasIce = Boolean(member.iceContactName && member.iceContactPhone);
              const respondent = respondentById.get(member.id);

              return (
                <div
                  key={member.id}
                  className={cn(
                    'flex select-none items-center justify-between gap-3 px-5 py-2 transition-colors',
                    isPresent ? 'bg-vert/10 dark:bg-vert/15' : 'hover:bg-paper-2 dark:hover:bg-night-3'
                  )}
                >
                  {/* Clickable Area for Pointage */}
                  <button
                    type="button"
                    onClick={() => handleToggleAttendance(member)}
                    disabled={isPending}
                    className="flex min-h-[48px] flex-1 cursor-pointer items-center gap-3 text-left focus:outline-hidden"
                  >
                    {/* Presence Checkbox Box */}
                    <div
                      className={cn(
                        'flex h-8 w-8 shrink-0 items-center justify-center rounded-xs border transition-colors',
                        isPresent
                          ? 'border-vert bg-vert text-white'
                          : 'border-line-strong bg-white text-transparent dark:border-night-line dark:bg-night'
                      )}
                    >
                      <CheckIcon className="h-5 w-5 stroke-[3]" />
                    </div>

                    {/* Member Identity */}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            'truncate text-sm font-bold tracking-tight',
                            isPresent ? 'text-vert-strong dark:text-vert-vif' : 'text-ink dark:text-snow'
                          )}
                        >
                          {member.name}
                        </span>
                        {member.cotisation2026Status === 'paid' && (
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-vert" role="img" aria-label="Cotisation en règle" />
                        )}
                        {respondent && (
                          <span
                            className="shrink-0 rounded-full border border-hydro/30 bg-hydro/10 px-1.5 py-px font-narrow text-micro font-bold uppercase tracking-wide tabular-nums text-hydro dark:text-hydro-soft"
                            title={`A répondu au sondage : ${respondent.slotsLabel}`}
                          >
                            Sondage
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs tabular-nums text-ink-3 dark:text-snow-3">
                        <span className="font-narrow font-bold uppercase tracking-wider">
                          {groupFullName(member.preferredGroup || 'B')}
                        </span>
                        {member.phone && <span>{member.phone}</span>}
                      </div>
                    </div>
                  </button>

                  {/* Quick ICE Button */}
                  <button
                    type="button"
                    onClick={() => setActiveIceMember(member)}
                    className={cn(
                      'flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-sm border p-2.5 transition-colors',
                      hasIce
                        ? 'border-line bg-white text-ink-2 hover:bg-paper-2 dark:border-night-line dark:bg-night-2 dark:text-snow-2 dark:hover:bg-night-3'
                        : 'border-ambre/30 bg-ambre/10 text-ambre-ink hover:bg-ambre/20 dark:text-ambre'
                    )}
                    title={hasIce ? 'Fiche urgence ICE' : 'Aucun contact ICE renseigné'}
                    aria-label={`${hasIce ? 'Fiche urgence ICE' : 'Aucun contact ICE renseigné'} : ${member.name}`}
                  >
                    <ShieldCheckIcon className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Sticky summary bar: sticks inside the content column (never over the sidebar), hairline only */}
      <div className={cn(adminBandClass, 'sticky bottom-0 z-30 px-4 py-3')}>
        <div className="flex items-center justify-between gap-4">
          <p className="flex items-center gap-2 text-xs">
            <span className="h-2 w-2 shrink-0 rounded-full bg-vert" aria-hidden="true" />
            <span className="font-narrow font-bold uppercase tracking-wider tabular-nums text-ink dark:text-snow">
              {stats.present} au départ ({Math.round((stats.present / (stats.total || 1)) * 100)}%)
            </span>
          </p>
          <Link href="/admin/carre-vert" className={buttonVariants({ variant: 'admin-primary', size: 'sm' })}>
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
          <div className={cn(adminBandClass, 'w-full max-w-md overflow-hidden animate-in slide-in-from-bottom-6 sm:zoom-in-95')}>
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
                aria-label="Fermer la fiche ICE"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm text-ink-3 hover:text-ink dark:hover:text-snow sm:min-h-9 sm:min-w-9"
              >
                <XMarkIcon className="h-5 w-5" aria-hidden="true" />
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
