'use client';

import React, { useEffect, useId, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { EyeIcon } from '@heroicons/react/24/outline';
import AdminSection from '../components/AdminSection';
import { adminLedgerClass } from '../components/admin-ui';
import { adminInputClass, adminLabelClass } from '../components/admin-field-classes';
import { buttonVariants } from '@/app/components/ui/Button';
import {
  getViewAsCandidatesAction,
  startViewAsAction,
  type ViewAsCandidate,
  type ViewAsInput,
} from '@/app/actions/view-as';

const MAX_RESULTS = 8;
const fold = (s: string): string => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/**
 * Admin-only « Voir en tant que… »: pick a member (or a visitor) and browse the site with exactly their rights.
 * Saves are dry-run while simulating (server side, see app/lib/auth/simulation-guard.ts).
 */
export default function ViewAsPanel(): React.ReactElement {
  const searchId = useId();
  const [members, setMembers] = useState<ViewAsCandidate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    getViewAsCandidatesAction().then((res) => (res.success ? setMembers(res.members) : setError(res.error)));
  }, []);

  const matches = useMemo(() => {
    const q = fold(query.trim());
    if (!members || !q) return [];
    return members.filter((m) => fold(`${m.name} ${m.roles}`).includes(q));
  }, [members, query]);

  const start = async (input: ViewAsInput, key: string): Promise<void> => {
    setBusy(key);
    const res = await startViewAsAction(input);
    if (!res.success) {
      setBusy(null);
      toast.error(res.error);
      return;
    }
    // Full load so the header, menus and admin rail are rebuilt from the simulated identity.
    window.location.assign(res.redirectTo);
  };

  return (
    <AdminSection
      title="Voir en tant que…"
      description="Parcourez le site avec les droits exacts d’un membre pour vérifier la matrice et les pages. Les enregistrements sont simulés : rien n’est sauvegardé."
    >
      <div className="space-y-4">
        <search>
          <label htmlFor={searchId} className={adminLabelClass}>
            Membre à simuler
          </label>
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={members ? `Nom ou rôle, parmi ${members.length} membres` : 'Chargement des membres…'}
            disabled={!members || busy !== null}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-describedby={`${searchId}-status`}
            className={adminInputClass}
          />
        </search>

        <p id={`${searchId}-status`} role="status" className="text-xs text-ink-3 dark:text-snow-3">
          {error
            ? error
            : !query.trim()
              ? 'Tapez un nom ou un rôle (ex. « Trésorier »).'
              : matches.length === 0
                ? 'Aucun membre ne correspond.'
                : matches.length > MAX_RESULTS
                  ? `${matches.length} membres correspondent, les ${MAX_RESULTS} premiers sont affichés.`
                  : `${matches.length} membre${matches.length > 1 ? 's' : ''}.`}
        </p>

        {matches.length > 0 && (
          <ul className={`${adminLedgerClass} rounded-md border border-line dark:border-night-line`}>
            {matches.slice(0, MAX_RESULTS).map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2">
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-ink dark:text-snow">{m.name}</span>
                  <span className="block text-xs text-ink-3 dark:text-snow-3">{m.roles}</span>
                </span>
                <button
                  type="button"
                  onClick={() => start({ kind: 'member', memberId: m.id }, m.id)}
                  disabled={busy !== null}
                  aria-label={`Voir en tant que ${m.name}`}
                  className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}
                >
                  <EyeIcon className="h-4 w-4" aria-hidden="true" />
                  {busy === m.id ? 'Ouverture…' : 'Voir en tant que'}
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 dark:border-night-line">
          <p className="text-xs text-ink-3 dark:text-snow-3">
            Le propriétaire du site ne peut pas être simulé, et les Paramètres restent fermés pendant une simulation.
          </p>
          <button
            type="button"
            onClick={() => start({ kind: 'visitor' }, 'visitor')}
            disabled={busy !== null}
            className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}
          >
            {busy === 'visitor' ? 'Ouverture…' : 'Voir en visiteur non connecté'}
          </button>
        </div>
      </div>
    </AdminSection>
  );
}
