'use client';

import { useEffect, type RefObject } from 'react';
import { PopoverButton } from '@headlessui/react';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import Link from 'next/link';
import { type NavItem } from '../navigation';
import { cn } from '../../../utils/cn';

export function isCurrentPath(pathname: string | null, href: string): boolean {
  return pathname === href || (href !== '/' && Boolean(pathname?.startsWith(`${href}/`)));
}

export const navLinkBase =
  'relative inline-flex h-full min-h-[44px] shrink-0 whitespace-nowrap items-center gap-1.5 font-narrow text-[0.8125rem] font-semibold uppercase tracking-[0.07em] transition-colors duration-150 after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:origin-left after:bg-brand after:transition-transform after:duration-200 after:ease-(--ease-plot)';

export function LiveDot(): React.ReactElement {
  return (
    <span className="relative flex size-2" aria-hidden="true">
      <span className="absolute inline-flex size-full animate-ping rounded-full bg-vert-vif opacity-60" />
      <span className="relative inline-flex size-2 rounded-full bg-vert-vif" />
    </span>
  );
}

/** Unread count after a menu entry; the number is read as « 3 non lus ». */
export function CountBadge({ count }: { count?: number }): React.ReactElement | null {
  if (!count) return null;
  return (
    <span className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-full bg-brand px-1.5 py-px text-legend font-bold tabular-nums text-white">
      {count > 99 ? '99+' : count}
      <span className="sr-only"> non lu{count > 1 ? 's' : ''}</span>
    </span>
  );
}

export function MenuItem({
  item,
  current,
  onDarkIcon = false,
}: {
  item: NavItem;
  current: boolean;
  onDarkIcon?: boolean;
}): React.ReactElement {
  return (
    <PopoverButton
      as={Link}
      href={item.href}
      aria-current={current ? 'page' : undefined}
      className={cn(
        'group flex items-start gap-3 rounded-md border p-2.5 transition-colors duration-150',
        current
          ? 'border-line bg-paper dark:border-night-line dark:bg-night-3'
          : 'border-transparent hover:border-line hover:bg-paper dark:hover:border-night-line dark:hover:bg-night-3'
      )}
    >
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-sm border transition-colors duration-150',
          current
            ? 'border-brand bg-brand text-white'
            : cn(
                'border-ink/70 text-ink group-hover:border-brand group-hover:bg-brand group-hover:text-white dark:border-snow-3 dark:text-snow',
                onDarkIcon && 'bg-white dark:bg-night-2'
              )
        )}
      >
        <item.icon className="size-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span
          className={cn(
            'flex items-center justify-between gap-1 text-[0.8125rem] font-bold',
            current
              ? 'text-brand dark:text-brand-soft'
              : 'text-ink group-hover:text-brand dark:text-snow dark:group-hover:text-brand-soft'
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            {item.name}
            <CountBadge count={item.badge} />
          </span>
          <ArrowRightIcon className="size-3.5 shrink-0 -translate-x-1 opacity-0 transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100" />
        </span>
        <span className="mt-0.5 block text-xs leading-snug text-ink-3 dark:text-snow-3">
          {item.description}
        </span>
      </span>
    </PopoverButton>
  );
}

/** Entry of the desktop « Le Club » mega-menu: bare line icon, name and one-line description. */
export function ClubMenuLink({
  item,
  current,
}: {
  item: NavItem;
  current: boolean;
}): React.ReactElement {
  return (
    <PopoverButton
      as={Link}
      href={item.href}
      aria-current={current ? 'page' : undefined}
      className={cn(
        'group flex items-start gap-3 rounded-md px-3 py-2.5 transition-colors duration-150',
        current ? 'bg-paper-2 dark:bg-night-3' : 'hover:bg-paper-2 dark:hover:bg-night-3'
      )}
    >
      <item.icon
        className={cn(
          'mt-px size-4 shrink-0 transition-colors duration-150',
          current
            ? 'text-brand dark:text-brand-soft'
            : 'text-ink-2 group-hover:text-brand dark:text-snow-2 dark:group-hover:text-brand-soft'
        )}
        aria-hidden="true"
      />
      <span className="min-w-0 text-left">
        <span
          className={cn(
            'block text-[0.8125rem] font-semibold leading-tight',
            current ? 'text-brand dark:text-brand-soft' : 'text-ink dark:text-snow'
          )}
        >
          {item.name}
        </span>
        <span className="mt-1 block text-xs leading-snug text-ink-3 dark:text-snow-3">
          {item.description}
        </span>
      </span>
    </PopoverButton>
  );
}

/**
 * Closes a desktop dropdown on a pointer press anywhere outside it (#446). Both dropdowns are nested in
 * the navbar's own Popover, so Headless UI takes the <nav> as their main tree and treats every other
 * <body> child (the page's <main>, the footer…) as part of the popover: its outside-click never fires
 * there. The panels are not portalled, so « inside » is simply the dropdown's root element.
 */
export function CloseOnOutsidePress({
  rootRef,
  open,
  close,
}: {
  rootRef: RefObject<HTMLElement | null>;
  open: boolean;
  /** Headless UI's render-prop close: focuses the element passed, else the dropdown's button. */
  close: (focusTarget?: HTMLElement) => void;
}): null {
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent): void => {
      const root = rootRef.current;
      const target = event.target;
      if (!root || !(target instanceof Node) || root.contains(target)) return;
      // Hand focus to what was pressed, not back to the menu button.
      close(target instanceof HTMLElement ? target : undefined);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [open, close, rootRef]);
  return null;
}
