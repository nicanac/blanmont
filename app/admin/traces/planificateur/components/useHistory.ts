import { useCallback, useState } from 'react';

const MAX_STEPS = 60;

/** One state of the value, and what led to it. */
export interface HistoryStep<T> {
  id: number;
  /** What the user did to get here, « Point 3 déplacé ». */
  label: string;
  /** When, in milliseconds. */
  at: number;
  value: T;
}

export interface History<T> {
  present: T;
  /** Every state still reachable, oldest first; those after `index` were undone. */
  steps: readonly HistoryStep<T>[];
  index: number;
  /** A step the user can come back from. It drops the undone ones. Returning the same value records nothing. */
  update: (label: string, next: (current: T) => T) => void;
  /** Changes the present without a step (a panel opened, not an edit). */
  amend: (next: (current: T) => T) => void;
  /** Another document: a step like the others, except over the untouched blank page, which it replaces. */
  load: (label: string, value: T) => void;
  /** Goes to any step, back or forward. */
  goTo: (index: number) => void;
}

interface State<T> {
  steps: HistoryStep<T>[];
  index: number;
}

/** One value with every state it went through: undo, redo, or straight to a step. */
export function useHistory<T>(initial: T, initialLabel: string): History<T> {
  const [{ steps, index }, setState] = useState<State<T>>(() => ({
    steps: [{ id: 0, label: initialLabel, at: Date.now(), value: initial }],
    index: 0,
  }));
  const update = useCallback(
    (label: string, next: (current: T) => T) =>
      setState((s) => {
        const present = s.steps[s.index];
        const value = next(present.value);
        if (value === present.value) return s;
        const kept = s.steps.slice(0, s.index + 1).slice(1 - MAX_STEPS);
        return { steps: [...kept, { id: present.id + 1, label, at: Date.now(), value }], index: kept.length };
      }),
    []
  );
  const amend = useCallback(
    (next: (current: T) => T) =>
      setState((s) => ({ ...s, steps: s.steps.map((step, i) => (i === s.index ? { ...step, value: next(step.value) } : step)) })),
    []
  );
  const load = useCallback(
    (label: string, value: T) => {
      setState((s) => (s.steps.length === 1 && s.steps[0].value === initial ? { steps: [{ id: 0, label, at: Date.now(), value }], index: 0 } : s));
      update(label, () => value);
    },
    [initial, update]
  );
  const goTo = useCallback((to: number) => setState((s) => (s.steps[to] && to !== s.index ? { ...s, index: to } : s)), []);
  return { present: steps[index].value, steps, index, update, amend, load, goTo };
}
