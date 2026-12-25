import type { Step, StepContext } from './steps';
import type { World } from './world';

/** One thing to reach on the last leg. The learner sees what, never how. */
export interface Objective<W = World> extends Step<W> {
  done: (c: StepContext<W>) => boolean;
  /** Mission to ride again when this one is missed. */
  review: string;
}

export const scoreOf = (reached: readonly string[], objectives: readonly Pick<Objective, 'id'>[]): number =>
  Math.round((objectives.filter((o) => reached.includes(o.id)).length / objectives.length) * 100);

/** Objectives needed for a score of `pass` %. */
export const neededOf = (total: number, pass: number): number => Math.ceil((total * pass) / 100);
