/** « La maison »: what keeps the site running, for the administrators. */
import { click, look, type } from '@/app/lib/brevet/steps';
import { field, rows, type C, type Club, type Lesson, type Row } from '../club';
import { at, inDialog, onPage } from '../targets';

const MATRIX = 'settings/admin-access';
/** The journal is kept month by month. */
const logs = (club: Club): Row[] => rows(club, 'activity-logs').flatMap((month) => rows(club, `activity-logs/${month.id}`));
const logOf = (club: Club, category: string): Row | undefined => logs(club).find((l) => l.category === category);
const review = (c: C, status: string): boolean => logs(c.world).some((l) => (l.review as { status?: string } | undefined)?.status === status);
const matrixText = (club: Club): string => JSON.stringify(field(club, MATRIX) ?? {});
const REMARK = 'practice-issues/12';
const statsTab = (name: string) => at('.admin-page button, .admin-page [role="tab"]', name);

export const MAISON: Record<string, Lesson> = {
  retours: {
    start: '/admin/retours',
    intro: 'Un membre voit un bouton caché, il l’entoure et il écrit une phrase. Sa remarque arrive ici, avec la page et la taille de son écran. Il a pris une minute pour vous aider : répondez-lui.',
    steps: [
      {
        id: 'ouvrir',
        title: 'Lisez la remarque de Nadia',
        text: 'Cliquez sur la carte « Le bouton du parcours est caché ». Sa phrase, la page et son écran sont là.',
        why: 'Si vous avez le même souci, touchez **+1**. Plus il y en a, plus c’est urgent.',
        at: '/admin/retours',
        actions: [click<Club>(onPage(/Le bouton du parcours est caché/, 'button'))],
        done: (c) => c.sees(inDialog('Marquer résolu')),
      },
      {
        id: 'repondre',
        title: 'Répondez et classez',
        text: 'Écrivez une phrase, puis cliquez sur **Marquer résolu**. Votre réponse est signée de votre prénom.',
        why: '**Écarter** dit que ce ne sera pas fait. **Répondre seulement** pose une question et laisse la remarque ouverte.',
        at: '/admin/retours',
        actions: [
          click<Club>(onPage(/Le bouton du parcours est caché/, 'button'), (c) => c.sees(inDialog('Marquer résolu'))),
          type<Club>(at('dialog[open] textarea'), 'Réponse', 'Merci Nadia : le bouton est remonté, il se voit maintenant sur tous les téléphones.'),
          click<Club>(inDialog('Marquer résolu')),
        ],
        done: (c) => field(c.world, `${REMARK}/state`) === 'closed',
      },
    ],
    questions: [
      {
        id: 'comite-retours-public',
        ask: 'Qui peut lire les remarques et leurs captures ?',
        options: ['Tout le monde : elles sont publiques', 'Le comité seulement', 'Seulement leur auteur'],
        answer: 0,
        because: 'Elles sont rangées dans un espace ouvert à tous. Jamais de nom de famille, de téléphone ni d’adresse, dans la remarque comme dans la réponse.',
      },
      {
        id: 'comite-retours-question',
        ask: 'Vous ne comprenez pas une remarque. Quel bouton ?',
        options: ['Répondre seulement', 'Écarter', 'Marquer résolu'],
        answer: 0,
        because: 'La remarque reste ouverte pendant que vous attendez la réponse.',
      },
    ],
    keep: ['Une réponse courte vaut mieux qu’un silence.', 'Résolu, écarté, ou une question.', 'Tout est public : ni nom de famille, ni téléphone.'],
  },

  statistiques: {
    start: '/admin/statistics',
    intro: '« Combien étions-nous, en moyenne, cette année ? » La question revient à chaque assemblée générale. La réponse est ici, et elle ne vaut que ce que valent vos pointages.',
    steps: [
      {
        id: 'saison',
        title: 'La saison en cinq volets',
        text: 'Le premier volet montre l’affluence, mois par mois. En haut, vous choisissez la saison. Rien ne se modifie sur cette page : essayez tout.',
        why: 'Une sortie jamais pointée ne compte pas. Un chiffre vous étonne ? Regardez d’abord le Carré Vert.',
        at: '/admin/statistics',
        actions: [look<Club>(at('#year-select'))],
      },
      {
        id: 'assiduite',
        title: 'Qui roule, et combien',
        text: 'Ouvrez **Carré Vert & Assiduité** : le podium, les paliers de l’or au peloton, et le classement complet.',
        at: '/admin/statistics',
        actions: [click<Club>(statsTab('Carré Vert & Assiduité'), (c) => c.sees(at('.admin-page [aria-selected="true"], .admin-page [aria-pressed="true"], .admin-page [aria-current]', /Carré Vert & Assiduité/)))],
        done: (c) => c.sees(at('.admin-page [aria-selected="true"], .admin-page [aria-pressed="true"], .admin-page [aria-current]', /Carré Vert & Assiduité/)),
      },
      {
        id: 'bilan',
        title: 'L’assemblée générale est prête',
        text: 'Ouvrez **Bilan AG & Synthèse**, puis cliquez sur **Imprimer**. Dans la fenêtre d’impression, « Enregistrer au format PDF » donne un fichier à envoyer.',
        why: '**Présenter** affiche le même rapport en grand, pour le projecteur de la salle.',
        at: '/admin/statistics',
        actions: [
          click<Club>(statsTab('Bilan AG & Synthèse'), (c) => c.sees(onPage('Imprimer'))),
          click<Club>(onPage('Imprimer')),
        ],
        done: (c) => c.left.some((o) => o.kind === 'print'),
      },
    ],
    questions: [
      {
        id: 'comite-stats-zero',
        ask: 'Une sortie de mars affiche zéro présent, alors que vous étiez quinze. Pourquoi ?',
        options: ['Elle n’a jamais été pointée', 'Le site a perdu les données', 'Il pleuvait'],
        answer: 0,
        because: 'Rouvrez-la dans le Carré Vert, pointez les présents : les statistiques suivent aussitôt.',
      },
      {
        id: 'comite-stats-peloton',
        ask: 'Que compte un « kilomètre-peloton » ?',
        options: ['Les kilomètres de tous les présents, additionnés', 'La longueur du peloton', 'Les kilomètres du parcours'],
        answer: 0,
        because: 'Dix cyclistes sur 60 km font 600 kilomètres-peloton. C’est le chiffre qui plaît en assemblée.',
      },
    ],
    keep: ['Des statistiques justes commencent au pointage.', 'Avant l’assemblée : pointer, choisir la saison, imprimer.', 'Rien ne se casse sur cette page.'],
  },

  journal: {
    start: '/admin/logs',
    intro: 'Qui a changé cette fiche ? Ce membre arrive-t-il à se connecter ? Le journal le sait. Il sert à dépanner et à protéger le site, jamais à surveiller quelqu’un.',
    steps: [
      {
        id: 'alerte',
        title: 'Un accès refusé',
        text: 'Quelqu’un a tenté d’ouvrir une page de l’administration. Une fois, c’est une erreur. Trouvez la ligne « Accès refusé » et touchez le drapeau : elle devient **Signalé**.',
        why: 'Une série de refus en quelques minutes, c’est autre chose : prévenez le webmaster.',
        at: '/admin/logs',
        actions: [click<Club>(at('.admin-page button[title="Signaler pour enquête"]', (c) => `Signaler « ${String(logOf(c.world, 'security')?.title)} » pour enquête`))],
        done: (c) => review(c, 'flagged'),
      },
      {
        id: 'examiner',
        title: 'Rien à dire sur celle-ci',
        text: 'Marc s’est connecté, tout va bien. Touchez la coche de sa ligne : **Examiné**. Les autres administrateurs ne la reliront pas.',
        at: '/admin/logs',
        actions: [click<Club>(at('.admin-page button[title="Marquer comme examiné"]', (c) => `Marquer « ${String(logOf(c.world, 'auth')?.title)} » comme examiné`))],
        done: (c) => review(c, 'reviewed'),
      },
      {
        id: 'chercher',
        title: 'Retrouvez une personne',
        text: 'Tapez **Nadia** dans la recherche. Pour « elle n’arrive pas à se connecter », regardez la catégorie « Connexion » : l’échec y est écrit, avec sa raison.',
        at: '/admin/logs',
        actions: [type<Club>(at('.admin-page input[aria-label="Rechercher dans la file de modération"]'), 'Recherche', 'Nadia')],
        done: (c) => c.sees(at('.admin-page input[aria-label="Rechercher dans la file de modération"]:not(:placeholder-shown)')),
      },
      {
        id: 'purger',
        title: 'Le bouton à ne pas toucher trop vite',
        text: '**Purger (>90j)** efface pour de bon ce qui a plus de trois mois. Cliquez d’abord sur **Exporter CSV** si le comité veut en garder la trace.',
        at: '/admin/logs',
        actions: [look<Club>(onPage(/Purger/))],
      },
    ],
    questions: [
      {
        id: 'comite-journal-usage',
        ask: 'Un officier veut savoir à quelle heure un membre lit le site. Est-ce un bon usage du journal ?',
        options: ['Non, il sert à dépanner et à protéger', 'Oui, tout est écrit dedans', 'Oui, avec l’accord du président'],
        answer: 0,
        because: 'Ces lignes parlent de personnes. On les ouvre pour résoudre un problème, puis on les referme.',
      },
      {
        id: 'comite-journal-refus',
        ask: 'Dix accès refusés en deux minutes, venus d’un visiteur. Que faites-vous ?',
        options: ['Vous signalez et prévenez le webmaster', 'Vous purgez le journal', 'Rien, le site les a refusés'],
        answer: 0,
        because: 'Un refus isolé est une erreur. Une série ressemble à quelqu’un qui cherche une porte.',
      },
    ],
    keep: ['Dépanner, protéger, jamais surveiller.', 'La coche : vu. Le drapeau : à suivre.', 'Exporter avant de purger.'],
  },

  acces: {
    start: '/admin/acces',
    intro: 'Un rôle est un mot sur la fiche d’un membre. Cette page dit ce que ce mot ouvre. Donnez à chacun ce dont il a besoin, et rien de plus : c’est plus simple pour lui aussi.',
    steps: [
      {
        id: 'ouvrir',
        title: 'Marc prépare l’assemblée',
        text: 'Il est trésorier et il lui faut les chiffres. À la ligne **Statistiques**, cochez la colonne du Trésorier, puis **Enregistrer** en bas du tableau.',
        why: 'Sans ce dernier clic, vos cases sont perdues. Avec lui, le menu de Marc change dans la minute, sans se reconnecter.',
        at: '/admin/acces',
        actions: [click<Club>(at('.admin-page input[type="checkbox"]', 'Trésorier — Statistiques')), click<Club>(onPage('Enregistrer'))],
        done: (c) => matrixText(c.world) !== matrixText(c.before),
      },
      {
        id: 'creer',
        title: 'Un rôle pour un seul travail',
        text: 'Thomas ne s’occupe que des parcours. Dans **Nouveau rôle**, tapez « Traceur », cliquez sur **Créer le rôle**, cochez **Traces & Parcours GPS** dans sa colonne, puis **Enregistrer**.',
        why: 'Écrivez ensuite ce même mot sur la fiche de Thomas, dans ses spécialités. Le nom doit être identique, lettre pour lettre.',
        at: '/admin/acces',
        actions: [
          type<Club>(at('.admin-page form input', 'Nouveau rôle'), 'Nouveau rôle', 'Traceur'),
          click<Club>(onPage('Créer le rôle'), (c) => c.sees(at('.admin-page input[type="checkbox"]', 'Traceur — Traces & Parcours GPS'))),
          click<Club>(at('.admin-page input[type="checkbox"]', 'Traceur — Traces & Parcours GPS')),
          click<Club>(onPage('Enregistrer')),
        ],
        done: (c) => /traceur/i.test(matrixText(c.world)),
      },
      {
        id: 'verifier',
        title: 'Vérifiez avec ses yeux',
        text: 'Plus bas, **Voir en tant que…** vous montre le site tel que Thomas le voit. Un bandeau orange reste à l’écran, et rien de ce que vous faites n’est enregistré.',
        why: 'C’est le meilleur moyen de répondre à « je ne trouve pas le bouton » sans demander de capture d’écran.',
        at: '/admin/acces',
        actions: [look<Club>(at('.admin-page h2, .admin-page h3', 'Voir en tant que…'))],
      },
    ],
    questions: [
      {
        id: 'comite-acces-president',
        ask: 'Quel mot donne tous les droits d’un administrateur ?',
        options: ['Vice-Président', 'Président d’honneur', 'Admin adjoint'],
        answer: 0,
        because: 'Président, Vice-Président, Administrateur et WebMaster, écrits exactement ainsi, ouvrent tout. Les autres titres n’ouvrent rien par eux-mêmes.',
      },
      {
        id: 'comite-acces-role',
        ask: 'Vous avez créé le rôle « Traceur ». Thomas voit-il déjà les parcours ?',
        options: ['Pas encore : il faut l’écrire sur sa fiche', 'Oui, tout de suite', 'Oui, après une reconnexion'],
        answer: 0,
        because: 'La page dit ce que le mot ouvre. La fiche du membre dit qui porte ce mot.',
      },
    ],
    keep: ['Le mot sur la fiche, les droits sur cette page.', 'Un seul travail, un seul rôle.', 'Toujours finir par « Enregistrer ».'],
  },

  parametres: {
    start: '/admin/settings',
    intro: 'Cette page n’est ouverte qu’à vous, propriétaire du site. Les autres administrateurs y lisent « Réservé ». Trois interrupteurs, et la clé qui range les remarques.',
    stage: (club) => ({ ...club, 'saturday-ride-settings': { enabled: false } }),
    steps: [
      {
        id: 'vote',
        title: 'Laissez le peloton choisir',
        text: 'Activez le **Vote du parcours du samedi**. Les membres choisiront entre deux parcours, juste sous le sondage.',
        why: 'Le vote se cache tout seul quand le samedi n’a qu’un parcours. Vous pouvez donc le laisser allumé toute l’année.',
        at: '/admin/settings',
        actions: [click<Club>(at('#settings-saturday-ride-section button[role="switch"]'))],
        done: (c) => JSON.stringify(field(c.world, 'saturday-ride-settings') ?? {}) !== JSON.stringify(field(c.before, 'saturday-ride-settings') ?? {}),
      },
      {
        id: 'avis',
        title: 'Les avis du lendemain',
        text: 'Après chaque sortie, les présents notent le parcours. Vous choisissez ici le dernier jour pour répondre.',
        at: '/admin/settings',
        actions: [look<Club>(at('#settings-ride-review-section'))],
      },
      {
        id: 'remarques',
        title: 'Le bouton « Donner un avis »',
        text: 'Dans **Retours visuels**, vous l’allumez, vous choisissez qui le voit, et vous gardez la clé qui range les remarques. Sans elle, rien n’arrive.',
        why: 'Avant de l’ouvrir à tout le monde, assurez-vous que quelqu’un lit les remarques chaque semaine.',
        at: '/admin/settings',
        actions: [look<Club>(at('#settings-feedback-section'))],
      },
    ],
    questions: [
      {
        id: 'comite-parametres-vote',
        ask: 'Le vote est activé, mais rien n’apparaît sous le sondage. Que manque-t-il ?',
        options: ['Un deuxième parcours sur la sortie du samedi', 'Une nouvelle connexion', 'Un rôle d’administrateur'],
        answer: 0,
        because: 'Avec un seul parcours, il n’y a rien à choisir. Ajoutez-en un au calendrier, le vote apparaît.',
      },
      {
        id: 'comite-parametres-remarques',
        ask: 'Vous allumez les retours visuels pour tous les membres. Que faut-il décider avant ?',
        options: ['La couleur du bouton', 'Qui lira les remarques chaque semaine', 'Le nombre de remarques par membre'],
        answer: 1,
        because: 'Une remarque sans réponse décourage la suivante. Le bouton vaut ce que vaut son lecteur.',
      },
    ],
    keep: ['Page du propriétaire seulement.', 'Le vote demande deux parcours.', 'Les remarques demandent un lecteur.'],
  },
};
