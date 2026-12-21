'use client';

import React, { useEffect, useRef } from 'react';
import { cn } from '@/app/utils/cn';

interface DevelopSpotlightProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * One light over the whole directory: where the pointer passes, the portraits printed in one ink
 * develop back to colour, across plate borders, like a lamp moved over a contact sheet.
 *
 * Adapted from React Bits "Chroma Grid" (reactbits.dev, MIT + Commons Clause): the light position
 * is written once on this root (`--develop-x/y`), and every portrait frame (`[data-develop]`) knows
 * its own offset in the root (`--develop-ox/oy`), so a single radial mask runs through all of them.
 * The light follows via a damped animation frame loop (stopping once settled), with zero runtime dependency.
 *
 * Fine pointers only: on touch the portraits develop as they reach the middle of the screen (CSS),
 * and everything stays readable without this script (the ink copy is decoration over the photo).
 */
export default function DevelopSpotlight({ children, className }: DevelopSpotlightProps): React.ReactElement {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (
      !root ||
      typeof window.matchMedia !== 'function' ||
      typeof ResizeObserver === 'undefined' ||
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      return undefined;
    }

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /** Offset of each portrait frame inside the root, so the light lines up across all of them. */
    const place = (): void => {
      const box = root.getBoundingClientRect();
      root.querySelectorAll<HTMLElement>('[data-develop]').forEach((frame) => {
        const rect = frame.getBoundingClientRect();
        frame.style.setProperty('--develop-ox', `${(rect.left - box.left).toFixed(1)}px`);
        frame.style.setProperty('--develop-oy', `${(rect.top - box.top).toFixed(1)}px`);
      });
    };
    place();
    const resizeObserver = new ResizeObserver(place);
    resizeObserver.observe(root);

    const light = { x: -999, y: -999 };
    const target = { x: -999, y: -999 };
    let raf = 0;

    const write = (): void => {
      root.style.setProperty('--develop-x', `${light.x.toFixed(1)}px`);
      root.style.setProperty('--develop-y', `${light.y.toFixed(1)}px`);
    };

    const stop = (): void => {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };

    // Exponential damping toward pointer; stops scheduling frames once within 0.25 px.
    const tick = (): void => {
      raf = 0;
      const dx = target.x - light.x;
      const dy = target.y - light.y;
      if (Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25) {
        light.x = target.x;
        light.y = target.y;
        write();
        return;
      }
      light.x += dx * 0.18;
      light.y += dy * 0.18;
      write();
      raf = requestAnimationFrame(tick);
    };

    const moveTo = (x: number, y: number, immediate: boolean): void => {
      target.x = x;
      target.y = y;
      if (immediate || reduce) {
        stop();
        light.x = x;
        light.y = y;
        write();
      } else if (!raf) {
        raf = requestAnimationFrame(tick);
      }
    };

    const local = (event: PointerEvent): { x: number; y: number } => {
      const box = root.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top };
    };
    const onEnter = (event: PointerEvent): void => {
      if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
      // The light appears where the pointer comes in, it does not fly in from a corner.
      place();
      const { x, y } = local(event);
      moveTo(x, y, true);
      root.dataset.lit = '';
    };
    let placedAt = 0;
    const onMove = (event: PointerEvent): void => {
      if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
      // Plates still settling in (scroll reveals) move under the light: re-measure now and then.
      if (event.timeStamp - placedAt > 250) {
        placedAt = event.timeStamp;
        place();
      }
      const { x, y } = local(event);
      moveTo(x, y, false);
    };
    const onLeave = (): void => {
      stop();
      delete root.dataset.lit;
    };

    root.addEventListener('pointerenter', onEnter);
    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerleave', onLeave);
    return () => {
      root.removeEventListener('pointerenter', onEnter);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', onLeave);
      resizeObserver.disconnect();
      stop();
    };
  }, []);

  return (
    <div ref={rootRef} className={cn('develop-root', className)}>
      {children}
    </div>
  );
}
