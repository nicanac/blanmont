import React from 'react';
import { getPaymentSettings } from '@/app/lib/firebase/payment-settings';
import { toPaymentInfo } from '@/app/lib/payments/settings';
import MaillotsPageHeader from '../components/MaillotsPageHeader';
import PaymentSettingsForm, { type PaymentFormValues } from './components/PaymentSettingsForm';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Paiements | Administration CC Blanmont',
  description: 'Compte bancaire du club, QR code de paiement, espèces, délai, remise et contact.',
};

export default async function AdminPaymentsPage(): Promise<React.ReactElement> {
  const saved = await getPaymentSettings();
  const info = toPaymentInfo(saved);
  // Form values from the saved record: raw strings (a half-filled account stays visible), defaults elsewhere.
  const initial: PaymentFormValues = {
    beneficiary: saved?.beneficiary ?? '',
    iban: (saved?.iban ?? '').replace(/(.{4})(?=.)/g, '$1 '), // grouped for reading; saved compact
    bic: saved?.bic ?? '',
    ogmPlacement: info.ogmPlacement,
    cashEnabled: info.cash !== null,
    cashInstructions: saved?.cashInstructions ?? '',
    paymentDeadlineDays: String(info.deadlineDays),
    pickupPlace: info.pickupPlace,
    contactName: saved?.contactName ?? '',
    contactEmail: saved?.contactEmail ?? '',
    contactPhone: saved?.contactPhone ?? '',
  };

  return (
    <div className="space-y-6">
      <MaillotsPageHeader
        initialTab="setup"
        sheet="Paiements"
        title="Paiements"
        badge={{ icon: 'payments', label: info.account ? 'Virement ouvert' : 'Compte à renseigner' }}
        description="Ce que les membres voient pour payer leur commande : compte du club et QR code, espèces, délai, lieu de remise et contact."
        actions={[
          { label: 'Commandes', href: '/admin/commandes', icon: 'orders', variant: 'secondary' },
          { label: 'Banque', href: '/admin/commandes/banque', icon: 'bank', variant: 'secondary' },
        ]}
      />
      <PaymentSettingsForm initial={initial} updatedAt={saved?.updatedAt ?? null} />
    </div>
  );
}
