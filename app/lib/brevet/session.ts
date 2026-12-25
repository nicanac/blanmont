/**
 * One practice kept for the time of a tab: the data, the step reached, what was shown. A reload or a phone that
 * went to sleep finds everything where it was; a practice begun another day starts again, its weekend has moved.
 */
import { findTarget } from './dom';
import type { Outgoing } from './practice';
import { STORAGE_PREFIX } from './paths';
import type { Scene, StepContext } from './steps';
import type { World } from './world';

export interface SavedRun<W> {
  /** The data when the mission started. */
  mission: W;
  step: number;
  /** Steps for which the person asked to be shown. */
  shown: string[];
  started: boolean;
  /** Exam: objectives already reached. */
  reached: string[];
}
/** A practice of the browser keeps its club with it. */
export interface Saved extends SavedRun<World> {
  world: World;
}

const keyOf = (id: string): string => `${STORAGE_PREFIX}session:${id}`;

export function loadSession(id: string, today: string): Saved | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(keyOf(id)) ?? 'null') as Saved | null;
    return saved?.world?.events && saved.mission?.today === today ? saved : null;
  } catch {
    return null;
  }
}
export function saveSession(id: string, saved: Saved): void {
  try {
    sessionStorage.setItem(keyOf(id), JSON.stringify(saved));
  } catch {
    // Full or refused: a reload then starts the mission again.
  }
}
export function forgetSession(id: string): void {
  try {
    sessionStorage.removeItem(keyOf(id));
  } catch {
    // Nothing to forget.
  }
}

/** What the coach needs from a practice: the browser's own (practice.ts) or the server's (app/lib/comite/practice.ts). */
export interface CoachedPractice<W> {
  /** Data now. */
  world: () => W;
  /** Address of the screen on show: `/calendrier?…`. */
  url: () => string;
  go: (href: string) => void;
  outgoing: () => readonly Outgoing[];
  subscribe: (listener: () => void) => () => void;
  /** What another person does in the club: the data change, and an open screen reads them again. */
  play: (scene: Scene<W>, step: string) => void;
}

/** What had already happened when a step started. */
export interface StepStart<W = World> {
  world: W;
  outgoing: number;
}
export const startOf = <W>(practice: CoachedPractice<W>): StepStart<W> => ({ world: practice.world(), outgoing: practice.outgoing().length });

/** The names the club gives its groups, set by the administrators. */
export type GroupNames = Pick<StepContext, 'group' | 'choice'>;

export function contextOf<W>(practice: CoachedPractice<W>, mission: W, start: StepStart<W>, names: GroupNames): StepContext<W> {
  const url = new URL(practice.url(), window.location.origin);
  const context: StepContext<W> = {
    world: practice.world(),
    mission,
    before: start.world,
    path: url.pathname,
    query: url.searchParams,
    left: practice.outgoing().slice(start.outgoing),
    sees: (target) => findTarget(target, context) !== null,
    ...names,
  };
  return context;
}

/** Test runs go faster: `brevet:speed` in the browser, 1 for people. */
export function speedOf(): number {
  try {
    const wanted = Number(localStorage.getItem(`${STORAGE_PREFIX}speed`) ?? 1);
    return Number.isFinite(wanted) ? wanted : 1;
  } catch {
    return 1;
  }
}
