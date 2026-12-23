'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bars3Icon,
  ChevronRightIcon,
  ChevronLeftIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  ArrowTopRightOnSquareIcon,
  AcademicCapIcon,
  ChevronDownIcon,
  CalendarDaysIcon,
  ChatBubbleLeftRightIcon,
  DocumentTextIcon,
  UsersIcon,
  MapIcon,
} from '@heroicons/react/24/outline';
import { useAuth } from '../../context/AuthContext';
import { getAdminBreadcrumbs } from './admin-nav';
import ThemeToggle from '@/app/components/layout/ThemeToggle';
import { PanelLeft } from '@/app/components/ui/Sidebar';
import { canOpenAdminPath, type MyAdminAccess } from '@/app/constants/admin-sections';
import { primaryRoleLabel, rolesLabel } from '@/app/constants/roles';
import { useIsMac } from '@/app/hooks/useIsMac';

/**
 * One box for every control of the bar: a 44px target on phones, 36px from sm (a square unless the
 * control adds padding for a label), so search, « Nouveau », the icon buttons and « Voir le site » line up.
 */
const CONTROL_BOX =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-md sm:h-9 sm:min-h-9 sm:min-w-9';

/** Hairline frame shared by the neutral controls (search, guide, theme, public site). */
const CONTROL_FRAME =
  'border border-line bg-paper-2 text-ink-3 transition-colors hover:border-ink/30 hover:text-ink dark:border-night-line dark:bg-night-2 dark:text-snow-3 dark:hover:border-white/30 dark:hover:text-white';

/** ThemeToggle's icon variant is 40px with a white ground: bring it to the bar's box and frame. */
const THEME_TOGGLE_BOX = 'size-11 bg-paper-2 sm:size-9 sm:min-h-9 sm:min-w-9';

interface AdminTopbarProps {
  isSidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  onOpenMobileSidebar: () => void;
  onOpenCommandPalette: () => void;
  onOpenHelpModal: () => void;
  /** The viewer's sections: « Nouveau » only offers what the role may open. */
  access?: MyAdminAccess | null;
}

