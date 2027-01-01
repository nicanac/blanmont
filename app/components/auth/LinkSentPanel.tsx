'use client';

import React, { useEffect, useState } from 'react';
import { ArrowPathIcon, EnvelopeOpenIcon } from '@heroicons/react/24/outline';
import { Button } from '../ui/Button';
import { AuthLink, authLinkButtonClass } from './AuthShell';

/** A second e-mail within the minute is refused (site-password-email.ts, and Firebase): the button waits this long. */
export const RESEND_DELAY_S = 60;

/**
 * What the member sees once the password link was asked for: where to look, who the e-mail comes
 * from, and the way on. The wording stays the same for an unknown address (no member enumeration).
 * Give it a new `key` at each send, so the wait before the next one starts again.
 */
export function LinkSentPanel({
  email,
  sender,
  resending,
  onResend,
  onSignIn,
  onEditEmail,
}: {
  email: string;
  /** Address the e-mail comes from; null when Firebase sends it, and its link then opens Firebase's own page. */
  sender: string | null;
  resending: boolean;
  onResend: () => void;
  onSignIn: () => void;
  onEditEmail: () => void;
}): React.ReactElement {
  const [wait, setWait] = useState(RESEND_DELAY_S);

  useEffect(() => {
    const timer = setInterval(() => setWait((left) => Math.max(0, left - 1)), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="space-y-4">
      <div role="status" className="space-y-2">
        <h2 className="flex items-center gap-2 whitespace-nowrap font-semiwide text-base font-bold text-ink sm:text-lg dark:text-snow">
          <EnvelopeOpenIcon className="size-5 shrink-0 text-vert-strong dark:text-vert-vif" aria-hidden="true" />
          Regardez vos e-mails
        </h2>
        <p className="text-sm leading-relaxed text-ink-2 dark:text-snow-2">
          Si <strong className="break-all font-semibold text-ink dark:text-snow">{email}</strong> est
          l’adresse enregistrée au club, un e-mail pour choisir votre mot de passe vient de partir. Il
          arrive en général en moins de 2 minutes.
        </p>
      </div>

      <dl className="space-y-2 border-y border-line py-3 text-sm dark:border-night-line">
        {sender && (
          <div>
            <dt className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
              Expéditeur
            </dt>
            <dd className="break-all text-ink dark:text-snow">{sender}</dd>
          </div>
        )}
        {!sender && (
          <div>
            <dt className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
              Après le lien
            </dt>
            <dd className="text-ink dark:text-snow">
              Une page simple de Google s’ouvre, sans les couleurs du club : c’est normal. Choisissez-y votre mot de
              passe, puis revenez ici vous connecter.
            </dd>
          </div>
        )}
        <div>
          <dt className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
            Rien reçu ?
          </dt>
          <dd className="text-ink dark:text-snow">Ouvrez le dossier des spams ou courriers indésirables.</dd>
        </div>
      </dl>

      <div className="space-y-2">
        <Button type="button" size="lg" className="w-full" onClick={onSignIn}>
          J’ai mon mot de passe
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="w-full"
          disabled={resending || wait > 0}
          onClick={onResend}
        >
          {resending && <ArrowPathIcon className="h-4 w-4 animate-spin" aria-hidden="true" />}
          <span className="tabular-nums">
            {wait > 0 ? `Renvoyer dans ${wait} s` : 'Renvoyer l’e-mail'}
          </span>
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-x-4">
        <button type="button" onClick={onEditEmail} className={authLinkButtonClass}>
          Corriger l’adresse
        </button>
        <AuthLink href="/contact">Demander de l’aide au club</AuthLink>
      </div>
    </div>
  );
}
