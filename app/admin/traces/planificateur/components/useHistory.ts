import { useCallback, useState } from 'react';

const MAX_STEPS = 60;

export interface History<T> {
  present: T;
  canUndo: boolean;
  /** A step the user can undo. Returning the same value records nothing. */
  update: (next: (current: T) => T) => void;
  /** Changes the present without a step (a name being typed). */
  amend: (next: (current: T) => T) => void;
  /** Starts again from `value`: nothing left to undo. */
  reset: (value: T) => void;
  undo: () => void;
}

/** One value with its undo stack. */
export function useHistory<T>(initial: T): History<T> {
  const [state, setState] = useState<{ present: T; past: T[] }>({ present: initial, past: [] });
  const update = useCallback(
    (next: (current: T) => T) =>
      setState((s) => {
        const present = next(s.present);
        return present === s.present ? s : { present, past: [...s.past.slice(1 - MAX_STEPS), s.present] };
      }),
    []
  );
  const amend = useCallback((next: (current: T) => T) => setState((s) => ({ ...s, present: next(s.present) })), []);
  const reset = useCallback((value: T) => setState({ present: value, past: [] }), []);
  const undo = useCallback(
    () => setState((s) => (s.past.length ? { present: s.past[s.past.length - 1], past: s.past.slice(0, -1) } : s)),
    []
  );
  return { present: state.present, canUndo: state.past.length > 0, update, amend, reset, undo };
}
