/**
 * The missions of « Le Brevet du comité », one per entry of the back-office menu, without their roads: light enough for
 * the header of every back-office page. The petals are in catalogue.ts, the lessons in missions/ (docs/brevet.md).
 */
import type { MissionCard } from '@/app/lib/brevet/catalogue';
import { canOpenAdminPath, type MyAdminAccess } from '@/app/constants/admin-sections';

export const PETAL_IDS = ['prologue', 'sorties', 'membres', 'tresorerie', 'vitrine', 'maison'] as const;
export type PetalId = (typeof PETAL_IDS)[number];

export interface CommitteeCard extends MissionCard {
  petal: PetalId;
  /** Back-office page of the mission: whoever may open it rides the mission. */
  opens: string;
}

/** `act` only says how soon the coach points at the next thing: 3 lets the officer look first. */
const card = (petal: PetalId, control: number, act: 1 | 3, id: string, opens: string, minutes: number, title: string, promise: string, alsoTeaches: string[] = []): CommitteeCard => ({
  id,
  petal,
  control,
  act,
  opens,
  minutes,
  title,
  promise,
  teaches: [opens, ...alsoTeaches],
});

export const COMMITTEE_CATALOGUE: readonly CommitteeCard[] = [
  card('prologue', 1, 1, 'tableau-de-bord', '/admin', 3, 'Se repérer dans l’administration', 'Voir ce qui vous attend, et ouvrir n’importe quelle page en trois lettres.'),

  card('sorties', 1, 1, 'sondages', '/admin/sondages', 3, 'Lancer le sondage du week-end', 'Ouvrir le sondage, lire les réponses et le clôturer.'),
  card('sorties', 2, 1, 'calendrier', '/admin/events', 4, 'Tenir le calendrier', 'Ajouter une sortie, lui donner un parcours, la déplacer.', ['/admin/events/new', '/admin/events/prefill', '/admin/events/planning', '/admin/events/import']),
  card('sorties', 3, 3, 'traces', '/admin/traces', 4, 'Gérer les parcours GPS', 'Retrouver un parcours, corriger sa fiche, en ajouter un.', ['/admin/add-trace', '/admin/traces/planificateur']),
  card('sorties', 4, 3, 'notifications', '/admin/notifications', 2, 'Prévenir le peloton', 'Envoyer un message sur les téléphones, aux bonnes personnes.'),
  card('sorties', 5, 3, 'pointage', '/admin/pointage-express', 3, 'Pointer au départ', 'Pointer le peloton en une minute, le samedi, sur votre téléphone.'),
  card('sorties', 6, 3, 'carre-vert', '/admin/carre-vert', 3, 'Tenir le Carré Vert', 'Corriger une présence oubliée et lire le classement de la saison.', ['/admin/carre-vert/import']),

  card('membres', 1, 1, 'membres', '/admin/members', 4, 'Tenir le fichier des membres', 'Créer une fiche, encaisser une cotisation, retrouver un contact d’urgence.', ['/admin/members/new', '/admin/members/photos']),
  card('membres', 2, 1, 'essais', '/admin/prospects', 3, 'Accueillir un essai', 'Suivre un curieux de sa première sortie à son inscription.'),
  card('membres', 3, 3, 'affiliations', '/admin/affiliations', 4, 'Traiter un bulletin d’affiliation', 'Valider un bulletin, noter le paiement, créer le membre.', ['/admin/affiliations/formulaire']),
  card('membres', 4, 3, 'contacts', '/admin/contacts', 2, 'Répondre aux messages', 'Lire, noter, répondre : plus un message sans suite.'),
  card('membres', 5, 3, 'groupes', '/admin/groupes', 2, 'Nommer les groupes', 'Changer le nom d’un groupe partout sur le site, d’un seul endroit.'),

  card('tresorerie', 1, 1, 'boutique', '/admin/equipements', 3, 'Tenir le stock', 'Mettre à jour les tailles et retirer un article de la vente.', ['/admin/equipements/new', '/admin/equipements/inventaire', '/admin/equipements/previsions']),
  card('tresorerie', 2, 1, 'commandes', '/admin/commandes', 3, 'Suivre les commandes', 'Marquer une commande payée, puis remise au membre.'),
  card('tresorerie', 3, 3, 'commande-groupee', '/admin/commandes/campagnes', 4, 'Mener une commande groupée', 'Ouvrir une campagne, la clôturer, et sortir la liste du fournisseur.', ['/admin/commandes/campagnes/historique']),
  card('tresorerie', 4, 3, 'banque', '/admin/commandes/banque', 3, 'Rapprocher la banque', 'Donner à chaque virement sa commande.', ['/admin/commandes/paiements']),

  card('vitrine', 1, 1, 'articles', '/admin/blog', 4, 'Publier un article', 'Écrire, relire, publier, et corriger après coup.', ['/admin/blog/new']),
  card('vitrine', 2, 1, 'galeries', '/admin/galerie', 3, 'Publier un album photo', 'Mettre les photos d’une sortie en ligne.'),
  card('vitrine', 3, 3, 'accueil', '/admin/hero', 3, 'Changer la bannière d’accueil', 'Choisir ce que voit d’abord celui qui arrive sur le site.'),

  card('maison', 1, 1, 'retours', '/admin/retours', 2, 'Répondre aux remarques', 'Lire une remarque sur le site, y répondre et la classer.'),
  card('maison', 2, 1, 'statistiques', '/admin/statistics', 2, 'Lire les chiffres du club', 'Voir en une page si la saison va bien.'),
  card('maison', 3, 3, 'journal', '/admin/logs', 3, 'Lire le journal d’activité', 'Savoir qui a fait quoi, et marquer ce qui a été vérifié.'),
  card('maison', 4, 3, 'acces', '/admin/acces', 3, 'Ouvrir des droits', 'Donner à un officier les pages dont il a besoin, rien de plus.'),
  card('maison', 5, 3, 'parametres', '/admin/settings', 2, 'Régler le site', 'Allumer et couper les outils du site.'),
];

export const committeeCardOf = (id: string): CommitteeCard | undefined => COMMITTEE_CATALOGUE.find((m) => m.id === id);

/** The missions of this officer: the pages they can open in the real back office. */
export const cardsFor = (access: MyAdminAccess): CommitteeCard[] => COMMITTEE_CATALOGUE.filter((m) => canOpenAdminPath(access, m.opens));

/** The mission that teaches a back-office page: the closest address wins, and the dashboard only stands for itself. */
export function committeeMissionFor(pathname: string): CommitteeCard | undefined {
  const path = pathname.replace(/(.)\/+$/, '$1');
  const near = COMMITTEE_CATALOGUE.flatMap((m) =>
    m.teaches.filter((page) => path === page || (page !== '/admin' && path.startsWith(`${page}/`))).map((page) => ({ m, length: page.length }))
  );
  return near.sort((a, b) => b.length - a.length)[0]?.m;
}
