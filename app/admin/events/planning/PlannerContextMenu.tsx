'use client';

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { flip, offset, shift, useFloating } from '@floating-ui/react-dom';
import { cn } from '@/app/utils/cn';

export interface PlannerMenuItem {
  id: string;
  label: string;
  /** Second line under the label: what the item will do here. */
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Keys printed at the right edge, « Ctrl C ». Hidden on touch screens. */
  shortcut?: string;
  disabled?: boolean;
  onSelect: () => void;
}

interface PlannerContextMenuProps {
  /** Name of the menu and its heading: the day it acts on. */
  title: string;
  /** Pointer position (viewport pixels): the menu opens at this corner. */
  x: number;
  y: number;
  items: ReadonlyArray<PlannerMenuItem>;
  /** Opened from the keyboard (Shift+F10, menu key): the first item is lit at once. */
  fromKeyboard: boolean;
  /** `restoreFocus`: put the focus back on the day the menu was opened on. */
  onClose: (restoreFocus: boolean) => void;
}

/**
 * The right-click menu of a planner day. A native-feeling menu with the two moves of React Bits'
 * Glide Select: the sheet pops out of the pointer's corner, and one highlight glides from row to
 * row instead of each row lighting up on its own. Positioned by Floating UI against the pointer
 * (flips and shifts at the screen edges), portaled to `document.body`.
 *
 * Keys: ↑ ↓ Home End move, Enter or Space pick, a letter jumps to the next item starting with it,
 * Esc or Tab close. A press outside, a scroll, a resize or leaving the window close it too.
 * Motion is opt-in (`select-panel` / `select-option` in globals.css; the glide uses `motion-safe`).
 */
