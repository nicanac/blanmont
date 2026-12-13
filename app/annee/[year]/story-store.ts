/**
 * Where the reader is in the year-in-review story: the chapter on screen and how far it has
 * scrolled (0–1). A tiny external store, so the scroll listener can feed the 3D loop without
 * re-rendering React on every scroll event.
 */
export interface StoryPosition {
  step: number;
  t: number;
}

export interface StoryStore {
  get(): StoryPosition;
  set(next: StoryPosition): void;
  subscribe(listener: () => void): () => void;
}

export function createStoryStore(initial: StoryPosition = { step: 0, t: 0 }): StoryStore {
  let position = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => position,
    set(next) {
      if (next.step === position.step && Math.abs(next.t - position.t) < 1e-4) return;
      position = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
