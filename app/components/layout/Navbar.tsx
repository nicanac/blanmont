'use client';

import { TRIAL_RIDES_WORD_CAPITAL } from '@/app/constants/trial-rides';
import { Fragment, useEffect, useRef, type RefObject } from 'react';
import { usePathname } from 'next/navigation';
import {
  Disclosure,
  DisclosureButton,
  DisclosurePanel,
  Popover,
  PopoverButton,
  PopoverPanel,
  Transition,
  PopoverBackdrop,
} from '@headlessui/react';
import {
  UserIcon,
  ArrowRightOnRectangleIcon,
  Bars3Icon,
  XMarkIcon,
  PlusCircleIcon,
  ChevronDownIcon,
  ArrowRightIcon,
  UserPlusIcon,
  ChatBubbleBottomCenterTextIcon,
} from '@heroicons/react/24/outline';
import {
  type NavItem,
  CLUB_PATHS,
  buildOutingsNavigation,
  buildClubDiscover,
  buildClubMenu,
  clubLife,
  communityNavigation,
  userNavigation,
} from './navigation';
import Link from 'next/link';
import Image from 'next/image';
import { useAuth } from '../../context/AuthContext';
import { useMyAdminAccess } from '../../admin/components/useMyAdminAccess';
import { useGroupLabels } from '../../context/GroupLabelsContext';
import { groupSummaryText } from '../../lib/groupSummary';
import { cn } from '../../utils/cn';
import { isFeedbackReviewer } from '../../lib/feedback/access';
import ThemeToggle from './ThemeToggle';
import { Wordmark } from '../brand/Wordmark';
import HeaderCart from '../shop/HeaderCart';
import InstallAppButton from '../pwa/InstallAppButton';
import CustomizeDashboardLink from '../app-dashboard/CustomizeDashboardLink';
import { useIsStandalone } from '@/app/hooks/useIsStandalone';
import { useUnreadMessages } from '@/app/hooks/useUnreadMessages';
import { canOptimizeImage } from '@/app/lib/image-optimizable';

function isCurrentPath(pathname: string | null, href: string): boolean {
  return pathname === href || (href !== '/' && Boolean(pathname?.startsWith(`${href}/`)));
}

const navLinkBase =
  'relative inline-flex h-full min-h-[44px] shrink-0 whitespace-nowrap items-center gap-1.5 font-narrow text-[0.8125rem] font-semibold uppercase tracking-[0.07em] transition-colors duration-150 after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:origin-left after:bg-brand after:transition-transform after:duration-200 after:ease-(--ease-plot)';

function LiveDot(): React.ReactElement {
  return (
    <span className="relative flex size-2" aria-hidden="true">
      <span className="absolute inline-flex size-full animate-ping rounded-full bg-vert-vif opacity-60" />
      <span className="relative inline-flex size-2 rounded-full bg-vert-vif" />
    </span>
  );
}

/** Unread count after a menu entry; the number is read as « 3 non lus ». */
function CountBadge({ count }: { count?: number }): React.ReactElement | null {
  if (!count) return null;
  return (
    <span className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-full bg-brand px-1.5 py-px text-legend font-bold tabular-nums text-white">
      {count > 99 ? '99+' : count}
      <span className="sr-only"> non lu{count > 1 ? 's' : ''}</span>
    </span>
  );
}

