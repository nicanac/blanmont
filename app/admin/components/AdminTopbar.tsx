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
  ArrowsPointingInIcon,
  ArrowsPointingOutIcon,
  MapIcon,
} from '@heroicons/react/24/outline';
import { useAuth } from '../../context/AuthContext';
import { getAdminBreadcrumbs } from './admin-nav';
import ThemeToggle from '@/app/components/layout/ThemeToggle';
import { canOpenAdminPath, type MyAdminAccess } from '@/app/constants/admin-sections';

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
          className="hidden md:flex items-center justify-center h-8 w-8 rounded-md text-ink-3 dark:text-snow-3 hover:bg-black/5 dark:hover:bg-white/5 hover:text-ink dark:hover:text-white transition-colors"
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
          {isSidebarCollapsed ? (
            <ArrowsPointingOutIcon className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ArrowsPointingInIcon className="h-4 w-4" aria-hidden="true" />
          )}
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

      {/* Right: Actions, Command Palette, Theme, View Site & Profile */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Command Search Bar Shortcut */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="flex min-h-11 min-w-11 items-center justify-center gap-2 px-2.5 sm:min-h-0 sm:min-w-0 sm:px-3 py-1.5 rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night-2 text-xs font-medium text-ink-3 dark:text-snow-3 hover:border-ink/30 dark:hover:border-white/30 hover:text-ink dark:hover:text-white transition-all"
          title="Rechercher (⌘K)"
          aria-label="Rechercher"
        >
          <MagnifyingGlassIcon className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
          <span className="hidden sm:inline">Rechercher...</span>
          <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded-sm bg-paper dark:bg-night-line border border-line dark:border-night-line-strong font-mono text-xs text-ink-3">
            ⌘K
          </kbd>
        </button>

        {/* Quick Action "+ Nouveau" Dropdown (hidden when the role may create nothing) */}
        {quickActions.length > 0 && (
          <div className="relative" ref={newMenuRef}>
            <button
              type="button"
              onClick={() => setIsNewMenuOpen((prev) => !prev)}
              aria-label="Nouveau"
              aria-expanded={isNewMenuOpen}
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-3 py-1.5 sm:min-h-0 sm:min-w-0 rounded-md bg-brand hover:bg-brand-strong text-white text-xs font-narrow font-bold uppercase tracking-[0.07em] transition-colors active:translate-y-px"
            >
              <PlusIcon className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
              <span className="hidden sm:inline">Nouveau</span>
              <ChevronDownIcon
                className={`h-3 w-3 transition-transform ${isNewMenuOpen ? 'rotate-180' : ''}`}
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

        {/* Separator */}
        <div className="h-4 w-px bg-line dark:bg-night-line" />

        {/* Guide & Raccourcis */}
        <button
          type="button"
          onClick={onOpenHelpModal}
          className="inline-flex min-h-11 min-w-11 items-center justify-center sm:min-h-0 sm:min-w-0 p-1.5 rounded-md text-ink-3 dark:text-snow-3 hover:bg-black/5 dark:hover:bg-white/5 hover:text-ink dark:hover:text-white transition-colors"
          title="Guide & Raccourcis d'administration"
          aria-label="Guide et raccourcis d’administration"
        >
          <AcademicCapIcon className="h-4 w-4 text-brand" aria-hidden="true" />
        </button>

        {/* Day / night sheet: the back-office follows the sheet chosen on the public site */}
        <ThemeToggle variant="icon" />

        {/* Public Site Link */}
        <Link
          href="/"
          target="_blank"
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-2.5 py-1.5 sm:min-h-0 sm:min-w-0 rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night-2 text-xs font-narrow font-semibold uppercase tracking-wider text-ink dark:text-snow hover:bg-line dark:hover:bg-night-3 transition-colors"
          title="Ouvrir le site public dans un nouvel onglet"
          aria-label="Voir le site (nouvel onglet)"
        >
          <span className="hidden lg:inline">Voir le site</span>
          <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
        </Link>

        {/* User Pill / Role */}
        {user && (
          <div className="hidden xl:flex items-center gap-2 pl-1">
            <div className="flex h-7 w-7 md:h-7 md:w-7 items-center justify-center rounded-full bg-ink text-white font-bold text-xs border border-white/20">
              {user.name ? user.name.charAt(0).toUpperCase() : 'A'}
            </div>
            <div className="text-left leading-tight">
              <div className="text-xs font-bold text-ink dark:text-white max-w-[90px] truncate">
                {user.name || 'Admin'}
              </div>
              <div className="text-xs font-semibold uppercase tracking-wider text-brand">
                {user.role || 'Admin'}
              </div>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
