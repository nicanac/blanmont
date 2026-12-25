'use client';

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import {
  AppRouterContext,
  type AppRouterInstance,
} from 'next/dist/shared/lib/app-router-context.shared-runtime';
import {
  NavigationPromisesContext,
  PathnameContext,
  PathParamsContext,
  SearchParamsContext,
} from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { toast } from 'sonner';
import { SiteHeader } from '@/app/components/layout/Navbar';
import { AuthContext, type AuthContextType } from '@/app/context/AuthContext';
import { DEFAULT_AVATAR_URL } from '@/app/lib/avatar';
import type { Practice } from '@/app/lib/brevet/practice';
import type { User } from '@/app/types';
import { PracticeScreen } from './PracticeScreens';

/**
 * The club's site, header included, inside a practice: same components, same links. Next's own router, address and
 * the signed-in member are replaced by those of the practice, for the screens below only.
 */
export function PracticeShell({ practice }: { practice: Practice }): React.ReactElement {
  const page = useSyncExternalStore(practice.subscribe, practice.page, practice.page);
  const url = useMemo(() => new URL(page.url, window.location.origin), [page.url]);
  const { me, profile } = page.world;
  const [changes, setChanges] = useState<Partial<User>>({});

  const router = useMemo<AppRouterInstance>(
    () => ({
      push: (href) => practice.go(href),
      replace: (href) => practice.go(href, { replace: true }),
      refresh: () => practice.refresh(),
      back: () => window.history.back(),
      forward: () => window.history.forward(),
      prefetch: () => {},
      bfcacheId: 'brevet',
    }),
    [practice]
  );

  const auth = useMemo<AuthContextType>(() => {
    const user: User = {
      id: me.id,
      username: me.name,
      name: me.name,
      email: 'vous@exemple.be',
      role: ['Member'],
      isAdmin: false,
      avatarUrl: profile.photoUrl ?? DEFAULT_AVATAR_URL,
      ...changes,
    } as User;
    return {
      user,
      isAuthenticated: true,
      isAdmin: false,
      isLoading: false,
      login: () => Promise.resolve(true),
      loginWithReason: () => Promise.resolve({ ok: true }),
      logout: () => {
        toast.info(
          'Pendant l’entraînement, vous restez connecté. Pour partir : « Quitter », en haut de la page.'
        );
        return Promise.resolve();
      },
      updateUser: (updates) => setChanges((before) => ({ ...before, ...updates })),
    };
  }, [changes, me, profile.photoUrl]);

  const search = url.search;
  const params = useMemo(() => new URLSearchParams(search), [search]);

  return (
    <AppRouterContext.Provider value={router}>
      {/* In development Next's hooks read these promises before the contexts below: they are those of the real page. */}
      <NavigationPromisesContext.Provider value={null}>
        <PathnameContext.Provider value={url.pathname}>
          <SearchParamsContext.Provider value={params}>
            <PathParamsContext.Provider value={{}}>
              <AuthContext.Provider value={auth}>
                <SiteHeader pathname={url.pathname} />
                <div key={url.pathname}>
                  <PracticeScreen world={page.world} url={url} />
                </div>
              </AuthContext.Provider>
            </PathParamsContext.Provider>
          </SearchParamsContext.Provider>
        </PathnameContext.Provider>
      </NavigationPromisesContext.Provider>
    </AppRouterContext.Provider>
  );
}
