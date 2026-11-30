'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { checkIsAdmin } from '../../utils/auth';
import Link from 'next/link';
import { ShieldExclamationIcon } from '@heroicons/react/24/outline';
import { Spinner } from '@/app/components/ui/Spinner';
import { buttonVariants } from '@/app/components/ui/Button';
import type { MyAdminAccess } from '@/app/constants/admin-sections';

interface AdminGuardProps {
  children: React.ReactNode;
  /** From useMyAdminAccess; null while loading. */
  access: MyAdminAccess | null;
}

/**
 * AdminGuard lets in admins and any role with at least one back-office section (docs/admin-rbac.md).
 * Cosmetic: proxy.ts and the server guards decide what each section may see and do.
 */
export default function AdminGuard({ children, access }: AdminGuardProps): React.ReactElement {
  const { user, isAuthenticated, isAdmin, isLoading } = useAuth();
  const router = useRouter();
  // Still checking while loading, or while an unauthenticated user is being redirected
  const knownAdmin = isAdmin || checkIsAdmin(user);
  const isChecking = isLoading || !isAuthenticated || (!knownAdmin && access === null);
  const hasAccess = isAuthenticated && (knownAdmin || (access?.sections.length ?? 0) > 0);

  useEffect(() => {
    if (isLoading) {
      return;
    }

    if (!isAuthenticated) {
      router.push('/login?redirect=/admin');
    }
  }, [isAuthenticated, isLoading, router]);

  // Loading state
  if (isLoading || isChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-paper dark:bg-night">
        <div className="text-center">
          <Spinner size="lg" />
          <p className="mt-4 text-ink-2 dark:text-snow-2">Vérification des accès…</p>
        </div>
      </div>
    );
  }

  // Access denied
  if (!hasAccess) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-paper dark:bg-night px-4">
        <div className="max-w-md w-full text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand-tint dark:bg-brand/15">
            <ShieldExclamationIcon className="h-8 w-8 md:h-8 md:w-8 text-brand-strong dark:text-brand-soft" aria-hidden="true" />
          </div>
          <h2 className="mt-6 text-2xl font-bold text-ink dark:text-snow">
            Accès Refusé
          </h2>
          <p className="mt-2 text-ink-2 dark:text-snow-2">
            Vous n&apos;avez pas les permissions nécessaires pour accéder à cette section.
            Votre rôle ne donne accès à aucune section de l&apos;administration. Un administrateur peut
            l&apos;ouvrir depuis « Accès &amp; rôles ».
          </p>
          <div className="mt-8 flex flex-col gap-3">
            <Link
              href="/"
              className={buttonVariants({ variant: 'admin-primary' })}
            >
              Retour à l&apos;accueil
            </Link>
            <Link
              href="/login?redirect=/admin"
              className={buttonVariants({ variant: 'admin-secondary' })}
            >
              Se connecter avec un autre compte
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
