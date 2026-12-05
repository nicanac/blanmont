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
  ChevronUpDownIcon,
  PaperAirplaneIcon,
} from '@heroicons/react/24/outline';
import { CheckIcon } from '@heroicons/react/24/solid';
import { toast } from 'sonner';
import { getTodayIso } from '@/app/utils/date';
import { formatDateWeekday, formatDistances } from '@/app/utils/format';
import { pollPrefillCandidates, type PollRespondent } from '@/app/lib/poll-attendance';
import { normalizeMemberLookupName, resolveMemberGroupCode } from '@/app/lib/pointage-groups';
import FilterChips from '../components/FilterChips';
import PointageExpressHeader from './components/PointageExpressHeader';
import NfcScanPanel from './components/NfcScanPanel';
import type { PointageTagRef } from '@/app/lib/pointage-tag';
import Badge from '@/app/components/ui/Badge';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import { CYCLING_GROUPS, type CyclingGroup } from '@/app/constants/cycling';
import { adminInputClass } from '../components/admin-field-classes';
import {
  adminBandClass,
  adminBandTitleClass,
  adminEyebrowClass,
  adminLedgerClass,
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
  /** When the end-of-event email went out (ISO), by event id; a ride listed here was already mailed. */
  initialEndMailSent?: Record<string, string>;
  /** Fallback cycling group codes from `/leaderboard` (Carré Vert sheet), keyed by member id. */
  leaderboardGroups?: Record<string, string>;
}

const EMPTY_LEADERBOARD_GROUPS: Record<string, string> = {};

type AttendanceEntry = { name: string; group: string; markedAt: string };

/** A tick that comes from a scanned tag: how it was read, and the tag's signature (none on an old QR code). */
interface ScanTick {
  via: 'nfc' | 'qr';
  sig?: string | null;
}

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

/** Check-in state filter and group filter: two independent rows, combined with AND. */
type StatusFilter = 'all' | 'present' | 'absent' | 'poll';
type GroupFilter = 'all' | CyclingGroup | 'unassigned';

