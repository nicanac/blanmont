/**
 * What a member did in « Le Brevet »: stamps, questions to review, exam. Kept in RTDB (`brevet/<memberId>`) with a
 * copy in the browser. Pure functions, client-safe (docs/brevet.md).
 */

/** 3: alone. 2: with a few demonstrations. 1: mostly shown. */
export type StampLevel = 1 | 2 | 3;

export interface Stamp {
  doneAt: string; // ISO
  level: StampLevel;
}

/** A question to review: right answers push it further away, a wrong one brings it back to the start. */
export interface ReviewCard {
  box: number;
  due: string; // YYYY-MM-DD
}

/** What a person did on one course. */
export interface CourseProgress {
  stamps: Record<string, Stamp>;
  cards: Record<string, ReviewCard>;
  exam?: { passedAt: string; score: number };
  /** The invitation was put away. */
  inviteHidden?: boolean;
}

/** The record of a member: their own course, and the one of the committee for an officer. */
export interface BrevetProgress extends CourseProgress {
  committee?: CourseProgress;
}

export type CourseId = 'members' | 'committee';

/** The part of a record that belongs to one course: the screens of a course never see the other one. */
export const courseOf = (progress: BrevetProgress, course: CourseId): CourseProgress =>
  course === 'members' ? progress : (progress.committee ?? EMPTY_PROGRESS);

export function withCourse(progress: BrevetProgress, course: CourseId, next: CourseProgress): BrevetProgress {
  if (course === 'committee') return { ...progress, committee: next };
  return { ...next, ...(progress.committee && { committee: progress.committee }) };
}

export const EMPTY_PROGRESS: BrevetProgress = { stamps: {}, cards: {} };

/** Missions of the course, for the screens that show a count without loading the lessons. */
export const MISSION_COUNT = 11;
/** Days before a question comes back, by box: spaced retrieval. */
export const REVIEW_DAYS = [1, 3, 7, 21, 60] as const;
/** Share of the objectives needed at the arrival, in %. */
export const EXAM_PASS = 80;

const DAY_MS = 86_400_000;
const addDays = (day: string, n: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

export function levelFor(steps: number, shown: number): StampLevel {
  if (shown === 0) return 3;
  return shown <= steps / 2 ? 2 : 1;
}

/** Riding a control again keeps the better level and the first date. */
export function withStamp(progress: CourseProgress, id: string, level: StampLevel, now: Date): CourseProgress {
  const before = progress.stamps[id];
  const stamp: Stamp = before
    ? { ...before, level: Math.max(before.level, level) as StampLevel }
    : { doneAt: now.toISOString(), level };
  return { ...progress, stamps: { ...progress.stamps, [id]: stamp } };
}

export function withAnswer(progress: CourseProgress, card: string, right: boolean, today: string): CourseProgress {
  const before = progress.cards[card];
  // Answered again on the same day: the box moves once.
  let box = 0;
  if (right && before) box = before.due <= today ? Math.min(before.box + 1, REVIEW_DAYS.length - 1) : before.box;
  const due = addDays(today, right ? REVIEW_DAYS[box] : 1);
  return { ...progress, cards: { ...progress.cards, [card]: { box, due } } };
}

export const dueCards = (progress: CourseProgress, today: string): string[] =>
  Object.entries(progress.cards)
    .filter(([, card]) => card.due <= today)
    .sort(([, a], [, b]) => a.due.localeCompare(b.due))
    .map(([id]) => id);

/** Day of the next question, or null when nothing is waiting. */
export const nextDue = (progress: CourseProgress): string | null =>
  Object.values(progress.cards).reduce<string | null>((min, c) => (min === null || c.due < min ? c.due : min), null);

export function withExam(progress: CourseProgress, score: number, now: Date): CourseProgress {
  if (score < EXAM_PASS || (progress.exam && progress.exam.score >= score)) return progress;
  return { ...progress, exam: { passedAt: progress.exam?.passedAt ?? now.toISOString(), score } };
}

/** Two copies of the same progress (another browser, another tab): nothing earned is lost. */
export function mergeProgress(stored: BrevetProgress, incoming: BrevetProgress): BrevetProgress {
  const stamps = { ...stored.stamps };
  for (const [id, stamp] of Object.entries(incoming.stamps)) {
    const known = stamps[id];
    stamps[id] = known
      ? {
          doneAt: known.doneAt < stamp.doneAt ? known.doneAt : stamp.doneAt,
          level: Math.max(known.level, stamp.level) as StampLevel,
        }
      : stamp;
  }
  // A card is the same question answered on two devices: the later review date is the newer answer.
  const cards = { ...stored.cards };
  for (const [id, card] of Object.entries(incoming.cards)) {
    if (!cards[id] || card.due >= cards[id].due) cards[id] = card;
  }
  const exams = [stored.exam, incoming.exam].filter((e) => e !== undefined);
  const exam =
    exams.length === 2
      ? {
          passedAt: exams[0].passedAt < exams[1].passedAt ? exams[0].passedAt : exams[1].passedAt,
          score: Math.max(exams[0].score, exams[1].score),
        }
      : exams[0];
  const committee = stored.committee && incoming.committee ? mergeProgress(stored.committee, incoming.committee) : (stored.committee ?? incoming.committee);
  return {
    stamps,
    cards,
    ...(exam && { exam }),
    ...((stored.inviteHidden || incoming.inviteHidden) && { inviteHidden: true }),
    ...(committee && { committee }),
  };
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const ID = /^[a-z0-9-]{1,60}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ENTRIES = 300;

const entriesOf = (value: unknown): [string, Record<string, unknown>][] =>
  isObject(value)
    ? (Object.entries(value).filter(([id, e]) => ID.test(id) && isObject(e)) as [string, Record<string, unknown>][]).slice(0, MAX_ENTRIES)
    : [];
const isIso = (v: unknown): v is string => typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v));

/** Reads a stored or received progress: anything unexpected is left out, never refused. */
export function parseProgress(value: unknown): BrevetProgress {
  const committee = isObject(value) ? parseCourse(value.committee) : EMPTY_PROGRESS;
  return { ...parseCourse(value), ...(!isEmptyProgress(committee) && { committee }) };
}

function parseCourse(value: unknown): CourseProgress {
  if (!isObject(value)) return { stamps: {}, cards: {} };
  const stamps = Object.fromEntries(
    entriesOf(value.stamps)
      .filter(([, s]) => isIso(s.doneAt) && [1, 2, 3].includes(s.level as number))
      .map(([id, s]) => [id, { doneAt: s.doneAt as string, level: s.level as StampLevel }])
  );
  const cards = Object.fromEntries(
    entriesOf(value.cards)
      .filter(
        ([, c]) =>
          Number.isInteger(c.box) &&
          (c.box as number) >= 0 &&
          (c.box as number) < REVIEW_DAYS.length &&
          typeof c.due === 'string' &&
          DAY.test(c.due)
      )
      .map(([id, c]) => [id, { box: c.box as number, due: c.due as string }])
  );
  const { exam } = value;
  const passed =
    isObject(exam) && isIso(exam.passedAt) && typeof exam.score === 'number' && exam.score >= EXAM_PASS && exam.score <= 100;
  return {
    stamps,
    cards,
    ...(passed && { exam: { passedAt: exam.passedAt as string, score: exam.score as number } }),
    ...(value.inviteHidden === true && { inviteHidden: true }),
  };
}

export const isEmptyProgress = (p: BrevetProgress): boolean =>
  Object.keys(p.stamps).length === 0 && Object.keys(p.cards).length === 0 && !p.exam && !p.inviteHidden && (!p.committee || isEmptyProgress(p.committee));
