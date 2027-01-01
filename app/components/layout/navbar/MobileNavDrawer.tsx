'use client';

import { Fragment } from 'react';
import {
  Disclosure,
  DisclosureButton,
  DisclosurePanel,
  PopoverBackdrop,
  PopoverButton,
  PopoverPanel,
  Transition,
} from '@headlessui/react';
import {
  ArrowRightIcon,
  ArrowRightOnRectangleIcon,
  ChevronDownIcon,
  UserIcon,
} from '@heroicons/react/24/outline';
import Link from 'next/link';
import Image from 'next/image';
import { TRIAL_RIDES_WORD_CAPITAL } from '@/app/constants/trial-rides';
import type { NavItem } from '../navigation';
import { cn } from '../../../utils/cn';
import { canOptimizeImage } from '@/app/lib/image-optimizable';
import { loginUrlFrom } from '@/app/lib/auth/safe-redirect';
import { CountBadge, isCurrentPath, LiveDot } from './NavbarPrimitives';

interface MobileNavDrawerProps {
  pathname: string | null;
  isAuthenticated: boolean;
  isClubActive: boolean;
  user: { name?: string; avatarUrl?: string } | null | undefined;
  outingsNavigation: NavItem[];
  clubEntries: NavItem[];
  communityNavigation: NavItem[];
  accountMenuItems: NavItem[];
  onLogout: () => void;
}

