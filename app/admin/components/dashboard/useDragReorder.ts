'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';

/**
 * Pointer drag and drop for lists of ids split in zones (one zone = one list), by a dedicated
 * handle (modern-web-guidance « drag-and-drop »): the lifted item follows the pointer with a
 * `translate` and stays in its slot, a marker shows where it will land, and the move happens once,
 * on release. The destination comes from layout midpoints, never from `event.target`; the zone
 * under the pointer is found from the zones' rectangles. Escape cancels; the page scrolls when the
 * pointer nears the top or bottom edge. Keyboard users get visible move buttons (in the caller).
 *
 * DOM contract: each zone element gets `zoneRef(zone)` and `position: relative`; each item is a
 * direct child with `data-reorder-id={id}`.
 */

export interface DropTarget<Z extends string> {
  zone: Z;
  /** Index in the zone counted without the dragged item. */
  index: number;
}

export interface DropMarker<Z extends string> {
  zone: Z;
  /** Offset of the marker line from the zone's top edge, in px. */
  top: number;
}

export interface DragView<Z extends string> {
  id: string;
  dx: number;
  dy: number;
  marker: DropMarker<Z> | null;
}

interface DragSession<Z extends string> {
  id: string;
  fromZone: Z;
  fromIndex: number;
  pointerId: number;
  startX: number;
  startY: number;
  startScroll: number;
  lastX: number;
  lastY: number;
  target: DropTarget<Z> | null;
}

const EDGE = 72;
const MAX_SPEED = 18;

