'use client';

import { Fragment, useRef } from 'react';
import { Popover, PopoverButton, PopoverPanel, Transition } from '@headlessui/react';
import { ArrowRightIcon, ChevronDownIcon } from '@heroicons/react/24/outline';
import Link from 'next/link';
import Image from 'next/image';
import { TRIAL_RIDES_WORD_CAPITAL } from '@/app/constants/trial-rides';
import type { NavItem } from '../navigation';
import { cn } from '../../../utils/cn';
import { CloseOnOutsidePress, ClubMenuLink, navLinkBase } from './NavbarPrimitives';

export interface ClubMenuColumn {
  title: string;
  items: NavItem[];
}

export default function DesktopClubMenu({
  clubMenu,
  isClubActive,
  pathname,
}: {
  clubMenu: ClubMenuColumn[];
  isClubActive: boolean;
  pathname: string | null;
}): React.ReactElement {
  const clubMenuRef = useRef<HTMLDivElement>(null);

  return (
    <Popover ref={clubMenuRef} className="flex h-full items-center xl:relative">
      {({ open: clubOpen, close: closeClub }) => (
        <>
          <CloseOnOutsidePress rootRef={clubMenuRef} open={clubOpen} close={closeClub} />
          <PopoverButton
            className={cn(
              navLinkBase,
              'focus:outline-none focus-visible:outline-2',
              clubOpen || isClubActive
                ? 'text-ink after:scale-x-100 dark:text-snow'
                : 'text-ink-2 after:scale-x-0 hover:text-ink hover:after:scale-x-100 dark:text-snow-2 dark:hover:text-snow'
            )}
          >
            <span>Le Club</span>
            <ChevronDownIcon
              className={cn(
                'size-3.5 transition-transform duration-200',
                clubOpen && 'rotate-180 text-brand'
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
            <PopoverPanel className="absolute left-1/2 top-full z-50 mt-px w-[min(47rem,calc(100vw-2rem))] -translate-x-1/2">
              <div className="overflow-hidden border border-ink/80 bg-white shadow-xl dark:border-night-line-strong dark:bg-night-2">
                <div
                  className="scale-strip h-[3px] opacity-80 [--seg:18px] dark:opacity-40"
                  aria-hidden="true"
                />
                <div className="grid grid-cols-3 grid-rows-[auto_repeat(3,auto)] gap-y-0.5 divide-x divide-line px-2 py-3 dark:divide-night-line">
                  {clubMenu.map((column) => (
                    <div
                      key={column.title}
                      className="row-span-4 grid min-w-0 grid-rows-subgrid px-2"
                    >
                      <p className="px-3 pb-1.5 pt-1 font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
                        {column.title}
                      </p>
                      {column.items.map((item) => (
                        <ClubMenuLink
                          key={item.href}
                          item={item}
                          current={pathname === item.href}
                        />
                      ))}
                    </div>
                  ))}
                </div>

                {/* Recessed footer strip: the trial-rides offer, with the club peloton as thumbnail. */}
                <div className="flex items-center gap-4 border-t border-line bg-paper-2 py-3 pl-5 pr-3 dark:border-night-line dark:bg-night">
                  <Image
                    src="/images/home-hero.jpg"
                    alt=""
                    width={144}
                    height={96}
                    sizes="72px"
                    className="h-12 w-[4.5rem] shrink-0 rounded-sm object-cover outline outline-1 -outline-offset-1 outline-ink/10 dark:outline-white/10"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.8125rem] font-semibold text-ink dark:text-snow">
                      Nouveau cycliste ? {TRIAL_RIDES_WORD_CAPITAL} sorties d&apos;essai offertes
                    </p>
                    <p className="mt-0.5 text-xs leading-snug text-ink-3 dark:text-snow-3">
                      Venez rouler avec le peloton sans engagement avant d&apos;adhérer.
                    </p>
                  </div>
                  <PopoverButton
                    as={Link}
                    href="/rejoindre"
                    className="group inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-md px-3 font-narrow text-xs font-bold uppercase tracking-[0.07em] text-brand transition-colors duration-150 hover:bg-paper hover:text-brand-strong dark:text-brand-soft dark:hover:bg-night-3"
                  >
                    Rejoindre le club
                    <ArrowRightIcon
                      className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </PopoverButton>
                </div>
              </div>
            </PopoverPanel>
          </Transition>
        </>
      )}
    </Popover>
  );
}
