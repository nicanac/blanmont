import type {
  CyclingGroupChoice,
  PollGroupVariant,
  PollResponse,
  PollSlot,
} from '@/app/types';
import { clockLabel, isSummerTime, weekendSchedule } from './weekendSchedule';

export interface PollSlotInfo {
  id: PollSlot;
  label: string;
  departure: string;
}

/** Every slot a response can carry, in display order (the summer defaults of the club). */
export const POLL_SLOTS: readonly PollSlotInfo[] = [
  { id: 'samedi-matin', label: 'Samedi matin', departure: 'Départ à 8h30' },
  { id: 'samedi-apres-midi', label: 'Samedi après-midi', departure: 'Départ à 13h00' },
  { id: 'dimanche-matin', label: 'Dimanche matin', departure: 'Départ à 9h00' },
];

/**
 * Slots the club actually rides on a weekend, from the seasonal schedule (weekendSchedule):
 * summer offers Saturday morning and afternoon, winter Saturday 13h00 only; Sunday 9h00 all year.
 * A slot outside the season stays listed while `counts` holds answers for it, so older
 * responses are never hidden. Departures use the house style ("Départ à 13h00").
 */
export function offeredPollSlots(
  saturdayIso: string,
  counts: Partial<Record<PollSlot, number>> = {}
): PollSlotInfo[] {
  const parsed = new Date(`${saturdayIso}T12:00:00Z`);
  const date = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const schedule = weekendSchedule(date);
  const summer = isSummerTime(date);
  const departure = (time: string): string => `Départ à ${clockLabel(time)}`;
  const times: Record<PollSlot, string> = {
    // Out of season the morning slot only survives for older answers: keep its own time.
    'samedi-matin': summer ? departure(schedule.saturday.value) : POLL_SLOTS[0].departure,
    'samedi-apres-midi': departure('13h00'),
    'dimanche-matin': departure(schedule.sunday.value),
  };
  return POLL_SLOTS.filter(
    (s) => s.id !== 'samedi-matin' || summer || (counts[s.id] ?? 0) > 0
  ).map((s) => ({ ...s, departure: times[s.id] }));
}

export const POLL_SLOT_IDS: readonly PollSlot[] = POLL_SLOTS.map((s) => s.id);

/** Group choices of the quick vote: GR2 (code B) comes with its objective of the day. */
export interface PollGroupOption {
  key: string;
  group: CyclingGroupChoice;
  variant?: PollGroupVariant;
  /** Speed and route; {GR1} is replaced by the admin name of group A. */
  detail: string;
  /** Key of the group whose route this one rides: its trace is the fallback when this group has none. */
  sameRouteAs?: string;
}

export const POLL_GROUP_OPTIONS: readonly PollGroupOption[] = [
  { key: 'A', group: 'Groupe A', detail: '> 30 km/h · parcours le plus long' },
  { key: 'B+', group: 'Groupe B', variant: 'plus', detail: '25–28 km/h · même parcours que {GR1}', sameRouteAs: 'A' },
  { key: 'B-', group: 'Groupe B', variant: 'moins', detail: '25–28 km/h · parcours plus court' },
  { key: 'BC', group: 'Groupe BC', detail: '24–27 km/h · route de liaison' },
  { key: 'C', group: 'Groupe C', detail: '< 25 km/h · route locale' },
  { key: 'VTT', group: 'Groupe VTT', detail: 'Sentiers & bois' },
  { key: 'Gravel', group: 'Groupe Gravel', detail: 'Chemins & routes' },
];

type SlotSource = Pick<PollResponse, 'slots' | 'dayChoice'>;

/**
 * Slots of a response. Responses saved before slots (2026-11) only carry dayChoice;
 * RTDB drops empty arrays, so a response with neither field is an absence.
 */
export function responseSlots(r: SlotSource): PollSlot[] {
  if (Array.isArray(r.slots)) return r.slots.filter((s) => POLL_SLOT_IDS.includes(s));
  switch (r.dayChoice) {
    case 'samedi':
      return ['samedi-matin'];
    case 'dimanche':
      return ['dimanche-matin'];
    case 'les-deux':
      return ['samedi-matin', 'dimanche-matin'];
    default:
      return [];
  }
}

export const isAbsent = (r: SlotSource): boolean => responseSlots(r).length === 0;
export const ridesSaturday = (r: SlotSource): boolean =>
  responseSlots(r).some((s) => s.startsWith('samedi'));
export const ridesSunday = (r: SlotSource): boolean => responseSlots(r).includes('dimanche-matin');

/** "Samedi matin + Dimanche matin", or "Absent". */
export function slotsLabel(slots: readonly PollSlot[]): string {
  if (slots.length === 0) return 'Absent';
  return POLL_SLOTS.filter((s) => slots.includes(s.id))
    .map((s) => s.label)
    .join(' + ');
}

