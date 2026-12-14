'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../context/AuthContext';
import {
  AuthCard,
  AuthHomeLink,
  AuthShell,
  AuthTitle,
  authLinkButtonClass,
} from '../components/auth/AuthShell';
import { Button } from '../components/ui/Button';
import { Field, fieldClass, labelClass } from '../components/ui/Field';
import { cn } from '../utils/cn';
import { requestAccountActivationAction } from '../actions';
import { LOGIN_FAILURE_MESSAGES } from '../lib/auth/login-messages';
import { safeRedirectPath } from '../lib/auth/safe-redirect';
import { loginContextLine } from '../lib/auth/login-context';
import {
  LockClosedIcon,
  EnvelopeIcon,
  KeyIcon,
  ExclamationCircleIcon,
  CheckCircleIcon,
  ArrowPathIcon,
  ArrowLeftIcon,
} from '@heroicons/react/24/outline';

type AuthMode = 'login' | 'activate';

function LoginForm(): React.ReactElement {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { loginWithReason, isAuthenticated, isLoading: authLoading } = useAuth();

  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Sync mode with URL query if present (e.g. /login?mode=activate)
  useEffect(() => {
    const initialMode = searchParams.get('mode');
    if (initialMode === 'activate' || initialMode === 'reset') {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs mode from the URL query
      setMode('activate');
    }
  }, [searchParams]);

  // A signed-in member (after sign-in, or already signed in when landing here) goes back to the
  // `redirect` target (same-origin relative path only, otherwise home).
  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      router.replace(safeRedirectPath(searchParams.get('redirect')));
    }
  }, [authLoading, isAuthenticated, router, searchParams]);

  // Handle Login Submission
  const handleLogin = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');
    setIsLoading(true);

    try {
      if (!email.trim() || !password) {
        setError('Veuillez renseigner votre email et mot de passe.');
        setIsLoading(false);
        return;
      }

      const result = await loginWithReason(email.trim(), password);
      // On success the effect above navigates to the redirect target once the session is set.
      if (!result.ok) {
        setError(LOGIN_FAILURE_MESSAGES[result.reason]);
      }
    } catch {
      setError('Une erreur est survenue lors de la connexion.');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle First-Time Activation / Password Reset Submission
  const handleActivation = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');
    setIsLoading(true);

    try {
      if (!email.trim()) {
        setError('Veuillez renseigner votre adresse email.');
        setIsLoading(false);
        return;
      }

      // The server prepares the account and has Firebase email the link (never returned here).
      const result = await requestAccountActivationAction(email.trim());
      if (result.success) {
        setSuccessMessage(result.message);
      } else {
        setError(result.message || 'Impossible d\'envoyer le lien d\'activation.');
      }
    } catch (err: unknown) {
      console.error(err);
      setError('Une erreur inattendue est survenue lors de l\'envoi du lien.');
    } finally {
      setIsLoading(false);
    }
  };

  const contextLine = loginContextLine(searchParams.get('redirect'));
  const switchMode = (next: AuthMode): void => {
    setMode(next);
    setError('');
    setSuccessMessage('');
  };
  const tabClass = (active: boolean): string =>
    `inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-md border px-3 py-2.5 text-xs font-bold uppercase tracking-wider transition-colors duration-150 ${
      active
        ? 'border-line bg-white text-ink dark:border-night-line dark:bg-night-3 dark:text-white'
        : 'border-transparent text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-white'
    }`;

  return (
    <div className="relative z-10 w-full max-w-md space-y-6">
      <AuthCard>
        {/* Header */}
        <div className="space-y-2 text-center">
          <AuthTitle>Espace Peloton</AuthTitle>
          <p className="text-xs text-ink-3 dark:text-snow-3">
            Club de Blanmont · Membres &amp; Administration
          </p>
          {contextLine && (
            <p className="text-sm font-semibold text-ink dark:text-snow" data-testid="login-context">
              {contextLine}
            </p>
          )}
        </div>

        {/* Segmented Mode Switcher */}
        <div className="grid grid-cols-2 gap-1 rounded-md border border-line bg-paper-2 p-1 dark:border-night-line dark:bg-night">
          <button
            type="button"
            aria-pressed={mode === 'login'}
            onClick={() => switchMode('login')}
            className={tabClass(mode === 'login')}
          >
            Connexion
          </button>
          <button
            type="button"
            aria-pressed={mode === 'activate'}
            onClick={() => switchMode('activate')}
            className={tabClass(mode === 'activate')}
          >
            <span className="whitespace-nowrap">1re connexion</span>
          </button>
        </div>

        {/* Status Notifications */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-md border border-brand/40 bg-brand/10 p-3.5 text-xs text-brand-strong dark:text-brand-soft"
          >
            <ExclamationCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-md border border-vert/30 bg-vert-tint p-3.5 text-xs text-vert-strong dark:bg-vert/15 dark:text-vert-vif"
          >
            <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="leading-relaxed">{successMessage}</span>
          </div>
        )}

        {/* ──── Tab 1 : Standard Login ──── */}
        {mode === 'login' ? (
          <form className="space-y-4" onSubmit={handleLogin}>
            <Field
              id="login-email"
              name="email"
              type="email"
              label="Adresse e-mail"
              icon={EnvelopeIcon}
              maxLength={254}
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nom@exemple.be"
            />

            <div>
              <div className="flex items-end justify-between">
                <label htmlFor="login-password" className={labelClass}>
                  Mot de passe
                </label>
                <button
                  type="button"
                  onClick={() => switchMode('activate')}
                  className={`${authLinkButtonClass} -my-3 hover:text-brand dark:hover:text-brand-soft`}
                >
                  Oublié ?
                </button>
              </div>
              <div className="relative">
                <KeyIcon
                  className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-ink-3 dark:text-snow-3"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  name="password"
                  type="password"
                  maxLength={128}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={cn(fieldClass, 'pl-10')}
                />
              </div>
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={isLoading}>
              {isLoading ? (
                <>
                  <ArrowPathIcon className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Connexion en cours…</span>
                </>
              ) : (
                <>
                  <LockClosedIcon className="h-4 w-4" aria-hidden="true" />
                  <span>Se connecter</span>
                </>
              )}
            </Button>
          </form>
        ) : (
          /* ──── Tab 2 : First-Time Activation / Reset ──── */
          <form className="space-y-4" onSubmit={handleActivation}>
            <div className="space-y-1 rounded-md border border-line bg-paper-2 p-3 text-xs leading-relaxed text-ink-2 dark:border-night-line dark:bg-night dark:text-snow-2">
              <p className="font-semibold text-ink dark:text-snow">Réservé aux membres inscrits au club</p>
              <p>
                Entrez l’adresse email enregistrée par l’administration du club. Seuls les membres déjà
                répertoriés dans la base de données peuvent activer leur compte et définir leur mot de
                passe.
              </p>
            </div>

            <Field
              id="activate-email"
              name="email"
              type="email"
              label="Adresse e-mail du membre"
              icon={EnvelopeIcon}
              maxLength={254}
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nom@exemple.be"
            />

            <Button type="submit" size="lg" className="w-full" disabled={isLoading}>
              {isLoading ? (
                <>
                  <ArrowPathIcon className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Vérification du membre…</span>
                </>
              ) : (
                <>
                  <EnvelopeIcon className="h-4 w-4" aria-hidden="true" />
                  <span>Recevoir le lien par email</span>
                </>
              )}
            </Button>
          </form>
        )}

        {/* Footer Assistance */}
        <div className="border-t border-line pt-4 text-center dark:border-night-line">
          {mode === 'login' ? (
            <button type="button" onClick={() => switchMode('activate')} className={authLinkButtonClass}>
              Nouveau membre ?{' '}
              <strong className="font-semibold text-ink underline underline-offset-2 dark:text-white">
                Activez votre accès ici
              </strong>
            </button>
          ) : (
            <button type="button" onClick={() => switchMode('login')} className={authLinkButtonClass}>
              <ArrowLeftIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Vous avez déjà un mot de passe ? <strong>Se connecter</strong>
              </span>
            </button>
          )}
        </div>
      </AuthCard>

      <AuthHomeLink />
    </div>
  );
}

/**
 * Root page with Suspense wrapper for Next.js App Router static optimization.
 */
export default function LoginPage(): React.ReactElement {
  return (
    <AuthShell>
      <Suspense
        fallback={
          // Server-rendered before the form hydrates: it carries the page's h1, so the HTML a
          // crawler or screen reader gets first already names the page.
          <div className="neatline relative w-full max-w-md space-y-3 bg-white p-8 text-center text-xs text-ink-3 dark:bg-night-2 dark:text-snow-3">
            <AuthTitle>Espace Peloton</AuthTitle>
            <ArrowPathIcon className="mx-auto size-5 animate-spin text-brand" aria-hidden="true" />
            <p>Chargement de l’espace membre…</p>
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
