/** What the steps of « Le Brevet du comité » look at: the invented club, as its database holds it. Client-safe. */
import type { Tree } from '@/app/lib/practice-club/club';
import type { StepContext, Step, Mission, Question } from '@/app/lib/brevet/steps';
import type { Objective } from '@/app/lib/brevet/exam';
import type { CommitteeCard } from './catalogue';

export type Club = Tree;
export type C = StepContext<Club>;
export type ClubStep = Step<Club>;
export type ClubObjective = Objective<Club>;
export type ClubMission = Mission<Club> & CommitteeCard;
/** A lesson as it is written: its card is added by the index. */
export interface Lesson {
  start: string;
  intro: string;
  steps: ClubStep[];
  questions: Question[];
  keep: string[];
  stage?: (club: Club) => Club;
}

/** A line of the database, loosely typed: the steps only read a field or two. */
export type Row = Record<string, unknown> & { id: string };

const at = (club: Club, path: string): unknown =>
  path.split('/').reduce<unknown>((node, key) => (typeof node === 'object' && node !== null ? (node as Tree)[key] : undefined), club);

/** One value: `row(club, 'members/brevet-marc')`, `field(club, 'settings/payment/iban')`. */
export const field = (club: Club, path: string): unknown => at(club, path);
export const row = (club: Club, path: string): Row | undefined => at(club, path) as Row | undefined;
/** Every record of a node, with its key as id. */
export const rows = (club: Club, node: string): Row[] =>
  Object.entries((at(club, node) ?? {}) as Record<string, Row>).map(([id, value]) => ({ ...value, id }));

/** Records of `node` that were not there when the step started. */
export const added = (c: C, node: string): Row[] => {
  const known = new Set(rows(c.before, node).map((r) => r.id));
  return rows(c.world, node).filter((r) => !known.has(r.id));
};
/** Same since the start of the mission: for the exam, whose objectives have no order. */
export const addedSinceStart = (c: C, node: string): Row[] => {
  const known = new Set(rows(c.mission, node).map((r) => r.id));
  return rows(c.world, node).filter((r) => !known.has(r.id));
};
/** Did this value change since the step started? */
export const changed = (c: C, path: string): boolean => JSON.stringify(at(c.world, path)) !== JSON.stringify(at(c.before, path));
