'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../context/AuthContext';
import { requestAccountActivationAction } from '../../actions';
import { reportRefusal } from '@/app/lib/logging/report-error';
import { loginUrlFrom, redirectFromContinueUrl } from '../../lib/auth/safe-redirect';
import {
  AuthCard,
  AuthHomeLink,
  AuthLink,
  AuthShell,
  AuthTitle,
} from '../../components/auth/AuthShell';
import Badge from '../../components/ui/Badge';
import { Button, buttonVariants } from '../../components/ui/Button';
import { Field } from '../../components/ui/Field';
import { PasswordToggle } from '../../components/auth/PasswordToggle';
import { PasswordStrengthMeter } from '../../components/auth/PasswordStrengthMeter';
import {
  getFirebaseAuth,
  verifyPasswordResetCode,
  confirmPasswordReset,
  applyActionCode,
} from '../../lib/firebase/client';
import {
  LockClosedIcon,
  KeyIcon,
  EnvelopeIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  ArrowPathIcon,
  SparklesIcon,
  ArrowRightIcon,
  ShieldCheckIcon,
} from '@heroicons/react/24/outline';

type ActionStatus = 'verifying' | 'ready' | 'expired' | 'success' | 'email_verified' | 'error';

const alertClass =
  'flex items-start gap-2.5 rounded-md border border-brand/40 bg-brand/10 p-3.5 text-xs text-brand-strong dark:text-brand-soft';

