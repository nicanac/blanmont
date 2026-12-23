'use client';

import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import Link from 'next/link';
import AdminSection from '../../components/AdminSection';
import { adminEyebrowClass, adminTextLinkClass } from '../../components/admin-ui';
import type { FeedbackAudience, VisualFeedbackSettings } from '@/app/lib/feedback/settings';

interface TokenStatus {
  source: 'env' | 'admin' | 'none';
  last4?: string;
  updatedAt?: string;
}

interface AdminFeedbackResponse {
  settings: VisualFeedbackSettings;
  token: TokenStatus;
  repo: string;
  killed: boolean;
}

const AUDIENCES: { value: FeedbackAudience; label: string; hint: string }[] = [
  { value: 'admins', label: 'Administrateurs', hint: 'Phase de test : vous seul·e voyez le bouton.' },
  { value: 'members', label: 'Membres connectés', hint: 'Tout membre avec un compte.' },
  { value: 'everyone', label: 'Tout le monde', hint: 'Visiteurs anonymes inclus.' },
];

/** Admin switch for the in-app visual feedback tool (screenshot + annotation -> GitHub issue). */
export default function VisualFeedbackCard(): React.ReactElement {
  const [data, setData] = useState<AdminFeedbackResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [tokenBusy, setTokenBusy] = useState(false);
  const [tokenError, setTokenError] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/admin/feedback-settings', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((json: AdminFeedbackResponse) => {
        if (!cancelled) setData(json);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async (
    patch: Partial<Pick<VisualFeedbackSettings, 'enabled' | 'audience'>>
  ): Promise<void> => {
    if (!data) return;
    const next = { enabled: data.settings.enabled, audience: data.settings.audience, ...patch };
    setSaving(true);
    try {
      const res = await fetch('/api/admin/feedback-settings', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      if (!res.ok) throw new Error(String(res.status));
      const json = (await res.json()) as { settings: VisualFeedbackSettings };
      setData({ ...data, settings: json.settings });
      toast.success(json.settings.enabled ? 'Retours activés.' : 'Retours désactivés.');
    } catch {
      toast.error("Impossible d'enregistrer le réglage.");
    } finally {
      setSaving(false);
    }
  };

  // Test + store the pasted token, or remove the stored one. The token itself is never returned by the server.
  const saveToken = async (method: 'PUT' | 'DELETE'): Promise<void> => {
    if (!data) return;
    setTokenBusy(true);
    setTokenError('');
    try {
      const res = await fetch('/api/admin/feedback-token', {
        method,
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: method === 'PUT' ? JSON.stringify({ token: tokenInput }) : undefined,
      });
      const json = (await res.json().catch(() => ({}))) as { token?: TokenStatus; error?: string };
      if (!res.ok || !json.token) {
        setTokenError(json.error ?? 'Enregistrement impossible.');
        return;
      }
      setData({ ...data, token: json.token });
      setTokenInput('');
      toast.success(method === 'PUT' ? 'Jeton GitHub enregistré et testé.' : 'Jeton GitHub supprimé.');
    } catch {
      setTokenError('Enregistrement impossible.');
    } finally {
      setTokenBusy(false);
    }
  };

  const enabled = data?.settings.enabled ?? false;

  return (
    <AdminSection
      id="settings-feedback-section"
      title="Retours visuels"
      description="Un bouton « Donner un avis » capture la page, l’annote et crée une issue GitHub."
      aside={
        <Link href="/admin/retours" className={adminTextLinkClass}>
          Ouvrir les retours
        </Link>
      }
    >
      <div className="space-y-5">
        {loadError && (
          <p role="alert" className="text-xs font-semibold text-brand-strong dark:text-brand-soft">
            Impossible de charger le réglage.
          </p>
        )}

        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="block text-xs font-bold text-ink dark:text-snow">Activer les retours visuels</span>
            <span className="block text-xs text-ink-3 dark:text-snow-3">
              Désactivé : aucun code de retour n’est chargé chez les utilisateurs.
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            aria-label="Activer les retours visuels"
            checked={enabled}
            disabled={!data || saving || data.killed}
            onChange={(e) => save({ enabled: e.target.checked })}
            className="h-5 w-10 shrink-0 cursor-pointer accent-brand"
          />
        </label>

        <fieldset disabled={!data || saving} className="space-y-2">
          <legend className={adminEyebrowClass}>Qui voit le bouton ?</legend>
          {AUDIENCES.map((a) => (
            <label key={a.value} className="flex items-start gap-2 text-xs text-ink dark:text-snow">
              <input
                type="radio"
                name="feedback-audience"
                value={a.value}
                checked={data?.settings.audience === a.value}
                onChange={() => save({ audience: a.value })}
                className="mt-1 accent-brand"
              />
              <span>
                <span className="font-semibold">{a.label}</span>
                <span className="block text-xs text-ink-3 dark:text-snow-3">{a.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <p className="text-xs text-ink-3 dark:text-snow-3">
          Les retours reçus sont lisibles par les administrateurs et les responsables du club, pas par les simples membres.
        </p>

        {data && (
          <div className="space-y-4 border-t border-line pt-4 dark:border-night-line">
            <div className="space-y-1">
              <h3 className={adminEyebrowClass}>Connexion GitHub</h3>
              <p className="text-xs text-ink-3 dark:text-snow-3">
                Dépôt cible : <span className="font-narrow tabular-nums font-bold text-ink dark:text-white">{data.repo}</span>
              </p>
              {data.token.source === 'none' && (
                <p role="alert" className="text-xs font-semibold text-brand-strong dark:text-brand-soft">
                  Aucun jeton GitHub : les retours ne peuvent pas être envoyés. Collez-en un ci-dessous.
                </p>
              )}
              {data.token.source === 'env' && (
                <p className="text-xs text-ink-2 dark:text-snow-2">
                  Jeton fourni par le serveur (…{data.token.last4}). Un jeton collé ici ne sert que si cette variable
                  disparaît.
                </p>
              )}
              {data.token.source === 'admin' && (
                <p className="text-xs text-ink-2 dark:text-snow-2">
                  Jeton enregistré (…{data.token.last4})
                  {data.token.updatedAt ? ' le ' + new Date(data.token.updatedAt).toLocaleDateString('fr-BE') : ''}.
                </p>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveToken('PUT');
              }}
              className="space-y-2"
            >
              <label className="block space-y-1">
                <span className={adminEyebrowClass}>
                  {data.token.source === 'admin' ? 'Remplacer le jeton' : 'Jeton GitHub'}
                </span>
                <input
                  type="password"
                  name="github-token"
                  autoComplete="off"
                  spellCheck={false}
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="github_pat_…"
                  className="w-full rounded-md border border-line bg-paper px-3 py-2 font-narrow text-xs tabular-nums text-ink focus:border-brand focus:bg-white focus:outline-none dark:border-night-line dark:bg-night dark:text-snow"
                />
              </label>
              {tokenError && (
                <p role="alert" className="text-xs font-semibold text-brand-strong dark:text-brand-soft">
                  {tokenError}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={tokenBusy || tokenInput.trim().length < 20}
                  className="cursor-pointer rounded-md bg-brand px-4 py-2 font-narrow text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {tokenBusy ? 'Test en cours…' : 'Tester et enregistrer'}
                </button>
                {data.token.source === 'admin' && (
                  <button
                    type="button"
                    disabled={tokenBusy}
                    onClick={() => saveToken('DELETE')}
                    className="cursor-pointer rounded-md border border-line bg-white px-4 py-2 font-narrow text-xs font-bold uppercase tracking-wider text-ink transition-colors hover:bg-paper-2 disabled:cursor-not-allowed disabled:opacity-50 dark:border-night-line dark:bg-night-2 dark:text-snow"
                  >
                    Supprimer le jeton
                  </button>
                )}
              </div>
              <p className="text-xs text-ink-3 dark:text-snow-3">
                Créez un jeton à granularité fine sur{' '}
                <a
                  href="https://github.com/settings/personal-access-tokens/new"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-brand-strong underline-offset-4 hover:underline dark:text-brand-soft"
                >
                  github.com/settings/personal-access-tokens
                </a>
                , limité au dépôt ci-dessus, avec les droits <strong>Issues</strong> et <strong>Contents</strong> en
                lecture et écriture. Il est testé auprès de GitHub, chiffré avant d’être stocké et jamais renvoyé au
                navigateur.
              </p>
            </form>

            {data.killed && (
              <p role="alert" className="text-xs font-semibold text-brand-strong dark:text-brand-soft">
                NEXT_PUBLIC_FEEDBACK_ENABLED=false : l’outil est coupé globalement.
              </p>
            )}
          </div>
        )}
      </div>
    </AdminSection>
  );
}
