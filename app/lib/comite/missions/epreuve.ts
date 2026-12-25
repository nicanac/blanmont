/**
 * « La semaine du comité »: the exam. A whole week of the club, in any order, without a hint: only the wanted result.
 * An officer meets the objectives their rights open; `spare` ones join in when that leaves too few.
 */
import { canOpenAdminPath, type MyAdminAccess } from '@/app/constants/admin-sections';
import { click, pick, type } from '@/app/lib/brevet/steps';
import { added, field, row, rows, type C, type Club, type ClubObjective, type Lesson } from '../club';
import { at, onPage, type A } from '../targets';
import { MAISON } from './maison';
import { MEMBRES } from './membres';
import { lastRide, MISTAKEN, NEXT_RIDE, present, SORTIES } from './sorties';
import { JERSEY, TRESORERIE } from './tresorerie';
import { VITRINE } from './vitrine';

const LESSONS: Record<string, Lesson> = { ...SORTIES, ...MEMBRES, ...TRESORERIE, ...VITRINE, ...MAISON };
const stepsOf = (mission: string, ...ids: string[]): A[] => LESSONS[mission].steps.filter((s) => ids.includes(s.id)).flatMap((s) => s.actions ?? []);
const doneOf = (mission: string, id: string) => LESSONS[mission].steps.find((s) => s.id === id)?.done as (c: C) => boolean;
const value = (c: C, path: string): unknown => field(c.world, path);
const LEA = 'brevet-lea';
const ELSA = 'essai-3';

export interface CommitteeObjective extends ClubObjective {
  /** Back-office page it takes: only asked to an officer who may open it. */
  opens: string;
  spare?: true;
}

