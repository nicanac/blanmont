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

export const INPUT_CLASS =
  'min-h-[44px] w-full rounded-md border border-line bg-paper px-3.5 py-2.5 text-sm text-ink placeholder-ink-3 focus:border-brand focus:outline-hidden dark:border-night-line dark:bg-night-2 dark:text-white';

export const LABEL_CLASS = 'mb-1 block text-xs font-semibold text-ink-3 dark:text-snow-3';