const GROUP_KEYS = CYCLING_GROUPS;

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
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all');
  const [pollPrefilled, setPollPrefilled] = useState(initialPollPrefilled);
  const [isPrefilling, setIsPrefilling] = useState(false);
  const [endMailSent, setEndMailSent] = useState(initialEndMailSent);
  const [isEnding, setIsEnding] = useState(false);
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

  // Group counts: present riders for the header strip, all roster riders for the filter chips.
  // Aliases (`A-`, `Club`, `V`) land in their canonical bucket through `groupBucket`.
  const { stats, groupCounts } = useMemo(() => {
    const present = { A: 0, B: 0, BC: 0, C: 0, VTT: 0, Gravel: 0 };
    const total = { A: 0, B: 0, BC: 0, C: 0, VTT: 0, Gravel: 0, unassigned: 0 };

    members.forEach((m) => {
      const resolved = resolvedGroupByMemberId.get(m.id) || '';
      const bucket = resolved ? groupBucket(resolved) : '';
      const key = (GROUP_KEYS as readonly string[]).includes(bucket) ? (bucket as (typeof GROUP_KEYS)[number]) : null;

      if (key) total[key]++;
      else total.unassigned++;
      if (key && presentMemberIds.has(m.id)) present[key]++;
    });

    return {
      stats: {
        present: presentMemberIds.size,
        total: members.length,
        groupA: present.A,
        groupB: present.B,
        groupBC: present.BC,
        groupC: present.C,
        groupVTT: present.VTT,
        groupGravel: present.Gravel,
      },
      groupCounts: total,
    };
  }, [presentMemberIds, members, resolvedGroupByMemberId, groupBucket]);

  // A ride without poll answers has no "Sondage" filter: fall back to every rider.
  const activeStatus: StatusFilter = statusFilter === 'poll' && respondentById.size === 0 ? 'all' : statusFilter;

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

      if (groupFilter !== 'all') {
        const resolved = resolvedGroupByMemberId.get(member.id) || '';
        if (groupFilter === 'unassigned') {
          if (resolved) return false;
        } else if (!resolved || groupBucket(resolved) !== groupFilter) {
          return false;
        }
      }

      if (activeStatus === 'present') return isPresent;
      if (activeStatus === 'absent') return !isPresent;
      if (activeStatus === 'poll') return respondentById.has(member.id);
      return true;
    });
  }, [members, presentMemberIds, searchQuery, activeStatus, groupFilter, respondentById, resolvedGroupByMemberId, groupBucket]);

  // Toggle pointage handler. A scanned tag or QR code (`scan`) only ever ticks someone present.
  const handleToggleAttendance = async (member: Member, scan?: ScanTick) => {
    if (!currentEvent) {
      toast.error('Veuillez sélectionner une sortie cycliste.');
      return;
    }

    const isCurrentlyPresent = presentMemberIds.has(member.id);
    if (scan && isCurrentlyPresent) {
      toast.info(`${member.name} est déjà pointé(e) présent(e).`);
      return;
    }
    const action = isCurrentlyPresent ? 'remove' : 'add';
    // Canonical group code: current attendance, poll answer, usual group, then /leaderboard. May be '' (unset).
    const resolvedGroup = resolvedGroupByMemberId.get(member.id) || '';
    const memberGroup = resolvedGroup ? groupBucket(resolvedGroup) : '';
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
          // A signed tag: the server checks the signature before ticking (403 / 503 otherwise).
          ...(scan?.sig ? { source: 'tag', tagSig: scan.sig } : {}),
        }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { code?: string } | null;
        throw new Error(body?.code ?? 'update-failed');
      }

      toast.success(
        action === 'remove'
          ? `${member.name} retiré du pointage`
          : scan?.via === 'nfc'
            ? `${member.name} pointé par NFC`
            : scan?.via === 'qr'
              ? `Pointage QR validé : ${member.name} !`
              : `${member.name} pointé présent`,
        { duration: 1500 }
      );
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      toast.error(
        code === 'tag-invalid'
          ? `Tag non reconnu pour ${member.name} : signature invalide. Il faut le réécrire depuis « Mon pass membre ».`
          : code === 'tag-not-configured'
            ? 'Pointage par tag désactivé : la clé de signature manque sur le serveur. Pointez à la main.'
            : 'Erreur de connexion. Veuillez réessayer.'
      );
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

  /**
   * "Terminer la sortie": mails the admins and road captains the ride's Carré Vert to check. The
   * evening cron does the same for the rides of the day that nobody ended by hand.
   */
  const endEvent = async (): Promise<void> => {
    if (!currentEvent) return;
    const eventId = currentEvent.id;
    const resend = Boolean(endMailSent[eventId]);
    if (resend && !window.confirm('Cet e-mail a déjà été envoyé. Le renvoyer aux administrateurs et capitaines ?')) return;
    setIsEnding(true);
    try {
      const res = await fetch('/api/admin/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId, action: 'end-event', force: resend }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        status?: string;
        recipients?: number;
        at?: string;
        error?: string;
      };
      if (data.status === 'sent') {
        setEndMailSent((prev) => ({ ...prev, [eventId]: new Date().toISOString() }));
        toast.success(
          `E-mail envoyé à ${plural(data.recipients ?? 0, 'destinataire', 'destinataires')} pour vérifier le Carré Vert.`
        );
      } else if (data.status === 'already-sent' && data.at) {
        setEndMailSent((prev) => ({ ...prev, [eventId]: data.at as string }));
        toast.info('Cet e-mail a déjà été envoyé pour cette sortie.');
      } else if (data.status === 'nothing-to-check') {
        toast.info('Personne n’est pointé et aucun répondant au sondage : rien à vérifier.');
      } else if (data.status === 'not-configured') {
        toast.error('L’envoi d’e-mails n’est pas configuré sur le serveur (SMTP).');
      } else if (data.status === 'no-recipient') {
        toast.error('Aucun destinataire : aucun administrateur ni capitaine n’a d’adresse e-mail.');
      } else {
        toast.error('Envoi impossible. Veuillez réessayer.');
      }
    } catch {
      toast.error('Erreur de connexion. Veuillez réessayer.');
    } finally {
      setIsEnding(false);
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
      // A signed link (NFC tag opened by the phone, QR code) is checked by the server; an older
      // unsigned link ticks like a manual tap, for the logged-in captain.
      // A link that carries any `sig` is sent as a tag: a mangled one is refused, not downgraded.
      const sig = params.get('sig') || undefined;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot attendance tick from a scanned tag or QR code in the URL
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
    if (lastNfcTapRef.current?.memberId === tag.memberId && now - lastNfcTapRef.current.at < 3000) return;
    lastNfcTapRef.current = { memberId: tag.memberId, at: now };

    if (!tag.sig) {
      buzz([60, 40, 60]);
      toast.error('Tag non signé : ancien format refusé par le scan NFC. Le membre doit le réécrire depuis son pass.');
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
  const groupCounters = [
    { key: 'A', label: groupFullName('A'), value: stats.groupA },
    { key: 'B', label: groupFullName('B'), value: stats.groupB },
    { key: 'BC', label: groupFullName('BC'), value: stats.groupBC },
    { key: 'C', label: groupFullName('C'), value: stats.groupC },
    { key: 'VTT', label: 'VTT', value: stats.groupVTT },
    { key: 'Gravel', label: 'Gravel', value: stats.groupGravel },
  ];

  return (
    <div className="space-y-6">
      <PointageExpressHeader present={stats.present} total={stats.total} groups={groupCounters} />

      {/* Selected ride: title, status and the ride picker on one row; the counters live in the header. */}
      <section aria-labelledby="express-ride-title" className={cn(adminBandClass, 'space-y-3 px-4 py-3.5 sm:px-5')}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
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
              className={cn(buttonVariants({ variant: 'admin-secondary', size: 'sm' }), 'shrink-0 disabled:opacity-60')}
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
                ? `Liste envoyée pour vérification le ${new Date(endMailSent[currentEvent.id]).toLocaleString('fr-BE', {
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
              className={cn(buttonVariants({ variant: 'admin-secondary', size: 'sm' }), 'shrink-0 disabled:opacity-60')}
            >
              <PaperAirplaneIcon className="h-4 w-4 text-hydro dark:text-hydro-soft" aria-hidden="true" />
              {isEnding ? 'Envoi…' : endMailSent[currentEvent.id] ? 'Renvoyer la liste' : 'Terminer la sortie'}
            </button>
          </div>
        )}

        {/* NFC tags: continuous scan on Chrome Android, a fallback note everywhere else. */}
        <NfcScanPanel onTag={handleNfcTag} disabled={!currentEvent} />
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

          <search className="space-y-3">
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
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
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

            {/* Filters: check-in state, then usual group. Both rows wrap, nothing hides off-screen. */}
            <div className="grid grid-cols-1 items-center gap-y-2 sm:grid-cols-[3.75rem_1fr] sm:gap-x-2">
              <span className={cn(adminEyebrowClass, 'hidden sm:block')} aria-hidden="true">
                Statut
              </span>
              <FilterChips<StatusFilter>
                label="Filtrer par statut de pointage"
                size="sm"
                value={activeStatus}
                onChange={setStatusFilter}
                options={[
                  { value: 'all', label: 'Tous', count: members.length },
                  { value: 'present', label: 'Pointés', count: stats.present },
                  { value: 'absent', label: 'À pointer', count: members.length - stats.present },
                  ...(respondentById.size > 0
                    ? [{ value: 'poll' as const, label: 'Sondage', count: respondentById.size }]
                    : []),
                ]}
              />
              <span className={cn(adminEyebrowClass, 'hidden sm:block')} aria-hidden="true">
                Groupe
              </span>
              <FilterChips<GroupFilter>
                label="Filtrer par groupe"
                size="sm"
                value={groupFilter}
                onChange={setGroupFilter}
                options={[
                  { value: 'all', label: 'Tous', count: members.length },
                  ...GROUP_KEYS.filter((g) => groupCounts[g] > 0).map((g) => ({
                    value: g,
                    label: g === 'VTT' || g === 'Gravel' ? g : groupFullName(g),
                    count: groupCounts[g],
                  })),
                  ...(groupCounts.unassigned > 0
                    ? [{ value: 'unassigned' as const, label: 'Sans groupe', count: groupCounts.unassigned }]
                    : []),
                ]}
              />
            </div>
          </search>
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
              const memberGroup = resolvedGroupByMemberId.get(member.id) || '';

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
                          {memberGroup ? groupFullName(memberGroup) : 'Groupe non défini'}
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