export default function AdminTopbar({
  isSidebarCollapsed,
  onToggleSidebar,
  onOpenMobileSidebar,
  onOpenCommandPalette,
  onOpenHelpModal,
  access,
}: AdminTopbarProps): React.ReactElement {
  const pathname = usePathname();
  const { user } = useAuth();
  const [isNewMenuOpen, setIsNewMenuOpen] = useState(false);
  const newMenuRef = useRef<HTMLDivElement>(null);
  const newButtonRef = useRef<HTMLButtonElement>(null);
  const searchShortcut = useIsMac() ? '⌘K' : 'Ctrl+K';

  // Close "+ Nouveau" menu when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent): void {
      if (newMenuRef.current && !newMenuRef.current.contains(event.target as Node)) {
        setIsNewMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Escape closes it and gives the focus back to its button
  useEffect(() => {
    if (!isNewMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      setIsNewMenuOpen(false);
      newButtonRef.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isNewMenuOpen]);

  // Trail from the sidebar labels (admin-nav.ts): same names as the sidebar and the page titles.
  const breadcrumbs = React.useMemo(() => getAdminBreadcrumbs(pathname), [pathname]);
  const current = breadcrumbs[breadcrumbs.length - 1];
  // On phones the trail collapses to the current page and a link back to its parent.
  const parent = breadcrumbs.length > 2 ? breadcrumbs[breadcrumbs.length - 2] : undefined;

  const allQuickActions = [
    {
      name: 'Nouvelle Sortie',
      desc: 'Planifier une sortie au calendrier',
      href: '/admin/events/new',
      icon: CalendarDaysIcon,
    },
    {
      name: 'Nouveau Sondage',
      desc: 'Créer le sondage de présence du week-end',
      href: '/admin/sondages/new',
      icon: ChatBubbleLeftRightIcon,
    },
    {
      name: 'Rédiger un Article',
      desc: 'Publier une actualité du club',
      href: '/admin/blog/new',
      icon: DocumentTextIcon,
    },
    {
      name: 'Ajouter une Trace',
      desc: 'Créer ou importer un parcours GPX',
      href: '/admin/add-trace',
      icon: MapIcon,
    },
    {
      name: 'Inscrire un Membre',
      desc: 'Ajouter un cycliste à l’annuaire',
      href: '/admin/members/new',
      icon: UsersIcon,
    },
  ];
  // Cosmetic like the sidebar (proxy.ts guards every path): a treasurer is not offered « Nouvelle sortie ».
  const quickActions = allQuickActions.filter(
    (action) => access && canOpenAdminPath(access, action.href)
  );

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-line dark:border-night-line bg-paper dark:bg-night px-4 sm:px-6 lg:px-8 transition-colors duration-200">
      {/* Left: Mobile Toggle / Desktop Collapse & Breadcrumbs */}
      <div className="flex items-center gap-3 min-w-0">
        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          className="md:hidden inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-ink-3 dark:text-snow-3 hover:bg-black/5 dark:hover:bg-white/5 hover:text-ink dark:hover:text-white transition-colors"
          title="Ouvrir la navigation"
        >
          <span className="sr-only">Ouvrir le menu</span>
          <Bars3Icon className="h-5 w-5" aria-hidden="true" />
        </button>

        {/* Desktop sidebar collapse button */}
        <button
          type="button"
          onClick={onToggleSidebar}
          className="hidden md:flex items-center justify-center size-9 rounded-md text-ink-3 dark:text-snow-3 hover:bg-black/5 dark:hover:bg-white/5 hover:text-ink dark:hover:text-white transition-colors"
          title={
            isSidebarCollapsed
              ? 'Déplier la barre latérale (Ctrl+B)'
              : 'Replier la barre latérale (Ctrl+B)'
          }
          aria-label={
            isSidebarCollapsed ? 'Déplier la barre latérale' : 'Replier la barre latérale'
          }
          aria-keyshortcuts="Control+B"
        >
          <PanelLeft size={16} animate={isSidebarCollapsed} initial={false} aria-hidden="true" />
        </button>

        {/* Separator on desktop */}
        <div className="hidden md:block h-4 w-px bg-line dark:bg-night-line" />

        {/* Breadcrumbs: full trail from sm up */}
        <nav
          className="hidden min-w-0 items-center gap-1.5 overflow-hidden text-xs font-semibold sm:flex"
          aria-label="Fil d’Ariane"
        >
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <React.Fragment key={crumb.label + idx}>
                {idx > 0 && (
                  <ChevronRightIcon className="h-3 w-3 text-ink-3 shrink-0" aria-hidden="true" />
                )}
                {isLast ? (
                  <span aria-current="page" className="font-bold text-ink dark:text-white truncate">
                    {crumb.label}
                  </span>
                ) : crumb.href ? (
                  <Link
                    href={crumb.href}
                    className="text-ink-3 dark:text-snow-3 hover:text-ink dark:hover:text-white transition-colors truncate"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span className="text-ink-3 truncate">{crumb.label}</span>
                )}
              </React.Fragment>
            );
          })}
        </nav>

        {/* Phones: the current page, with a back link to its parent when there is one */}
        <div className="flex min-w-0 items-center gap-1 text-xs font-semibold sm:hidden">
          {parent?.href && (
            <Link
              href={parent.href}
              aria-label={`Retour : ${parent.label}`}
              className="-ml-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-white"
            >
              <ChevronLeftIcon className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
          <span className="truncate font-bold text-ink dark:text-white">{current.label}</span>
        </div>
      </div>

      {/* Right: one row of same-size controls (CONTROL_BOX), grouped by hairline separators */}
      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        {/* Command Search Bar Shortcut */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className={`${CONTROL_BOX} ${CONTROL_FRAME} gap-2 xl:px-3`}
          title={`Rechercher (${searchShortcut})`}
        >
          <MagnifyingGlassIcon className="h-4 w-4" aria-hidden="true" />
          <span className="hidden text-xs font-medium xl:inline">Rechercher…</span>
          <kbd className="hidden h-5 items-center rounded-sm border border-line bg-paper px-1.5 font-mono text-xs leading-none text-ink-3 xl:inline-flex dark:border-night-line-strong dark:bg-night-line dark:text-snow-3">
            {searchShortcut}
          </kbd>
        </button>

        {/* Quick Action "+ Nouveau" Dropdown (hidden when the role may create nothing) */}
        {quickActions.length > 0 && (
          <div className="relative" ref={newMenuRef}>
            <button
              ref={newButtonRef}
              type="button"
              onClick={() => setIsNewMenuOpen((prev) => !prev)}
              aria-label="Nouveau"
              aria-expanded={isNewMenuOpen}
              className={`${CONTROL_BOX} gap-1.5 bg-brand px-3 font-narrow text-xs font-bold uppercase tracking-[0.07em] text-white transition-colors hover:bg-brand-strong active:translate-y-px`}
            >
              <PlusIcon className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
              <span className="hidden lg:inline">Nouveau</span>
              <ChevronDownIcon
                className={`hidden h-3 w-3 transition-transform sm:block ${isNewMenuOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>

            {isNewMenuOpen && (
              <div className="absolute right-0 mt-2 w-64 rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-1.5 z-50 text-left animate-in fade-in-50 zoom-in-95 duration-100 shadow-[0_10px_25px_-5px_rgba(22,24,27,0.14)]">
                <div className="px-3 py-1.5 text-xs font-narrow font-bold uppercase tracking-wider text-ink-3">
                  Création Rapide
                </div>
                <div className="space-y-0.5">
                  {quickActions.map((action) => (
                    <Link
                      key={action.name}
                      href={action.href}
                      onClick={() => setIsNewMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-md text-xs hover:bg-paper-2 dark:hover:bg-night-3 transition-colors group"
                    >
                      <div className="flex h-7 w-7 md:h-7 md:w-7 shrink-0 items-center justify-center rounded-sm bg-paper-2 dark:bg-night-3 border border-line dark:border-night-line text-ink-3 dark:text-snow-3 group-hover:text-brand group-hover:border-brand/30 transition-colors">
                        <action.icon className="h-3.5 w-3.5" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="font-bold text-ink dark:text-white">{action.name}</div>
                        <div className="text-xs text-ink-3">{action.desc}</div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div aria-hidden="true" className="mx-1 hidden h-5 w-px bg-line sm:block dark:bg-night-line" />

        {/* Guide & Raccourcis */}
        <button
          type="button"
          onClick={onOpenHelpModal}
          // On phones the menu holds it: the page title needs the room.
          className={`${CONTROL_BOX} ${CONTROL_FRAME} max-sm:hidden`}
          title="Guide & Raccourcis d'administration"
          aria-label="Guide et raccourcis d’administration"
        >
          <AcademicCapIcon className="h-4 w-4 text-brand" aria-hidden="true" />
        </button>

        {/* Day / night sheet: the back-office follows the sheet chosen on the public site */}
        <ThemeToggle variant="icon" className={THEME_TOGGLE_BOX} />

        {/* Public Site Link: icon square below xl, labelled from xl (search too): the breadcrumb keeps its room */}
        <Link
          href="/"
          // On phones the menu holds it too (« Retour au site public »).
          className={`${CONTROL_BOX} ${CONTROL_FRAME} gap-1.5 max-sm:hidden xl:px-3`}
          title="Voir le site public"
          aria-label="Voir le site public"
        >
          <span className="hidden font-narrow text-xs font-semibold uppercase tracking-wider text-ink xl:inline dark:text-snow">
            Voir le site
          </span>
          <ArrowTopRightOnSquareIcon className="h-4 w-4" aria-hidden="true" />
        </Link>

        {/* User: avatar the height of the controls, name and main role on two lines */}
        {user && (
          <>
            <div aria-hidden="true" className="mx-1 hidden h-5 w-px bg-line xl:block dark:bg-night-line" />
            <div className="hidden items-center gap-2 xl:flex">
              <div
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-md bg-ink text-xs font-bold text-white dark:border dark:border-night-line dark:bg-night-3 dark:text-snow"
              >
                {user.name ? user.name.charAt(0).toUpperCase() : 'A'}
              </div>
              <div className="min-w-0 text-left leading-tight">
                <div className="max-w-36 truncate text-xs font-bold text-ink dark:text-white" title={user.name || 'Admin'}>
                  {user.name || 'Admin'}
                </div>
                <div
                  className="max-w-36 truncate font-narrow text-xs font-semibold uppercase tracking-wider text-brand-strong dark:text-brand-soft"
                  title={rolesLabel(user.role)}
                >
                  {primaryRoleLabel(user.role)}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </header>
  );
}