export const COMMITTEE_OBJECTIVES: readonly CommitteeObjective[] = [
  {
    id: 'sondage',
    review: 'sondages',
    opens: '/admin/sondages',
    title: 'Plus personne ne peut répondre au sondage',
    text: 'Il est vendredi soir, les groupes sont faits.',
    at: '/admin/sondages',
    actions: stepsOf('sondages', 'cloturer').slice(1),
    done: (c) => rows(c.world, 'weekend-polls').length > 0 && rows(c.world, 'weekend-polls').every((p) => p.status !== 'active'),
  },
  {
    id: 'depart',
    review: 'calendrier',
    opens: '/admin/events',
    title: 'Samedi, le départ est à 12h30',
    text: 'La pluie arrive à cinq heures.',
    at: '/admin/events',
    actions: stepsOf('calendrier', 'avancer'),
    done: doneOf('calendrier', 'avancer'),
  },
  {
    id: 'depart-pointe',
    review: 'pointage',
    opens: '/admin/pointage-express',
    title: 'Karim est pointé au départ de samedi',
    text: 'Il n’avait pas répondu au sondage, il est bien là.',
    at: '/admin/pointage-express',
    actions: stepsOf('pointage', 'arrive'),
    done: doneOf('pointage', 'arrive'),
  },
  {
    id: 'annee',
    review: 'calendrier',
    opens: '/admin/events',
    spare: true,
    title: 'Une sortie de plus est au calendrier',
    text: 'Un mercredi, dans deux semaines. Le lieu vous appartient.',
    at: '/admin/events/new',
    actions: stepsOf('calendrier', 'remplir'),
    done: (c) => added(c, 'calendar-events').length > 0,
  },
  {
    id: 'carre',
    review: 'carre-vert',
    opens: '/admin/carre-vert',
    spare: true,
    title: 'Olivier Stassart n’est plus compté samedi dernier',
    text: 'Il n’a pas roulé, il l’a dit lui-même.',
    at: '/admin/carre-vert',
    actions: [...stepsOf('carre-vert', 'sortie'), ...stepsOf('carre-vert', 'retirer')],
    done: (c) => !(MISTAKEN in present(c.world, lastRide(c.mission).id)),
  },
  {
    id: 'alerte',
    review: 'notifications',
    opens: '/admin/notifications',
    title: 'Le peloton a reçu un message sur son téléphone',
    text: 'Un titre qui dit tout, et l’envoi aux membres.',
    at: '/admin/notifications',
    actions: [...stepsOf('notifications', 'ecrire'), ...stepsOf('notifications', 'envoyer')],
    done: (c) => added(c, 'push-notifications').some((n) => n.kind !== 'test'),
  },
  {
    id: 'parcours',
    review: 'traces',
    opens: '/admin/traces',
    title: 'Samedi se roule sur « Les côtes de la Dyle »',
    text: 'Le parcours est dans la bibliothèque, il attend sa sortie.',
    at: '/admin/traces',
    actions: stepsOf('traces', 'lier'),
    done: (c) => row(c.world, `calendar-events/${NEXT_RIDE()}`)?.traceId === 'brevet-dyle',
  },
  {
    id: 'cotisation',
    review: 'membres',
    opens: '/admin/members',
    title: 'La cotisation de Léa Warnier est à jour',
    text: 'Elle vient de vous montrer son virement.',
    at: `/admin/members/${LEA}/edit`,
    actions: [pick<Club>(at('#member-edit-cotisation'), 'Statut', 'À jour (payée)'), click<Club>(onPage('Enregistrer les modifications'))],
    done: (c) => value(c, `members/${LEA}/cotisation2026Status`) === 'paid',
  },
  {
    id: 'essai',
    review: 'essais',
    opens: '/admin/prospects',
    spare: true,
    title: 'Elsa Moreau a fait sa première sortie',
    text: 'Son dossier avance d’une case.',
    at: '/admin/prospects',
    actions: [
      click<Club>(at('.admin-page tbody tr:has(a[href^="mailto:elsa"]) button', 'Fiche'), (c) => c.sees(at('#mentor-captain'))),
      click<Club>(at('[role="dialog"] button', /^Sortie 1/)),
    ],
    done: (c) => value(c, `trial-requests/${ELSA}/status`) === 'ride_1',
  },
  {
    id: 'inscription',
    review: 'affiliations',
    opens: '/admin/affiliations',
    title: 'Antoine Lemaire est membre du club',
    text: 'Total confirmé, virement reçu, fiche créée depuis son bulletin.',
    at: '/admin/affiliations/bulletin-1',
    actions: [
      type<Club>(at('#aff-confirmed'), 'Total', '50'),
      click<Club>(onPage('Enregistrer le suivi'), (c) => value(c, 'affiliation-requests/bulletin-1/status') !== 'new'),
      ...stepsOf('affiliations', 'payer', 'membre'),
    ],
    done: (c) => value(c, 'affiliation-requests/bulletin-1/status') === 'converted' && Boolean(value(c, 'affiliation-requests/bulletin-1/paidAt')),
  },
  {
    id: 'message',
    review: 'contacts',
    opens: '/admin/contacts',
    title: 'Le comité sait que Claire Vermeulen a eu sa réponse',
    text: 'L’e-mail est parti de votre messagerie. Il reste à le dire aux autres.',
    at: '/admin/contacts',
    actions: [
      click<Club>(at('.admin-page tbody tr button', 'Ouvrir'), (c) => c.sees(at('dialog[open]'))),
      click<Club>(at('dialog[open] button', 'Répondu')),
    ],
    done: doneOf('contacts', 'repondre'),
  },
  {
    id: 'maillot',
    review: 'commandes',
    opens: '/admin/commandes',
    title: 'Arnaud Piette repart avec son maillot',
    text: 'Payé en billets sur le parking, et remis.',
    at: '/admin/commandes',
    actions: stepsOf('commandes', 'especes', 'remettre'),
    done: doneOf('commandes', 'remettre'),
  },
  {
    id: 'stock',
    review: 'boutique',
    opens: '/admin/equipements',
    spare: true,
    title: 'Le maillot femme est à cinq pièces en M',
    text: 'L’inventaire est fait, le carton est compté deux fois.',
    at: '/admin/equipements',
    actions: stepsOf('boutique', 'inventaire'),
    done: (c) => Number(value(c, `equipment/${JERSEY}/stock/M`)) === 5,
  },
  {
    id: 'virement',
    review: 'banque',
    opens: '/admin/commandes/banque',
    title: 'Le virement de T. Wauters a trouvé sa commande',
    text: 'Il a oublié la communication, pas le montant.',
    at: '/admin/commandes/banque',
    actions: stepsOf('banque', 'associer'),
    done: doneOf('banque', 'associer'),
  },
  {
    id: 'campagne',
    review: 'commande-groupee',
    opens: '/admin/commandes/campagnes',
    title: 'La « Commande de saison » n’accepte plus rien',
    text: 'La date est passée, le fournisseur attend la liste.',
    at: '/admin/commandes/campagnes/campaign_brevet_maillots',
    actions: stepsOf('commande-groupee', 'cloturer'),
    done: doneOf('commande-groupee', 'cloturer'),
  },
  {
    id: 'article',
    review: 'articles',
    opens: '/admin/blog',
    title: 'L’article de Marc est en ligne',
    text: '« La commande de saison est ouverte » dormait en brouillon.',
    at: '/admin/blog',
    actions: stepsOf('articles', 'publier'),
    done: doneOf('articles', 'publier'),
  },
  {
    id: 'droits',
    review: 'acces',
    opens: '/admin/acces',
    title: 'Le trésorier peut lire les statistiques',
    text: 'L’assemblée générale approche, il prépare ses chiffres.',
    at: '/admin/acces',
    actions: stepsOf('acces', 'ouvrir'),
    done: (c) => JSON.stringify(value(c, 'settings/admin-access/roles/Trésorier') ?? {}).includes('"statistics"'),
  },
];

/** Enough to ask, for an officer whose rights open one or two pages. */
const ENOUGH = 5;
export function objectivesFor(access: MyAdminAccess): CommitteeObjective[] {
  const open = COMMITTEE_OBJECTIVES.filter((o) => canOpenAdminPath(access, o.opens));
  const main = open.filter((o) => !o.spare);
  return main.length >= ENOUGH ? main : open;
}