function AuthActionHandler(): React.ReactElement {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();

  const mode = searchParams.get('mode') || 'resetPassword';
  const oobCode = searchParams.get('oobCode') || '';
  // The page the member was heading for when they asked for the link (the weekend poll, for instance).
  const target = redirectFromContinueUrl(searchParams.get('continueUrl'));

  const [status, setStatus] = useState<ActionStatus>('verifying');
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const refuse = (message: string): void => {
    setErrorMessage(message);
    reportRefusal(message);
  };

  // Recovery form state for expired links
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [recoverySuccess, setRecoverySuccess] = useState('');

  useEffect(() => {
    let isMounted = true;

    async function verifyCode() {
      if (!oobCode) {
        setStatus('expired');
        return;
      }

      try {
        const auth = getFirebaseAuth();

        if (mode === 'resetPassword' || mode === 'signIn') {
          const verifiedEmail = await verifyPasswordResetCode(auth, oobCode);
          if (isMounted) {
            setEmail(verifiedEmail);
            setRecoveryEmail(verifiedEmail);
            setStatus('ready');
          }
        } else if (mode === 'verifyEmail') {
          await applyActionCode(auth, oobCode);
          if (isMounted) {
            setStatus('email_verified');
          }
        } else {
          if (isMounted) {
            setStatus('ready');
          }
        }
      } catch (err: unknown) {
        console.warn('Action code verification failed:', err);
        if (isMounted) {
          setStatus('expired');
        }
      }
    }

    verifyCode();

    return () => {
      isMounted = false;
    };
  }, [mode, oobCode]);

  // Handle password submission
  const handlePasswordSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setErrorMessage('');

    if (newPassword.length < 6) {
      setErrorMessage('Le mot de passe doit comporter au moins 6 caractères.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('Les deux mots de passe ne correspondent pas.');
      return;
    }

    setIsSubmitting(true);

    try {
      const auth = getFirebaseAuth();
      await confirmPasswordReset(auth, oobCode, newPassword);

      setStatus('success');

      // Attempt automatic sign-in if email is known
      if (email) {
        try {
          const loggedIn = await login(email, newPassword);
          if (loggedIn) {
            setTimeout(() => {
              router.push(target);
            }, 1800);
            return;
          }
        } catch (loginErr) {
          console.warn('Auto login after reset failed, user can login manually:', loginErr);
        }
      }

      setTimeout(() => {
        router.push(loginUrlFrom(target));
      }, 2200);
    } catch (err: unknown) {
      console.error('Password reset failed:', err);
      setIsSubmitting(false);
      const code = (err as { code?: unknown } | null)?.code;
      if (code === 'auth/expired-action-code' || code === 'auth/invalid-action-code') {
        setStatus('expired');
        return;
      }
      refuse(
        code === 'auth/weak-password'
          ? 'Ce mot de passe est trop simple. Choisissez-en un plus long.'
          : 'Le mot de passe n’a pas pu être enregistré. Vérifiez votre connexion et réessayez.'
      );
    }
  };

  // Handle recovery link generation if link expired
  const handleRecoverySubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setErrorMessage('');
    setRecoverySuccess('');
    setRecoveryLoading(true);

    try {
      if (!recoveryEmail.trim()) {
        setErrorMessage('Veuillez renseigner votre adresse email.');
        setRecoveryLoading(false);
        return;
      }

      // The server prepares the account and has Firebase email the link (never returned here).
      const result = await requestAccountActivationAction(recoveryEmail.trim(), target);
      if (result.success) {
        setRecoverySuccess(result.message);
      } else {
        refuse(result.message || 'Impossible d\'envoyer le nouveau lien.');
      }
    } catch {
      refuse('Une erreur est survenue. Veuillez réessayer.');
    } finally {
      setRecoveryLoading(false);
    }
  };

  return (
    <div className="relative z-10 w-full max-w-md space-y-6">
      {/* ──── Verification Loader ──── */}
      {status === 'verifying' && (
        <AuthCard className="space-y-4 text-center sm:p-10">
          <ArrowPathIcon className="mx-auto h-8 w-8 animate-spin text-brand" aria-hidden="true" />
          <div className="space-y-1">
            <h1 className="font-wide text-lg font-extrabold uppercase text-ink dark:text-white">
              Vérification de la clé de sécurité
            </h1>
            <p className="text-xs text-ink-3 dark:text-snow-3">
              Validation du jeton d’authentification auprès de Blanmont…
            </p>
          </div>
        </AuthCard>
      )}

      {/* ──── Ready Form : Define Password ──── */}
      {status === 'ready' && (
        <AuthCard>
          <div className="space-y-3 text-center">
            <Badge variant="brand" icon={ShieldCheckIcon}>
              Activation sécurisée
            </Badge>
            <AuthTitle>Définir votre mot de passe</AuthTitle>
            {email && (
              <p className="text-xs text-ink-3 dark:text-snow-3">
                Compte membre : <strong className="font-semibold text-ink dark:text-white">{email}</strong>
              </p>
            )}
          </div>

          {errorMessage && (
            <div role="alert" className={alertClass}>
              <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form className="space-y-4" onSubmit={handlePasswordSubmit}>
            <Field
              id="new-password"
              name="password"
              label="Nouveau mot de passe"
              type={showPassword ? 'text' : 'password'}
              icon={KeyIcon}
              minLength={6}
              maxLength={128}
              required
              autoFocus
              autoComplete="new-password"
              aria-describedby="new-password-strength"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 6 caractères"
              trailing={<PasswordToggle shown={showPassword} onToggle={() => setShowPassword(!showPassword)} />}
            />
            <PasswordStrengthMeter id="new-password-strength" password={newPassword} className="-mt-2" />

            <Field
              id="confirm-password"
              name="confirmPassword"
              label="Confirmer le mot de passe"
              type={showPassword ? 'text' : 'password'}
              icon={LockClosedIcon}
              minLength={6}
              maxLength={128}
              required
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Répétez votre mot de passe"
            />

            <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <ArrowPathIcon className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Enregistrement en cours…</span>
                </>
              ) : (
                <>
                  <CheckCircleIcon className="h-4 w-4" aria-hidden="true" />
                  <span>Enregistrer mon mot de passe</span>
                </>
              )}
            </Button>
          </form>

          <div className="border-t border-line pt-4 text-center dark:border-night-line">
            <AuthLink href="/login">← Retour à la connexion</AuthLink>
          </div>
        </AuthCard>
      )}

      {/* ──── Expired / Invalid Code State (Replacing the broken Firebase screen) ──── */}
      {status === 'expired' && (
        <AuthCard>
          <div className="space-y-3 text-center">
            <Badge variant="warning" icon={ExclamationTriangleIcon}>
              Lien expiré
            </Badge>
            <AuthTitle>Lien expiré ou déjà utilisé</AuthTitle>
            <p className="mx-auto max-w-sm text-xs leading-relaxed text-ink-2 dark:text-snow-2">
              Pour des raisons de sécurité, les liens d’activation sont à usage unique et expirent rapidement.
            </p>
          </div>

          {errorMessage && (
            <div role="alert" className={alertClass}>
              <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          {recoverySuccess && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-md border border-vert/30 bg-vert-tint p-3.5 text-xs text-vert-strong dark:bg-vert/15 dark:text-vert-vif"
            >
              <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{recoverySuccess}</span>
            </div>
          )}

          {!recoverySuccess && (
            <form className="space-y-4" onSubmit={handleRecoverySubmit}>
              <Field
                id="recovery-email"
                name="email"
                type="email"
                label="Votre adresse email"
                icon={EnvelopeIcon}
                maxLength={254}
                autoComplete="email"
                required
                value={recoveryEmail}
                onChange={(e) => setRecoveryEmail(e.target.value)}
                placeholder="nom@exemple.be"
              />

              <Button type="submit" size="lg" className="w-full" disabled={recoveryLoading}>
                {recoveryLoading ? (
                  <>
                    <ArrowPathIcon className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Envoi en cours…</span>
                  </>
                ) : (
                  <>
                    <SparklesIcon className="h-4 w-4" aria-hidden="true" />
                    <span>Recevoir un nouveau lien par email</span>
                  </>
                )}
              </Button>
            </form>
          )}

          <div className="border-t border-line pt-4 text-center dark:border-night-line">
            <AuthLink href="/login">← Retour à la page de connexion</AuthLink>
          </div>
        </AuthCard>
      )}

      {/* ──── Success State ──── */}
      {status === 'success' && (
        <AuthCard className="space-y-4 text-center sm:p-10">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-vert/40 bg-vert-tint text-vert-strong dark:bg-vert/15 dark:text-vert-vif">
            <CheckCircleIcon className="h-7 w-7" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h1 className="font-wide text-xl font-extrabold uppercase text-ink dark:text-white">
              Mot de passe enregistré
            </h1>
            <p className="text-xs text-vert-strong dark:text-vert-vif">
              Votre compte est maintenant actif. Connexion automatique en cours…
            </p>
          </div>
          <Link href={target} className={buttonVariants({ size: 'lg' })}>
            <span>{target === '/' ? 'Accéder au club' : 'Continuer'}</span>
            <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
          </Link>
        </AuthCard>
      )}

      {/* ──── Email Verified State ──── */}
      {status === 'email_verified' && (
        <AuthCard className="space-y-4 text-center sm:p-10">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-vert/40 bg-vert-tint text-vert-strong dark:bg-vert/15 dark:text-vert-vif">
            <CheckCircleIcon className="h-7 w-7" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h1 className="font-wide text-xl font-extrabold uppercase text-ink dark:text-white">
              Email vérifié avec succès
            </h1>
            <p className="text-xs text-vert-strong dark:text-vert-vif">
              Votre adresse email a bien été confirmée.
            </p>
          </div>
          <Link href="/login" className={buttonVariants({ size: 'lg' })}>
            <span>Se connecter</span>
            <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
          </Link>
        </AuthCard>
      )}

      <AuthHomeLink />
    </div>
  );
}

export default function AuthActionPage(): React.ReactElement {
  return (
    <AuthShell>
      <Suspense
        fallback={
          <div className="neatline relative w-full max-w-md bg-white p-8 text-center text-xs text-ink-3 dark:bg-night-2 dark:text-snow-3">
            <ArrowPathIcon className="mx-auto mb-2 h-5 w-5 animate-spin text-brand" aria-hidden="true" />
            <span>Vérification de la clé de sécurité…</span>
          </div>
        }
      >
        <AuthActionHandler />
      </Suspense>
    </AuthShell>
  );
}
