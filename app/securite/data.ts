/**
 * Content of the safety charter (/securite). One source for the page, the quiz
 * and the tests. Legal points follow art. 43bis of the Belgian road code
 * (AR 1er décembre 1975), checked on codedelaroute.be on 2026-12-07.
 */

export type SignalCategory = 'sol' | 'trafic' | 'groupe';

export interface Signal {
  id: string;
  category: SignalCategory;
  title: string;
  /** What is shouted, without quotes. */
  calls: string[];
  gesture: string;
  action: string;
}

export const SIGNAL_CATEGORIES: { id: SignalCategory; label: string }[] = [
  { id: 'sol', label: 'Chaussée' },
  { id: 'trafic', label: 'Trafic' },
  { id: 'groupe', label: 'Peloton' },
];

export const SIGNALS: Signal[] = [
  {
    id: 'trou',
    category: 'sol',
    title: 'Nid-de-poule, gravillons',
    calls: ['Trou', 'Gravier'],
    gesture: 'Index pointé vers le sol, du côté du danger.',
    action: 'Relayer le cri et le geste jusqu’en queue.',
  },
  {
    id: 'obstacle',
    category: 'sol',
    title: 'Obstacle latéral, véhicule à l’arrêt',
    calls: ['À gauche', 'À droite'],
    gesture: 'Main dans le dos, qui ondule vers le côté d’évitement.',
    action: 'Décaler la ligne en souplesse, sans freiner.',
  },
  {
    id: 'ralentissement',
    category: 'groupe',
    title: 'Ralentissement, arrêt',
    calls: ['Ça ralentit', 'Arrêt'],
    gesture: 'Bras levé à la verticale, paume ouverte.',
    action: 'Freiner progressivement des deux mains pour amortir l’accordéon.',
  },
  {
    id: 'voiture-face',
    category: 'trafic',
    title: 'Véhicule en face sur route étroite',
    calls: ['Voiture en face'],
    gesture: 'Aucun geste : les deux mains restent sur les cocottes.',
    action: 'Resserrer la double file à droite sans mordre le bas-côté.',
  },
  {
    id: 'voiture-arriere',
    category: 'trafic',
    title: 'Véhicule qui arrive par l’arrière',
    calls: ['Voiture derrière'],
    gesture: 'Cri lancé depuis la queue du peloton.',
    action: 'Faire remonter l’alerte jusqu’en tête.',
  },
  {
    id: 'file',
    category: 'groupe',
    title: 'Passage en simple file',
    calls: ['En file'],
    gesture: 'Index levé au-dessus du casque.',
    action: 'Le coureur de gauche s’intercale derrière son binôme.',
  },
  {
    id: 'carrefour',
    category: 'trafic',
    title: 'Carrefour, cédez-le-passage',
    calls: ['Libre', 'Stop'],
    gesture: 'Bras tendu vers l’avant si la voie est libre, main levée haute pour arrêter le groupe.',
    action: 'Ne crier « Libre » que si la vue est entièrement dégagée.',
  },
  {
    id: 'relais',
    category: 'groupe',
    title: 'Fin de relais en tête',
    calls: ['On tourne'],
    gesture: 'Coup de coude franc du côté où l’on s’écarte.',
    action: 'S’écarter sans couper l’effort et laisser monter la ligne.',
  },
];

export interface QuizQuestion {
  signal: Signal;
  /** Three distinct signal ids, the answer among them. */
  options: Signal[];
}

/**
 * Builds the self-test: every signal once, in a shuffled order, each with the
 * right answer and two other signals as distractors. `random` is injectable so
 * tests are deterministic.
 */
