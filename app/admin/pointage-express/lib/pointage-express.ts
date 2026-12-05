import type { CalendarEvent, Member } from '@/app/types';
import { getTodayIso } from '@/app/utils/date';
import { normalizeMemberLookupName } from '@/app/lib/pointage-groups';
import { CYCLING_GROUPS, type CyclingGroup } from '@/app/constants/cycling';

/** One rider ticked on a ride. */
export type AttendanceEntry = { name: string; group: string; markedAt: string };

/** Ticks by ride, then by member id. */
export type AttendanceMap = Record<string, Record<string, AttendanceEntry>>;

/** A tick that comes from a scanned tag: how it was read, and the tag's signature (none on an old QR code). */
export interface ScanTick {
  via: 'nfc' | 'qr';
  sig?: string | null;
}

/** Answer of the `prefill-poll` action of /api/admin/attendance. */
export interface PrefillAnswer {
  added: { memberId: string; name: string; group: string; markedAt: string }[];
  prefilled: string[];
  members: Record<string, { memberId: string; name: string; group: string; markedAt: string }>;
}

/** Check-in state filter and group filter: two independent rows, combined with AND. */
export type StatusFilter = 'all' | 'present' | 'absent' | 'poll';
export type GroupFilter = 'all' | CyclingGroup | 'unassigned';

export const GROUP_KEYS = CYCLING_GROUPS;

type GroupKey = (typeof GROUP_KEYS)[number];
export type GroupTally = Record<GroupKey, number>;

export const plural = (n: number, one: string, many: string): string =>
  `${n} ${n > 1 ? many : one}`;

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

/** The ride picker's three groups: today and upcoming (ascending), past (descending), undated. */
export function splitPickerEvents(
  events: CalendarEvent[],
  todayIso: string
): { upcomingEvents: CalendarEvent[]; pastEvents: CalendarEvent[]; otherEvents: CalendarEvent[] } {
  const upcoming: CalendarEvent[] = [];
  const past: CalendarEvent[] = [];
  const others: CalendarEvent[] = [];

  events.forEach((evt) => {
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
}

const emptyTally = (): GroupTally => ({ A: 0, B: 0, BC: 0, C: 0, VTT: 0, Gravel: 0 });

/** The canonical group key of a resolved code, or null when it is unset or not a club group. */
export function groupKeyOf(
  resolved: string,
  groupBucket: (code: string) => string
): GroupKey | null {
  const bucket = resolved ? groupBucket(resolved) : '';
  return (GROUP_KEYS as readonly string[]).includes(bucket) ? (bucket as GroupKey) : null;
}

/**
 * Group counts: riders ticked per group (header strip), every roster rider per group
 * (filter chips, plus those without a group). Aliases land in their canonical bucket.
 */
export function tallyGroups(
  members: Member[],
  resolvedGroupByMemberId: Map<string, string>,
  presentMemberIds: Set<string>,
  groupBucket: (code: string) => string
): { present: GroupTally; total: GroupTally & { unassigned: number } } {
  const present = emptyTally();
  const total = { ...emptyTally(), unassigned: 0 };
  members.forEach((m) => {
    const key = groupKeyOf(resolvedGroupByMemberId.get(m.id) || '', groupBucket);
    if (key) total[key]++;
    else total.unassigned++;
    if (key && presentMemberIds.has(m.id)) present[key]++;
  });
  return { present, total };
}

/** The roster rows shown for a search and the two filter rows (combined with AND). */
export function filterRoster(
  members: Member[],
  opts: {
    searchQuery: string;
    status: StatusFilter;
    group: GroupFilter;
    presentMemberIds: Set<string>;
    respondentIds: { has: (id: string) => boolean };
    resolvedGroupByMemberId: Map<string, string>;
    groupBucket: (code: string) => string;
  }
): Member[] {
  const normalizedQuery = normalizeMemberLookupName(opts.searchQuery);
  const rawQuery = opts.searchQuery.toLowerCase().trim();

  return members.filter((member) => {
    const isPresent = opts.presentMemberIds.has(member.id);

    // Search match (accent-insensitive on name, substring on phone)
    if (rawQuery) {
      const matchesName = normalizeMemberLookupName(member.name).includes(normalizedQuery);
      const matchesPhone = member.phone?.toLowerCase().includes(rawQuery);
      if (!matchesName && !matchesPhone) return false;
    }

    if (opts.group !== 'all') {
      const resolved = opts.resolvedGroupByMemberId.get(member.id) || '';
      if (opts.group === 'unassigned') {
        if (resolved) return false;
      } else if (!resolved || opts.groupBucket(resolved) !== opts.group) {
        return false;
      }
    }

    if (opts.status === 'present') return isPresent;
    if (opts.status === 'absent') return !isPresent;
    if (opts.status === 'poll') return opts.respondentIds.has(member.id);
    return true;
  });
}

/** Riders checked in against riders expected at the start of one group, or of the whole ride. */
export interface DepartureCount {
  present: number;
  /** Poll respondents and riders already ticked (a rider who came without answering counts too). */
  expected: number;
}

/**
 * The departure count of the ride: riders ticked against riders expected. Expected riders are
 * the weekend poll's respondents plus anyone ticked without answering. Without poll answers the
 * page knows no expected number: `null`, and the sheet shows the plain count.
 */
export function departureProgress(
  presentIds: ReadonlySet<string>,
  respondentIds: { has: (id: string) => boolean; size: number; keys: () => Iterable<string> }
): DepartureCount | null {
  if (respondentIds.size === 0) return null;
  const expected = new Set<string>([...respondentIds.keys(), ...presentIds]);
  return { present: presentIds.size, expected: expected.size };
}

/**
 * Departure count per club group, in the club's group order, for the groups that expect
 * someone. A rider counts in the group the sheet resolved for them.
 */
export function groupDepartures(
  members: Member[],
  opts: {
    presentIds: ReadonlySet<string>;
    respondentIds: { has: (id: string) => boolean };
    resolvedGroupByMemberId: Map<string, string>;
    groupBucket: (code: string) => string;
  }
): Array<DepartureCount & { group: GroupKey }> {
  const counts = new Map<GroupKey, DepartureCount>();
  for (const m of members) {
    const present = opts.presentIds.has(m.id);
    if (!present && !opts.respondentIds.has(m.id)) continue;
    const key = groupKeyOf(opts.resolvedGroupByMemberId.get(m.id) || '', opts.groupBucket);
    if (!key) continue;
    const c = counts.get(key) ?? { present: 0, expected: 0 };
    c.expected++;
    if (present) c.present++;
    counts.set(key, c);
  }
  return GROUP_KEYS.filter((g) => counts.has(g)).map((g) => ({
    group: g,
    ...(counts.get(g) as DepartureCount),
  }));
}
