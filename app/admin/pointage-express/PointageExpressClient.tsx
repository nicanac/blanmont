'use client';

import { useGroupLabels } from '@/app/context/GroupLabelsContext';

import React, { useState, useMemo, useEffect, useEffectEvent, useSyncExternalStore } from 'react';
import type { CalendarEvent, Member } from '@/app/types';
import { PaperAirplaneIcon } from '@heroicons/react/24/outline';
import { CheckIcon } from '@heroicons/react/24/solid';
import { toast } from 'sonner';
import { getTodayIso } from '@/app/utils/date';
import { pollPrefillCandidates, type PollRespondent } from '@/app/lib/poll-attendance';
import { resolveMemberGroupCode } from '@/app/lib/pointage-groups';
import PointageExpressHeader from './components/PointageExpressHeader';
import NfcScanPanel from './components/NfcScanPanel';
import RidePicker from './components/RidePicker';
import RosterFilters from './components/RosterFilters';
import RosterRow from './components/RosterRow';
import IceDialog from './components/IceDialog';
import StickySummaryBar from './components/StickySummaryBar';
import GroupRings from './components/GroupRings';
import { useRideWrites } from './hooks/useRideWrites';
import { overlayPending, pendingForEvent } from './lib/tick-queue';
import { readTickQueue, serverTickQueue, subscribeTickQueue } from './lib/tick-queue-store';
import type { PointageTagRef } from '@/app/lib/pointage-tag';
import Badge from '@/app/components/ui/Badge';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import { adminBandClass, adminBandTitleClass, adminLedgerClass } from '../components/admin-ui';
import {
  GROUP_KEYS,
  departureProgress,
  filterRoster,
  getDefaultPointageEventId,
  groupDepartures,
  plural,
  splitPickerEvents,
  tallyGroups,
  type AttendanceEntry,
  type GroupFilter,
  type StatusFilter,
} from './lib/pointage-express';

export { getDefaultPointageEventId };

interface PointageExpressClientProps {
  initialEvents: CalendarEvent[];
  members: Member[];
  initialAttendanceMap: Record<string, Record<string, AttendanceEntry>>;
  /** Weekend poll respondents riding on each ride's day, by event id (rides around today). */
  pollRespondents?: Record<string, PollRespondent[]>;
  /** Members the poll already pre-checked, by event id (a ride listed here is never auto pre-checked again). */
  initialPollPrefilled?: Record<string, string[]>;
  /** When the end-of-event email went out (ISO), by event id; a ride listed here was already mailed. */
  initialEndMailSent?: Record<string, string>;
  /** Fallback cycling group codes from `/leaderboard` (Carré Vert sheet), keyed by member id. */
  leaderboardGroups?: Record<string, string>;
}

const EMPTY_LEADERBOARD_GROUPS: Record<string, string> = {};

