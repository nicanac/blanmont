'use client';

import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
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
 * The light follows on GSAP's ticker (quickTo), not on its own animation loop.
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
    const write = (): void => {
      root.style.setProperty('--develop-x', `${light.x.toFixed(1)}px`);
      root.style.setProperty('--develop-y', `${light.y.toFixed(1)}px`);
    };
    // The light trails the pointer a little, like a lamp in the hand; at once under reduced motion.
    type Follow = (value: number, start?: number) => void;
    const at =
      (axis: 'x' | 'y'): Follow =>
      (value) => {
        light[axis] = value;
        write();
      };
    const toX: Follow = reduce
      ? at('x')
      : gsap.quickTo(light, 'x', { duration: 0.5, ease: 'power3.out', onUpdate: write });
    const toY: Follow = reduce
      ? at('y')
      : gsap.quickTo(light, 'y', { duration: 0.5, ease: 'power3.out', onUpdate: write });

    const local = (event: PointerEvent): { x: number; y: number } => {
      const box = root.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top };
    };
    const onEnter = (event: PointerEvent): void => {
      if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
      // The light appears where the pointer comes in, it does not fly in from a corner.
      place();
      const { x, y } = local(event);
      toX(x, x);
      toY(y, y);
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
      toX(x);
      toY(y);
    };
    const onLeave = (): void => {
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
      gsap.killTweensOf(light);
    };
  }, []);

  return (
    <div ref={rootRef} className={cn('develop-root', className)}>
      {children}
    </div>
  );
}
