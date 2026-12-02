import type { ContactRequestStatus, ContactRequestTopic } from '@/app/types';

export const CONTACT_TOPIC_IDS = [
  'general',
  'adhesion',
  'sortie',
  'equipement',
  'partenariat',
] as const;

export const CONTACT_TOPICS: ReadonlyArray<{
  id: ContactRequestTopic;
  label: string;
  hint: string;
}> = [
  {
    id: 'general',
    label: 'Question générale',
    hint: 'Renseignement sur le club ou son fonctionnement',
  },
  {
    id: 'adhesion',
    label: 'Adhésion & cotisation',
    hint: 'Inscription, licence FFBC ou renouvellement',
  },
  {
    id: 'sortie',
    label: 'Sorties & pelotons',
    hint: 'Groupes d’allure, parcours ou horaires',
  },
  {
    id: 'equipement',
    label: 'Équipements Gobik',
    hint: 'Tenues du club, tailles ou commandes',
  },
  {
    id: 'partenariat',
    label: 'Partenariat & divers',
    hint: 'Presse, sponsors ou événements locaux',
  },
];

export const CONTACT_STATUS_IDS = ['new', 'read', 'replied', 'archived'] as const;

export type ContactStatusBadgeVariant = 'warning' | 'paper' | 'success' | 'outline';

export const CONTACT_STATUSES: ReadonlyArray<{
  id: ContactRequestStatus;
  label: string;
  badgeVariant: ContactStatusBadgeVariant;
}> = [
  { id: 'new', label: 'Nouveau', badgeVariant: 'warning' },
  { id: 'read', label: 'Lu', badgeVariant: 'paper' },
  { id: 'replied', label: 'Répondu', badgeVariant: 'success' },
  { id: 'archived', label: 'Archivé', badgeVariant: 'outline' },
];

export function contactTopicLabel(topic: ContactRequestTopic): string {
  return CONTACT_TOPICS.find((item) => item.id === topic)?.label ?? 'Question générale';
}

export function contactStatusMeta(status: ContactRequestStatus): {
  id: ContactRequestStatus;
  label: string;
  badgeVariant: ContactStatusBadgeVariant;
} {
  return CONTACT_STATUSES.find((item) => item.id === status) ?? CONTACT_STATUSES[0];
}