export function useDragReorder<Z extends string>({
  zones,
  onDrop,
  onCancel,
  allowZoneChange = true,
}: {
  zones: Record<Z, string[]>;
  onDrop: (id: string, target: DropTarget<Z>) => void;
  onCancel?: (id: string) => void;
  allowZoneChange?: boolean;
}): {
  view: DragView<Z> | null;
  zoneRef: (zone: Z) => (el: HTMLElement | null) => void;
  handleProps: (id: string, zone: Z) => {
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
    style: React.CSSProperties;
  };
} {
  const zoneEls = useRef(new Map<Z, HTMLElement>());
  const session = useRef<DragSession<Z> | null>(null);
  const frame = useRef(0);
  const [view, setView] = useState<DragView<Z> | null>(null);
  const latest = useRef({ zones, onDrop, onCancel, allowZoneChange });
  useEffect(() => {
    latest.current = { zones, onDrop, onCancel, allowZoneChange };
  });

  const zoneRefCache = useRef(new Map<Z, (el: HTMLElement | null) => void>());
  const zoneRef = useCallback((zone: Z) => {
    let ref = zoneRefCache.current.get(zone);
    if (!ref) {
      ref = (el: HTMLElement | null) => {
        if (el) zoneEls.current.set(zone, el);
        else zoneEls.current.delete(zone);
      };
      zoneRefCache.current.set(zone, ref);
    }
    return ref;
  }, []);

  /** The zone under (x, y), else the nearest one. */
  const zoneAt = useCallback((x: number, y: number, fallback: Z): Z => {
    if (!latest.current.allowZoneChange) return fallback;
    let best: { zone: Z; distance: number } | null = null;
    for (const [zone, el] of zoneEls.current) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
      const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
      const distance = Math.hypot(dx, dy);
      if (!best || distance < best.distance) best = { zone, distance };
    }
    return best?.zone ?? fallback;
  }, []);

  const compute = useCallback((): { target: DropTarget<Z> | null; marker: DropMarker<Z> | null } => {
    const s = session.current;
    if (!s) return { target: null, marker: null };
    const zone = zoneAt(s.lastX, s.lastY, s.fromZone);
    const el = zoneEls.current.get(zone);
    if (!el) return { target: null, marker: null };
    const zoneRect = el.getBoundingClientRect();
    const siblings = Array.from(el.querySelectorAll<HTMLElement>(':scope > [data-reorder-id]')).filter(
      (node) => node.dataset.reorderId !== s.id
    );
    const rects = siblings.map((node) => node.getBoundingClientRect());
    const y = Math.min(Math.max(s.lastY, zoneRect.top), zoneRect.bottom);
    let index = rects.findIndex((r) => r.top + r.height / 2 > y);
    if (index === -1) index = rects.length;

    // A drop in its own slot changes nothing: no marker.
    if (zone === s.fromZone && index === s.fromIndex) return { target: null, marker: null };

    let line: number;
    if (rects.length === 0) line = zoneRect.top + 4;
    else if (index === 0) line = rects[0].top - 6;
    else if (index === rects.length) line = rects[rects.length - 1].bottom + 6;
    else line = (rects[index - 1].bottom + rects[index].top) / 2;
    return { target: { zone, index }, marker: { zone, top: line - zoneRect.top } };
  }, [zoneAt]);

  const refresh = useCallback(() => {
    const s = session.current;
    if (!s) return;
    const { target, marker } = compute();
    s.target = target;
    setView({
      id: s.id,
      dx: s.lastX - s.startX,
      dy: s.lastY - s.startY + (window.scrollY - s.startScroll),
      marker,
    });
  }, [compute]);

  const end = useCallback(
    (commit: boolean) => {
      const s = session.current;
      if (!s) return;
      session.current = null;
      cancelAnimationFrame(frame.current);
      document.documentElement.style.removeProperty('cursor');
      document.documentElement.style.removeProperty('user-select');
      document.documentElement.style.removeProperty('-webkit-user-select');
      setView(null);
      if (commit && s.target) latest.current.onDrop(s.id, s.target);
      else if (!commit) latest.current.onCancel?.(s.id);
    },
    []
  );

  // Document-level listeners for the length of a drag (captured events still bubble there).
  const dragging = view !== null;
  useEffect(() => {
    if (!dragging) return undefined;
    const onMove = (event: PointerEvent): void => {
      const s = session.current;
      if (!s || event.pointerId !== s.pointerId) return;
      s.lastX = event.clientX;
      s.lastY = event.clientY;
      refresh();
    };
    const onUp = (event: PointerEvent): void => {
      if (session.current && event.pointerId === session.current.pointerId) end(true);
    };
    const onCancelPointer = (event: PointerEvent): void => {
      if (session.current && event.pointerId === session.current.pointerId) end(false);
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        end(false);
      }
    };
    // Scroll the page while the pointer sits near the top or bottom edge.
    let last = performance.now();
    const tick = (now: number): void => {
      const s = session.current;
      if (!s) return;
      const dt = Math.min(48, now - last) / 16;
      last = now;
      const fromTop = EDGE - s.lastY;
      const fromBottom = s.lastY - (window.innerHeight - EDGE);
      const push = fromTop > 0 ? -fromTop : fromBottom > 0 ? fromBottom : 0;
      if (push !== 0) {
        const speed = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, (push / EDGE) * MAX_SPEED));
        window.scrollBy(0, speed * dt);
        refresh();
      }
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onCancelPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame.current);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onCancelPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [dragging, refresh, end]);

  // A drag in progress when the component goes away leaves no cursor behind.
  useEffect(() => () => end(false), [end]);

  const handleProps = useCallback(
    (id: string, zone: Z) => ({
      onPointerDown: (event: React.PointerEvent<HTMLElement>): void => {
        if (event.button !== 0 || session.current) return;
        event.preventDefault();
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // jsdom and some engines refuse capture: the document listeners still follow the pointer.
        }
        session.current = {
          id,
          fromZone: zone,
          fromIndex: Math.max(0, (latest.current.zones[zone] ?? []).indexOf(id)),
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          startScroll: window.scrollY,
          lastX: event.clientX,
          lastY: event.clientY,
          target: null,
        };
        document.documentElement.style.cursor = 'grabbing';
        document.documentElement.style.userSelect = 'none';
        document.documentElement.style.setProperty('-webkit-user-select', 'none');
        setView({ id, dx: 0, dy: 0, marker: null });
      },
      style: { touchAction: 'none', cursor: 'grab', userSelect: 'none', WebkitUserSelect: 'none' } as React.CSSProperties,
    }),
    []
  );

  return { view, zoneRef, handleProps };
}
