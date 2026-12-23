'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { use } from 'react';
import { toast } from 'sonner';
import { Spinner } from '@/app/components/ui/Spinner';
import { buttonVariants } from '@/app/components/ui/Button';
import AdminPageHeader from '../../../components/AdminPageHeader';
import AdminRecordUnavailable, { type RecordLoadFailure } from '../../../components/AdminRecordUnavailable';
import AdminFormActions from '../../../components/AdminFormActions';
import AdminSection from '../../../components/AdminSection';
import { adminInputClass, adminLabelClass } from '../../../components/AdminFields';

interface ResetPasswordPageProps {
  params: Promise<{ id: string }>;
}

export default function ResetPasswordPage({ params }: ResetPasswordPageProps): React.ReactElement {
  const { id } = use(params);
  const [isLoading, setIsLoading] = useState(true);
  const [failure, setFailure] = useState<RecordLoadFailure | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [memberName, setMemberName] = useState('');
  // The directory email is the member's login identifier.
  const [loginEmail, setLoginEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    const fetchMember = async (): Promise<void> => {
      try {
        const response = await fetch(`/api/admin/members/${id}`);
        if (response.ok) {
          const data = await response.json();
          setMemberName(data.name);
          setLoginEmail(typeof data.email === 'string' ? data.email.trim().toLowerCase() : '');
        } else {
          setFailure(response.status === 404 ? 'missing' : 'failed');
        }
      } catch (error) {
        console.error('Error fetching member:', error);
        setFailure('failed');
      } finally {
        setIsLoading(false);
      }
    };

    fetchMember();
  }, [id]);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const response = await fetch(`/api/admin/members/${id}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: newPassword }),
      });

      if (response.ok) {
        const data = await response.json().catch(() => ({}));
        if (typeof data.loginEmail === 'string') setLoginEmail(data.loginEmail);
        setSuccess(true);
        toast.success('Mot de passe réinitialisé avec succès !');
      } else {
        const data = await response.json();
        toast.error(data.error || 'Erreur lors de la réinitialisation');
      }
    } catch (error) {
      console.error('Error resetting password:', error);
      toast.error('Erreur lors de la réinitialisation');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner size="md" />
      </div>
    );
  }

  if (failure) {
    return (
      <AdminRecordUnavailable
        failure={failure}
        missingTitle="Ce membre n’existe plus"
        backHref="/admin/members"
        backLabel="Retour aux membres"
      />
    );
  }

  if (success) {
    return (
      <div className="space-y-6">
        <AdminPageHeader
          variant="compact"
          backHref="/admin/members"
          backLabel="Retour à l’annuaire des membres"
          title="Mot de passe réinitialisé"
        />
        <AdminSection title="Accès transmis" className="max-w-xl">
          <p className="text-xs text-ink dark:text-snow">
            Le mot de passe de <strong>{memberName}</strong> a été réinitialisé avec succès.
          </p>
          {loginEmail && (
            <p className="mt-2 text-xs text-ink-3 dark:text-snow-3">
              Transmettez-lui son identifiant : <strong className="break-all">{loginEmail}</strong> et ce mot de passe, à
              saisir dans l&apos;onglet « Connexion » de la page de connexion.
            </p>
          )}
          <Link
            href="/admin/members"
            className={`${buttonVariants({ variant: 'admin-primary' })} mt-4`}
          >
            Retour aux membres
          </Link>
        </AdminSection>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        variant="compact"
        backHref="/admin/members"
        backLabel="Retour à l’annuaire des membres"
        title="Réinitialiser le mot de passe"
        description={`Pour ${memberName}`}
      />

      {/* Form */}
      <form onSubmit={handleSubmit} className="max-w-xl space-y-6">
        <AdminSection tone="band" title="Identifiant et mot de passe">
          <div>
            <label htmlFor="password" className={adminLabelClass}>
              Nouveau mot de passe *
            </label>
            <input
              type="password"
              id="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className={adminInputClass}
              placeholder="Minimum 6 caractères"
            />
            <p className="mt-2 text-xs text-ink-3 dark:text-snow-3">
              {loginEmail ? (
                <>
                  Identifiant de connexion : <strong className="break-all text-ink dark:text-white">{loginEmail}</strong>.
                  Le compte est créé s&apos;il n&apos;existe pas encore.
                </>
              ) : (
                <>Ce membre n&apos;a pas d&apos;adresse email : ajoutez-la à sa fiche, c&apos;est son identifiant de connexion.</>
              )}
            </p>
          </div>
        </AdminSection>

        <AdminFormActions
          cancelHref="/admin/members"
          submitLabel="Réinitialiser"
          submittingLabel="Réinitialisation…"
          isSubmitting={isSubmitting}
        />
      </form>
    </div>
  );
}
