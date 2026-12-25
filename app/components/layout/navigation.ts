/**
 * Public navigation menus of the Navbar (desktop bar, "Le Club" mega-menu, mobile drawer)
 * and of the Footer, which repeats them. Kept apart from the components so the menu
 * structure can be unit-tested.
 */
import {
  CalendarIcon,
  InformationCircleIcon,
  ChatBubbleLeftRightIcon,
  ShieldCheckIcon,
  UserIcon,
  PhotoIcon,
  MapIcon,
  QrCodeIcon,
  EnvelopeIcon,
} from '@heroicons/react/24/outline';
import { BrevetIcon, JerseyIcon, TrophySquareIcon, ClubCrestIcon } from '../ui/CyclingIcons';

export type NavItem = {
  name: string;
  description: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  isLive?: boolean;
  /** Count shown after the name (unread messages); hidden at 0. */
  badge?: number;
};

/** `groups` is the configured group list ("GR1, GR2, GR3, GR4, VTT & Gravel"). */
export const buildOutingsNavigation = (groups: string): NavItem[] => [
  {
    name: 'Calendrier',
    description: 'Agenda des sorties et de la saison',
    href: '/calendrier',
    icon: CalendarIcon,
  },
  {
    name: 'Sondage du week-end',
    description: `Qui roule ce week-end ? ${groups}`,
    href: '/sondage',
    icon: ChatBubbleLeftRightIcon,
    isLive: true,
  },
];

export const communityNavigation: NavItem[] = [
  {
    name: 'Membres',
    description: 'Trombinoscope et capitaines de route',
    href: '/members',
    icon: UserIcon,
  },
  {
    name: 'Actualités',
    description: 'Actualités et chroniques du peloton',
    href: '/blog',
    icon: InformationCircleIcon,
  },
];

export const buildClubDiscover = (groups: string): NavItem[] => [
  {
    name: 'Présentation et esprit',
    description: `Histoire, valeurs et groupes d’allure (${groups})`,
    href: '/le-club',
    icon: ClubCrestIcon,
  },
  {
    name: 'Charte et sécurité',
    description: 'Code de la route (art. 43bis) et signaux en peloton',
    href: '/securite',
    icon: ShieldCheckIcon,
  },
];

export const clubLife: NavItem[] = [
  {
    name: 'Équipement officiel',
    description: 'Collection 2026, maillots et boutique club',
    href: '/le-club/equipement',
    icon: JerseyIcon,
  },
  {
    name: 'Parcours GPS',
    description: 'Catalogue des traces GPX du club',
    href: '/traces',
    icon: MapIcon,
  },
  {
    name: 'Challenge Carré Vert',
    description: 'Classement d’assiduité et présence annuelle',
    href: '/leaderboard',
    icon: TrophySquareIcon,
  },
  {
    name: 'L’année du club',
    description: 'La saison en relief : sorties, records et parcours',
    href: '/annee',
    icon: MapIcon,
  },
  {
    name: 'Galerie et souvenirs',
    description: 'Photos et récits des sorties au fil des saisons',
    href: '/galerie',
    icon: PhotoIcon,
  },
];

export interface ClubMenuColumn {
  title: string;
  items: NavItem[];
}

/** Hrefs of `clubLife`, regrouped by column of the desktop mega-menu. */
const ROAD_HREFS = ['/traces', '/leaderboard', '/le-club/equipement'];
const SEASON_HREFS = ['/annee', '/galerie'];

const pick = (items: NavItem[], hrefs: string[]): NavItem[] =>
  hrefs.flatMap((href) => items.filter((item) => item.href === href));

/**
 * Desktop « Le Club » mega-menu: the club pages in three balanced columns (2 · 3 · 2)
 * instead of a 2 + 5 split. Every page of `buildClubDiscover` and `clubLife` appears once.
 */
export const buildClubMenu = (groups: string): ClubMenuColumn[] => [
  { title: 'Découvrir le club', items: buildClubDiscover(groups) },
  { title: 'Sur la route', items: pick(clubLife, ROAD_HREFS) },
  { title: 'La saison', items: pick(clubLife, SEASON_HREFS) },
];

/** Signed-in member menu (account dropdown and mobile drawer). */
export const userNavigation: NavItem[] = [
  { name: 'Mon compte', description: 'Gérer mon profil', href: '/profile', icon: UserIcon },
  {
    name: 'Le Brevet',
    description: 'Apprendre le site en 11 contrôles',
    href: '/brevet',
    icon: BrevetIcon,
  },
  {
    name: 'Messages',
    description: 'Messages privés et mes avis parcours',
    href: '/messages',
    icon: EnvelopeIcon,
  },
  {
    name: 'Pass sécurité et carte',
    description: 'Licence FFBC, ICE & QR départ',
    href: '/profile/pass',
    icon: QrCodeIcon,
  },
];

export interface FooterLinkColumn {
  title: string;
  items: { name: string; href: string }[];
  /** Ends the column with the session-aware sign-in / sign-out entry (#301). */
  sessionLink?: boolean;
}

/**
 * Footer link columns, built from the Navbar menus so both list the same pages (#243).
 * The footer is the same for every visitor: role-gated entries (Admin, Retours) stay in the
 * Navbar only. The footer shows no descriptions, so the group list is not needed ('').
 */
export const footerNavigation: FooterLinkColumn[] = [
  {
    title: 'Le Club',
    items: [
      { name: 'Rejoindre le club', href: '/rejoindre' },
      { name: 'Contacter le club', href: '/contact' },
      ...buildClubDiscover(''),
      ...clubLife,
    ],
  },
  {
    title: 'Sorties et communauté',
    items: [...buildOutingsNavigation(''), ...communityNavigation],
  },
  {
    title: 'Espace membre',
    // « Se connecter » / « Se déconnecter » is added by the footer from the session.
    items: [...userNavigation],
    sessionLink: true,
  },
];

/** Routes that light up the "Le Club" menu (its mega-menu links and their sub-pages). */
export const CLUB_PATHS = ['/le-club', '/securite', '/rejoindre', '/contact', '/leaderboard', '/galerie', '/traces', '/annee'];
