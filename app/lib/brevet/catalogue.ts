/**
 * The eleven missions in one line each: what the logbook, the site header and the page hints show without loading
 * the lessons themselves (app/lib/brevet/missions/). Their order is the order of the road.
 */
export interface MissionCard {
  id: string;
  /** Village of the control: index in app/data/brevet-route.json. */
  control: number;
  act: 1 | 2 | 3;
  title: string;
  /** What the person can do afterwards. */
  promise: string;
  minutes: number;
  /** The pages of the site this mission teaches: the « S’entraîner » link of their header comes here. */
  teaches: string[];
}

export const ACTS: Record<MissionCard['act'], string> = {
  1: 'Prendre le départ',
  2: 'Rouler avec le peloton',
  3: 'Faire vivre le club',
};

export const CATALOGUE: readonly MissionCard[] = [
  {
    id: 'se-reperer',
    control: 1,
    act: 1,
    title: 'Se repérer sur le site',
    promise: 'Trouver n’importe quelle page en deux gestes, et revenir à l’accueil.',
    minutes: 2,
    teaches: [],
  },
  {
    id: 'profil',
    control: 2,
    act: 1,
    title: 'Compléter son profil',
    promise: 'Enregistrer votre GSM, votre groupe et la personne à appeler en cas d’accident.',
    minutes: 3,
    teaches: ['/profile'],
  },
  {
    id: 'pass',
    control: 3,
    act: 1,
    title: 'Se faire pointer au départ',
    promise: 'Montrer votre QR code au capitaine, et retrouver votre fiche d’urgence.',
    minutes: 2,
    teaches: ['/profile/pass'],
  },
  {
    id: 'sondage',
    control: 4,
    act: 2,
    title: 'Répondre au sondage du week-end',
    promise: 'Annoncer vos sorties en dix secondes, et changer d’avis sans prévenir personne.',
    minutes: 3,
    teaches: ['/sondage'],
  },
  {
    id: 'calendrier',
    control: 5,
    act: 2,
    title: 'Préparer sa sortie',
    promise: 'Voir l’heure, le parcours et qui vient, puis recevoir les sorties dans votre agenda.',
    minutes: 3,
    teaches: ['/calendrier'],
  },
  {
    id: 'parcours',
    control: 6,
    act: 2,
    title: 'Trouver un parcours',
    promise: 'Choisir une boucle selon la distance ou l’envie, et l’envoyer sur votre compteur.',
    minutes: 3,
    teaches: ['/traces'],
  },
  {
    id: 'signes',
    control: 7,
    act: 2,
    title: 'Comprendre les annonces du peloton',
    promise: 'Lire les gestes et les cris du groupe avant de rouler dedans.',
    minutes: 3,
    teaches: ['/securite'],
  },
  {
    id: 'apres-sortie',
    control: 8,
    act: 3,
    title: 'Raconter la sortie',
    promise: 'Voter pour le coureur du jour et noter le parcours que vous venez de faire.',
    minutes: 3,
    teaches: [],
  },
  {
    id: 'carre-vert',
    control: 9,
    act: 3,
    title: 'Suivre son Carré Vert',
    promise: 'Lire votre assiduité et savoir ce qui fait gagner un carré.',
    minutes: 2,
    teaches: ['/leaderboard'],
  },
  {
    id: 'messages',
    control: 10,
    act: 3,
    title: 'Écrire à un membre',
    promise: 'Répondre à un message et en commencer un, sans demander de numéro.',
    minutes: 2,
    teaches: ['/messages'],
  },
  {
    id: 'equipement',
    control: 11,
    act: 3,
    title: 'Commander sa tenue',
    promise: 'Choisir la bonne taille, commander et savoir comment payer.',
    minutes: 3,
    teaches: ['/le-club/equipement'],
  },
];

export const cardOf = (id: string): MissionCard | undefined => CATALOGUE.find((m) => m.id === id);

/** The mission that teaches a page of the site: the page itself first, then the longest address above it. */
export function missionFor(pathname: string): MissionCard | undefined {
  const reach = (m: MissionCard): number =>
    Math.max(0, ...m.teaches.filter((t) => pathname === t || pathname.startsWith(`${t}/`)).map((t) => t.length));
  return CATALOGUE.reduce<MissionCard | undefined>((best, m) => (reach(m) > (best ? reach(best) : 0) ? m : best), undefined);
}
