'use client';

/**
 * Native same-document view transitions of the gallery (cover → album sheet, print → viewer,
 * plates reflowing under a new filter).
 */
import { flushSync } from 'react-dom';

type TransitionDocument = Document & {
  startViewTransition?: (update: () => void) => { finished: Promise<void> };
};

/** Whether the page may morph between states: the API exists and the reader has not asked for less motion. */
export function canMorph(): boolean {
  if (typeof document === 'undefined') return false;
  if (typeof (document as TransitionDocument).startViewTransition !== 'function') return false;
  return !(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
}

/**
 * Runs a React state change inside a same-document view transition (modern-web-guidance:
 * same-document-transitions). `from` carries `name` in the old state and `to()` (read once the
 * change is committed) in the new one. Names are only set for the length of the transition: a
 * named element is painted above the rest of the page while it runs, so a static name on a cover
 * would float over the viewer opened on top of it. Without the API, or with reduced motion, the
 * change just happens.
 */
export function morph(update: () => void, options: { name?: string; from?: Element | null; to?: () => Element | null } = {}): void {
  if (!canMorph()) {
    update();
    return;
  }
  const { name, from, to } = options;
  const fromEl = from instanceof HTMLElement ? from : null;
  let toEl: HTMLElement | null = null;
  if (name && fromEl) fromEl.style.viewTransitionName = name;
  const transition = (document as TransitionDocument).startViewTransition!(() => {
    if (fromEl) fromEl.style.viewTransitionName = '';
    flushSync(update);
    const target = to?.();
    if (name && target instanceof HTMLElement) {
      toEl = target;
      toEl.style.viewTransitionName = name;
    }
  });
  transition.finished
    .catch(() => undefined)
    .finally(() => {
      if (fromEl) fromEl.style.viewTransitionName = '';
      if (toEl) toEl.style.viewTransitionName = '';
    });
}
