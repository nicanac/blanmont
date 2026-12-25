/** « La trésorerie »: the treasurer's week, where every euro finds its jersey. */
import { click, look, pick, type } from '@/app/lib/brevet/steps';
import { addDaysIso, brusselsTodayIso } from '@/app/lib/poll-selection';
import { formatRideDay } from '@/app/utils/format';
import { added, field, type C, type Club, type Lesson } from '../club';
import { at, onPage } from '../targets';

const value = (path: string) => (c: C): unknown => field(c.world, path);
/** Same id as in practice-club/club.ts, which only the server loads. */
const CAMPAIGN = 'campaign_brevet_maillots';
export const JERSEY = 'MaiManLonFE';
/** A size nobody will ever wear again, kept to show what the switch does. */
const OLD_JACKET = 'VesteFE';
/** Paid in cash on Saturday, taken from the stock. */
const CASH = 'order_6';
const orderRow = (name: string, action: string) => at(`.admin-page li:has(button[aria-label="Supprimer la commande de ${name}"]) button`, action);
const closing = (): string => `${addDaysIso(brusselsTodayIso(new Date()), 45)}T20:00`;
const THOMAS = 'virement-3';
const ELISE = 'virement-2';
const campaignPage = `/admin/commandes/campagnes/${CAMPAIGN}`;

