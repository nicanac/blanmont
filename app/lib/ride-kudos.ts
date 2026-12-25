/**
 * « Coureur du jour »: after a club ride, each member who rode it may name one other rider
 * of that ride, with a few reasons (good teammate, took the pulls, held the pace…) and a short
 * note. It rewards the riders who made the ride work for the others.
 *
 * Pure rules here; the Firebase node is `ride-kudos/<eventId>/<voterId>`
 * (app/lib/firebase/ride-kudos.ts, docs/database.md) and the reads that need the poll and the
 * check-in list are in app/lib/ride-kudos-loader.ts. The vote is open during the ride's review
 * window (app/lib/ride-review: from the day after the ride to its closing weekday).
 */
import { isRealPhotoUrl } from './avatar';
import type { PollPrefillRecord, PollRespondent } from './poll-attendance';

/** The reasons a member can tick, in display order. Ids are stored; labels are read. */
export const RIDE_KUDOS_REASONS = [
  { id: 'equipier', label: 'Super équipier' },
  { id: 'relais', label: 'A pris les relais' },
  { id: 'allure', label: 'A tenu l’allure' },
  { id: 'entraide', label: 'A aidé un coureur' },
  { id: 'securite', label: 'Veille à la sécurité' },
  { id: 'ambiance', label: 'Bonne humeur' },
] as const;

export type RideKudosReason = (typeof RIDE_KUDOS_REASONS)[number]['id'];

export const RIDE_KUDOS_REASON_IDS = RIDE_KUDOS_REASONS.map((r) => r.id) as [
  RideKudosReason,
  ...RideKudosReason[],
];

/** At most this many reasons per vote: a pick, not a checklist. */
export const RIDE_KUDOS_MAX_REASONS = 3;

/** Length cap of the optional note (a line, not a review). */
export const RIDE_KUDOS_NOTE_MAX = 140;

/** Notes shown under a rider of the day, newest first. */
export const RIDE_KUDOS_MAX_NOTES = 3;

const REASON_LABEL = new Map<string, string>(RIDE_KUDOS_REASONS.map((r) => [r.id, r.label]));

/** Label of a reason id ("Super équipier"); the id itself for an unknown one. */
export function rideKudosReasonLabel(id: string): string {
  return REASON_LABEL.get(id) ?? id;
}

/** Known reason ids, once each, in display order, capped at RIDE_KUDOS_MAX_REASONS. */
export function sanitizeKudosReasons(value: unknown): RideKudosReason[] {
  if (!Array.isArray(value)) return [];
  const picked = new Set(value.filter((v): v is string => typeof v === 'string'));
  return RIDE_KUDOS_REASON_IDS.filter((id) => picked.has(id)).slice(0, RIDE_KUDOS_MAX_REASONS);
}

/** One member's vote for a ride, stored at `ride-kudos/<eventId>/<voterId>`. */
export interface RideKudosVote {
  voterId: string;
  nomineeId: string;
  /** Name of the nominee when the vote was cast (the result shows it without a member read). */
  nomineeName: string;
  reasons: RideKudosReason[];
  /** Optional short note, at most RIDE_KUDOS_NOTE_MAX characters. */
  note?: string;
  createdAt: string;
  updatedAt?: string;
}

/** A rider of a ride, as the ballot lists them. */
export interface RideRider {
  memberId: string;
  name: string;
  /** Group code ('A', 'B', 'BC'…); '' when unknown. */
  group: string;
  /** The member's current photo (a real one only, isRealPhotoUrl); absent: initials. */
  photoUrl?: string;
}

/** What the member sees to vote: the other riders of the ride and their own vote, if any. */
export interface RideKudosBallot {
  /** The riders the member can name (themselves left out), by name. */
  riders: RideRider[];
  /** The member's current vote; changing it is allowed while the window is open. */
  mine: Pick<RideKudosVote, 'nomineeId' | 'reasons' | 'note'> | null;
}

/** One rider of the day (several on a tie). */
export interface RideKudosWinner {
  memberId: string;
  name: string;
  /** The member's current photo (a real one only); absent: the avatar shows the initials. */
  photoUrl?: string;
  votes: number;
  /** Reasons given for this rider, most given first. */
  reasons: { id: RideKudosReason; label: string; count: number }[];
  /** Their notes, newest first, without the voter's name (a vote is anonymous). */
  notes: string[];
}

/** The outcome of a ride's vote so far. */
export interface RideKudosResult {
  /** Members who voted. */
  voters: number;
  /** Most voted riders (one, or several on a tie). */
  winners: RideKudosWinner[];
}

/**
 * Riders of a ride, by the rule of memberRodeRide (app/lib/ride-review): the check-in list,
 * completed by the members who answered « présent » in the weekend poll until the captain ran
 * the poll pre-check (from then on, the check-in list is the final word). Sorted by name.
 */
export function rideRiders(
  attendance:
    | {
        members?: Record<string, { memberId?: string; name?: string; group?: string }>;
        pollPrefill?: PollPrefillRecord;
      }
    | null
    | undefined,
  respondents: readonly Pick<PollRespondent, 'memberId' | 'name' | 'group'>[] = []
): RideRider[] {
  const byId = new Map<string, RideRider>();
  for (const [key, m] of Object.entries(attendance?.members ?? {})) {
    const memberId = m?.memberId || key;
    if (!memberId) continue;
    byId.set(memberId, { memberId, name: m?.name || '', group: m?.group || '' });
  }
  if (!attendance?.pollPrefill) {
    for (const r of respondents) {
      if (!r?.memberId || byId.has(r.memberId)) continue;
      byId.set(r.memberId, { memberId: r.memberId, name: r.name || '', group: r.group ?? '' });
    }
  }
  return [...byId.values()]
    .filter((r) => r.name.trim())
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
}

