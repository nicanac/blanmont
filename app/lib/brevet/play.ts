import { currentAction, perform, shownPart, wait } from './dom';
import type { Step, StepContext } from './steps';

export interface Cursor {
  x: number;
  y: number;
  press: boolean;
}

/**
 * Does a step in the page, one gesture at a time, until it is done or stopped. `speed` 1 can be followed with the
 * eyes, 0 is for the tests.
 */
export async function playStep<W>(
  step: Pick<Step<W>, 'actions'>,
  {
    context,
    over,
    speed,
    onCursor,
    onLost,
  }: { context: () => StepContext<W>; over: () => boolean; speed: number; onCursor: (cursor: Cursor) => void; onLost: () => void }
): Promise<void> {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const until = async (test: () => boolean, ms: number): Promise<void> => {
    for (let left = ms; left > 0 && !over() && !test(); left -= 60) await wait(60);
  };
  let idle = 0;
  for (let gestures = 0; gestures < 60 && !over(); gestures += 1) {
    const next = currentAction(step.actions, context());
    if (!next) {
      await wait(200);
      idle += 1;
      if (idle === 9 || idle === 24) onLost();
      if (idle > 45) return;
      continue;
    }
    idle = 0;
    const seen = shownPart(next.el);
    if (seen) {
      seen.scrollIntoView({ block: 'center', behavior: calm || speed < 1 ? 'instant' : 'smooth' });
      await wait(420 * speed);
      const box = seen.getBoundingClientRect();
      const at = { x: box.left + Math.min(box.width / 2, 120), y: box.top + box.height / 2 };
      onCursor({ ...at, press: false });
      await wait((calm ? 200 : 620) * speed);
      if (over()) return;
      onCursor({ ...at, press: true });
      await wait(130 * speed);
      onCursor({ ...at, press: false });
    }
    if (over()) return;
    await perform(next, context(), speed);
    const { action, el, opens } = next;
    if (opens) await until(() => currentAction(step.actions, context())?.el !== el, 900);
    else if (action.do === 'click') {
      await until(() => (action.until ? action.until(context()) : !el.isConnected), action.until ? 2500 : 900);
    }
    await wait(140 + 260 * speed);
  }
}
