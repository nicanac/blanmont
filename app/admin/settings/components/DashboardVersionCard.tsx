'use client';

import React, { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { ArrowRightIcon, Squares2X2Icon } from '@heroicons/react/24/outline';
import Badge from '@/app/components/ui/Badge';
import { buttonVariants } from '@/app/components/ui/Button';
import type {
  AdminDashboardSettings,
  AdminDashboardVersion,
} from '@/app/lib/admin/dashboard-settings';
import { cn } from '@/app/utils/cn';

/** Owner-only switch controlling whether `/admin` and `/admin/v2` expose Dashboard V2. */
export default function DashboardVersionCard(): React.ReactElement {
  const [settings, setSettings] = useState<AdminDashboardSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const switchId = useId();
  const descId = useId();

  useEffect(() => {
    let cancelled = false;
    fetch('/api/admin/dashboard-settings', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((json: { settings: AdminDashboardSettings }) => {
        if (!cancelled) setSettings(json.settings);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const saveVersion = async (nextVersion: AdminDashboardVersion): Promise<void> => {
    if (!settings) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/dashboard-settings', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: nextVersion }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const json = (await res.json()) as { settings: AdminDashboardSettings };
      setSettings(json.settings);
      toast.success(
        json.settings.version === 'v2'
          ? 'Tableau de bord V2 activé.'
          : 'Retour au tableau de bord V1.'
      );
    } catch {
      toast.error("Impossible d'enregistrer la version du tableau de bord.");
    } finally {
      setSaving(false);
    }
  };

  const isV2 = settings?.version === 'v2';

  return (
    <section id="settings-dashboard-section" className="space-y-6 pt-4">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-md border border-brand/25 bg-brand-tint text-brand-strong dark:bg-brand/15 dark:text-brand-soft">
          <Squares2X2Icon className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="font-semiwide text-lg font-bold uppercase tracking-tight text-ink dark:text-snow">
            Version du Tableau de Bord
          </h2>
          <p className="text-xs text-ink-3 dark:text-snow-3">
            Basculez entre la vue classique (V1) et la nouvelle feuille Quartier Général Carte IGN (V2).
          </p>
        </div>
      </div>

      <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-6 space-y-6">
        {loadError && (
          <p role="alert" className="text-sm font-semibold text-brand-strong dark:text-brand-soft">
            Impossible de charger le réglage du tableau de bord.
          </p>
        )}

        <div className="flex items-center justify-between gap-4">
          <label htmlFor={switchId} className="cursor-pointer space-y-1">
            <span className="block text-sm font-bold text-ink dark:text-snow">
              Activer le Tableau de bord V2 (Carte IGN)
            </span>
            <span id={descId} className="block text-xs text-ink-3 dark:text-snow-3">
              Une fois activée, la V2 devient accessible sur{' '}
              <code className="font-mono text-ink dark:text-snow">/admin/v2</code> et remplace la vue par défaut sur{' '}
              <code className="font-mono text-ink dark:text-snow">/admin</code>.
            </span>
          </label>

          <input
            id={switchId}
            type="checkbox"
            role="switch"
            {...({ switch: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
            aria-describedby={descId}
            checked={isV2}
            disabled={!settings || saving}
            onChange={(e) => saveVersion(e.target.checked ? 'v2' : 'v1')}
            className="h-5 w-10 shrink-0 cursor-pointer accent-brand focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div
            className={cn(
              'rounded-md border p-4 space-y-2 transition-colors',
              !isV2
                ? 'border-brand bg-brand-tint/60 dark:bg-brand/10'
                : 'border-line dark:border-night-line bg-paper-2 dark:bg-night'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-narrow text-xs font-bold uppercase tracking-wider text-ink dark:text-snow">
                Version 1 — Classique
              </span>
              {!isV2 && <Badge variant="brand-solid" size="sm">Actif</Badge>}
            </div>
            <p className="text-xs leading-relaxed text-ink-2 dark:text-snow-2">
              Vue historique du tableau de bord avec suivi du sondage hebdomadaire, des candidatures et des articles récents.
            </p>
          </div>

          <div
            className={cn(
              'rounded-md border p-4 space-y-2 transition-colors',
              isV2
                ? 'border-brand bg-brand-tint/60 dark:bg-brand/10'
                : 'border-line dark:border-night-line bg-paper-2 dark:bg-night'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-narrow text-xs font-bold uppercase tracking-wider text-ink dark:text-snow">
                Version 2 — Carte IGN (Bêta)
              </span>
              {isV2 && <Badge variant="brand-solid" size="sm">Actif</Badge>}
            </div>
            <p className="text-xs leading-relaxed text-ink-2 dark:text-snow-2">
              Feuille de commandement alignée au design system : commandes équipement, banque CODA, couverture GPX, retours visuels, Carré Vert et journal d&apos;audit.
            </p>
          </div>
        </div>

        {isV2 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line dark:border-night-line pt-4">
            <p className="text-xs text-ink-3 dark:text-snow-3">
              La V2 est active : <code className="font-mono text-ink dark:text-snow">/admin</code> et{' '}
              <code className="font-mono text-ink dark:text-snow">/admin/v2</code> affichent désormais la nouvelle vue.
            </p>
            <Link
              href="/admin/v2"
              className={buttonVariants({ variant: 'admin-primary', size: 'sm' })}
            >
              <span>Ouvrir le tableau de bord V2</span>
              <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