export const TRESORERIE: Record<string, Lesson> = {
  boutique: {
    start: '/admin/equipements',
    intro: 'La boutique vend ce que ce catalogue annonce. Un stock faux, c’est un membre qui a payé un maillot que vous n’avez pas.',
    steps: [
      {
        id: 'inventaire',
        title: 'Vous avez recompté l’armoire',
        text: 'Il reste cinq maillots femme en M, pas trois. Ouvrez l’article avec le crayon, mettez **5** au **Stock par taille** du M, puis **Enregistrer**.',
        why: 'Une commande prise dans le stock le diminue toute seule, une annulation le remonte. Ne touchez à ces chiffres qu’après un inventaire.',
        at: '/admin/equipements',
        actions: [
          click<Club>(at(`.admin-page a[href="/admin/equipements/${JERSEY}/edit"]`), (c) => c.path.endsWith('/edit')),
          type<Club>(at('#stock-M'), 'Stock taille M', '5', true),
          click<Club>(onPage('Enregistrer')),
        ],
        done: (c) => Number(value(`equipment/${JERSEY}/stock/M`)(c)) !== Number(field(c.before, `equipment/${JERSEY}/stock/M`)),
      },
      {
        id: 'retirer',
        title: 'La veste femme s’arrête',
        text: 'Le fabricant ne la fait plus. Ouvrez sa fiche, coupez **Visible à la commande**, puis **Enregistrer**.',
        why: 'Ne supprimez pas un article déjà commandé : sa fiche porte le stock et les photos. Coupé, il quitte la boutique et peut y revenir.',
        at: '/admin/equipements',
        actions: [
          click<Club>(at(`.admin-page a[href="/admin/equipements/${OLD_JACKET}/edit"]`), (c) => c.path.endsWith('/edit')),
          click<Club>(at('.admin-page button[role="switch"]', 'Visible à la commande'), (c) => c.sees(at('.admin-page button[role="switch"][aria-checked="false"]'))),
          click<Club>(onPage('Enregistrer')),
        ],
        done: (c) => value(`equipment/${OLD_JACKET}/isAvailable`)(c) === false,
      },
      {
        id: 'liste',
        title: 'Tout le catalogue d’un regard',
        text: 'Une pastille verte par taille en stock, un état par article : **En stock**, **Épuisé** ou **Masqué**. La veste femme vient de changer.',
        at: '/admin/equipements',
        actions: [look<Club>(at('#equipements-grid-section'))],
      },
    ],
    questions: [
      {
        id: 'comite-boutique-commande',
        ask: 'Un membre achète un maillot en stock. Devez-vous corriger le stock ?',
        options: ['Non, il baisse tout seul', 'Oui, à chaque vente', 'Oui, à la remise'],
        answer: 0,
        because: 'Le stock suit les commandes et les annulations. Le corriger en plus compterait la vente deux fois.',
      },
      {
        id: 'comite-boutique-retrait',
        ask: 'Comment arrêter de vendre un article ?',
        options: ['Couper « Visible à la commande »', 'Le supprimer', 'Mettre son prix à zéro'],
        answer: 0,
        because: 'La fiche, ses photos et son stock restent. Il suffira de rallumer l’interrupteur.',
      },
    ],
    keep: ['Le stock se corrige après un inventaire, jamais après une vente.', 'Masquer plutôt que supprimer.', 'La référence Gobik doit être exacte : elle sert à commander.'],
  },

  commandes: {
    start: '/admin/commandes',
    intro: 'Un maillot a trois vies ici : commandé, payé, remis. Le registre dit où en est chacun, et le membre voit la même chose sur son profil.',
    steps: [
      {
        id: 'registre',
        title: 'Qui doit quoi ?',
        text: 'Filtrez avec **En attente de paiement**. Chaque ligne montre le montant et la communication que le membre a reçue.',
        at: '/admin/commandes',
        actions: [click<Club>(at('.admin-page button[aria-pressed]', /^En attente de paiement/), (c) => c.sees(at('.admin-page button[aria-pressed="true"]', /^En attente de paiement/)))],
        done: (c) => c.sees(at('.admin-page button[aria-pressed="true"]', /^En attente de paiement/)),
      },
      {
        id: 'especes',
        title: 'Arnaud vous tend 83 €',
        text: 'Samedi, au départ, en billets. Sur sa ligne, cliquez sur **Marquer payé**.',
        why: 'Ce bouton est pour l’argent reçu en main propre. Un virement, lui, se note par la page Banque, qui garde la trace du compte.',
        at: '/admin/commandes',
        actions: [click<Club>(orderRow('Arnaud Piette', 'Marquer payé'))],
        done: (c) => value(`equipment-orders/${CASH}/status`)(c) !== 'pending',
      },
      {
        id: 'remettre',
        title: 'Son maillot est dans votre coffre',
        text: 'Affichez de nouveau **Toutes** les commandes, puis cliquez sur **Remis** à la ligne d’Arnaud. Pour lui, c’est terminé.',
        why: 'Faites-le au moment où vous donnez l’article, sur votre téléphone. Une semaine plus tard, plus personne ne sait.',
        at: '/admin/commandes',
        actions: [
          click<Club>(at('.admin-page button[aria-pressed]', /^Toutes/), (c) => c.sees(orderRow('Arnaud Piette', 'Remis'))),
          click<Club>(orderRow('Arnaud Piette', 'Remis')),
        ],
        done: (c) => value(`equipment-orders/${CASH}/status`)(c) === 'delivered',
      },
      {
        id: 'annuler',
        title: 'Et si un membre renonce ?',
        text: '**Annuler** garde la ligne et rend l’article au stock. La corbeille efface tout, sans trace : gardez-la pour une commande faite par erreur.',
        why: 'Annuler une commande payée ne rembourse personne. Le virement de retour part de la banque du club, à la main.',
        at: '/admin/commandes',
        actions: [look<Club>(orderRow('Thomas Wauters', 'Annuler'))],
      },
    ],
    questions: [
      {
        id: 'comite-commandes-virement',
        ask: 'Un membre a payé par virement. Où le noter ?',
        options: ['Dans Banque, en important l’extrait', 'Avec « Marquer payé »', 'Dans sa fiche de membre'],
        answer: 0,
        because: 'L’import reconnaît la communication et note la commande payée. Vous gardez le lien entre l’argent et l’article.',
      },
      {
        id: 'comite-commandes-rembourser',
        ask: 'Vous annulez une commande déjà payée. Que reste-t-il à faire ?',
        options: ['Rembourser depuis la banque du club', 'Rien, le site rembourse', 'Supprimer la ligne'],
        answer: 0,
        because: 'Le site ne touche jamais à l’argent. Il vous le rappelle avant d’annuler.',
      },
    ],
    keep: ['Commandé, payé, remis.', 'Espèces : « Marquer payé ». Virement : « Banque ».', 'Annuler ne rembourse pas.'],
  },

  'commande-groupee': {
    start: '/admin/commandes/campagnes',
    intro: 'Deux fois par an, le club commande chez Gobik pour tout le monde. Un titre, une date, et la boutique s’ouvre. À la fin, vous avez la liste exacte des tailles, sans un seul message à compter.',
    steps: [
      {
        id: 'ouvrir',
        title: 'Ouvrez la commande d’hiver',
        text: 'En bas de la page : un **Titre**, une **Date de clôture**, l’article coché, puis **Créer la commande groupée**.',
        why: 'Choisissez la clôture deux jours après la paie, un dimanche soir. La veille, vous relancerez ceux qui n’ont pas payé.',
        at: '/admin/commandes/campagnes',
        actions: [
          type<Club>(at('#campaign-title'), 'Titre', 'Vestes d’hiver'),
          { do: 'type', on: at('#campaign-closes'), label: 'Date de clôture', value: closing, says: () => `${formatRideDay(closing().slice(0, 10))}, 20:00` },
          click<Club>(at('.admin-page fieldset input[type="checkbox"]', 'Veste Homme')),
          click<Club>(onPage('Créer la commande groupée')),
        ],
        done: (c) => added(c, 'equipment-campaigns').length > 0,
      },
      {
        id: 'impayes',
        title: 'Celle de la saison se termine',
        text: 'Ouvrez **Commande de saison**. L’encadré nomme ceux qui n’ont pas payé : leurs maillots ne sont pas dans le tableau des tailles.',
        why: 'C’est voulu. Le club n’avance pas l’argent d’un maillot que personne n’a payé.',
        at: '/admin/commandes/campagnes',
        actions: [click<Club>(at(`.admin-page a[href="${campaignPage}"]`), (c) => c.path === campaignPage)],
        done: (c) => c.path === campaignPage,
      },
      {
        id: 'cloturer',
        title: 'Fermez les commandes',
        text: 'Les relances sont faites. Cliquez sur **Clôturer la commande** : la boutique n’accepte plus rien pour cette campagne.',
        at: campaignPage,
        actions: [click<Club>(onPage('Clôturer la commande'))],
        done: (c) => value(`equipment-campaigns/${CAMPAIGN}/status`)(c) !== 'open',
      },
      {
        id: 'liste-fournisseur',
        title: 'La liste pour Gobik',
        text: 'Cliquez sur **Exporter CSV** : un fichier avec la référence, la taille et la quantité de chaque article. Vous l’envoyez tel quel.',
        at: campaignPage,
        actions: [click<Club>(onPage('Exporter CSV'))],
        done: (c) => c.left.some((o) => o.kind === 'download'),
      },
      {
        id: 'commander',
        title: 'C’est commandé',
        text: 'La liste est partie chez le fournisseur : cliquez sur **Marquer commandée chez Gobik**. Les membres voient leur commande avancer.',
        why: 'À l’arrivée du colis, « Marquer reçue » ajoutera au stock les pièces du club. Puis **Remis**, au nom de chacun, au départ d’une sortie.',
        at: campaignPage,
        actions: [click<Club>(onPage('Marquer commandée chez Gobik'))],
        done: (c) => value(`equipment-campaigns/${CAMPAIGN}/status`)(c) === 'ordered',
      },
    ],
    questions: [
      {
        id: 'comite-groupee-impaye',
        ask: 'Thomas a commandé mais pas payé. Son maillot est-il dans la liste du fournisseur ?',
        options: ['Non, seules les commandes payées comptent', 'Oui, il paiera à la livraison', 'Oui, avec une remarque'],
        answer: 0,
        because: 'Relancez avant de clôturer. Après, il faudra attendre la prochaine campagne ou prendre une pièce du stock.',
      },
      {
        id: 'comite-groupee-stock',
        ask: 'Vous voulez cinq vestes de réserve pour le club. Où les demander ?',
        options: ['Dans les unités supplémentaires, en ouvrant la campagne', 'En commandant à votre nom', 'Dans le stock de l’article'],
        answer: 0,
        because: 'Elles s’ajoutent à la liste du fournisseur, et rejoignent le stock quand vous marquez la commande reçue.',
      },
    ],
    keep: ['La veille de la clôture : dernier import bancaire, puis relances.', 'Un impayé n’est pas commandé.', 'Ouverte, clôturée, commandée, reçue.'],
  },

  banque: {
    start: '/admin/commandes/banque',
    intro: 'Chaque commande porte une communication unique. Vous déposez l’extrait de la banque, le site reconnaît les virements tout seul. Il ne vous reste que les distraits.',
    steps: [
      {
        id: 'extrait',
        title: 'Une fois par semaine, un fichier',
        text: 'Demandez à votre banque l’extrait au format **CODA** et déposez-le ici. Le même fichier déposé deux fois ne compte qu’une fois.',
        why: 'Le format CODA doit parfois être activé par la banque : demandez-le une bonne fois.',
        at: '/admin/commandes/banque',
        actions: [look<Club>(at('#coda-file'))],
      },
      {
        id: 'associer',
        title: 'Thomas a écrit ce qu’il voulait',
        text: 'Son virement dit « Maillot Thomas taille L », sans la communication. Choisissez sa commande dans la liste, puis **Associer à une commande**.',
        why: 'Le tableau compare le montant, la référence et le nom. Lisez-le : associer note la commande payée, quel que soit le montant.',
        at: '/admin/commandes/banque',
        actions: [
          pick<Club>(at(`#assign-${THOMAS}`), 'Commande', 'Thomas Wauters'),
          click<Club>(at(`.admin-page li:has(#assign-${THOMAS}) button`, 'Associer à une commande')),
        ],
        done: (c) => value(`bank-transactions/${THOMAS}/status`)(c) === 'matched',
      },
      {
        id: 'manque',
        title: 'Il manque 13 € à Élise',
        text: 'Elle a versé 70 € pour une commande de 83 €. N’associez pas : écrivez-lui, et attendez le complément.',
        why: '**Ignorer** sert aux virements qui ne sont pas des commandes, comme une cotisation. Il ne se défait pas.',
        at: '/admin/commandes/banque',
        actions: [look<Club>(at(`#assign-${ELISE}`))],
      },
      {
        id: 'compte',
        title: 'Le compte que voient les membres',
        text: 'Ouvrez **Paiements**, en haut. Le bénéficiaire, l’IBAN et le délai fabriquent le QR code que chaque membre scanne.',
        why: 'Après chaque changement, scannez le QR code de test avec votre propre application, vérifiez tout, puis annulez. Une faute ici envoie l’argent ailleurs.',
        at: '/admin/commandes/banque',
        actions: [click<Club>(at('.admin-page nav a[href="/admin/commandes/paiements"]'), (c) => c.path === '/admin/commandes/paiements')],
        done: (c) => c.path === '/admin/commandes/paiements',
      },
    ],
    questions: [
      {
        id: 'comite-banque-double',
        ask: 'Vous avez déjà importé cet extrait hier. Que se passe-t-il si vous recommencez ?',
        options: ['Rien n’est compté deux fois', 'Les commandes sont payées en double', 'Le fichier est refusé'],
        answer: 0,
        because: 'Les opérations connues sont reconnues et laissées de côté. Dans le doute, réimportez.',
      },
      {
        id: 'comite-banque-cotisation',
        ask: 'Un virement de 50 € porte la communication « Cotisation ». Que faites-vous ?',
        options: ['Vous le notez sur l’affiliation, puis « Ignorer » ici', 'Vous l’associez à une commande de 50 €', 'Vous le laissez dans la liste'],
        answer: 0,
        because: 'Ce n’est pas une commande. Vérifiez deux fois avant d’ignorer : ce geste ne se défait pas.',
      },
      {
        id: 'comite-banque-moins',
        ask: 'Le virement est trop petit, et vous l’associez quand même. Que devient la commande ?',
        options: ['Elle est notée payée, malgré la différence', 'Elle reste en attente', 'Le site réclame le reste'],
        answer: 0,
        because: 'Le site vous fait confiance. Contactez le membre d’abord.',
      },
    ],
    keep: ['Un extrait CODA par semaine.', 'Montant, référence, nom : lire avant d’associer.', 'Ignorer ne se défait pas.'],
  },
};