export default function PlannerContextMenu({
  title,
  x,
  y,
  items,
  fromKeyboard,
  onClose,
}: PlannerContextMenuProps): React.ReactElement {
  const menuId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [active, setActive] = useState<number | null>(() =>
    fromKeyboard ? Math.max(0, items.findIndex((item) => !item.disabled)) : null,
  );

  const { refs, floatingStyles, placement } = useFloating({
    placement: 'bottom-start',
    strategy: 'fixed',
    // top/left instead of a transform: the panel animates its own transform.
    transform: false,
    middleware: [offset(2), flip({ padding: 8 }), shift({ padding: 8 })],
  });

  // A zero-size box at the pointer is the reference the menu is placed against.
  useLayoutEffect(() => {
    refs.setReference({
      getBoundingClientRect: () => ({ width: 0, height: 0, x, y, top: y, left: x, right: x, bottom: y }),
    });
  }, [refs, x, y]);

  const setPanel = useCallback(
    (node: HTMLDivElement | null): void => {
      panelRef.current = node;
      refs.setFloating(node);
    },
    [refs],
  );

  // The menu only exists after a click or a key, never in the server render: focus it as it opens.
  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
  }, []);

  // The glide: one highlight moved to the lit row. The first appearance jumps (no slide from nowhere).
  useLayoutEffect(() => {
    const pill = pillRef.current;
    if (!pill) return;
    const row = active === null ? null : rowRefs.current[active];
    if (!row) {
      pill.style.opacity = '0';
      delete pill.dataset.shown;
      return;
    }
    const first = pill.dataset.shown !== '1';
    if (first) pill.style.transition = 'none';
    pill.style.height = `${row.offsetHeight}px`;
    pill.style.transform = `translateY(${row.offsetTop}px)`;
    pill.style.opacity = '1';
    if (first) {
      void pill.offsetHeight; // commit the jump before the transitions come back
      pill.style.transition = '';
      pill.dataset.shown = '1';
    }
  }, [active]);

  // Dismissal: a press outside, a scroll, a resize, the window losing focus.
  useEffect(() => {
    const down = (event: PointerEvent): void => {
      if (!panelRef.current?.contains(event.target as Node)) onClose(false);
    };
    const context = (event: Event): void => {
      // A right click on the menu itself must not open the browser's menu.
      if (panelRef.current?.contains(event.target as Node)) event.preventDefault();
    };
    const away = (): void => onClose(false);
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('contextmenu', context, true);
    window.addEventListener('blur', away);
    window.addEventListener('resize', away);
    window.addEventListener('scroll', away, true);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('contextmenu', context, true);
      window.removeEventListener('blur', away);
      window.removeEventListener('resize', away);
      window.removeEventListener('scroll', away, true);
    };
  }, [onClose]);

  const step = (from: number | null, direction: 1 | -1): number | null => {
    const count = items.length;
    for (let i = 1; i <= count; i++) {
      const index = from === null ? (direction === 1 ? i - 1 : count - i) : (((from + direction * i) % count) + count) % count;
      if (!items[index].disabled) return index;
    }
    return from;
  };

  const pick = (index: number | null): void => {
    const item = index === null ? undefined : items[index];
    if (!item || item.disabled) return;
    onClose(true);
    item.onSelect();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        setActive((a) => step(a, 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        setActive((a) => step(a, -1));
        break;
      case 'Home':
        event.preventDefault();
        setActive(step(null, 1));
        break;
      case 'End':
        event.preventDefault();
        setActive(step(null, -1));
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        pick(active);
        break;
      case 'Escape':
      case 'Tab':
        event.preventDefault();
        event.stopPropagation();
        onClose(true);
        break;
      default:
        if (event.key.length === 1) {
          // Type-ahead: the next enabled item whose label starts with the letter.
          const letter = event.key.toLowerCase();
          const from = active ?? -1;
          for (let i = 1; i <= items.length; i++) {
            const index = (from + i + items.length) % items.length;
            if (!items[index].disabled && items[index].label.toLowerCase().startsWith(letter)) {
              setActive(index);
              break;
            }
          }
        }
    }
  };

  const side = placement.split('-')[0];
  const origin = `${side === 'top' ? 'bottom' : 'top'} ${placement.endsWith('end') ? 'right' : 'left'}`;
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);

  return createPortal(
    <div
      ref={setPanel}
      role="menu"
      id={menuId}
      tabIndex={-1}
      aria-label={title}
      aria-activedescendant={active === null ? undefined : `${menuId}-${active}`}
      data-side={side}
      onKeyDown={onKeyDown}
      style={{ ...floatingStyles, transformOrigin: origin }}
      className="select-panel z-50 w-72 max-w-[calc(100vw-1rem)] overflow-hidden rounded-md border border-line-strong bg-white text-ink shadow-lg outline-none dark:border-night-line-strong dark:bg-night-2 dark:text-snow"
    >
      <p
        aria-hidden="true"
        className="border-b border-line px-3 py-2 font-narrow text-legend font-bold uppercase tracking-[0.08em] text-ink-3 first-letter:uppercase dark:border-night-line dark:text-snow-3"
      >
        {title}
      </p>
      <div className="relative p-1">
        <span
          ref={pillRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-1 top-0 rounded-sm bg-paper-2 opacity-0 shadow-[inset_2px_0_0_var(--color-brand)] motion-safe:transition-[transform,height,opacity] motion-safe:duration-200 motion-safe:ease-(--ease-plot) dark:bg-night-3"
        />
        {items.map((item, index) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              ref={(node) => {
                rowRefs.current[index] = node;
              }}
              id={`${menuId}-${index}`}
              type="button"
              role="menuitem"
              tabIndex={-1}
              aria-disabled={item.disabled || undefined}
              style={{ '--i': Math.min(index, 8) } as React.CSSProperties}
              onPointerMove={(event) => {
                if (event.pointerType !== 'mouse' || item.disabled || active === index) return;
                setActive(index);
              }}
              onClick={() => pick(index)}
              className={cn(
                'select-option relative flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-1.5 text-left text-sm pointer-coarse:min-h-11',
                item.disabled && 'cursor-not-allowed opacity-45',
              )}
            >
              <Icon className="size-4 shrink-0 text-ink-2 dark:text-snow-2" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{item.label}</span>
                {item.hint ? (
                  <span className="block truncate text-xs text-ink-3 dark:text-snow-3">{item.hint}</span>
                ) : null}
              </span>
              {item.shortcut ? (
                <span
                  aria-hidden="true"
                  className="shrink-0 font-narrow text-xs font-bold uppercase tabular-nums tracking-wide text-ink-3 pointer-coarse:hidden dark:text-snow-3"
                >
                  {isMac ? item.shortcut.replace('Ctrl', '⌘') : item.shortcut}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>,
    document.body,
  );
}