export function buildQuiz(random: () => number = Math.random): QuizQuestion[] {
  const shuffle = <T,>(list: T[]): T[] => {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  return shuffle(SIGNALS).map((signal) => {
    const distractors = shuffle(SIGNALS.filter((s) => s.id !== signal.id)).slice(0, 2);
    return { signal, options: shuffle([signal, ...distractors]) };
  });
}

/* ── Art. 43bis: what applies to a group of a given size ─────────────────── */

export type GroupRegime = 'individuel' | 'groupe' | 'groupe-encadre' | 'hors-cadre';

export interface RegimeRule {
  regime: GroupRegime;
  range: string;
  headline: string;
  rules: string[];
}

export const GROUP_SIZE = { min: 2, max: 160, clubDefault: 24 } as const;

export function groupRegime(size: number): RegimeRule {
  if (size < 15) {
    return {
      regime: 'individuel',
      range: 'Moins de 15',
      headline: 'Règles du cycliste seul',
      rules: [
        'Piste cyclable obligatoire si elle existe et est praticable.',
        'Deux de front permis, sauf si le croisement est impossible.',
        'Hors agglomération : en file dès qu’un véhicule arrive par l’arrière.',
      ],
    };
  }
  if (size <= 50) {
    return {
      regime: 'groupe',
      range: '15 à 50',
      headline: 'Groupe, art. 43bis §2',
      rules: [
        'Pas tenu d’emprunter la piste cyclable.',
        'Deux de front sur la chaussée, à condition de rester groupés.',
        'Bande de droite uniquement, jamais plus de la moitié de la chaussée.',
        'Deux capitaines de route au minimum : permis, pas obligatoires.',
      ],
    };
  }
  if (size <= 150) {
    return {
      regime: 'groupe-encadre',
      range: '51 à 150',
      headline: 'Groupe encadré, art. 43bis §3',
      rules: [
        'Deux capitaines de route au minimum, obligatoires.',
        'Un véhicule d’accompagnement devant et un derrière, à 30 m environ.',
        'Deux de front sur la bande de droite, groupés.',
      ],
    };
  }
  return {
    regime: 'hors-cadre',
    range: 'Plus de 150',
    headline: 'Hors du cadre de l’art. 43bis',
    rules: [
      'L’article ne couvre plus le groupe : il faut le scinder en plusieurs groupes.',
      'Chaque groupe reprend alors les règles de sa taille.',
    ],
  };
}

/* ── Relay, crash protocol, checklist ─────────────────────────────────────── */

export const PACELINE_STEPS = [
  {
    title: 'Allure constante en tête',
    summary: 'Garder la vitesse du peloton. Accélérer en prenant le vent casse le groupe.',
  },
  {
    title: 'Coup de coude',
    summary: 'Après 30 à 60 secondes, un coup de coude franc du côté où l’on va s’écarter.',
  },
  {
    title: 'Glisser dans le vent',
    summary: 'Se décaler de 50 cm à 1 m et laisser passer le groupe en pédalant souplement.',
  },
  {
    title: 'Raccrocher en dernière roue',
    summary: 'Au signal « Dernière roue » du serre-file, relancer pour reprendre l’aspiration.',
  },
] as const;

export const CRASH_STEPS = [
  {
    label: 'Protéger',
    instruction:
      'Deux cyclistes se postent à 50 m en amont et en aval pour ralentir le trafic et éviter le suraccident.',
  },
  {
    label: 'Ne pas retirer le casque',
    instruction: 'Ne jamais enlever le casque d’un coureur au sol. Maintenir l’axe tête, cou, tronc.',
  },
  {
    label: 'Appeler le 112',
    instruction: 'Dire ce qui s’est passé, où exactement, et combien de blessés. Rester en ligne.',
  },
  {
    label: 'Prévenir le contact ICE',
    instruction: 'La fiche ICE du membre, sur son profil, donne le contact d’urgence à joindre.',
  },
] as const;

export interface ChecklistGroup {
  id: string;
  title: string;
  items: { id: string; label: string; detail: string }[];
}

export const CHECKLIST: ChecklistGroup[] = [
  {
    id: 'atelier',
    title: 'Le vélo',
    items: [
      { id: 'pneus', label: 'Pression des pneus', detail: '28–30 mm : 4,5–5,5 bar en chambre, 3,5–4,5 bar en tubeless.' },
      { id: 'freins', label: 'Freins', detail: 'Patins ou plaquettes non usés, levier ferme.' },
      { id: 'axes', label: 'Axes et serrages', detail: 'Roues bloquées, rien ne bouge au guidon.' },
      { id: 'chaine', label: 'Transmission', detail: 'Chaîne lubrifiée, aucun saut sous l’effort.' },
    ],
  },
  {
    id: 'sacoche',
    title: 'La sacoche',
    items: [
      { id: 'chambres', label: 'Une ou deux chambres à air', detail: 'Valve adaptée à la hauteur des jantes.' },
      { id: 'pompe', label: 'Démonte-pneus et pompe', detail: 'Mini-pompe ou deux cartouches CO2.' },
      { id: 'outil', label: 'Multi-outil', detail: 'Avec dérive-chaîne et maillon rapide compatible.' },
      { id: 'meches', label: 'Mèches tubeless', detail: 'Si vos pneus sont montés sans chambre.' },
    ],
  },
  {
    id: 'cycliste',
    title: 'Sur vous',
    items: [
      { id: 'casque', label: 'Casque', detail: 'Jugulaire fermée, sans jeu.' },
      { id: 'eclairage', label: 'Feu arrière', detail: 'Allumé par temps sombre ou dans la brume.' },
      { id: 'gsm', label: 'Téléphone chargé', detail: 'Fiche ICE à jour sur votre profil.' },
      { id: 'bidons', label: 'Deux bidons et de quoi manger', detail: 'Repère : un bidon et une barre par heure.' },
    ],
  },
];

export const CHECKLIST_TOTAL = CHECKLIST.reduce((sum, group) => sum + group.items.length, 0);

/** Ticks are kept for the day only: a new ride starts from a blank list. */
export function checklistStorageKey(now: Date = new Date()): string {
  const day = new Intl.DateTimeFormat('fr-CA', {
    timeZone: 'Europe/Brussels',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return `blanmont:securite:checklist:${day}`;
}

export const CHAPTERS = [
  { id: 'code', label: 'Art. 43bis' },
  { id: 'roue', label: 'Roue croisée' },
  { id: 'signaux', label: 'Signaux' },
  { id: 'relais', label: 'Relais' },
  { id: 'chute', label: 'Chute, 112' },
  { id: 'depart', label: 'Avant le départ' },
] as const;