/** Compact slot names for dense lists ("après-midi" → "pm"). */
const SLOT_SHORT_LABELS: Record<PollSlot, string> = {
  'samedi-matin': 'Sam. matin',
  'samedi-apres-midi': 'Sam. pm',
  'dimanche-matin': 'Dim. matin',
};

/** "Sam. matin + Dim. matin", or "Absent": the short twin of `slotsLabel`. */
export function slotsShortLabel(slots: readonly PollSlot[]): string {
  if (slots.length === 0) return 'Absent';
  return POLL_SLOTS.filter((s) => slots.includes(s.id))
    .map((s) => SLOT_SHORT_LABELS[s.id])
    .join(' + ');
}

export interface SlotTally {
  bySlot: Record<PollSlot, number>;
  saturday: number;
  sunday: number;
  both: number;
  absent: number;
  riders: number;
}

export function tallySlots(responses: readonly SlotSource[]): SlotTally {
  const tally: SlotTally = {
    bySlot: { 'samedi-matin': 0, 'samedi-apres-midi': 0, 'dimanche-matin': 0 },
    saturday: 0,
    sunday: 0,
    both: 0,
    absent: 0,
    riders: 0,
  };
  for (const r of responses) {
    const slots = responseSlots(r);
    if (slots.length === 0) {
      tally.absent += 1;
      continue;
    }
    tally.riders += 1;
    slots.forEach((s) => (tally.bySlot[s] += 1));
    const sat = ridesSaturday(r);
    const sun = ridesSunday(r);
    if (sat) tally.saturday += 1;
    if (sun) tally.sunday += 1;
    if (sat && sun) tally.both += 1;
  }
  return tally;
}

/** Option key of a response ("B+", "A"…), or null for no group / "Autre". */
export function responseGroupKey(r: Pick<PollResponse, 'groupChoice' | 'groupVariant'>): string | null {
  const option = POLL_GROUP_OPTIONS.find(
    (o) => o.group === r.groupChoice && (o.variant === undefined || o.variant === r.groupVariant)
  );
  // A GR2 answer saved before the split has no variant: no option is preselected.
  if (!option || (option.group === 'Groupe B' && !r.groupVariant)) return null;
  return option.key;
}

/** Display name of a response's group: "GR2+", "GR1", "Autre"… `name` maps a stored code. */
export function pollGroupName(
  r: Pick<PollResponse, 'groupChoice' | 'groupVariant'>,
  name: (code: string) => string
): string {
  if (!r.groupChoice) return '—';
  if (r.groupChoice === 'Autre') return 'Autre';
  const base = name(r.groupChoice);
  if (!r.groupVariant) return base;
  return `${base}${r.groupVariant === 'plus' ? '+' : '−'}`;
}

/** Bucket of the slot × group grid for a rider with no group (or "Autre"). */
export const NO_GROUP_KEY = 'none';

export interface SlotGroupTally {
  /** Group keys present among the riders, in first-seen order (`NO_GROUP_KEY` included when any). */
  groups: string[];
  /** Riders per group and slot: `cells[group][slot]`. */
  cells: Record<string, Record<PollSlot, number>>;
}

/**
 * Riders per slot and per group, for the poll's heat grid: a member riding two slots counts
 * in both, an absent member in none. `keyOf` buckets a response's group (the GroupLabels
 * `key`, so merged codes share a column); an empty key puts it under `NO_GROUP_KEY`.
 */
export function tallySlotsByGroup(
  responses: readonly (SlotSource & Pick<PollResponse, 'groupChoice'>)[],
  keyOf: (groupChoice: string) => string | null
): SlotGroupTally {
  const groups: string[] = [];
  const cells: Record<string, Record<PollSlot, number>> = {};
  for (const r of responses) {
    const slots = responseSlots(r);
    if (slots.length === 0) continue;
    const key = (r.groupChoice && r.groupChoice !== 'Autre' ? keyOf(r.groupChoice) : null) || NO_GROUP_KEY;
    if (!cells[key]) {
      groups.push(key);
      cells[key] = { 'samedi-matin': 0, 'samedi-apres-midi': 0, 'dimanche-matin': 0 };
    }
    slots.forEach((s) => (cells[key][s] += 1));
  }
  return { groups, cells };
}

/** Calendar day of a slot: the poll's Saturday, or the Sunday after it (YYYY-MM-DD). */
export function slotIsoDate(saturdayIso: string, slot: PollSlot): string {
  if (!slot.startsWith('dimanche')) return saturdayIso;
  const d = new Date(`${saturdayIso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return saturdayIso;
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