/**
 * The member's ballot for a ride: null when they did not ride it or are the only rider
 * (nobody to name).
 */
export function rideKudosBallot(
  memberId: string,
  riders: readonly RideRider[],
  votes: readonly RideKudosVote[]
): RideKudosBallot | null {
  if (!memberId || !riders.some((r) => r.memberId === memberId)) return null;
  const others = riders.filter((r) => r.memberId !== memberId);
  if (others.length === 0) return null;
  const vote = votes.find((v) => v.voterId === memberId);
  const mine =
    vote && others.some((r) => r.memberId === vote.nomineeId)
      ? {
          nomineeId: vote.nomineeId,
          reasons: sanitizeKudosReasons(vote.reasons),
          ...(vote.note ? { note: vote.note } : {}),
        }
      : null;
  return { riders: others, mine };
}

/** Last write of a vote, for the newest-first order. */
const voteTime = (v: Pick<RideKudosVote, 'createdAt' | 'updatedAt'>): string =>
  v.updatedAt || v.createdAt || '';

/**
 * Count of the votes of a ride: the most voted rider(s), with the reasons and notes they got.
 * A vote for oneself or without a nominee is ignored. Null while nobody has voted.
 */
export function tallyRideKudos(votes: readonly RideKudosVote[]): RideKudosResult | null {
  const valid = votes.filter((v) => v?.voterId && v.nomineeId && v.nomineeId !== v.voterId);
  if (valid.length === 0) return null;

  const byNominee = new Map<string, RideKudosVote[]>();
  for (const v of valid) byNominee.set(v.nomineeId, [...(byNominee.get(v.nomineeId) ?? []), v]);
  const top = Math.max(...[...byNominee.values()].map((list) => list.length));

  const winners = [...byNominee.entries()]
    .filter(([, list]) => list.length === top)
    .map(([memberId, list]): RideKudosWinner => {
      const newest = [...list].sort((a, b) => voteTime(b).localeCompare(voteTime(a)));
      const counts = new Map<RideKudosReason, number>();
      for (const v of list) {
        for (const id of sanitizeKudosReasons(v.reasons)) counts.set(id, (counts.get(id) ?? 0) + 1);
      }
      return {
        memberId,
        name: newest.find((v) => v.nomineeName?.trim())?.nomineeName.trim() || 'Un coureur',
        votes: list.length,
        reasons: RIDE_KUDOS_REASON_IDS.filter((id) => counts.has(id))
          .map((id) => ({ id, label: rideKudosReasonLabel(id), count: counts.get(id) ?? 0 }))
          .sort((a, b) => b.count - a.count),
        notes: newest
          .map((v) => v.note?.trim() ?? '')
          .filter(Boolean)
          .slice(0, RIDE_KUDOS_MAX_NOTES),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));

  return { voters: valid.length, winners };
}

/**
 * The result with each winner's CURRENT photo (votes store the nominee's name only), from the
 * members or riders read alongside. Placeholders and the default avatar are left out, so the
 * avatar shows the initials; a winner not in the list keeps none.
 */
export function withWinnerPhotos(
  result: RideKudosResult | null,
  people: readonly { memberId?: string; id?: string; photoUrl?: string }[]
): RideKudosResult | null {
  if (!result) return null;
  const photoById = new Map<string, string>();
  for (const p of people) {
    const id = p.memberId || p.id;
    if (id && isRealPhotoUrl(p.photoUrl)) photoById.set(id, p.photoUrl.trim());
  }
  return {
    ...result,
    winners: result.winners.map((w) => {
      const photoUrl = photoById.get(w.memberId);
      return photoUrl ? { ...w, photoUrl } : w;
    }),
  };
}

/** "1 vote" / "3 votes". */
export function votesWord(n: number): string {
  return `${n} vote${n > 1 ? 's' : ''}`;
}

/** What a member sees of a ride's vote. */
export interface RideKudosView {
  /** True while the vote is open (the ride's review window). */
  open: boolean;
  /** The member's ballot: null when the vote is closed, they did not ride, or rode alone. */
  ballot: RideKudosBallot | null;
  /**
   * The count so far: shown once the member voted, when they cannot vote, or after the window.
   * Hidden before their own vote so the early leader does not steer it. Null without any vote.
   */
  result: RideKudosResult | null;
  /**
   * True when the member is one of the ride's riders (check-in list or poll, rideRiders). The
   * drawer tells a member who is not why there is no ballot, instead of showing nothing.
   */
  rider: boolean;
}

/** Builds a member's view of a ride's vote from its riders and votes (pure). */
export function rideKudosView(
  memberId: string,
  riders: readonly RideRider[],
  votes: readonly RideKudosVote[],
  open: boolean
): RideKudosView {
  const ballot = open ? rideKudosBallot(memberId, riders, votes) : null;
  const result = ballot && !ballot.mine ? null : withWinnerPhotos(tallyRideKudos(votes), riders);
  const rider = Boolean(memberId) && riders.some((r) => r.memberId === memberId);
  return { open, ballot, result, rider };
}
