'use client';

import { usePathname } from 'next/navigation';
import { Popover, PopoverButton } from '@headlessui/react';
import {
  Bars3Icon,
  ChatBubbleBottomCenterTextIcon,
  PlusCircleIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import Link from 'next/link';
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
import DesktopClubMenu from './navbar/DesktopClubMenu';
import DesktopAccountMenu from './navbar/DesktopAccountMenu';
import HeaderSignIn from './navbar/HeaderSignIn';
import MobileNavDrawer from './navbar/MobileNavDrawer';
import { isPracticePath } from '@/app/lib/brevet/paths';
import { isCurrentPath, LiveDot, navLinkBase } from './navbar/NavbarPrimitives';

/**
 * The header of every page but two: the back office has its own, and a practice page of « Le Brevet » draws
 * this one inside the practice, for the pretend member (docs/brevet.md). Decided first, so that
 * the real unread count and rights are not read for nothing.
 */
export default function Navbar(): React.ReactElement {
  const pathname = usePathname();
  if (pathname?.startsWith('/admin') || isPracticePath(pathname)) return <></>;
  return <SiteHeader pathname={pathname} />;
}

/** The header itself, for the member the auth context says. */
export function SiteHeader({ pathname }: { pathname: string | null }): React.ReactElement {
  const isApp = useIsStandalone();
  const { user, logout, isAuthenticated, isAdmin, isLoading } = useAuth();
  // Known visitor: never while the session is still being read, or a member would see « Se connecter » flash by.
  const isVisitor = !isLoading && !isAuthenticated;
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

  const accountMenuItems = [...accountNavigation, ...feedbackNavigation, ...adminNavigation];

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
                <div className="flex h-full min-w-0 items-center xl:min-w-auto">
                  {/* Inside the installed app the mark leads to « Mon tableau », the app's home (docs/pwa.md). */}
                  <Wordmark
                    className="min-w-0 whitespace-nowrap xl:shrink-0"
                    href={isApp ? '/mon-tableau' : '/'}
                  />

                  <div
                    className="mx-4 hidden h-6 w-px self-center bg-line xl:block dark:bg-night-line"
                    aria-hidden="true"
                  />

                  <div className="hidden h-full items-center gap-4 xl:flex">
                    <DesktopClubMenu
                      clubMenu={clubMenu}
                      isClubActive={isClubActive}
                      pathname={pathname}
                    />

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

                <div className="hidden items-center gap-3 xl:flex">
                  <InstallAppButton variant="nav" className="hidden min-[100rem]:inline-flex" />
                  <HeaderCart />
                  <CustomizeDashboardLink isAuthenticated={isAuthenticated} />
                  <ThemeToggle variant="icon" />
                  <div className="h-5 w-px bg-line dark:bg-night-line" aria-hidden="true" />
                  <DesktopAccountMenu
                    isAuthenticated={isAuthenticated}
                    user={user}
                    unreadMessages={unreadMessages}
                    menuItems={accountMenuItems}
                    pathname={pathname}
                    onLogout={() => logout()}
                  />
                </div>

                <div className="-mr-2 flex shrink-0 items-center gap-1 xl:hidden">
                  {/* A visitor's way in comes first: on a small phone the two others stay in the footer. */}
                  {isVisitor && <HeaderSignIn pathname={pathname} />}
                  <InstallAppButton variant="nav" className={isVisitor ? 'max-[23.74rem]:hidden' : undefined} />
                  <HeaderCart />
                  <CustomizeDashboardLink isAuthenticated={isAuthenticated} />
                  <ThemeToggle variant="icon" className={isVisitor ? 'max-[27.99rem]:hidden' : undefined} />
                  <PopoverButton className="relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-ink transition-colors hover:bg-paper-2 focus:outline-none focus-visible:outline-2 dark:text-snow dark:hover:bg-night-3">
                    <span className="sr-only">
                      {open ? 'Fermer le menu principal' : 'Ouvrir le menu principal'}
                      {!open &&
                        unreadMessages > 0 &&
                        ` (${unreadMessages} message${unreadMessages > 1 ? 's' : ''} non lu${unreadMessages > 1 ? 's' : ''})`}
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

            <MobileNavDrawer
              pathname={pathname}
              isAuthenticated={isAuthenticated}
              isClubActive={isClubActive}
              user={user}
              outingsNavigation={outingsNavigation}
              clubEntries={[...clubDiscover, ...clubLife]}
              communityNavigation={communityNavigation}
              accountMenuItems={accountMenuItems}
              onLogout={() => logout()}
            />
          </>
        )}
      </Popover>
    </>
  );
}
