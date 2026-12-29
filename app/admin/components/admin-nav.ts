import type React from 'react';
import {
  ArchiveBoxIcon,
  HomeIcon,
  DocumentTextIcon,
  UsersIcon,
  CalendarIcon,
  ChartBarIcon,
  ChatBubbleLeftRightIcon,
  CameraIcon,
  WindowIcon,
  UserCircleIcon,
  UserPlusIcon,
  ClipboardDocumentCheckIcon,
  ClipboardDocumentListIcon,
  Cog6ToothIcon,
  ShoppingBagIcon,
  TagIcon,
  ChatBubbleBottomCenterTextIcon,
  ShieldCheckIcon,
  MapIcon,
  EnvelopeIcon,
  BellAlertIcon,
  IdentificationIcon,
} from '@heroicons/react/24/outline';
import { JerseyIcon, TrophySquareIcon } from '@/app/components/ui/CyclingIcons';
import { committeeCardOf } from '@/app/lib/comite/cards';

/**
 * The back-office navigation, the single source of every section name: the sidebar and the topbar
 * breadcrumb read their labels from here (they match ADMIN_SECTIONS, see tests/admin/admin-nav.test.ts).
 */
export interface NavigationItem {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  /** Other paths that belong to this entry (they do not start with `href`). */
  matchExtra?: string[];
  /** Breadcrumb leaf of the `/new` page of the section. */
  newLabel?: string;
}

export interface NavigationGroup {
  title: string;
  items: NavigationItem[];
}

export const navigationGroups: NavigationGroup[] = [
  {
    title: "Vue d'ensemble",
    items: [
      { name: 'Tableau de bord', href: '/admin', icon: HomeIcon },
      { name: 'Statistiques', href: '/admin/statistics', icon: ChartBarIcon },
      { name: 'Retours visuels', href: '/admin/retours', icon: ChatBubbleBottomCenterTextIcon },
    ],
  },
  {
    title: 'Rituels & Sorties',
    items: [
      {
        name: 'Sondages week-end',
        href: '/admin/sondages',
        icon: ChatBubbleLeftRightIcon,
        badge: 'Hebdo',
        newLabel: 'Nouveau sondage',
      },
      {
        name: 'Événements & Sorties',
        href: '/admin/events',
        icon: CalendarIcon,
        matchExtra: ['/admin/events/import', '/admin/events/prefill', '/admin/events/new'],
        newLabel: 'Nouvelle sortie',
      },
      {
        name: 'Traces & Parcours GPS',
        href: '/admin/traces',
        icon: MapIcon,
        badge: 'GPX',
        matchExtra: ['/admin/add-trace'],
      },
      { name: 'Notifications', href: '/admin/notifications', icon: BellAlertIcon },
      {
        name: 'Pointage Express',
        href: '/admin/pointage-express',
        icon: ClipboardDocumentCheckIcon,
        badge: 'Départ',
      },
      {
        name: 'Pointage Carré Vert',
        href: '/admin/carre-vert',
        icon: TrophySquareIcon,
      },
    ],
  },
  {
    title: 'Contenu & Médias',
    items: [
      { name: 'Articles & Blog', href: '/admin/blog', icon: DocumentTextIcon, newLabel: 'Nouvel article' },
      { name: 'Galeries Photos', href: '/admin/galerie', icon: CameraIcon },
      { name: 'Bannière Accueil', href: '/admin/hero', icon: WindowIcon },
    ],
  },
  {
    title: 'Gestion du Club',
    items: [
      { name: 'Membres du Club', href: '/admin/members', icon: UsersIcon, newLabel: 'Nouveau membre' },
      {
        name: 'Candidatures & Essais',
        href: '/admin/prospects',
        icon: UserPlusIcon,
        matchExtra: ['/admin/sorties-essai'],
      },
      { name: 'Affiliations', href: '/admin/affiliations', icon: IdentificationIcon, badge: 'Saison' },
      { name: 'Messages de Contact', href: '/admin/contacts', icon: EnvelopeIcon },
      { name: 'Groupes & Pelotons', href: '/admin/groupes', icon: TagIcon },
      { name: 'Portraits & Cadrage', href: '/admin/members/photos', icon: UserCircleIcon },
    ],
  },
  {
    title: 'Catalogue & Boutique',
    items: [
      { name: 'Équipements Club', href: '/admin/equipements', icon: JerseyIcon },
      { name: 'Prévisions de stock', href: '/admin/equipements/previsions', icon: ArchiveBoxIcon },
      { name: 'Commandes Équipement', href: '/admin/commandes', icon: ShoppingBagIcon },
    ],
  },
  {
    title: 'Configuration',
    items: [
      { name: "Journal d'Activité", href: '/admin/logs', icon: ClipboardDocumentListIcon, badge: 'Audit' },
      { name: 'Paramètres', href: '/admin/settings', icon: Cog6ToothIcon, matchExtra: ['/admin/parametres'] },
      { name: 'Accès & Rôles', href: '/admin/acces', icon: ShieldCheckIcon },
    ],
  },
];

const allItems: NavigationItem[] = navigationGroups.flatMap((group) => group.items);

