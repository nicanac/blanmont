import type React from 'react';
import {
  ArrowLeftIcon,
  ArrowUpTrayIcon,
  BellAlertIcon,
  BuildingLibraryIcon,
  CalendarDaysIcon,
  CalendarIcon,
  CameraIcon,
  ChartBarIcon,
  ChatBubbleBottomCenterTextIcon,
  ChatBubbleLeftRightIcon,
  ClipboardDocumentCheckIcon,
  ClipboardDocumentListIcon,
  Cog6ToothIcon,
  CreditCardIcon,
  DocumentDuplicateIcon,
  DocumentTextIcon,
  EnvelopeIcon,
  MapIcon,
  MegaphoneIcon,
  PlusIcon,
  ShieldCheckIcon,
  ShoppingBagIcon,
  TagIcon,
  UserCircleIcon,
  UserPlusIcon,
  UsersIcon,
  WindowIcon,
} from '@heroicons/react/24/outline';
import { JerseyIcon, TrophySquareIcon } from '@/app/components/ui/CyclingIcons';
import type { QuickActionId } from './dashboard-layout';

/** What the dashboard knows at render time that some buttons need (the next poll, the next ride). */
export interface QuickActionContext {
  nextPollHref: string;
  /** Edit page of the direct next event; null when none is planned. */
  nextRideEditHref: string | null;
}

export type QuickActionTone = 'brand' | 'hydro' | 'vert' | 'ink';

export interface QuickActionDefinition {
  id: QuickActionId;
  /** Name in the picker (stable, whatever the context). */
  name: string;
  /** What the picker says the button does. */
  description: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: QuickActionTone;
  /** A creation button: drawn as the filled primary button. */
  primary?: boolean;
  /** The button as the header draws it now; null hides it (e.g. no next ride to point at). */
  resolve: (ctx: QuickActionContext) => { label: string; href: string } | null;
}

const fixed = (label: string, href: string) => (): { label: string; href: string } => ({ label, href });

