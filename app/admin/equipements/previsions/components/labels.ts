import type { BadgeVariant } from '@/app/components/ui/Badge';
import type { StockState } from '@/app/lib/shop/stock-forecast';
import { formatNumber } from '@/app/utils/format';

export const STATE_LABELS: Record<StockState, { label: string; variant: BadgeVariant }> = {
  out: { label: 'En rupture', variant: 'danger' },
  now: { label: 'À commander', variant: 'warning' },
  next: { label: 'À compléter', variant: 'paper' },
  incoming: { label: 'En route', variant: 'paper' },
  ok: { label: 'Suffisant', variant: 'success' },
  idle: { label: 'Aucune sortie', variant: 'paper' },
};

/** "moins d’un mois", "7 mois", "2,5 ans". */
export function lastingLabel(months: number | null): string {
  if (months === null) return '–';
  if (months < 1) return 'moins d’un mois';
  if (months < 24) return `${formatNumber(Math.floor(months))} mois`;
  return `${formatNumber(months / 12, 1)} ans`;
}
