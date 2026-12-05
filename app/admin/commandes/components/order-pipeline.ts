import type { EquipmentOrder, EquipmentOrderStatus } from '@/app/types/equipment';
import type { ChartInk } from '@/app/lib/inks';

/**
 * The order pipeline read left to right: what waits for payment, what is paid and waits to
 * be handed over, what is handed over; cancelled orders close the bar, muted. `confirmed`
 * (the old "paid and confirmed" state) sits with the paid orders it replaced.
 */
export const PIPELINE_ORDER: readonly EquipmentOrderStatus[] = [
  'pending',
  'paid',
  'confirmed',
  'delivered',
  'cancelled',
];

export const PIPELINE_INKS: Record<EquipmentOrderStatus, ChartInk> = {
  pending: 'ambre',
  paid: 'vert',
  confirmed: 'vert-strong',
  delivered: 'hydro',
  cancelled: 'ink-3',
};

export interface PipelineStage {
  status: EquipmentOrderStatus;
  count: number;
  /** Sum of the orders' totalPrice, in euros (display only). */
  total: number;
}

/**
 * One stage per status in pipeline order, with its order count and euro total. `confirmed`
 * is only listed when some order still carries it. Totals are summed in cents so the
 * displayed euros never drift by a rounding cent.
 */
export function orderPipeline(
  orders: ReadonlyArray<Pick<EquipmentOrder, 'status' | 'totalPrice'>>
): PipelineStage[] {
  const cents = new Map<EquipmentOrderStatus, { count: number; cents: number }>();
  for (const o of orders) {
    const s = cents.get(o.status) ?? { count: 0, cents: 0 };
    s.count += 1;
    s.cents += Math.round((Number.isFinite(o.totalPrice) ? o.totalPrice : 0) * 100);
    cents.set(o.status, s);
  }
  return PIPELINE_ORDER.filter((status) => status !== 'confirmed' || cents.has('confirmed')).map(
    (status) => {
      const s = cents.get(status) ?? { count: 0, cents: 0 };
      return { status, count: s.count, total: s.cents / 100 };
    }
  );
}
