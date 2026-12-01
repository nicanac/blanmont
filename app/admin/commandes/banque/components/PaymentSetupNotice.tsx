import React from 'react';
import Link from 'next/link';
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline';

const LINK =
  'inline-flex min-h-[44px] items-center font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink underline underline-offset-4 hover:text-brand-strong dark:text-snow';

/** One line on the Banque page: which account members pay to, or a warning while none is set. */
export default function PaymentSetupNotice({ iban }: { iban: string | null }): React.ReactElement {
  if (!iban) {
    return (
      <p
        role="status"
        className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-ambre/40 bg-ambre/10 px-4 py-2 text-sm text-ink dark:text-snow"
      >
        <ExclamationTriangleIcon className="h-5 w-5 shrink-0 text-ambre-ink dark:text-ambre" aria-hidden="true" />
        <span className="flex-1">Compte du club non renseigné : les membres n’ont ni IBAN ni QR code pour payer.</span>
        <Link href="/admin/commandes/paiements" className={LINK}>
          Configurer les paiements
        </Link>
      </p>
    );
  }
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-line bg-white px-4 py-2 text-sm text-ink-2 dark:border-night-line dark:bg-night-2 dark:text-snow-2">
      <span className="flex-1">
        Les membres paient sur{' '}
        <span className="font-narrow font-semibold tabular-nums text-ink dark:text-snow">
          {iban.replace(/(.{4})(?=.)/g, '$1 ')}
        </span>
        .
      </span>
      <Link href="/admin/commandes/paiements" className={LINK}>
        Modifier les paiements
      </Link>
    </p>
  );
}
