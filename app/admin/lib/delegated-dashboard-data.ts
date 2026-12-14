import { getEquipmentOrders, clubToday } from '@/app/lib/firebase/equipment-orders';
import { getOpenCampaign } from '@/app/lib/firebase/equipment-campaigns';
import { listBankTransactions } from '@/app/lib/firebase/bank-transactions';
import { getPaymentSettings } from '@/app/lib/firebase/payment-settings';
import { getEquipmentLive } from '@/app/lib/firebase/equipment';
import { getContactRequests } from '@/app/lib/firebase/contact-requests';
import { getAffiliationRequests } from '@/app/lib/firebase/affiliation';
import { toPaymentInfo } from '@/app/lib/payments/settings';
import type { AdminSectionId } from '@/app/constants/admin-sections';
import type { BankTransaction, Equipment, EquipmentOrder } from '@/app/types/equipment';
import type { ContactRequest } from '@/app/types';
import type { AffiliationRequest } from '@/app/types/affiliation';
import {
  buildAffiliationSummary,
  buildInboxSummary,
  buildStockSummary,
  buildTreasurySummary,
  type AffiliationSummary,
  type InboxSummary,
  type StockSummary,
  type TreasurySummary,
} from './treasury-summary';

/** Panels of the delegated dashboard; each one only when the role holds its section. */
export interface DelegatedDashboardData {
  treasury: TreasurySummary | null;
  stock: StockSummary | null;
  inbox: InboxSummary | null;
  affiliations: AffiliationSummary | null;
}

/**
 * Reads only what the role's sections open (a Secrétaire never reads the bank). A failed read
 * drops its panel rather than the page: the section index below still leads to the work.
 */
export async function loadDelegatedDashboardData(
  sections: ReadonlyArray<AdminSectionId>,
  now: Date = new Date()
): Promise<DelegatedDashboardData> {
  const has = (id: AdminSectionId): boolean => sections.includes(id);
  const safe = <T>(p: Promise<T>): Promise<T | null> =>
    p.catch((error: unknown) => {
      console.error('[delegated-dashboard] read failed:', error);
      return null;
    });

  const [treasury, stock, inbox, affiliations] = await Promise.all([
    has('commandes')
      ? safe(
          Promise.all([
            getEquipmentOrders(),
            listBankTransactions().catch(() => [] as BankTransaction[]),
            getOpenCampaign(now).catch(() => null),
            getPaymentSettings().catch(() => null),
          ]).then(([orders, transactions, openCampaign, settings]: [
            EquipmentOrder[],
            BankTransaction[],
            Awaited<ReturnType<typeof getOpenCampaign>>,
            Awaited<ReturnType<typeof getPaymentSettings>>,
          ]) => {
            const info = toPaymentInfo(settings);
            return buildTreasurySummary({
              orders,
              transactions,
              openCampaign,
              hasBankAccount: info.account !== null,
              deadlineDays: info.deadlineDays,
              todayIso: clubToday(now),
              now,
            });
          })
        )
      : null,
    has('equipements') ? safe(getEquipmentLive().then((items: Equipment[]) => buildStockSummary(items))) : null,
    has('contacts')
      ? safe(getContactRequests().then((requests: ContactRequest[]) => buildInboxSummary(requests, now)))
      : null,
    has('affiliations')
      ? safe(
          getAffiliationRequests().then((requests: AffiliationRequest[]) => buildAffiliationSummary(requests, now))
        )
      : null,
  ]);

  return { treasury, stock, inbox, affiliations };
}
