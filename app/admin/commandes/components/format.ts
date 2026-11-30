import type { EquipmentOrderStatus } from '@/app/types/equipment';

import { formatCents, formatDateShort, formatEuro } from '@/app/utils/format';

export { formatCents, formatEuro };

/** "20 nov. 2026" from a YYYY-MM-DD day or an ISO timestamp (Europe/Brussels). Empty when missing. */
export const formatDate = (value?: string): string => formatDateShort(value);

export const STATUS_LABELS: Record<EquipmentOrderStatus, string> = {
  pending: 'En attente de paiement',
  paid: 'Payée',
  confirmed: 'Confirmée (ancienne)',
  delivered: 'Remise',
  cancelled: 'Annulée',
};

export { toCsv, downloadCsv } from '@/app/lib/csv';

/** Shared admin field and label (app/admin/components/admin-field-classes.ts). */
export { adminInputClass as INPUT_CLASS, adminLabelClass as LABEL_CLASS } from '@/app/admin/components/admin-field-classes';
