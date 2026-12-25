/**
 * « Le Brevet du comité » in one line per mission: a clover leaf around Blanmont, one petal per office of the club, one
 * control per entry of the back-office menu. An officer rides the petals their rights open (docs/brevet.md).
 * The lessons themselves are in app/lib/comite/missions/.
 */
import data from '@/app/data/brevet-comite.json';
import { makeRoute, type Route, type RouteData } from '@/app/lib/brevet/course';
import type { CommitteeCard, PetalId } from './cards';

export * from './cards';

export interface Petal {
  id: PetalId;
  /** What this office looks after. */
  title: string;
  /** Who usually rides it. */
  office: string;
  text: string;
  route: Route;
}

const routes = data as unknown as Record<PetalId, RouteData>;
const petal = (id: PetalId, title: string, office: string, text: string): Petal => ({ id, title, office, text, route: makeRoute(routes[id]) });

export const PETALS: readonly Petal[] = [
  petal('prologue', 'Prendre ses marques', 'Tout le comité', 'Le tour du propriétaire : le tableau de bord, le menu, la recherche.'),
  petal('sorties', 'Les sorties', 'Capitaine de route', 'De la question du lundi au pointage du samedi : la semaine du peloton.'),
  petal('membres', 'Les membres', 'Secrétaire', 'De la première demande à la fiche du membre : personne ne se perd en route.'),
  petal('tresorerie', 'La trésorerie', 'Trésorier', 'Le stock, les commandes et les virements : chaque euro retrouve son maillot.'),
  petal('vitrine', 'La vitrine', 'Communication', 'Ce que le club montre : les articles, les photos, la page d’accueil.'),
  petal('maison', 'La maison', 'Administrateur', 'Ce qui fait tourner le site : les remarques, les chiffres, les droits.'),
];
export const petalOf = (id: PetalId): Petal => PETALS.find((p) => p.id === id) as Petal;

/** The control of a card on its petal, with the village's own facts. */
export const placeOf = (m: Pick<CommitteeCard, 'petal' | 'control'>): Route['controls'][number] => petalOf(m.petal).route.controls[m.control];
