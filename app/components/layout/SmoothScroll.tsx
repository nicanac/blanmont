'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import type Lenis from 'lenis';
import {
  focusAnchorTarget,
  inPageAnchorTarget,
  isPageScrollKey,
  isPageScrollLocked,
  isSmoothScrollRoute,
} from '../../lib/smooth-scroll';

/**
 * Smooth, inertial wheel scrolling (Lenis) on the public site.
 *
 * - Off on /admin and for `prefers-reduced-motion: reduce` (switched live if the setting changes).
 * - Touch keeps the native scroll (`syncTouch: false`); nested scrollers (drawers, lists) and
 *   `data-lenis-prevent` keep theirs; a page locked by a drawer or dialog is left alone.
 * - In-page links (`#contenu`, `#formulaire-essai`…) ease to their target under the navbar
 *   (Lenis reads `scroll-padding-top` and `scroll-margin-top`), update the URL, then hand focus
 *   to the target.
 * - Keyboard scrolling and the scrollbar stay native: a scroll key or a press on the scrollbar
 *   stops the easing tail first, so Lenis never pulls the page back mid-gesture.
 * - Lenis is loaded on demand, after hydration, so it never sits in a page's critical path.
 *
 * ScrollTrigger needs no wiring: Lenis moves the real window scroll, so its scroll events fire.
 */
export default function SmoothScroll(): null {
  const pathname = usePathname();
  const enabled = isSmoothScrollRoute(pathname);
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let cancelled = false;
    let scrollRequest = 0;

    const start = async (): Promise<void> => {
      if (lenisRef.current || reduce.matches) return;
      const { default: LenisClass } = await import('lenis');
      if (cancelled || lenisRef.current || reduce.matches) return;
      lenisRef.current = new LenisClass({
        autoRaf: true,
        lerp: 0.1,
        allowNestedScroll: true,
        // A link to another page drops the remaining inertia before the router scrolls.
        stopInertiaOnNavigate: true,
        prevent: () => isPageScrollLocked(),
      });
    };

    const stop = (): void => {
      lenisRef.current?.destroy();
      lenisRef.current = null;
    };

    const onMotionPreference = (): void => {
      if (reduce.matches) stop();
      else void start();
    };

    const onClick = (event: MouseEvent): void => {
      const lenis = lenisRef.current;
      if (!lenis) return;
      const anchor = (event.target as Element | null)?.closest?.('a[href]');
      if (!(anchor instanceof HTMLAnchorElement)) return;
      const target = inPageAnchorTarget(anchor, event);
      if (!target) return;

      event.preventDefault();
      if (window.location.hash !== anchor.hash) {
        window.history.pushState(window.history.state, '', anchor.hash);
      }
      // A newer click supersedes this one: only the last target gets focus.
      const request = ++scrollRequest;
      lenis.scrollTo(target, {
        onComplete: () => {
          if (request === scrollRequest) focusAnchorTarget(target);
        },
      });
    };

    const onKeyDown = (event: KeyboardEvent): void => {
      if (isPageScrollKey(event)) lenisRef.current?.reset();
    };

    // A press on the page scrollbar targets <html> itself.
    const onPointerDown = (event: PointerEvent): void => {
      if (event.target === document.documentElement) lenisRef.current?.reset();
    };

    void start();
    reduce.addEventListener('change', onMotionPreference);
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown);

    return () => {
      cancelled = true;
      reduce.removeEventListener('change', onMotionPreference);
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown);
      stop();
    };
  }, [enabled]);

  // Client-side navigation: stop any eased scroll still running so the router's own
  // scroll (top of the new page, or its #hash) is the one that sticks.
  useEffect(() => {
    lenisRef.current?.reset();
  }, [pathname]);

  return null;
}
