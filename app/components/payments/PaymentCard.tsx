'use client';

import React, { useEffect, useState } from 'react';
import { ClipboardDocumentCheckIcon, ClipboardDocumentIcon } from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import { generateQrCodeSvg } from '@/app/lib/qrcode';
import { formatPaymentReference } from '@/app/lib/payments/ogm';
import type { PaymentInfo } from '@/app/lib/payments/settings';
import { formatEuro } from './format';

interface PaymentCardProps {
  /** 12-digit structured communication, unformatted. */
  reference: string;
  amountEur: number;
  /** EPC QR text, or null while the club account is not configured. */
  epcPayload: string | null;
  /** Club payment setup (account, cash, deadline), from toPaymentInfo. */
  info: PaymentInfo;
}

/** IBAN in groups of four: BE68 5390 0754 7034. */
function groupIban(iban: string): string {
  return iban.replace(/\s/g, '').replace(/(.{4})(?=.)/g, '$1 ');
}

/** "À régler dans les 7 jours." — empty when the club sets no deadline. */
export function deadlineSentence(days: number): string {
  if (days <= 0) return '';
  return days === 1 ? 'À régler dans les 24 heures.' : `À régler dans les ${days} jours.`;
}

function CopyRow({
  label,
  value,
  copyValue,
  note,
}: {
  label: string;
  value: string;
  copyValue: string;
  /** Plain text under the value, not copied (e.g. the account holder). */
  note?: string;
}): React.ReactElement {
  const [copied, setCopied] = useState(false);
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(copyValue);
      setCopied(true);
      toast.success(`${label} copié`);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error('Copie impossible, sélectionnez le texte.');
    }
  };
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line dark:border-night-line pt-3">
      <div className="min-w-0">
        <div className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
          {label}
        </div>
        <div className="break-all font-narrow text-sm font-semibold tabular-nums text-ink dark:text-snow">{value}</div>
        {note && <div className="text-xs text-ink-2 dark:text-snow-2">{note}</div>}
      </div>
      <button
        type="button"
        onClick={copy}
        aria-label={`Copier ${label.toLowerCase()}`}
        className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-md border border-line text-ink-3 hover:border-brand hover:text-brand dark:border-night-line dark:text-snow-3"
      >
        {copied ? (
          <ClipboardDocumentCheckIcon className="h-5 w-5 text-brand" aria-hidden="true" />
        ) : (
          <ClipboardDocumentIcon className="h-5 w-5" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

export default function PaymentCard({ reference, amountEur, epcPayload, info }: PaymentCardProps): React.ReactElement {
  const [qrSvg, setQrSvg] = useState('');

  useEffect(() => {
    if (!epcPayload) return;
    let active = true;
    generateQrCodeSvg(epcPayload, { errorCorrectionLevel: 'M' })
      .then((svg) => active && setQrSvg(svg))
      .catch((err) => console.error('QR de paiement impossible', err));
    return () => {
      active = false;
    };
  }, [epcPayload]);

  const formattedReference = formatPaymentReference(reference);
  const { account, cash } = info;
  const deadline = deadlineSentence(info.deadlineDays);

  return (
    <section
      aria-label="Paiement"
      className="space-y-4 rounded-lg border border-line bg-white p-6 dark:border-night-line dark:bg-night-2"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink dark:text-white">
          Payer cette commande
        </h3>
        <span className="text-2xl font-extrabold tabular-nums tracking-tight text-brand">{formatEuro(amountEur)}</span>
      </div>

      {epcPayload ? (
        <>
          <div
            role="img"
            aria-label="QR code de paiement SEPA"
            className="mx-auto size-48 rounded-sm border border-line bg-white p-1 [&>svg]:size-full"
            // generateQrCodeSvg output is produced by our own lib from server-built text.
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
          <p className="text-sm text-ink-2 dark:text-snow-2">
            Scannez avec l&apos;app de votre banque : montant et communication structurée sont déjà remplis. Le paiement
            est reconnu automatiquement.
          </p>
        </>
      ) : (
        <p className="rounded-md border border-line bg-paper-2 p-3 text-sm text-ink dark:border-night-line dark:bg-night-2 dark:text-snow">
          Coordonnées bancaires du club bientôt disponibles — gardez cette référence.
        </p>
      )}

      <p className="text-xs font-semibold text-ink dark:text-snow">
        Montant exact et communication structurée obligatoires.{deadline ? ` ${deadline}` : ''}
      </p>

      <CopyRow label="Communication structurée" value={formattedReference} copyValue={formattedReference} />
      {epcPayload && account && (
        <>
          <CopyRow
            label="IBAN"
            value={groupIban(account.iban)}
            copyValue={account.iban}
            note={`Au nom de ${account.beneficiary}`}
          />
          {account.bic && <CopyRow label="BIC" value={account.bic} copyValue={account.bic} />}
        </>
      )}

      {cash && (
        <p className="border-t border-line pt-3 text-xs text-ink-2 dark:border-night-line dark:text-snow-2">
          Espèces acceptées {cash.instructions} : le trésorier marque alors la commande payée.
        </p>
      )}
    </section>
  );
}
