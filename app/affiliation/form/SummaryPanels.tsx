'use client';

import React, { type RefObject } from 'react';
import { Button } from '@/app/components/ui/Button';
import { formatIban } from '@/app/lib/affiliation/config';
import { formatEuros } from '@/app/lib/affiliation/pricing';
import type { AffiliationConfig, AffiliationQuote } from '@/app/types/affiliation';
import type { Applicant } from './shared';

export function QuoteSummaryAside({
  config,
  quote,
}: {
  config: AffiliationConfig;
  quote: AffiliationQuote;
}): React.ReactElement {
  return (
    <aside
      aria-labelledby="aff-total-title"
      className="lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1 lg:self-start"
    >
      <div className="corner-ticks rounded-md border border-ink bg-paper p-5 dark:border-snow-3 dark:bg-night">
        <h3
          id="aff-total-title"
          className="font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-2 dark:text-snow-2"
        >
          Décompte {config.season}
        </h3>
        <table className="mt-3 w-full text-sm">
          <caption className="sr-only">Estimation de la cotisation</caption>
          <tbody className="divide-y divide-line dark:divide-night-line">
            {quote.lines.map((line, i) => (
              <tr key={i}>
                <td className="py-2 pr-3 align-top text-ink-2 dark:text-snow-2">{line.label}</td>
                <td className="py-2 text-right align-top font-semibold tabular-nums text-ink dark:text-snow">
                  {formatEuros(line.amount)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-ink dark:border-snow-2">
              <th
                scope="row"
                className="pt-3 text-left font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink dark:text-snow"
              >
                Total estimé
              </th>
              <td
                className="pt-3 text-right text-xl font-extrabold tabular-nums text-ink dark:text-snow"
                aria-live="polite"
              >
                {formatEuros(quote.total)}
              </td>
            </tr>
          </tfoot>
        </table>
        {config.payment.note && (
          <p className="mt-3 text-xs leading-relaxed text-ink-3 dark:text-snow-3">
            {config.payment.note}
          </p>
        )}
      </div>
    </aside>
  );
}

export function SubmissionConfirmation({
  config,
  applicant,
  quote,
  doneHeadingRef,
  onReset,
}: {
  config: AffiliationConfig;
  applicant: Applicant;
  quote: AffiliationQuote;
  doneHeadingRef: RefObject<HTMLHeadingElement | null>;
  onReset: () => void;
}): React.ReactElement {
  const reference = `Affiliation ${config.season} ${applicant.firstName} ${applicant.lastName}`.trim();
  return (
    <div
      role="status"
      className="stepper-pane-fade mt-10 space-y-6 rounded-lg border border-line bg-white p-8 text-center shadow-xs sm:p-10 dark:border-night-line dark:bg-night-2"
    >
      <div className="stepper-ok-pop mx-auto flex size-16 items-center justify-center rounded-full border border-vert/25 bg-vert/10 text-vert">
        <svg viewBox="0 0 24 24" fill="none" className="size-8" aria-hidden="true">
          <path
            d="M5 13l4 4L19 7"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stepper-check-draw"
          />
        </svg>
      </div>
      <div className="mx-auto max-w-md space-y-2">
        <h3
          ref={doneHeadingRef}
          tabIndex={-1}
          className="text-2xl font-extrabold tracking-tight text-ink focus:outline-none dark:text-white"
        >
          Bulletin bien reçu
        </h3>
        <p className="text-sm leading-relaxed text-ink-3 dark:text-snow-3">
          Merci <strong className="text-ink dark:text-white">{applicant.firstName}</strong>. Le trésorier vérifie votre bulletin
          et vous confirme le total par e-mail à <strong className="text-ink dark:text-white">{applicant.email}</strong>.
          Attendez sa confirmation avant de payer.
        </p>
        <p className="text-sm leading-relaxed text-ink-3 dark:text-snow-3">
          Nouveau au club ? Une fois votre inscription validée, ouvrez votre accès au site avec cette même adresse :
          « Se connecter », puis « 1re connexion ».
        </p>
      </div>
      <dl className="mx-auto max-w-lg divide-y divide-line rounded-md border border-line bg-paper px-5 text-left text-sm dark:divide-night-line dark:border-night-line dark:bg-night">
        <div className="flex justify-between gap-4 py-2.5">
          <dt className="text-ink-2 dark:text-snow-2">Total estimé</dt>
          <dd className="font-bold tabular-nums text-ink dark:text-snow">{formatEuros(quote.total)}</dd>
        </div>
        {config.payment.iban && (
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-ink-2 dark:text-snow-2">Compte {config.payment.beneficiary}</dt>
            <dd className="whitespace-nowrap tabular-nums text-ink dark:text-snow">
              {formatIban(config.payment.iban)}
            </dd>
          </div>
        )}
        <div className="flex justify-between gap-4 py-2.5">
          <dt className="text-ink-2 dark:text-snow-2">Communication</dt>
          <dd className="text-right text-ink dark:text-snow">{reference}</dd>
        </div>
      </dl>
      {config.payment.note && (
        <p className="mx-auto max-w-lg text-xs text-ink-3 dark:text-snow-3">{config.payment.note}</p>
      )}
      <div>
        <Button type="button" variant="outline" onClick={onReset}>
          Envoyer un autre bulletin
        </Button>
      </div>
    </div>
  );
}
