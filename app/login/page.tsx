'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../context/AuthContext';
import {
  AuthCard,
  AuthHomeLink,
  AuthLink,
  AuthShell,
  AuthTitle,
  authLinkButtonClass,
} from '../components/auth/AuthShell';
import { Button } from '../components/ui/Button';
import { Field, fieldClass, labelClass } from '../components/ui/Field';
import { cn } from '../utils/cn';
import { PasswordToggle } from '../components/auth/PasswordToggle';
import { LinkSentPanel } from '../components/auth/LinkSentPanel';
import { getCurrentSessionUserAction, requestAccountActivationAction } from '../actions';
import { reportRefusal } from '@/app/lib/logging/report-error';
import { LOGIN_FAILURE_MESSAGES } from '../lib/auth/login-messages';
import { PASSWORD_CHOSEN_PARAM, safeRedirectPath } from '../lib/auth/safe-redirect';
import { loginContextLine } from '../lib/auth/login-context';
import {
  LockClosedIcon,
  EnvelopeIcon,
  KeyIcon,
  ExclamationCircleIcon,
  ArrowPathIcon,
  ArrowLeftIcon,
} from '@heroicons/react/24/outline';

type AuthMode = 'login' | 'activate';

/** After this many refused sign-ins, the card offers the two ways out instead of one more try. */
const FAILURES_BEFORE_HELP = 2;

function LoginForm(): React.ReactElement {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTarget = safeRedirectPath(searchParams.get('redirect'));
  const { loginWithReason, isAuthenticated, isLoading: authLoading } = useAuth();

  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [failures, setFailures] = useState(0);
  /** Address the password link was asked for, who sends it, and how many times. */
  const [linkSent, setLinkSent] = useState<{ email: string; sender: string | null; count: number } | null>(null);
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
      router.replace(redirectTarget);
    }
  }, [authLoading, isAuthenticated, router, redirectTarget]);

  // Handle Login Submission
  const handleLogin = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setError('');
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
        if (result.reason === 'invalid_credentials' || result.reason === 'too_many_attempts') {
          setFailures((n) => n + 1);
        }
      }
    } catch {
      refuse('Une erreur est survenue lors de la connexion.');
    } finally {
      setIsLoading(false);
    }
  };

  /** An answer the member did not want: shown here, and written in the journal. */
  const refuse = (message: string): void => {
    setError(message);
    reportRefusal(message);
  };

  /** Asks for the password link. The server prepares the account and has Firebase email it (never returned here). */
  const sendLink = async (): Promise<void> => {
    setError('');
    const address = email.trim();
    if (!address) {
      setError('Veuillez renseigner votre adresse email.');
      return;
    }
    setIsLoading(true);
    try {
      const result = await requestAccountActivationAction(address, redirectTarget);
      if (result.success) {
        setMode('activate');
        setFailures(0);
        setLinkSent((previous) => ({ email: address, sender: result.sender ?? null, count: (previous?.count ?? 0) + 1 }));
      } else {
        refuse(result.message || 'Impossible d\'envoyer le lien d\'activation.');
      }
    } catch (err: unknown) {
      console.error(err);
      refuse('Une erreur inattendue est survenue lors de l\'envoi du lien.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleActivation = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    await sendLink();
  };

  /** The link may have signed the member in, in another tab of this browser: no need to type it all again. */
  const continueAfterLink = async (): Promise<void> => {
    try {
      if (await getCurrentSessionUserAction()) {
        window.location.assign(redirectTarget);
        return;
      }
    } catch {
      // Session unknown: the form does the job.
    }
    switchMode('login');
  };

  // Back from Firebase's own page, where the e-mail link lets members choose their password.
  const contextLine = searchParams.has(PASSWORD_CHOSEN_PARAM)
    ? 'Votre mot de passe est enregistré. Connectez-vous avec.'
    : loginContextLine(searchParams.get('redirect'));
  const switchMode = (next: AuthMode): void => {
    setMode(next);
    setError('');
    setLinkSent(null);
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
                  type={showPassword ? 'text' : 'password'}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={128}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={cn(fieldClass, 'pl-10 pr-12')}
                />
                <div className="absolute right-0 top-0 flex h-full items-center">
                  <PasswordToggle shown={showPassword} onToggle={() => setShowPassword(!showPassword)} />
                </div>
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

            {failures >= FAILURES_BEFORE_HELP && (
              <div
                role="status"
                className="space-y-2 rounded-md border border-line bg-paper-2 p-3 dark:border-night-line dark:bg-night"
              >
                <p className="text-sm font-semibold text-ink dark:text-snow">Toujours bloqué ?</p>
                <p className="text-xs leading-relaxed text-ink-2 dark:text-snow-2">
                  Le plus simple est de choisir un nouveau mot de passe : nous envoyons un lien à
                  l’adresse tapée ci-dessus.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={isLoading}
                  onClick={() => void sendLink()}
                >
                  Nouveau mot de passe
                </Button>
                <div className="text-center">
                  <AuthLink href="/contact">Demander de l’aide au club</AuthLink>
                </div>
              </div>
            )}
          </form>
        ) : linkSent ? (
          <LinkSentPanel
            key={linkSent.count}
            email={linkSent.email}
            sender={linkSent.sender}
            resending={isLoading}
            onResend={() => void sendLink()}
            onSignIn={() => void continueAfterLink()}
            onEditEmail={() => switchMode('activate')}
          />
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