/** Every button an admin can add to the header, grouped like the sidebar. */
export const QUICK_ACTIONS: QuickActionDefinition[] = [
  // — Raccourcis du moment
  {
    id: 'next-poll',
    name: 'Prochain sondage',
    description: 'Le sondage du prochain week-end, ou la liste des sondages',
    group: 'Raccourcis du moment',
    icon: ChatBubbleLeftRightIcon,
    tone: 'brand',
    resolve: (ctx) => ({ label: 'Prochain sondage', href: ctx.nextPollHref }),
  },
  {
    id: 'next-ride',
    name: 'Prochaine sortie',
    description: 'Modifier la prochaine sortie, ou en créer une si aucune n’est prévue',
    group: 'Raccourcis du moment',
    icon: CalendarDaysIcon,
    tone: 'brand',
    resolve: (ctx) =>
      ctx.nextRideEditHref
        ? { label: 'Prochaine sortie', href: ctx.nextRideEditHref }
        : { label: 'Nouvelle sortie', href: '/admin/events/new' },
  },
  {
    id: 'next-ride-trace',
    name: 'Trace pour la prochaine sortie',
    description: 'Lier une trace GPX à la prochaine sortie (masqué sans sortie prévue)',
    group: 'Raccourcis du moment',
    icon: MapIcon,
    tone: 'hydro',
    resolve: (ctx) => (ctx.nextRideEditHref ? { label: 'Trace pour la prochaine sortie', href: ctx.nextRideEditHref } : null),
  },
  // — Créer
  {
    id: 'new-post',
    name: 'Nouvel article',
    description: 'Rédiger un article pour le blog du club',
    group: 'Créer',
    icon: PlusIcon,
    tone: 'brand',
    primary: true,
    resolve: fixed('Nouvel article', '/admin/blog/new'),
  },
  {
    id: 'add-trace',
    name: 'Ajouter une trace',
    description: 'Importer un fichier GPX dans la bibliothèque',
    group: 'Créer',
    icon: MapIcon,
    tone: 'hydro',
    resolve: fixed('Ajouter une trace', '/admin/add-trace'),
  },
  {
    id: 'new-event',
    name: 'Nouvelle sortie',
    description: 'Planifier une sortie au calendrier',
    group: 'Créer',
    icon: CalendarIcon,
    tone: 'brand',
    resolve: fixed('Nouvelle sortie', '/admin/events/new'),
  },
  {
    id: 'new-poll',
    name: 'Nouveau sondage',
    description: 'Ouvrir un sondage pour un week-end',
    group: 'Créer',
    icon: ChatBubbleLeftRightIcon,
    tone: 'brand',
    resolve: fixed('Nouveau sondage', '/admin/sondages/new'),
  },
  {
    id: 'new-member',
    name: 'Nouveau membre',
    description: 'Inscrire un membre dans l’annuaire',
    group: 'Créer',
    icon: UserPlusIcon,
    tone: 'vert',
    resolve: fixed('Nouveau membre', '/admin/members/new'),
  },
  // — Rituels & Sorties
  {
    id: 'import-calendar',
    name: 'Importer le calendrier',
    description: 'Lire le calendrier PDF de la saison',
    group: 'Rituels & Sorties',
    icon: ArrowUpTrayIcon,
    tone: 'ink',
    resolve: fixed('Importer le calendrier', '/admin/events/import'),
  },
  {
    id: 'prefill-calendar',
    name: 'Préremplir le calendrier',
    description: 'Ajouter les sorties du week-end sur une période',
    group: 'Rituels & Sorties',
    icon: DocumentDuplicateIcon,
    tone: 'ink',
    resolve: fixed('Préremplir le calendrier', '/admin/events/prefill'),
  },
  {
    id: 'import-trace',
    name: 'Importer un parcours',
    description: 'Importer un parcours depuis un lien',
    group: 'Rituels & Sorties',
    icon: MapIcon,
    tone: 'hydro',
    resolve: fixed('Importer un parcours', '/admin/traces/import'),
  },
  {
    id: 'pointage-express',
    name: 'Pointage Express',
    description: 'Pointer les présents au départ',
    group: 'Rituels & Sorties',
    icon: ClipboardDocumentCheckIcon,
    tone: 'brand',
    resolve: fixed('Pointage Express', '/admin/pointage-express'),
  },
  {
    id: 'carre-vert',
    name: 'Pointage Carré Vert',
    description: 'Les présences du challenge annuel',
    group: 'Rituels & Sorties',
    icon: TrophySquareIcon,
    tone: 'vert',
    resolve: fixed('Carré Vert', '/admin/carre-vert'),
  },
  {
    id: 'events',
    name: 'Événements & Sorties',
    description: 'Le calendrier des sorties',
    group: 'Rituels & Sorties',
    icon: CalendarIcon,
    tone: 'ink',
    resolve: fixed('Calendrier', '/admin/events'),
  },
  {
    id: 'traces',
    name: 'Traces & Parcours GPX',
    description: 'La bibliothèque des traces',
    group: 'Rituels & Sorties',
    icon: MapIcon,
    tone: 'hydro',
    resolve: fixed('Traces', '/admin/traces'),
  },
  {
    id: 'sondages',
    name: 'Sondages week-end',
    description: 'Tous les sondages',
    group: 'Rituels & Sorties',
    icon: ChatBubbleLeftRightIcon,
    tone: 'ink',
    resolve: fixed('Sondages', '/admin/sondages'),
  },
  {
    id: 'notifications',
    name: 'Notifications',
    description: 'Envoyer une notification aux membres',
    group: 'Rituels & Sorties',
    icon: BellAlertIcon,
    tone: 'ink',
    resolve: fixed('Notifications', '/admin/notifications'),
  },
  // — Contenu & Médias
  {
    id: 'blog',
    name: 'Articles & Blog',
    description: 'Tous les articles',
    group: 'Contenu & Médias',
    icon: DocumentTextIcon,
    tone: 'ink',
    resolve: fixed('Articles', '/admin/blog'),
  },
  {
    id: 'galerie',
    name: 'Galeries Photos',
    description: 'Les albums du club',
    group: 'Contenu & Médias',
    icon: CameraIcon,
    tone: 'ink',
    resolve: fixed('Galeries', '/admin/galerie'),
  },
  {
    id: 'hero',
    name: 'Bannière Accueil',
    description: 'La bannière de la page d’accueil',
    group: 'Contenu & Médias',
    icon: WindowIcon,
    tone: 'ink',
    resolve: fixed('Bannière', '/admin/hero'),
  },
  // — Gestion du Club
  {
    id: 'members',
    name: 'Membres du Club',
    description: 'L’annuaire des membres',
    group: 'Gestion du Club',
    icon: UsersIcon,
    tone: 'ink',
    resolve: fixed('Membres', '/admin/members'),
  },
  {
    id: 'prospects',
    name: 'Candidatures & Essais',
    description: 'Les demandes d’adhésion et sorties d’essai',
    group: 'Gestion du Club',
    icon: UserPlusIcon,
    tone: 'vert',
    resolve: fixed('Candidatures', '/admin/prospects'),
  },
  {
    id: 'contacts',
    name: 'Messages de Contact',
    description: 'La boîte de réception du formulaire de contact',
    group: 'Gestion du Club',
    icon: EnvelopeIcon,
    tone: 'ink',
    resolve: fixed('Messages', '/admin/contacts'),
  },
  {
    id: 'groupes',
    name: 'Groupes & Pelotons',
    description: 'Les groupes et leurs allures',
    group: 'Gestion du Club',
    icon: TagIcon,
    tone: 'ink',
    resolve: fixed('Groupes', '/admin/groupes'),
  },
  {
    id: 'portraits',
    name: 'Portraits & Cadrage',
    description: 'Les photos des membres',
    group: 'Gestion du Club',
    icon: UserCircleIcon,
    tone: 'ink',
    resolve: fixed('Portraits', '/admin/members/photos'),
  },
  // — Catalogue & Boutique
  {
    id: 'equipements',
    name: 'Équipements Club',
    description: 'Le catalogue Gobik',
    group: 'Catalogue & Boutique',
    icon: JerseyIcon,
    tone: 'brand',
    resolve: fixed('Équipements', '/admin/equipements'),
  },
  {
    id: 'commandes',
    name: 'Commandes Équipement',
    description: 'Les commandes des membres',
    group: 'Catalogue & Boutique',
    icon: ShoppingBagIcon,
    tone: 'ink',
    resolve: fixed('Commandes', '/admin/commandes'),
  },
  {
    id: 'campagnes',
    name: 'Commandes groupées',
    description: 'Les campagnes de commande groupée',
    group: 'Catalogue & Boutique',
    icon: MegaphoneIcon,
    tone: 'ink',
    resolve: fixed('Campagnes', '/admin/commandes/campagnes'),
  },
  {
    id: 'banque',
    name: 'Banque CODA',
    description: 'Rapprocher les virements',
    group: 'Catalogue & Boutique',
    icon: BuildingLibraryIcon,
    tone: 'ink',
    resolve: fixed('Banque CODA', '/admin/commandes/banque'),
  },
  {
    id: 'paiements',
    name: 'Paiements',
    description: 'Le suivi des paiements',
    group: 'Catalogue & Boutique',
    icon: CreditCardIcon,
    tone: 'ink',
    resolve: fixed('Paiements', '/admin/commandes/paiements'),
  },
  // — Vue d'ensemble & Configuration
  {
    id: 'statistics',
    name: 'Statistiques',
    description: 'Fréquentation et rapports',
    group: 'Vue d’ensemble & Configuration',
    icon: ChartBarIcon,
    tone: 'hydro',
    resolve: fixed('Statistiques', '/admin/statistics'),
  },
  {
    id: 'retours',
    name: 'Retours visuels',
    description: 'Les signalements des membres',
    group: 'Vue d’ensemble & Configuration',
    icon: ChatBubbleBottomCenterTextIcon,
    tone: 'ink',
    resolve: fixed('Retours', '/admin/retours'),
  },
  {
    id: 'logs',
    name: "Journal d'Activité",
    description: 'Le journal d’audit',
    group: 'Vue d’ensemble & Configuration',
    icon: ClipboardDocumentListIcon,
    tone: 'ink',
    resolve: fixed('Journal', '/admin/logs'),
  },
  {
    id: 'settings',
    name: 'Paramètres',
    description: 'Les réglages du site',
    group: 'Vue d’ensemble & Configuration',
    icon: Cog6ToothIcon,
    tone: 'ink',
    resolve: fixed('Paramètres', '/admin/settings'),
  },
  {
    id: 'acces',
    name: 'Accès & Rôles',
    description: 'Qui peut ouvrir quelle rubrique',
    group: 'Vue d’ensemble & Configuration',
    icon: ShieldCheckIcon,
    tone: 'ink',
    resolve: fixed('Accès', '/admin/acces'),
  },
  {
    id: 'public-site',
    name: 'Site public',
    description: 'Retour au site des membres',
    group: 'Vue d’ensemble & Configuration',
    icon: ArrowLeftIcon,
    tone: 'ink',
    resolve: fixed('Site public', '/'),
  },
];

const byId = new Map(QUICK_ACTIONS.map((action) => [action.id, action]));

export function quickActionDefinition(id: QuickActionId): QuickActionDefinition | undefined {
  return byId.get(id);
}

export const QUICK_ACTION_TONE_CLASS: Record<QuickActionTone, string> = {
  brand: 'text-brand',
  hydro: 'text-hydro',
  vert: 'text-vert',
  ink: 'text-ink-3 dark:text-snow-3',
};
