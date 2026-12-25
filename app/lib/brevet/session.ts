/**
 * One practice kept for the time of a tab: the data, the step reached, what was shown. A reload or a phone that
 * went to sleep finds everything where it was; a practice begun another day starts again, its weekend has moved.
 */
import { findTarget } from './dom';
import type { Outgoing, Practice } from './practice';
import { STORAGE_PREFIX } from './paths';
import type { StepContext } from './steps';
import type { World } from './world';

export interface Saved {
  /** The data when the mission started. */
  mission: World;
  world: World;
  step: number;
  /** Steps for which the person asked to be shown. */
  shown: string[];
  started: boolean;
  /** Exam: objectives already reached. */
  reached: string[];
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

/** What had already happened when a step started. */
export interface StepStart {
  world: World;
  outgoing: number;
}
export const startOf = (practice: Practice): StepStart => ({ world: practice.world(), outgoing: practice.outgoing().length });

/** The names the club gives its groups, set by the administrators. */
export type GroupNames = Pick<StepContext, 'group' | 'choice'>;

export function contextOf(practice: Practice, mission: World, start: StepStart, names: GroupNames): StepContext {
  const url = new URL(practice.url(), window.location.origin);
  const context: StepContext = {
    world: practice.world(),
    mission,
    before: start.world,
    path: url.pathname,
    query: url.searchParams,
    left: practice.outgoing().slice(start.outgoing) as readonly Outgoing[],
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
