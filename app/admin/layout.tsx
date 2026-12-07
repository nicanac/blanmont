'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowLeftIcon,
  XMarkIcon,
  AcademicCapIcon,
  ChevronDownIcon,
} from '@heroicons/react/24/outline';
import { cn } from '../utils/cn';
import AdminGuard from './components/AdminGuard';
import AdminHelpModal from './components/AdminHelpModal';
import AdminTopbar from './components/AdminTopbar';
import AdminCommandPalette from './components/AdminCommandPalette';
import { useMyAdminAccess } from './components/useMyAdminAccess';
import { useAuth } from '../context/AuthContext';
import { isNavItemActive, navigationGroups, type NavigationItem } from './components/admin-nav';
import { canOpenAdminPath } from '@/app/constants/admin-sections';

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
  const pathname = usePathname();
  const { user } = useAuth();
  const access = useMyAdminAccess(user?.id);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  // The rail is collapsed to icons by default; a stored « false » means the user pinned it open.
  const [isCollapsed, setIsCollapsed] = useState(true);
  // While the pointer or keyboard focus is on a collapsed rail it opens as an overlay (content does not shift).
  const [peek, setPeek] = useState(false);
  const collapsed = isCollapsed && !peek;
  const [helpOpen, setHelpOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const desktopNavRef = useRef<HTMLElement>(null);
  const drawerNavRef = useRef<HTMLDivElement>(null);
  // True while the desktop nav has entries below the fold: a cue says so.
  const [moreBelow, setMoreBelow] = useState(false);

  const updateScrollCue = useCallback((): void => {
    const nav = desktopNavRef.current;
    if (nav) setMoreBelow(nav.scrollTop + nav.clientHeight < nav.scrollHeight - 4);
  }, []);

  // Initialize collapse preference from localStorage safely
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const stored = localStorage.getItem('cc_admin_sidebar_collapsed');
        if (stored === 'false') {
          setIsCollapsed(false);
        }
      } catch {
        // localStorage may be disabled
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const toggleSidebarCollapse = useCallback((): void => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('cc_admin_sidebar_collapsed', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Keyboard shortcuts (Cmd/Ctrl + B for sidebar, Cmd/Ctrl + K for search)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'b') {
        e.preventDefault();
        toggleSidebarCollapse();
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleSidebarCollapse]);

  // Keep the active entry visible when the page, the sidebar width or the drawer changes.
  useEffect(() => {
    revealActiveEntry(desktopNavRef.current);
    revealActiveEntry(drawerNavRef.current);
    updateScrollCue();
  }, [pathname, isCollapsed, mobileSidebarOpen, access, updateScrollCue]);

  useEffect(() => {
    window.addEventListener('resize', updateScrollCue);
    return () => window.removeEventListener('resize', updateScrollCue);
  }, [updateScrollCue]);

  const closeMobileSidebar = useCallback(() => setMobileSidebarOpen(false), []);

  const [hoveredTooltip, setHoveredTooltip] = useState<{
    name: string;
    badge?: string;
    top: number;
  } | null>(null);

  const [prevTrackKey, setPrevTrackKey] = useState(`${isCollapsed}-${pathname}`);
  if (prevTrackKey !== `${isCollapsed}-${pathname}`) {
    setPrevTrackKey(`${isCollapsed}-${pathname}`);
    setHoveredTooltip(null);
    setPeek(false);
  }

  const handleResetOnboarding = (): void => {
    window.dispatchEvent(new CustomEvent('cc_admin_reset_onboarding'));
  };

  const isItemActive = useCallback((item: NavigationItem) => isNavItemActive(item, pathname), [pathname]);

  // Only what the user may open (cosmetic: proxy.ts guards every path).
  const visibleGroups = navigationGroups
    .map((group) => ({ ...group, items: group.items.filter((item) => access && canOpenAdminPath(access, item.href)) }))
    .filter((group) => group.items.length > 0);

  // Render navigation links list
  const renderNavItems = (isDrawer = false): React.ReactElement => (
    <div className="space-y-4 px-3 py-3">
      {visibleGroups.map((group) => (
        <div key={group.title}>
          {(!collapsed || isDrawer) && (
            <h3 className="px-3 text-xs font-bold uppercase tracking-[0.08em] text-ink-3 mb-1.5">
              {group.title}
            </h3>
          )}
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const active = isItemActive(item);
              const Icon = item.icon;

              return (
                <Link
                  key={item.name}
                  href={item.href}
                  onClick={isDrawer ? closeMobileSidebar : undefined}
                  onMouseEnter={(e) => {
                    if (collapsed && !isDrawer) {
                      const rect = e.currentTarget.getBoundingClientRect();
                      setHoveredTooltip({
                        name: item.name,
                        badge: item.badge,
                        top: rect.top + rect.height / 2,
                      });
                    }
                  }}
                  onMouseLeave={() => {
                    if (collapsed && !isDrawer) {
                      setHoveredTooltip(null);
                    }
                  }}
                  className={cn(
                    'group relative flex items-center rounded-md transition-all text-xs font-narrow font-semibold uppercase tracking-wider',
                    collapsed && !isDrawer
                      ? 'justify-center p-2.5'
                      : 'gap-3 px-3 py-2',
                    active
                      ? 'bg-paper-2 dark:bg-night-2 text-brand dark:text-brand-vif font-bold border border-line dark:border-night-line'
                      : 'text-ink-3 dark:text-snow-3 hover:bg-paper-2 dark:hover:bg-night-2 hover:text-ink dark:hover:text-white'
                  )}
                  aria-label={collapsed && !isDrawer ? item.name : undefined}
                  aria-current={active ? 'page' : undefined}
                >
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0 transition-colors',
                      active
                        ? 'text-brand dark:text-brand-vif'
                        : 'text-ink-3 group-hover:text-ink dark:group-hover:text-white'
                    )}
                  />

                  {(!collapsed || isDrawer) && (
                    <div className="flex flex-1 items-center justify-between min-w-0">
                      <span className="truncate">{item.name}</span>
                      {item.badge && (
                        <span
                          className={cn(
                            'ml-2 rounded-xs px-1.5 py-0.5 text-xs font-bold uppercase tracking-wider',
                            active
                              ? 'bg-brand text-white'
                              : 'bg-paper-2 dark:bg-night-2 text-ink-3'
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                    </div>
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <AdminGuard access={access}>
      <div className="min-h-screen bg-paper dark:bg-night text-ink dark:text-snow transition-colors duration-200">
        {/* Mobile slide-over drawer */}
        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-50 md:hidden">
            <div
              className="fixed inset-0 bg-black/60 transition-opacity"
              onClick={closeMobileSidebar}
              aria-hidden="true"
            />
            <aside className="fixed inset-y-0 left-0 z-50 w-72 [body:has(#ccb-view-as)_&]:bottom-16 bg-paper dark:bg-night border-r border-line dark:border-night-line flex flex-col shadow-[0_10px_25px_-5px_rgba(22,24,27,0.14)]">
              <div className="flex h-16 items-center justify-between px-5 border-b border-line dark:border-night-line">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 md:h-8 md:w-8 items-center justify-center rounded-md bg-brand text-white font-extrabold text-xs">
                    CC
                  </div>
                  <div>
                    <p className="text-sm font-wide font-extrabold uppercase tracking-tight text-ink dark:text-white">
                      Blan<span className="text-brand">mont</span>
                    </p>
                    <p className="text-xs font-narrow font-bold uppercase tracking-widest text-ink-3">
                      Administration
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeMobileSidebar}
                  aria-label="Fermer la navigation"
                  className="p-1.5 rounded-md text-ink-3 hover:text-ink dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <XMarkIcon className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <div ref={drawerNavRef} className="flex-1 overflow-y-auto">
                {renderNavItems(true)}
              </div>

              <div className="p-4 border-t border-line dark:border-night-line space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    closeMobileSidebar();
                    setHelpOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-semibold text-ink-3 dark:text-snow-3 hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <AcademicCapIcon className="h-4 w-4 text-brand" />
                  <span>Guide &amp; Raccourcis</span>
                </button>
                <Link
                  href="/"
                  className="flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-semibold text-ink-3 hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <ArrowLeftIcon className="h-3.5 w-3.5" />
                  <span>Retour au site public</span>
                </Link>
              </div>
            </aside>
          </div>
        )}

        {/* Desktop Sidebar (Collapsible: 256px wide or 72px collapsed) */}
        <aside
          onMouseEnter={() => setPeek(true)}
          // Also drop the hover tooltip: an item's own onMouseLeave is skipped once the rail has opened (peek), so it would reappear stale (#475).
          onMouseLeave={() => {
            setPeek(false);
            setHoveredTooltip(null);
          }}
          onFocusCapture={() => setPeek(true)}
          onBlurCapture={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setPeek(false);
              setHoveredTooltip(null);
            }
          }}
          className={cn(
            // « Voir en tant que… »: the simulation strip is fixed at the bottom, the rail stops above it.
            'hidden md:fixed md:inset-y-0 md:left-0 md:z-40 md:flex md:flex-col md:[body:has(#ccb-view-as)_&]:bottom-14 bg-paper dark:bg-night border-r border-line dark:border-night-line transition-[width] duration-200',
            collapsed ? 'md:w-[72px]' : 'md:w-64',
            isCollapsed && peek && 'shadow-[0_10px_25px_-5px_rgba(22,24,27,0.25)]'
          )}
        >
          {/* Brand Header */}
          <div
            className={cn(
              'flex h-16 items-center border-b border-line dark:border-night-line transition-all',
              collapsed ? 'justify-center px-2' : 'justify-between px-5'
            )}
          >
            <Link href="/admin" className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-brand">
                <span className="text-white font-extrabold text-xs">CC</span>
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <p className="text-sm font-wide font-extrabold uppercase tracking-tight text-ink dark:text-white truncate">
                    Blan<span className="text-brand">mont</span>
                  </p>
                  <p className="text-xs font-narrow font-bold uppercase tracking-widest text-ink-3 dark:text-snow-3">
                    Administration
                  </p>
                </div>
              )}
            </Link>
          </div>

          {/* Nav List */}
          <div className="relative flex min-h-0 flex-1 flex-col">
            <nav
              ref={desktopNavRef}
              aria-label="Sections de l’administration"
              onScroll={() => {
                setHoveredTooltip(null);
                updateScrollCue();
              }}
              className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain"
            >
              {renderNavItems(false)}
            </nav>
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

          {/* Bottom quick actions */}
          <div className="border-t border-line dark:border-night-line p-3 transition-all">
            {!collapsed ? (
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setHelpOpen(true)}
                  className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-ink-3 dark:text-snow-3 hover:bg-black/5 dark:hover:bg-white/5 hover:text-ink dark:hover:text-white transition-colors text-left"
                >
                  <AcademicCapIcon className="h-4 w-4 text-brand shrink-0" />
                  <span>Guide &amp; Raccourcis</span>
                </button>

                <Link
                  href="/"
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-ink-3 hover:bg-black/5 dark:hover:bg-white/5 hover:text-ink dark:hover:text-white transition-colors"
                >
                  <ArrowLeftIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>Retour au site public</span>
                </Link>
              </div>
            ) : (
              <div className="flex flex-col items-center space-y-2">
                <button
                  type="button"
                  onClick={() => setHelpOpen(true)}
                  onMouseEnter={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    setHoveredTooltip({
                      name: 'Guide & Raccourcis',
                      top: rect.top + rect.height / 2,
                    });
                  }}
                  onMouseLeave={() => setHoveredTooltip(null)}
                  className="flex items-center justify-center h-10 w-10 rounded-lg text-ink-3 dark:text-snow-3 hover:bg-black/5 dark:hover:bg-white/5 hover:text-ink dark:hover:text-white transition-colors"
                  aria-label="Guide & Raccourcis"
                >
                  <AcademicCapIcon className="h-5 w-5 text-brand" />
                </button>

                <Link
                  href="/"
                  onMouseEnter={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    setHoveredTooltip({
                      name: 'Retour au site public',
                      top: rect.top + rect.height / 2,
                    });
                  }}
                  onMouseLeave={() => setHoveredTooltip(null)}
                  className="flex items-center justify-center h-10 w-10 rounded-lg text-ink-3 hover:bg-black/5 dark:hover:bg-white/5 hover:text-ink dark:hover:text-white transition-colors"
                  aria-label="Retour au site public"
                >
                  <ArrowLeftIcon className="h-4 w-4" />
                </Link>
              </div>
            )}
          </div>
        </aside>

        {/* Content Area */}
        <div
          className={cn(
            'flex flex-col min-h-screen transition-[padding] duration-200',
            isCollapsed ? 'md:pl-[72px]' : 'md:pl-64'
          )}
        >
          {/* Admin Topbar */}
          <AdminTopbar
            isSidebarCollapsed={isCollapsed}
            onToggleSidebar={toggleSidebarCollapse}
            onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
            onOpenCommandPalette={() => setCommandPaletteOpen(true)}
            onOpenHelpModal={() => setHelpOpen(true)}
            access={access}
          />

          {/* Main workspace */}
          <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 sm:py-8 w-full">
            {children}
          </main>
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
          onResetOnboarding={handleResetOnboarding}
        />

        {/* Floating tooltip for collapsed sidebar */}
        {collapsed && hoveredTooltip && (
          <div
            style={{ top: hoveredTooltip.top }}
            className="fixed left-[76px] -translate-y-1/2 px-2.5 py-1 bg-ink dark:bg-white text-white dark:text-ink text-xs font-semibold rounded-md shadow-xl whitespace-nowrap z-50 pointer-events-none transition-all duration-150 animate-in fade-in zoom-in-95"
          >
            {hoveredTooltip.name}
            {hoveredTooltip.badge && (
              <span className="ml-1.5 px-1 py-0.2 rounded-xs bg-brand text-white text-xs">
                {hoveredTooltip.badge}
              </span>
            )}
          </div>
        )}
      </div>
    </AdminGuard>
  );
}
