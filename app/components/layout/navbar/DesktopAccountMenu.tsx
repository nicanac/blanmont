'use client';

import { Fragment, useRef } from 'react';
import { Popover, PopoverButton, PopoverPanel, Transition } from '@headlessui/react';
import {
  ArrowRightOnRectangleIcon,
  ChevronDownIcon,
  UserIcon,
  UserPlusIcon,
} from '@heroicons/react/24/outline';
import Link from 'next/link';
import Image from 'next/image';
import type { NavItem } from '../navigation';
import { cn } from '../../../utils/cn';
import { loginUrlFrom } from '@/app/lib/auth/safe-redirect';
import { canOptimizeImage } from '@/app/lib/image-optimizable';
import { CloseOnOutsidePress, CountBadge, MenuItem } from './NavbarPrimitives';

interface DesktopAccountMenuProps {
  isAuthenticated: boolean;
  user: { name?: string; avatarUrl?: string } | null | undefined;
  unreadMessages: number;
  menuItems: NavItem[];
  pathname: string | null;
  onLogout: () => void;
}

export default function DesktopAccountMenu({
  isAuthenticated,
  user,
  unreadMessages,
  menuItems,
  pathname,
  onLogout,
}: DesktopAccountMenuProps): React.ReactElement {
  const accountMenuRef = useRef<HTMLDivElement>(null);

  if (!isAuthenticated) {
    return (
      <div className="flex shrink-0 items-center gap-2.5">
        <Link
          href={loginUrlFrom(pathname)}
          className="inline-flex min-h-[44px] shrink-0 whitespace-nowrap items-center px-2 font-narrow text-[0.8125rem] font-semibold uppercase tracking-[0.07em] text-ink-2 underline-offset-[0.35em] transition-colors hover:text-ink hover:underline dark:text-snow-2 dark:hover:text-snow"
        >
          Se connecter
        </Link>
        <Link
          href="/rejoindre"
          className="inline-flex min-h-[40px] shrink-0 whitespace-nowrap items-center gap-2 rounded-md bg-brand px-4 font-narrow text-[0.8125rem] font-bold uppercase tracking-[0.07em] text-white transition-colors hover:bg-brand-strong"
        >
          <UserPlusIcon className="size-4" aria-hidden="true" />
          <span>Rejoindre</span>
        </Link>
      </div>
    );
  }

  return (
    <Popover ref={accountMenuRef} className="relative">
      {({ open: userOpen, close: closeAccount }) => (
        <>
          <CloseOnOutsidePress rootRef={accountMenuRef} open={userOpen} close={closeAccount} />
          <PopoverButton className="group inline-flex min-h-[44px] items-center gap-2.5 rounded-md border border-line bg-white py-1 pl-1 pr-3 text-ink transition-colors hover:border-ink/40 focus:outline-none focus-visible:outline-2 dark:border-night-line dark:bg-night-2 dark:text-snow dark:hover:border-snow-3">
            <span className="sr-only">Ouvrir le menu utilisateur</span>
            {user?.avatarUrl ? (
              <Image
                className="size-8 rounded-sm object-cover"
                src={user.avatarUrl}
                alt={user.name || 'Avatar'}
                width={32}
                height={32}
                unoptimized={!canOptimizeImage(user.avatarUrl)}
              />
            ) : (
              <span className="flex size-8 items-center justify-center rounded-sm bg-paper-2 text-ink dark:bg-night-3 dark:text-snow">
                <UserIcon className="size-4" aria-hidden="true" />
              </span>
            )}
            <span className="select-none whitespace-nowrap font-narrow text-[0.8125rem] font-semibold uppercase tracking-[0.07em]">
              Mon compte
            </span>
            <CountBadge count={unreadMessages} />
            <ChevronDownIcon
              className={cn(
                'size-3.5 transition-transform duration-200',
                userOpen && 'rotate-180 text-brand'
              )}
              aria-hidden="true"
            />
          </PopoverButton>
          <Transition
            as={Fragment}
            enter="transition ease-out duration-200"
            enterFrom="opacity-0 -translate-y-1"
            enterTo="opacity-100 translate-y-0"
            leave="transition ease-in duration-150"
            leaveFrom="opacity-100 translate-y-0"
            leaveTo="opacity-0 -translate-y-1"
          >
            <PopoverPanel className="absolute right-0 z-10 mt-2 w-screen max-w-xs">
              <div className="overflow-hidden border border-ink/80 bg-white shadow-xl dark:border-night-line-strong dark:bg-night-2">
                <div
                  className="scale-strip h-[3px] opacity-80 [--seg:18px] dark:opacity-40"
                  aria-hidden="true"
                />
                <div className="grid gap-1 p-3">
                  <div className="mb-1 border-b border-line px-2.5 pb-3 pt-1 dark:border-night-line">
                    <p className="text-xs text-ink-3 dark:text-snow-3">Connecté en tant que</p>
                    <p className="truncate text-sm font-bold text-ink dark:text-snow">
                      {user?.name}
                    </p>
                  </div>
                  {menuItems.map((item) => (
                    <MenuItem key={item.name} item={item} current={pathname === item.href} />
                  ))}
                  <button
                    type="button"
                    onClick={onLogout}
                    className="group flex min-h-[44px] w-full items-start gap-3 rounded-md border border-transparent p-2.5 text-left transition-colors hover:border-line hover:bg-paper dark:hover:border-night-line dark:hover:bg-night-3"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-sm border border-brand/60 text-brand dark:text-brand-soft">
                      <ArrowRightOnRectangleIcon className="size-4" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-[0.8125rem] font-bold text-brand dark:text-brand-soft">
                        Se déconnecter
                      </span>
                      <span className="mt-0.5 block text-xs text-ink-3 dark:text-snow-3">
                        Fermer la session
                      </span>
                    </span>
                  </button>
                </div>
              </div>
            </PopoverPanel>
          </Transition>
        </>
      )}
    </Popover>
  );
}
