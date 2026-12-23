/**
 * Centralized status constants, labels and styling classes.
 */

export const COTISATION_STATUS_CONFIG = {
  paid: {
    label: 'Cotisation En ordre',
    shortLabel: 'Payée',
    variant: 'success' as const,
    bgClass: 'bg-vert/10 text-vert-strong dark:text-vert-vif border-vert/20',
  },
  pending: {
    label: 'Cotisation En attente',
    shortLabel: 'En attente',
    variant: 'warning' as const,
    bgClass: 'bg-ambre/10 text-ambre-ink dark:text-ambre border-ambre/20',
  },
  exempt: {
    label: 'Non affilié',
    shortLabel: 'Non affilié',
    variant: 'neutral' as const,
    bgClass: 'bg-line-strong/10 text-ink-2 dark:text-snow-3 border-line-strong/20',
  },
  honorary: {
    label: "Membre d'Honneur",
    shortLabel: "Membre d'Honneur",
    variant: 'brand' as const,
    bgClass: 'bg-brand/10 text-brand-strong dark:text-brand-soft border-brand/20',
  },
} as const;

export const POLL_STATUS_CONFIG = {
  active: {
    label: 'Actif',
    variant: 'success' as const,
    bgClass: 'bg-vert/10 text-vert-strong dark:text-vert-vif border-vert/20',
  },
  draft: {
    label: 'Brouillon',
    variant: 'warning' as const,
    bgClass: 'bg-ambre/10 text-ambre-ink border-ambre/20',
  },
  closed: {
    label: 'Clôturé',
    variant: 'neutral' as const,
    bgClass: 'bg-line-strong/10 text-ink-2 border-line-strong/20',
  },
} as const;

export const TRIAL_STATUS_CONFIG = {
  pending: { label: 'En attente', variant: 'warning' as const },
  contacted: { label: 'Contacté', variant: 'neutral' as const },
  ride_1: { label: 'Sortie 1/3', variant: 'brand' as const },
  ride_2: { label: 'Sortie 2/3', variant: 'brand' as const },
  ride_3: { label: 'Sortie 3/3', variant: 'brand' as const },
  completed: { label: 'Essais terminés', variant: 'success' as const },
  converted: { label: 'Adhérent club', variant: 'success' as const },
  archived: { label: 'Archivé', variant: 'neutral' as const },
} as const;
