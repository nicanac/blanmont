import type { BadgeVariant } from '@/app/components/ui/Badge';
import { composeMemberName } from '@/app/lib/member-name';
import type {
  AffiliationCivility,
  AffiliationRequest,
  AffiliationDiscipline,
  AffiliationRequestStatus,
  AffiliationTariffKind,
} from '@/app/types/affiliation';

/** Client-safe labels of the bulletin: request statuses, disciplines, civilities, tariff kinds. */

export interface AffiliationStatusMeta {
  id: AffiliationRequestStatus;
  label: string;
  hint: string;
  badgeVariant: BadgeVariant;
}

export const AFFILIATION_STATUSES: ReadonlyArray<AffiliationStatusMeta> = [
  { id: 'new', label: 'À traiter', hint: 'Bulletin reçu, total à confirmer', badgeVariant: 'brand' },
  { id: 'confirmed', label: 'Total confirmé', hint: 'En attente du virement', badgeVariant: 'warning' },
  { id: 'paid', label: 'Payée', hint: 'Paiement reçu, membres à créer', badgeVariant: 'success' },
  { id: 'converted', label: 'Membres créés', hint: 'Inscrits dans l’annuaire', badgeVariant: 'paper' },
  { id: 'rejected', label: 'Refusée', hint: 'Sans suite', badgeVariant: 'outline' },
];

export const AFFILIATION_STATUS_IDS = AFFILIATION_STATUSES.map((s) => s.id) as [
  AffiliationRequestStatus,
  ...AffiliationRequestStatus[],
];

export function affiliationStatusMeta(status: AffiliationRequestStatus | undefined): AffiliationStatusMeta {
  return AFFILIATION_STATUSES.find((s) => s.id === status) ?? AFFILIATION_STATUSES[0];
}

export const DISCIPLINE_LABELS: Record<AffiliationDiscipline, string> = { route: 'Route', vtt: 'VTT' };

export const CIVILITY_LABELS: Record<AffiliationCivility, string> = {
  madame: 'Madame',
  mademoiselle: 'Mademoiselle',
  monsieur: 'Monsieur',
};

export const TARIFF_KIND_LABELS: Record<AffiliationTariffKind, string> = {
  single: 'Membre unique',
  youth: 'Moins de 16 ans',
  supporter: 'Sympathisant',
  family: 'Famille',
};

export function disciplinesLabel(list: readonly AffiliationDiscipline[] | undefined): string {
  return list && list.length ? list.map((d) => DISCIPLINE_LABELS[d]).join(' et ') : '—';
}

/** The total the club asks: the treasurer's when confirmed, else the estimate (cents). */
export function requestTotal(r: Pick<AffiliationRequest, 'confirmedTotal' | 'quote'>): { cents: number; confirmed: boolean } {
  return typeof r.confirmedTotal === 'number'
    ? { cents: r.confirmedTotal, confirmed: true }
    : { cents: r.quote.total, confirmed: false };
}

export function applicantName(r: Pick<AffiliationRequest, 'applicant'>): string {
  return composeMemberName(r.applicant.firstName, r.applicant.lastName);
}
