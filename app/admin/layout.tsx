'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeftIcon, AcademicCapIcon, ChevronDownIcon } from '@heroicons/react/24/outline';
import AdminGuard from './components/AdminGuard';
import AdminHelpModal from './components/AdminHelpModal';
import AdminTopbar from './components/AdminTopbar';
import AdminCommandPalette from './components/AdminCommandPalette';
import { useMyAdminAccess } from './components/useMyAdminAccess';
import { useAuth } from '../context/AuthContext';
import { isNavItemActive, navigationGroups } from './components/admin-nav';
import { canOpenAdminPath, type MyAdminAccess } from '@/app/constants/admin-sections';
import { cn } from '../utils/cn';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  useSidebar,
} from '@/app/components/ui/Sidebar';

const COLLAPSED_KEY = 'cc_admin_sidebar_collapsed';

/** Scrolls a nav container so the active entry is in view (centred when it was out of sight). */
function revealActiveEntry(container: HTMLElement | null): void {
  const active = container?.querySelector<HTMLElement>('[aria-current="page"]');
  if (!container || !active) return;
  const box = container.getBoundingClientRect();
  const item = active.getBoundingClientRect();
  if (item.top >= box.top && item.bottom <= box.bottom) return;
  container.scrollTop += item.top - box.top - (box.height - item.height) / 2;
}

interface AdminLayoutProps {
  children: React.ReactNode;
}

export default function AdminLayout({ children }: AdminLayoutProps): React.ReactElement {
  const { user } = useAuth();
  const access = useMyAdminAccess(user?.id);
  // Collapsed to icons by default; a stored « false » means the user pinned it open.
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        if (localStorage.getItem(COLLAPSED_KEY) === 'false') setOpen(true);
      } catch {
        // localStorage may be disabled
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const handleOpenChange = useCallback((next: boolean): void => {
    setOpen(next);
    try {
      localStorage.setItem(COLLAPSED_KEY, String(!next));
    } catch {
      // ignore
    }
  }, []);

  return (
    <AdminGuard access={access}>
      <SidebarProvider
        open={open}
        onOpenChange={handleOpenChange}
        className="bg-paper text-ink transition-colors duration-200 dark:bg-night dark:text-snow"
      >
        <AdminShell access={access}>{children}</AdminShell>
      </SidebarProvider>
    </AdminGuard>
  );
}

function AdminShell({
  access,
  children,
}: {
  access: MyAdminAccess | null;
  children: React.ReactNode;
}): React.ReactElement {
  const pathname = usePathname();
  const { open, openMobile, setOpenMobile, isMobile, toggleSidebar } = useSidebar();
  const [helpOpen, setHelpOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);
  // True while the nav has entries below the fold: a cue says so.
  const [moreBelow, setMoreBelow] = useState(false);

  const updateScrollCue = useCallback((): void => {
    const nav = navRef.current;
    setMoreBelow(!!nav && nav.scrollTop + nav.clientHeight < nav.scrollHeight - 4);
  }, []);

  // Cmd/Ctrl + K opens the search (Cmd/Ctrl + B is handled by the sidebar provider).
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Keep the active entry visible when the page, the sidebar width or the phone sheet changes.
  useEffect(() => {
    revealActiveEntry(navRef.current);
    updateScrollCue();
  }, [pathname, open, openMobile, access, updateScrollCue]);

  useEffect(() => {
    window.addEventListener('resize', updateScrollCue);
    return () => window.removeEventListener('resize', updateScrollCue);
  }, [updateScrollCue]);

  const closeMobile = (): void => {
    if (isMobile) setOpenMobile(false);
  };

  // Only what the user may open (cosmetic: proxy.ts guards every path).
  const visibleGroups = navigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => access && canOpenAdminPath(access, item.href)),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <>
      <Sidebar
        mobileTitle="Navigation de l’administration"
        // « Voir en tant que… »: the simulation strip is fixed at the bottom, the rail stops above it.
        className="[body:has(#ccb-view-as)_&]:bottom-16 [body:has(#ccb-view-as)_&]:h-auto md:[body:has(#ccb-view-as)_&]:bottom-14"
      >
        <SidebarHeader className="h-16 justify-center border-b border-line dark:border-night-line">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                tooltip="Tableau de bord"
                render={<Link href="/admin" onClick={closeMobile} />}
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-brand text-xs font-extrabold text-white">
                  CC
                </span>
                <span className="grid min-w-0 leading-tight">
                  <span className="truncate font-wide text-sm font-extrabold tracking-tight text-ink dark:text-white">
                    Blan<span className="text-brand">mont</span>
                  </span>
                  <span className="truncate text-xs font-bold tracking-widest text-ink-3 dark:text-snow-3">
                    Administration
                  </span>
                </span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <div className="relative flex min-h-0 flex-1 flex-col">
          <SidebarContent
            ref={navRef}
            onScroll={updateScrollCue}
            aria-label="Sections de l’administration"
            role="navigation"
          >
            {visibleGroups.map((group) => (
              <SidebarGroup key={group.title}>
                <SidebarGroupLabel>{group.title}</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {group.items.map((item) => {
                      const active = isNavItemActive(item, pathname);
                      const Icon = item.icon;
                      return (
                        <SidebarMenuItem key={item.href}>
                          <SidebarMenuButton
                            isActive={active}
                            tooltip={item.name}
                            tooltipBadge={item.badge}
                            aria-current={active ? 'page' : undefined}
                            render={<Link href={item.href} onClick={closeMobile} />}
                          >
                            <Icon aria-hidden="true" />
                            <span className="min-w-0 flex-1 truncate">{item.name}</span>
                            {item.badge && (
                              <span
                                className={cn(
                                  'rounded-xs px-1.5 py-0.5 text-xs font-bold tracking-wider uppercase',
                                  active
                                    ? 'bg-brand text-white'
                                    : 'bg-paper-2 text-ink-3 dark:bg-night-2'
                                )}
                              >
                                {item.badge}
                              </span>
                            )}
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      );
                    })}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            ))}
          </SidebarContent>
          {/* Cue: more entries below the fold (hairline + chevron, solid ground). */}
          {moreBelow && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center border-t border-line bg-paper py-0.5 text-ink-3 dark:border-night-line dark:bg-night dark:text-snow-3"
            >
              <ChevronDownIcon className="h-4 w-4" />
            </div>
          )}
        </div>

        <SidebarFooter className="border-t border-line dark:border-night-line">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                tooltip="Guide & Raccourcis"
                onClick={() => {
                  closeMobile();
                  setHelpOpen(true);
                }}
              >
                <AcademicCapIcon className="text-brand" aria-hidden="true" />
                <span>Guide &amp; Raccourcis</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton tooltip="Retour au site public" render={<Link href="/" />}>
                <ArrowLeftIcon aria-hidden="true" />
                <span>Retour au site public</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      {/* Content Area */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <AdminTopbar
          isSidebarCollapsed={!open}
          onToggleSidebar={toggleSidebar}
          onOpenMobileSidebar={() => setOpenMobile(true)}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onOpenHelpModal={() => setHelpOpen(true)}
          access={access}
        />

        {/* Main workspace */}
        <div className="w-full flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">{children}</div>
      </div>

      {/* Command Palette Modal (Ctrl+K / Cmd+K) */}
      <AdminCommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        access={access}
      />

      {/* Global Admin Help & Shortcuts Modal */}
      <AdminHelpModal
        isOpen={helpOpen}
        onClose={() => setHelpOpen(false)}
        onResetOnboarding={() => window.dispatchEvent(new CustomEvent('cc_admin_reset_onboarding'))}
      />
    </>
  );
}
