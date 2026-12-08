'use client';

import React, { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { ArrowTopRightOnSquareIcon } from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import AdminSection from '../../components/AdminSection';
import { adminEyebrowClass, adminTextLinkClass } from '../../components/admin-ui';
import type { SaturdayRideSettings } from '@/app/lib/saturday-ride-settings';
import { cn } from '@/app/utils/cn';

const ENDPOINT = '/api/admin/saturday-ride-settings';

/**
 * Owner-only switch for the Saturday route vote shown at the end of /sondage
 * and on /saturday-ride (automatically derived from the next Saturday calendar ride).
 */
export default function SaturdayRideVoteCard(): React.ReactElement {
  const [settings, setSettings] = useState<SaturdayRideSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const labelId = useId();
  const hintId = useId();

  useEffect(() => {
    let cancelled = false;
    fetch(ENDPOINT, { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((json: { settings?: SaturdayRideSettings }) => {
        if (!cancelled && json?.settings && typeof json.settings.enabled === 'boolean') {
          setSettings(json.settings);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const toggle = async (): Promise<void> => {
    if (!settings || saving) return;
    const nextEnabled = !settings.enabled;
    const previous = settings;
    setSettings({ ...settings, enabled: nextEnabled });
    setSaving(true);
    try {
      const res = await fetch(ENDPOINT, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const json = (await res.json()) as { settings: SaturdayRideSettings };
      setSettings(json.settings);
      toast.success(
        json.settings.enabled
          ? 'Vote du parcours du samedi activé.'
          : 'Vote du parcours du samedi désactivé.'
      );
    } catch {
      setSettings(previous);
      toast.error("Impossible d'enregistrer le réglage.");
    } finally {
      setSaving(false);
    }
  };

  const enabled = settings?.enabled ?? false;

  return (
    <AdminSection
      id="settings-saturday-ride-section"
      title="Vote du parcours du samedi"
      description="Propose aux membres de voter entre la trace prévue pour la prochaine sortie du samedi et son alternative."
    >
      <div className="space-y-3">
        {loadError && (
          <p role="alert" className="text-xs font-semibold text-brand-strong dark:text-brand-soft">
            Impossible de charger le réglage.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <span id={labelId} className={adminEyebrowClass}>
              Afficher en fin de sondage
            </span>
            <p className="text-xs font-semibold text-ink dark:text-snow">
              {settings ? (enabled ? 'Activé' : 'Désactivé') : 'Chargement…'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {settings && enabled && (
              <Link
                href="/saturday-ride"
                className={cn(adminTextLinkClass, 'inline-flex min-h-[44px] items-center gap-1')}
              >
                <span>Voir /saturday-ride</span>
                <ArrowTopRightOnSquareIcon className="size-3.5 shrink-0" aria-hidden="true" />
              </Link>
            )}

            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              aria-labelledby={labelId}
              aria-describedby={hintId}
              disabled={!settings || saving}
              onClick={() => void toggle()}
              className={cn(
                'relative inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-md px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50'
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'relative inline-flex h-7 w-12 items-center rounded-full border p-0.5 transition-colors duration-150',
                  enabled
                    ? 'border-vert bg-vert dark:border-vert-vif dark:bg-vert-strong'
                    : 'border-line-strong bg-paper-2 dark:border-night-line-strong dark:bg-night-3'
                )}
              >
                <span
                  className={cn(
                    'size-5 rounded-full bg-white shadow-2xs transition-transform duration-150',
                    enabled ? 'translate-x-5' : 'translate-x-0'
                  )}
                />
              </span>
            </button>
          </div>
        </div>

        <p id={hintId} className="text-xs text-ink-3 dark:text-snow-3">
          {settings && enabled
            ? 'Actif : lorsque la prochaine sortie du samedi possède au moins deux options (trace liée et alternative, ou plusieurs traces), le vote apparaît en bas du sondage du week-end et sur /saturday-ride.'
            : 'Désactivé : le bloc de vote est masqué du sondage du week-end et les votes sont fermés sur /saturday-ride.'}
        </p>
      </div>
    </AdminSection>
  );
}