function MenuItem({
  item,
  current,
  onDarkIcon = false,
}: {
  item: NavItem;
  current: boolean;
  onDarkIcon?: boolean;
}) {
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
function ClubMenuLink({ item, current }: { item: NavItem; current: boolean }): React.ReactElement {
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
function CloseOnOutsidePress({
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

export default function Navbar(): React.ReactElement {
  const clubMenuRef = useRef<HTMLDivElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const isApp = useIsStandalone();
  const { user, logout, isAuthenticated, isAdmin } = useAuth();
  const unreadMessages = useUnreadMessages(isAuthenticated);
  const accountNavigation: NavItem[] = userNavigation.map((item) =>
    item.href === '/messages' ? { ...item, badge: unreadMessages } : item
  );
  // Officers get the Admin entry once their role opens a back-office section (same rule as proxy.ts).
  const access = useMyAdminAccess(isAdmin ? null : user?.id);
  const { settings: groupSettings } = useGroupLabels();
  const groupNames = groupSummaryText(groupSettings);
  const outingsNavigation = buildOutingsNavigation(groupNames);
  const clubDiscover = buildClubDiscover(groupNames);
  const clubMenu = buildClubMenu(groupNames);
  const primaryNavigation = [...outingsNavigation, ...communityNavigation];

  const isClubActive = CLUB_PATHS.some(
    (path) => pathname === path || pathname?.startsWith(`${path}/`)
  );

  const adminNavigation: NavItem[] =
    isAdmin || (access?.sections.length ?? 0) > 0
    ? [
        {
          name: 'Admin',
          description: 'Administration du site',
          href: '/admin',
          icon: PlusCircleIcon,
        },
      ]
    : [];

  // Club officers (not only admins) triage user feedback.
  const feedbackNavigation: NavItem[] = isFeedbackReviewer(user)
    ? [
        {
          name: 'Retours',
          description: 'Retours des utilisateurs',
          href: '/retours',
          icon: ChatBubbleBottomCenterTextIcon,
        },
      ]
    : [];

  if (pathname?.startsWith('/admin')) {
    return <></>;
  }

  return (
    <>
      <a
        href="#contenu"
        className="sr-only z-[60] rounded-sm bg-ink px-4 py-2 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-3"
      >
        Aller au contenu
      </a>
      <Popover
        as="nav"
        aria-label="Navigation principale"
        className="sticky top-0 z-50 w-full border-b border-line bg-paper transition-colors duration-200 [view-transition-name:site-header] dark:border-night-line dark:bg-night"
      >
        {({ open }) => (
          <>
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="flex h-16 items-center justify-between gap-2">
                <div className="flex h-full min-w-0 items-center lg:min-w-auto">
                  {/* Inside the installed app the mark leads to « Mon tableau », the app's home (docs/pwa.md). */}
                  <Wordmark className="min-w-0 whitespace-nowrap lg:shrink-0" href={isApp ? '/mon-tableau' : '/'} />

                  <div
                    className="mx-3 hidden h-6 w-px self-center bg-line lg:block xl:mx-6 dark:bg-night-line"
                    aria-hidden="true"
                  />

                  <div className="hidden h-full items-center lg:flex lg:gap-3 xl:gap-6">
                    {/* Below xl the panel centres on the whole bar (the sticky nav is its containing block) so its
                        three columns fit a 1024px screen; from xl it centres on the « Le Club » button. */}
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
                                {/* Three balanced columns (2 · 3 · 2) split by hairlines, as on a map legend. Each column is a
                                    subgrid of the panel's 4 rows (title + at most 3 entries, see navigation.test.ts), so the
                                    n-th entry of every column starts on the same line whatever the description lengths. */}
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

                    {primaryNavigation.map((item) => {
                      const current = isCurrentPath(pathname, item.href);
                      return (
                        <Link
                          key={item.name}
                          href={item.href}
                          aria-current={current ? 'page' : undefined}
                          className={cn(
                            navLinkBase,
                            current
                              ? 'text-ink after:scale-x-100 dark:text-snow'
                              : 'text-ink-2 after:scale-x-0 hover:text-ink hover:after:scale-x-100 dark:text-snow-2 dark:hover:text-snow'
                          )}
                        >
                          <span>{item.name}</span>
                          {item.isLive && <LiveDot />}
                        </Link>
                      );
                    })}
                  </div>
                </div>

                <div className="hidden items-center gap-3 lg:flex xl:gap-4">
                  {/* « Installer l'app »: first in the group so it grows leftwards and moves nothing. Only from
                      1440px: below, the desktop bar has no room for a sixth control (it overflowed at 1180–1365px);
                      the footer link still offers it there. */}
                  <InstallAppButton variant="nav" className="hidden min-[90rem]:inline-flex" />
                  <HeaderCart />
                  <CustomizeDashboardLink isAuthenticated={isAuthenticated} />
                  <ThemeToggle variant="icon" />
                  <div className="h-5 w-px bg-line dark:bg-night-line" aria-hidden="true" />

                  {isAuthenticated ? (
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
                            <span className="select-none font-narrow text-[0.8125rem] font-semibold uppercase tracking-[0.07em]">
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
                                    <p className="text-xs text-ink-3 dark:text-snow-3">
                                      Connecté en tant que
                                    </p>
                                    <p className="truncate text-sm font-bold text-ink dark:text-snow">
                                      {user?.name}
                                    </p>
                                  </div>
                                  {[...accountNavigation, ...feedbackNavigation, ...adminNavigation].map((item) => (
                                    <MenuItem
                                      key={item.name}
                                      item={item}
                                      current={pathname === item.href}
                                    />
                                  ))}
                                  <button
                                    type="button"
                                    onClick={() => logout()}
                                    className="group flex min-h-[44px] w-full items-start gap-3 rounded-md border border-transparent p-2.5 text-left transition-colors hover:border-line hover:bg-paper dark:hover:border-night-line dark:hover:bg-night-3"
                                  >
                                    <span className="flex size-9 shrink-0 items-center justify-center rounded-sm border border-brand/60 text-brand dark:text-brand-soft">
                                      <ArrowRightOnRectangleIcon
                                        className="size-4"
                                        aria-hidden="true"
                                      />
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
                  ) : (
                    <div className="flex shrink-0 items-center gap-2.5 xl:gap-3">
                      <Link
                        href="/login"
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
                  )}
                </div>

                <div className="-mr-2 flex shrink-0 items-center gap-1 lg:hidden">
                  <InstallAppButton variant="nav" />
                  <HeaderCart />
                  <CustomizeDashboardLink isAuthenticated={isAuthenticated} />
                  <ThemeToggle variant="icon" />
                  <PopoverButton className="relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-ink transition-colors hover:bg-paper-2 focus:outline-none focus-visible:outline-2 dark:text-snow dark:hover:bg-night-3">
                    <span className="sr-only">
                      {open ? 'Fermer le menu principal' : 'Ouvrir le menu principal'}
                      {!open && unreadMessages > 0 && ` (${unreadMessages} message${unreadMessages > 1 ? 's' : ''} non lu${unreadMessages > 1 ? 's' : ''})`}
                    </span>
                    {open ? (
                      <XMarkIcon className="size-6" aria-hidden="true" />
                    ) : (
                      <Bars3Icon className="size-6" aria-hidden="true" />
                    )}
                    {!open && unreadMessages > 0 && (
                      <span
                        className="absolute right-2 top-2 size-2.5 rounded-full bg-brand ring-2 ring-paper dark:ring-night"
                        aria-hidden="true"
                      />
                    )}
                  </PopoverButton>
                </div>
              </div>
            </div>

            {/* Scroll position printed as the sheet's scale strip */}
            <div
              className="pointer-events-none absolute inset-x-0 -bottom-px h-[3px]"
              aria-hidden="true"
            >
              <div className="scale-strip absolute inset-0 opacity-[0.12] [--seg:24px] dark:opacity-[0.18]" />
              <div className="scroll-scale absolute inset-0 bg-brand" />
            </div>

            <Transition
              as={Fragment}
              enter="duration-200 ease-out"
              enterFrom="opacity-0"
              enterTo="opacity-100"
              leave="duration-150 ease-in"
              leaveFrom="opacity-100"
              leaveTo="opacity-0"
            >
              <PopoverBackdrop className="fixed inset-0 top-16 z-40 bg-ink/40 lg:hidden" />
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
              <PopoverPanel className="absolute inset-x-0 top-16 z-50 max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-b border-ink/80 bg-paper shadow-2xl lg:hidden dark:border-night-line-strong dark:bg-night">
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
                            {[...clubDiscover, ...clubLife].map((item) => {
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
                            <p className="text-xs text-ink-3 dark:text-snow-3">
                              Connecté en tant que
                            </p>
                            <p className="truncate text-sm font-bold text-ink dark:text-snow">
                              {user?.name}
                            </p>
                          </div>
                        </div>
                        <div className="divide-y divide-line dark:divide-night-line">
                          {[...accountNavigation, ...feedbackNavigation, ...adminNavigation].map((item) => (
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
                            onClick={() => logout()}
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
                        href="/login"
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
        )}
      </Popover>
    </>
  );
}