export default function MobileNavDrawer({
  pathname,
  isAuthenticated,
  isClubActive,
  user,
  outingsNavigation,
  clubEntries,
  communityNavigation,
  accountMenuItems,
  onLogout,
}: MobileNavDrawerProps): React.ReactElement {
  return (
    <>
      <Transition
        as={Fragment}
        enter="duration-200 ease-out"
        enterFrom="opacity-0"
        enterTo="opacity-100"
        leave="duration-150 ease-in"
        leaveFrom="opacity-100"
        leaveTo="opacity-0"
      >
        <PopoverBackdrop className="fixed inset-0 top-16 z-40 bg-ink/40 xl:hidden" />
      </Transition>

      <Transition
        as={Fragment}
        enter="duration-200 ease-out"
        enterFrom="opacity-0 -translate-y-2"
        enterTo="opacity-100 translate-y-0"
        leave="duration-150 ease-in"
        leaveFrom="opacity-100 translate-y-0"
        leaveTo="opacity-0 -translate-y-2"
      >
        <PopoverPanel className="absolute inset-x-0 top-16 z-50 max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-b border-ink/80 bg-paper shadow-2xl xl:hidden dark:border-night-line-strong dark:bg-night">
          <div className="space-y-5 p-4 sm:p-5">
            <div>
              <p className="px-1 pb-2 font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
                Sorties &amp; activités
              </p>
              <div className="divide-y divide-line border-y border-line dark:divide-night-line dark:border-night-line">
                {outingsNavigation.map((item) => {
                  const current = isCurrentPath(pathname, item.href);
                  return (
                    <PopoverButton
                      key={item.name}
                      as={Link}
                      href={item.href}
                      aria-current={current ? 'page' : undefined}
                      className="flex min-h-[56px] items-center justify-between gap-3 px-1 py-2.5"
                    >
                      <span className="flex items-center gap-3">
                        <item.icon
                          className={cn(
                            'size-5 shrink-0',
                            current ? 'text-brand' : 'text-ink dark:text-snow'
                          )}
                        />
                        <span className="text-left">
                          <span
                            className={cn(
                              'block font-narrow text-sm font-bold uppercase tracking-[0.06em]',
                              current
                                ? 'text-brand dark:text-brand-soft'
                                : 'text-ink dark:text-snow'
                            )}
                          >
                            {item.name}
                          </span>
                          <span className="block text-xs text-ink-3 dark:text-snow-3">
                            {item.description}
                          </span>
                        </span>
                      </span>
                      {item.isLive ? (
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-vert/30 bg-vert-tint px-2 py-0.5 text-legend font-bold uppercase tracking-wider text-vert-strong dark:border-vert-vif/30 dark:bg-vert/15 dark:text-vert-vif">
                          <LiveDot />
                          Ouvert
                        </span>
                      ) : (
                        <ArrowRightIcon
                          className="size-4 shrink-0 text-ink-3"
                          aria-hidden="true"
                        />
                      )}
                    </PopoverButton>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="px-1 pb-2 font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
                Le club
              </p>

              {!isAuthenticated && (
                <PopoverButton
                  as={Link}
                  href="/rejoindre"
                  className="mb-3 flex min-h-[56px] w-full items-center justify-between gap-3 rounded-md bg-brand px-4 py-3 text-white"
                >
                  <span className="text-left">
                    <span className="block font-narrow text-sm font-bold uppercase tracking-[0.06em]">
                      Rejoindre le club
                    </span>
                    <span className="block text-xs text-white">
                      {TRIAL_RIDES_WORD_CAPITAL} sorties d&apos;essai offertes
                    </span>
                  </span>
                  <ArrowRightIcon className="size-4 shrink-0" aria-hidden="true" />
                </PopoverButton>
              )}

              <Disclosure as="div" defaultOpen={isClubActive}>
                {({ open: subOpen }) => (
                  <div className="border-y border-line dark:border-night-line">
                    <DisclosureButton className="flex min-h-[48px] w-full items-center justify-between px-1 font-narrow text-sm font-bold uppercase tracking-[0.06em] text-ink dark:text-snow">
                      <span>Présentation, sécurité &amp; vie du club</span>
                      <ChevronDownIcon
                        className={cn(
                          'size-4 transition-transform duration-200',
                          subOpen && 'rotate-180 text-brand'
                        )}
                      />
                    </DisclosureButton>
                    <DisclosurePanel className="divide-y divide-line pb-1 dark:divide-night-line">
                      {clubEntries.map((item) => {
                        const current = pathname === item.href;
                        return (
                          <PopoverButton
                            key={item.name}
                            as={Link}
                            href={item.href}
                            aria-current={current ? 'page' : undefined}
                            className="flex min-h-[48px] items-center gap-3 px-1 py-2"
                          >
                            <item.icon
                              className={cn(
                                'size-4 shrink-0',
                                current ? 'text-brand' : 'text-ink-2 dark:text-snow-2'
                              )}
                            />
                            <span
                              className={cn(
                                'text-sm font-semibold',
                                current
                                  ? 'text-brand dark:text-brand-soft'
                                  : 'text-ink dark:text-snow'
                              )}
                            >
                              {item.name}
                            </span>
                          </PopoverButton>
                        );
                      })}
                    </DisclosurePanel>
                  </div>
                )}
              </Disclosure>
            </div>

            <div>
              <p className="px-1 pb-2 font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
                Communauté
              </p>
              <div className="divide-y divide-line border-y border-line dark:divide-night-line dark:border-night-line">
                {communityNavigation.map((item) => {
                  const current = isCurrentPath(pathname, item.href);
                  return (
                    <PopoverButton
                      key={item.name}
                      as={Link}
                      href={item.href}
                      aria-current={current ? 'page' : undefined}
                      className="flex min-h-[48px] items-center justify-between gap-3 px-1 py-2"
                    >
                      <span className="flex items-center gap-3">
                        <item.icon
                          className={cn(
                            'size-5 shrink-0',
                            current ? 'text-brand' : 'text-ink dark:text-snow'
                          )}
                        />
                        <span
                          className={cn(
                            'font-narrow text-sm font-bold uppercase tracking-[0.06em]',
                            current
                              ? 'text-brand dark:text-brand-soft'
                              : 'text-ink dark:text-snow'
                          )}
                        >
                          {item.name}
                        </span>
                      </span>
                      <ArrowRightIcon
                        className="size-4 shrink-0 text-ink-3"
                        aria-hidden="true"
                      />
                    </PopoverButton>
                  );
                })}
              </div>
            </div>

            <div className="pt-1">
              {isAuthenticated ? (
                <div className="border border-line bg-white p-3 dark:border-night-line dark:bg-night-2">
                  <div className="flex items-center gap-3 border-b border-line pb-3 dark:border-night-line">
                    {user?.avatarUrl ? (
                      <Image
                        className="size-10 rounded-sm object-cover"
                        src={user.avatarUrl}
                        alt={user.name || 'Avatar'}
                        width={40}
                        height={40}
                        unoptimized={!canOptimizeImage(user.avatarUrl)}
                      />
                    ) : (
                      <span className="flex size-10 items-center justify-center rounded-sm bg-paper-2 dark:bg-night-3">
                        <UserIcon
                          className="size-5 text-ink dark:text-snow"
                          aria-hidden="true"
                        />
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs text-ink-3 dark:text-snow-3">Connecté en tant que</p>
                      <p className="truncate text-sm font-bold text-ink dark:text-snow">
                        {user?.name}
                      </p>
                    </div>
                  </div>
                  <div className="divide-y divide-line dark:divide-night-line">
                    {accountMenuItems.map((item) => (
                      <PopoverButton
                        key={item.name}
                        as={Link}
                        href={item.href}
                        className="flex min-h-[48px] items-center gap-3 px-1 py-2 text-sm font-semibold text-ink dark:text-snow"
                      >
                        <item.icon className="size-4 text-brand" aria-hidden="true" />
                        {item.name}
                        <CountBadge count={item.badge} />
                      </PopoverButton>
                    ))}
                    <button
                      type="button"
                      onClick={onLogout}
                      className="flex min-h-[48px] w-full items-center gap-3 px-1 py-2 text-left text-sm font-semibold text-brand dark:text-brand-soft"
                    >
                      <ArrowRightOnRectangleIcon className="size-4" aria-hidden="true" />
                      Se déconnecter
                    </button>
                  </div>
                </div>
              ) : (
                <PopoverButton
                  as={Link}
                  href={loginUrlFrom(pathname)}
                  className="flex min-h-[48px] w-full items-center justify-center rounded-md border border-ink font-narrow text-sm font-bold uppercase tracking-[0.07em] text-ink transition-colors hover:bg-ink hover:text-white dark:border-snow-2 dark:text-snow dark:hover:bg-snow dark:hover:text-night"
                >
                  Se connecter
                </PopoverButton>
              )}
            </div>
          </div>
        </PopoverPanel>
      </Transition>
    </>
  );
}
