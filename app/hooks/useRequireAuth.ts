'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/app/context/AuthContext';
import type { User } from '@/app/types';
import { loginUrlFor } from '@/app/lib/auth/safe-redirect';

/**
 * Client guard for member pages. AuthProvider starts with `user = null` and `isLoading = true`
 * until the server session cookie has been checked, so a visitor is only sent to the login page
 * once that check is over (#273); a signed-in member who reloads the page is never bounced.
 * The visitor comes back to `target` after signing in.
 *
 * `ready` is true once the session is known and a member is signed in: render the page then,
 * and a loader otherwise.
 */
export function useRequireAuth(target: string): {
  user: User | null;
  isLoading: boolean;
  ready: boolean;
} {
  const { user, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      router.replace(loginUrlFor(target));
    }
  }, [isLoading, isAuthenticated, router, target]);

  return { user, isLoading, ready: !isLoading && isAuthenticated && user !== null };
}