export default function PointageExpressClient({
  initialEvents,
  members,
  initialAttendanceMap,
  pollRespondents = {},
  initialPollPrefilled = {},
  initialEndMailSent = {},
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
  const { upcomingEvents, pastEvents, otherEvents } = useMemo(
    () => splitPickerEvents(initialEvents, todayIso),
    [initialEvents, todayIso]
  );
  const [attendanceMap, setAttendanceMap] = useState(initialAttendanceMap);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all');
  const [pollPrefilled, setPollPrefilled] = useState(initialPollPrefilled);
  const [endMailSent, setEndMailSent] = useState(initialEndMailSent);
  const [activeIceMember, setActiveIceMember] = useState<Member | null>(null);

  const currentEvent = useMemo(
    () => initialEvents.find((e) => e.id === selectedEventId),
    [initialEvents, selectedEventId]
  );

  // Ticks kept on this device while the network is down (every ride), and those of this ride.
  const tickQueue = useSyncExternalStore(subscribeTickQueue, readTickQueue, serverTickQueue);
  const pendingTicks = useMemo(
    () => pendingForEvent(tickQueue, selectedEventId),
    [tickQueue, selectedEventId]
  );

  // The ride's ticks as the captain sees them: server and optimistic ticks, with the waiting ones laid over.
  const eventAttendance = useMemo(
    () =>
      selectedEventId ? overlayPending(attendanceMap[selectedEventId] || {}, pendingTicks) : {},
    [attendanceMap, selectedEventId, pendingTicks]
  );

  const presentMemberIds = useMemo(() => new Set(Object.keys(eventAttendance)), [eventAttendance]);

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
      pollPrefillCandidates(
        [...respondentById.values()],
        presentMemberIds,
        pollPrefilled[selectedEventId] ?? []
      ),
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

  // Group counts: present riders for the header strip, all roster riders for the filter chips.
  const { present: presentByGroup, total: groupCounts } = useMemo(
    () => tallyGroups(members, resolvedGroupByMemberId, presentMemberIds, groupBucket),
    [members, resolvedGroupByMemberId, presentMemberIds, groupBucket]
  );
  const stats = { present: presentMemberIds.size, total: members.length };

  // Departure against the poll: the whole ride (sticky bar) and each group (rings).
  const progress = useMemo(
    () => departureProgress(presentMemberIds, respondentById),
    [presentMemberIds, respondentById]
  );
  const departures = useMemo(
    () =>
      groupDepartures(members, {
        presentIds: presentMemberIds,
        respondentIds: respondentById,
        resolvedGroupByMemberId,
        groupBucket,
      }),
    [members, presentMemberIds, respondentById, resolvedGroupByMemberId, groupBucket]
  );

  // A ride without poll answers has no "Sondage" filter: fall back to every rider.
  const activeStatus: StatusFilter =
    statusFilter === 'poll' && respondentById.size === 0 ? 'all' : statusFilter;

  // Filtered members list
  const filteredMembers = useMemo(
    () =>
      filterRoster(members, {
        searchQuery,
        status: activeStatus,
        group: groupFilter,
        presentMemberIds,
        respondentIds: respondentById,
        resolvedGroupByMemberId,
        groupBucket,
      }),
    [
      members,
      presentMemberIds,
      searchQuery,
      activeStatus,
      groupFilter,
      respondentById,
      resolvedGroupByMemberId,
      groupBucket,
    ]
  );

  const {
    handleToggleAttendance,
    prefillFromPoll,
    endEvent,
    isUpdating,
    isPrefilling,
    isEnding,
    flushQueue,
    isSyncing,
  } = useRideWrites({
    currentEvent,
    presentMemberIds,
    eventAttendance,
    resolvedGroupByMemberId,
    groupBucket,
    setAttendanceMap,
    setPollPrefilled,
    endMailSent,
    setEndMailSent,
  });

  // The poll's respondents start ticked on today's and upcoming rides: once per ride, the first
  // time it opens. A past ride is not touched automatically (the button ticks it on demand).
  const autoPrefillTried = React.useRef(new Set<string>());
  const isAutoPrefillRide =
    Boolean(currentEvent?.isoDate) && (currentEvent?.isoDate ?? '') >= todayIso;
  const neverPrefilled = Boolean(currentEvent) && !(selectedEventId in pollPrefilled);
  const prefillOnOpen = useEffectEvent(() => void prefillFromPoll(true));
  useEffect(() => {
    if (!currentEvent || !isAutoPrefillRide || !neverPrefilled || prefillCandidates.length === 0)
      return;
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
      // A signed link (NFC tag opened by the phone, QR code) is checked by the server; an older
      // unsigned link ticks like a manual tap, for the logged-in captain.
      // A link that carries any `sig` is sent as a tag: a mangled one is refused, not downgraded.
      const sig = params.get('sig') || undefined;
      handleToggleAttendance(targetMember, { via: 'qr', sig });
      // Clean query parameter from URL
      const cleanUrl = window.location.pathname;
      window.history.replaceState({}, '', cleanUrl);
    }
  }, [currentEvent, members, presentMemberIds]);

  // Taps of the continuous NFC scan (NfcScanPanel). The reading callback can fire twice for one
  // tap, so the same member is ignored for a few seconds.
  const lastNfcTapRef = React.useRef<{ memberId: string; at: number } | null>(null);
  const handleNfcTag = (tag: PointageTagRef | null): void => {
    const buzz = (pattern: number | number[]): void => {
      try {
        navigator.vibrate?.(pattern);
      } catch {
        // no haptics: ignore
      }
    };
    if (!tag) {
      buzz([60, 40, 60]);
      toast.error('Ce tag n’est pas un tag de pointage du club.');
      return;
    }
    const now = Date.now();
    if (lastNfcTapRef.current?.memberId === tag.memberId && now - lastNfcTapRef.current.at < 3000)
      return;
    lastNfcTapRef.current = { memberId: tag.memberId, at: now };

    if (!tag.sig) {
      buzz([60, 40, 60]);
      toast.error(
        'Tag non signé : ancien format refusé par le scan NFC. Le membre doit le réécrire depuis son pass.'
      );
      return;
    }
    const member = members.find((m) => m.id === tag.memberId);
    if (!member) {
      buzz([60, 40, 60]);
      toast.error('Membre introuvable : ce tag ne correspond à aucun coureur de la liste.');
      return;
    }
    if (presentMemberIds.has(member.id)) {
      buzz([40, 60, 40]);
      toast.info(`${member.name} est déjà pointé(e) présent(e).`);
      return;
    }
    void handleToggleAttendance(member, { via: 'nfc', sig: tag.sig });
  };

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

  // Riders ticked per group, for the header's figures line.
  const groupCounters = GROUP_KEYS.map((g) => ({
    key: g,
    label: g === 'VTT' || g === 'Gravel' ? g : groupFullName(g),
    value: presentByGroup[g],
  }));

  return (
    <div className="space-y-6">
      <PointageExpressHeader present={stats.present} total={stats.total} groups={groupCounters} />

      {/* Selected ride: title, status and the ride picker on one row; the counters live in the header. */}
      <section
        aria-labelledby="express-ride-title"
        className={cn(adminBandClass, 'space-y-3 px-4 py-3.5 sm:px-5')}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="express-ride-title" className={adminBandTitleClass}>
              Feuille de départ
            </h2>
            {rideBadge}
          </div>
          <RidePicker
            value={selectedEventId}
            onChange={setSelectedEventId}
            upcomingEvents={upcomingEvents}
            pastEvents={pastEvents}
            otherEvents={otherEvents}
            empty={initialEvents.length === 0}
          />
        </div>

        {/* One ring per group: riders ticked against riders expected (poll answers and ticks). */}
        {currentEvent && departures.length > 0 && (
          <div className="border-t border-line pt-3 dark:border-night-line">
            <GroupRings
              groups={departures}
              labelOf={(g) => (g === 'VTT' || g === 'Gravel' ? g : groupFullName(g))}
            />
          </div>
        )}

        {/* Weekend poll: only when respondents are still to tick (the rest shows in the "Sondage" filter). */}
        {currentEvent && prefillCandidates.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line pt-3 dark:border-night-line">
            <p className="text-xs text-ink-2 dark:text-snow-2" aria-live="polite">
              <span className="font-bold tabular-nums">
                {plural(prefillCandidates.length, 'répondant du sondage', 'répondants du sondage')}
              </span>{' '}
              {prefillCandidates.length > 1 ? 'pas encore cochés' : 'pas encore coché'}
            </p>
            <button
              type="button"
              onClick={() => void prefillFromPoll(false)}
              disabled={isPrefilling}
              className={cn(
                buttonVariants({ variant: 'admin-secondary', size: 'sm' }),
                'shrink-0 disabled:opacity-60'
              )}
            >
              <CheckIcon className="h-4 w-4 text-hydro dark:text-hydro-soft" aria-hidden="true" />
              {isPrefilling
                ? 'Pré-cochage…'
                : prefillCandidates.length > 1
                  ? `Cocher les ${prefillCandidates.length} répondants`
                  : 'Cocher le répondant'}
            </button>
          </div>
        )}

        {/* End of the ride: mails the list to the admins and road captains, who check the Carré Vert. */}
        {currentEvent && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line pt-3 dark:border-night-line">
            <p className="text-xs text-ink-2 dark:text-snow-2" aria-live="polite">
              {endMailSent[currentEvent.id]
                ? `Liste envoyée pour vérification le ${new Date(
                    endMailSent[currentEvent.id]
                  ).toLocaleString('fr-BE', {
                    day: 'numeric',
                    month: 'long',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}.`
                : 'Fin de sortie : envoie la liste aux administrateurs et capitaines pour vérifier le Carré Vert.'}
            </p>
            <button
              type="button"
              onClick={() => void endEvent()}
              disabled={isEnding}
              className={cn(
                buttonVariants({ variant: 'admin-secondary', size: 'sm' }),
                'shrink-0 disabled:opacity-60'
              )}
            >
              <PaperAirplaneIcon
                className="h-4 w-4 text-hydro dark:text-hydro-soft"
                aria-hidden="true"
              />
              {isEnding
                ? 'Envoi…'
                : endMailSent[currentEvent.id]
                  ? 'Renvoyer la liste'
                  : 'Terminer la sortie'}
            </button>
          </div>
        )}

        {/* NFC tags: continuous scan on Chrome Android, a fallback note everywhere else. */}
        <NfcScanPanel onTag={handleNfcTag} disabled={!currentEvent} />
      </section>

      {/* Roster: search and filters sit in the list's own band, riders as ledger rows. */}
      <section
        aria-labelledby="express-roster-title"
        className={cn(adminBandClass, 'overflow-hidden')}
      >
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

          <RosterFilters
            searchQuery={searchQuery}
            onSearch={setSearchQuery}
            status={activeStatus}
            onStatus={setStatusFilter}
            statusOptions={[
              { value: 'all', label: 'Tous', count: members.length },
              { value: 'present', label: 'Pointés', count: stats.present },
              { value: 'absent', label: 'À pointer', count: members.length - stats.present },
              ...(respondentById.size > 0
                ? [{ value: 'poll' as const, label: 'Sondage', count: respondentById.size }]
                : []),
            ]}
            group={groupFilter}
            onGroup={setGroupFilter}
            groupOptions={[
              { value: 'all', label: 'Tous', count: members.length },
              ...GROUP_KEYS.filter((g) => groupCounts[g] > 0).map((g) => ({
                value: g,
                label: g === 'VTT' || g === 'Gravel' ? g : groupFullName(g),
                count: groupCounts[g],
              })),
              ...(groupCounts.unassigned > 0
                ? [
                    {
                      value: 'unassigned' as const,
                      label: 'Sans groupe',
                      count: groupCounts.unassigned,
                    },
                  ]
                : []),
            ]}
          />
        </div>

        <div id="pointage-express-roster" className={adminLedgerClass}>
          {filteredMembers.length === 0 ? (
            <p className="px-5 py-4 text-xs text-ink-3 dark:text-snow-3">
              Aucun coureur ne correspond à votre filtre.
            </p>
          ) : (
            filteredMembers.map((member) => {
              const memberGroup = resolvedGroupByMemberId.get(member.id) || '';
              return (
                <RosterRow
                  key={member.id}
                  member={member}
                  isPresent={presentMemberIds.has(member.id)}
                  isQueued={pendingTicks.has(member.id)}
                  isPending={Boolean(isUpdating[member.id])}
                  respondent={respondentById.get(member.id)}
                  groupLabel={memberGroup ? groupFullName(memberGroup) : 'Groupe non défini'}
                  onToggle={() => handleToggleAttendance(member)}
                  onOpenIce={() => setActiveIceMember(member)}
                />
              );
            })
          )}
        </div>
      </section>

      <StickySummaryBar
        present={stats.present}
        total={stats.total}
        progress={progress}
        pending={tickQueue.length}
        isSyncing={isSyncing}
        onSync={() => void flushQueue()}
      />

      {activeIceMember && (
        <IceDialog member={activeIceMember} onClose={() => setActiveIceMember(null)} />
      )}
    </div>
  );
}
