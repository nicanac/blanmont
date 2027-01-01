'use client';

import React, { useState } from 'react';
import { KeyIcon, LockClosedIcon } from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import {
  changePasswordAction as serverChangePasswordAction,
  requestAccountActivationAction as serverRequestAccountActivationAction,
} from '@/app/actions';
import { PasswordStrengthMeter } from '@/app/components/auth/PasswordStrengthMeter';
import { PasswordToggle } from '@/app/components/auth/PasswordToggle';
import { authLinkButtonClass } from '@/app/components/auth/AuthShell';
import { Button } from '@/app/components/ui/Button';
import { Field } from '@/app/components/ui/Field';
import { viaPractice } from '@/app/lib/brevet/gate';
import { reportRefusal } from '@/app/lib/logging/report-error';
import { isStaleActionError, showStaleVersionToast } from '@/app/lib/stale-action';

// The practice of « Le Brevet » answers these itself (docs/brevet.md).
const changePasswordAction = viaPractice('changePasswordAction', () => serverChangePasswordAction);
const requestAccountActivationAction = viaPractice('requestAccountActivationAction', () => serverRequestAccountActivationAction);

/** « Mot de passe » of the profile: a signed-in member changes it here, without any e-mail. */
export function ChangePasswordCard({ email }: { email?: string }): React.ReactElement {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const close = (): void => {
    setOpen(false);
    setCurrent('');
    setNext('');
    setShown(false);
    setError('');
  };

  const refuse = (message: string): void => {
    setError(message);
    reportRefusal(message);
  };

  const run = async (work: () => Promise<void>): Promise<void> => {
    setError('');
    setBusy(true);
    try {
      await work();
    } catch (err) {
      if (isStaleActionError(err)) showStaleVersionToast();
      else refuse('Le serveur ne répond pas. Vérifiez votre connexion et réessayez.');
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: React.FormEvent): void => {
    e.preventDefault();
    void run(async () => {
      const result = await changePasswordAction({ currentPassword: current, newPassword: next });
      if (!result.success) {
        refuse(result.error);
        return;
      }
      close();
      toast.success('Mot de passe changé. Vos autres appareils devront se reconnecter.');
    });
  };

  const sendLink = (): void => {
    void run(async () => {
      const result = await requestAccountActivationAction(email ?? '', '/profile');
      if (!result.success) {
        refuse(result.message);
        return;
      }
      close();
      toast.success(`Un lien pour choisir un nouveau mot de passe part vers ${email}. Regardez aussi dans les indésirables.`, {
        duration: 12_000,
      });
    });
  };

  return (
    <section
      id="mot-de-passe"
      aria-labelledby="change-password-title"
      className="scroll-mt-24 space-y-6 rounded-md border border-line bg-white p-6 sm:p-8 dark:border-night-line dark:bg-night-2"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 id="change-password-title" className="flex items-center gap-2 text-lg font-bold text-ink dark:text-snow">
            <KeyIcon className="size-5 text-brand" aria-hidden="true" />
            Mot de passe
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-ink-3 dark:text-snow-3">Changez-le ici, sans passer par un e-mail.</p>
        </div>
        {!open && (
          <Button type="button" variant="outline" aria-label="Changer le mot de passe" onClick={() => setOpen(true)}>
            Changer
          </Button>
        )}
      </div>

      {open && (
        <form className="space-y-4" onSubmit={submit}>
          {/* Tells a password manager which account this is. */}
          <input type="text" name="username" autoComplete="username" value={email ?? ''} readOnly hidden />
          <Field
            id="current-password"
            name="currentPassword"
            label="Mot de passe actuel"
            type={shown ? 'text' : 'password'}
            icon={LockClosedIcon}
            maxLength={128}
            required
            autoFocus
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            trailing={<PasswordToggle shown={shown} onToggle={() => setShown(!shown)} />}
          />
          <Field
            id="profile-new-password"
            name="newPassword"
            label="Nouveau mot de passe"
            type={shown ? 'text' : 'password'}
            icon={KeyIcon}
            minLength={6}
            maxLength={128}
            required
            autoComplete="new-password"
            aria-describedby="profile-new-password-strength"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            placeholder="Minimum 6 caractères"
          />
          <PasswordStrengthMeter id="profile-new-password-strength" password={next} className="-mt-2" />

          {error && (
            <p role="alert" className="text-sm font-semibold text-brand-strong dark:text-brand-soft">
              {error}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" isLoading={busy}>
              Enregistrer le mot de passe
            </Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={close}>
              Annuler
            </Button>
          </div>
          {email && (
            <button type="button" className={authLinkButtonClass} disabled={busy} onClick={sendLink}>
              Mot de passe actuel oublié ? Recevoir un lien par e-mail
            </button>
          )}
        </form>
      )}
    </section>
  );
}
