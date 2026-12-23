/**
 * Cycling domain constants for the CC Saint-Martin Blanmont club.
 */

/** Stored group codes members, prospects and poll answers can pick (BC is shown as GR3). */
export const CYCLING_GROUPS = ['A', 'B', 'BC', 'C', 'VTT', 'Gravel'] as const;
export type CyclingGroup = (typeof CYCLING_GROUPS)[number];

export const CYCLING_GROUP_CHOICES = [
  'Groupe A',
  'Groupe B',
  'Groupe BC',
  'Groupe C',
  'Groupe VTT',
  'Groupe Gravel',
  'Autre',
] as const;
export type CyclingGroupChoiceType = (typeof CYCLING_GROUP_CHOICES)[number];

export const POLL_DAY_CHOICES = ['samedi', 'dimanche', 'les-deux', 'absent'] as const;
export type PollDayChoiceType = (typeof POLL_DAY_CHOICES)[number];

export const POLL_DAY_LABELS: Record<string, string> = {
  samedi: 'Samedi uniquement',
  dimanche: 'Dimanche uniquement',
  'les-deux': 'Samedi & Dimanche',
  absent: 'Absent ce week-end',
};

export const BIKE_TYPES = ['Route', 'VTT', 'Gravel', 'VAE'] as const;
export type BikeType = (typeof BIKE_TYPES)[number];

export const EXPERIENCE_LEVELS = ['Débutant', 'Intermédiaire', 'Confirmé', 'Compétiteur'] as const;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];

/**
 * The weekend groups as the club presents them publicly, each printed on the
 * territory sheet as a road class of the map legend (main road, secondary, local, track, gravel).
 */
/** Stored code of every pace group the site presents: the four road groups plus VTT and Gravel. */
export type PaceGroupCode = CyclingGroup;

export interface PaceGroup {
  id: PaceGroupCode;
  name: string;
  speed: string;
  roadClass: string;
  description: string;
}

export const PACE_GROUPS: readonly PaceGroup[] = [
  {
    id: 'A',
    name: 'Groupe A',
    speed: '>\u00a028\u00a0km/h',
    roadClass: 'Route principale',
    description:
      'Sportif, rythmé et soutenu. Pour les cyclistes aguerris habitués aux relais dynamiques.',
  },
  {
    id: 'B',
    name: 'Groupe B',
    speed: '25–28\u00a0km/h',
    roadClass: 'Route secondaire',
    description:
      'Équilibré, fluide et convivial en peloton régulier. Idéal pour progresser et rouler groupé.',
  },
  {
    id: 'BC',
    name: 'Groupe BC',
    speed: '24–27\u00a0km/h',
    roadClass: 'Route de liaison',
    description:
      'Allure intermédiaire et régulière. Pour progresser vers le groupe supérieur sans brûler les étapes.',
  },
  {
    id: 'C',
    name: 'Groupe C',
    speed: '<\u00a025\u00a0km/h',
    roadClass: 'Route locale',
    description:
      'Découverte, reprise et plaisir sans pression. Adapté aux vélos traditionnels et VAE.',
  },
  {
    id: 'VTT',
    name: 'Groupe VTT',
    speed: 'Sentiers',
    roadClass: 'Chemin & sous-bois',
    description: 'Chemins de terre, sous-bois et sentiers vallonnés du Brabant wallon.',
  },
  {
    id: 'Gravel',
    name: 'Groupe Gravel',
    speed: 'Chemins & routes',
    roadClass: 'Chemin empierré',
    description: 'Routes de campagne et chemins empierrés du Brabant wallon.',
  },
] as const;
