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
        section="payments"
        sheet="Paiements"
        title="Paiements"
        description="Ce que les membres voient pour payer leur commande."
        legend={[
          {
            term: 'Virement',
            value: info.account ? (
              'Ouvert'
            ) : (
              <span className="text-ambre-ink dark:text-ambre">Compte à renseigner</span>
            ),
          },
          { term: 'Espèces', value: info.cash ? 'Acceptées' : 'Refusées' },
          { term: 'Délai', value: info.deadlineDays > 0 ? `${info.deadlineDays} jours` : 'Aucun' },
          { term: 'Remise', value: info.pickupPlace },
        ]}
      />
      <PaymentSettingsForm initial={initial} updatedAt={saved?.updatedAt ?? null} />
    </div>
  );
}