function normalise(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

function matches(pathname: string, path: string): boolean {
  return pathname === path || pathname.startsWith(path + '/');
}

/** True when `pathname` belongs to `item`: the active entry of the sidebar. */
export function isNavItemActive(item: NavigationItem, pathname: string): boolean {
  const path = normalise(pathname);
  if (item.href === '/admin') return path === '/admin';
  // Portraits & Cadrage lives under /admin/members/photos but has its own entry.
  if (item.href === '/admin/members') {
    return path === '/admin/members' || (path.startsWith('/admin/members/') && !path.startsWith('/admin/members/photos'));
  }
  // Same for Prévisions de stock, under /admin/equipements.
  if (item.href === '/admin/equipements' && matches(path, '/admin/equipements/previsions')) return false;
  return matches(path, item.href) || Boolean(item.matchExtra?.some((extra) => matches(path, extra)));
}

/** The navigation entry a path belongs to; null for a path the sidebar does not list. */
export function navItemForPath(pathname: string): NavigationItem | null {
  return allItems.find((item) => isNavItemActive(item, pathname)) ?? null;
}

export interface AdminCrumb {
  label: string;
  href?: string;
}

/** Sub-pages of the Commandes entry that the sidebar does not list. */
const COMMANDES_SUBPAGES: { prefix: string; label: string }[] = [
  { prefix: '/admin/commandes/banque', label: 'Banque' },
  { prefix: '/admin/commandes/campagnes/historique', label: 'Anciennes commandes' },
  { prefix: '/admin/commandes/campagnes', label: 'Commandes groupées' },
  { prefix: '/admin/commandes/paiements', label: 'Paiements' },
];

/** « Le Brevet du comité » is not a section: its way in is the foot of the sidebar (docs/brevet.md). */
const COURSE = { label: 'Le Brevet du comité', href: '/admin/brevet' };
const COURSE_PAGES: Record<string, string> = { epreuve: 'La semaine du comité', libre: 'Le bac à sable', revision: 'Révision', certificat: 'Diplôme' };

/**
 * Breadcrumb of a back-office path, from the sidebar labels: « Admin › Section › page ».
 * A list page ends on the section; new / edit / detail pages end on a leaf crumb. The last crumb is
 * the current page and never links.
 */
export function getAdminBreadcrumbs(pathname: string): AdminCrumb[] {
  const path = normalise(pathname);
  const root: AdminCrumb = { label: 'Admin', href: '/admin' };
  if (path === '/admin') return [root, { label: 'Tableau de bord' }];

  if (matches(path, COURSE.href)) {
    const page = path.slice(COURSE.href.length + 1);
    return page ? [root, { ...COURSE }, { label: COURSE_PAGES[page] ?? committeeCardOf(page)?.title ?? 'Étape' }] : [root, { label: COURSE.label }];
  }

  const item = navItemForPath(path);
  if (!item) return [root, { label: 'Administration' }];

  const crumbs: AdminCrumb[] = [root, { label: item.name, href: item.href }];

  if (item.href === '/admin/commandes') {
    const sub = COMMANDES_SUBPAGES.find((s) => matches(path, s.prefix));
    if (sub) {
      // The campaign detail page keeps a link back to the campaigns list.
      const isDetail = path !== sub.prefix;
      crumbs.push(isDetail ? { label: sub.label, href: sub.prefix } : { label: sub.label });
      if (isDetail) crumbs.push({ label: 'Détail' });
    }
  } else if (path.startsWith('/admin/add-trace')) {
    crumbs.push({ label: 'Ajouter une trace' });
  } else if (path === '/admin/traces/planificateur') {
    crumbs.push({ label: 'Planificateur' });
  } else if (path === '/admin/equipements/inventaire') {
    crumbs.push({ label: 'Compter le stock' });
  } else if (path === '/admin/events/import') {
    crumbs.push({ label: 'Import du calendrier' });
  } else if (path === '/admin/carre-vert/import') {
    crumbs.push({ label: 'Import de la saison' });
  } else if (path === '/admin/events/prefill') {
    crumbs.push({ label: 'Préremplir le calendrier' });
  } else if (path === '/admin/affiliations/formulaire') {
    crumbs.push({ label: 'Formulaire' });
  } else if (path === '/admin/events/planning') {
    crumbs.push({ label: 'Planning annuel' });
  } else if (path !== item.href && !item.matchExtra?.includes(path)) {
    const rest = path.slice(item.href.length + 1).split('/');
    if (rest[0] === 'new') crumbs.push({ label: item.newLabel ?? 'Nouveau' });
    else if (rest.at(-1) === 'edit') crumbs.push({ label: 'Modifier' });
    else if (rest.at(-1) === 'reset-password') crumbs.push({ label: 'Mot de passe' });
    else crumbs.push({ label: 'Détail' });
  } else if (path === '/admin/events/new') {
    crumbs.push({ label: item.newLabel ?? 'Nouveau' });
  }

  const last = crumbs[crumbs.length - 1];
  crumbs[crumbs.length - 1] = { label: last.label };
  return crumbs;
}