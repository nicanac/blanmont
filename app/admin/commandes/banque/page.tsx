import React from 'react';
import MaillotsPageHeader from '../components/MaillotsPageHeader';
import { listBankTransactions } from '@/app/lib/firebase/bank-transactions';
import { getEquipmentOrders } from '@/app/lib/firebase/equipment-orders';
import { getPaymentSettings } from '@/app/lib/firebase/payment-settings';
import { toPaymentInfo } from '@/app/lib/payments/settings';
import BankClient from './components/BankClient';
import PaymentSetupNotice from './components/PaymentSetupNotice';

export const dynamic = 'force-dynamic';

/** « BE68 5390 0754 7034 »: the IBAN in groups of four, as banks print it. */
const formatIban = (iban: string): string => iban.replace(/(.{4})(?=.)/g, '$1 ');

export const metadata = {
  title: 'Banque | Administration CC Blanmont',
  description: 'Import CODA et rapprochement des paiements.',
};

export default async function AdminBankPage(): Promise<React.ReactElement> {
  const [unmatched, matched, orders, settings] = await Promise.all([
    listBankTransactions('unmatched'),
    listBankTransactions('matched'),
    getEquipmentOrders(),
    getPaymentSettings(),
  ]);
  const account = toPaymentInfo(settings).account;
  const names = new Map(orders.map((o) => [o.id, o.memberName]));

  return (
    <div className="space-y-6">
      <MaillotsPageHeader
        initialTab="payments"
        section="bank"
        sheet="Banque"
        title="Banque du club"
        description="Importez l’extrait CODA : les paiements reconnus marquent les commandes payées."
        legend={[
          {
            term: 'À traiter',
            value: (
              <span className={unmatched.length > 0 ? 'text-ambre-ink dark:text-ambre' : undefined}>
                {unmatched.length}
              </span>
            ),
          },
          { term: 'Rapprochés', value: matched.length },
          {
            term: 'Compte',
            value: account?.iban ? formatIban(account.iban) : 'À renseigner',
          },
        ]}
      />
      {/* Without an account, members have no IBAN nor QR code: the warning stays above the sheet. */}
      {!account?.iban && <PaymentSetupNotice iban={null} />}
      <BankClient
        unmatched={unmatched}
        matched={matched
          .slice(0, 10)
          .map((t) => ({ ...t, memberName: t.orderId ? names.get(t.orderId) : undefined }))}
        pendingOrders={orders
          .filter((o) => o.status === 'pending')
          .map((o) => ({
            id: o.id,
            memberName: o.memberName,
            paymentReference: o.paymentReference,
            totalPrice: o.totalPrice,
          }))}
      />
    </div>
  );
}
