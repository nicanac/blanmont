'use client';

import React, { useEffect, useId, useState } from 'react';
import { toast } from 'sonner';
import AdminSection from '../../components/AdminSection';
import { adminEyebrowClass } from '../../components/admin-ui';
import { Select } from '@/app/components/ui/Select';
import { WEEKDAY_NAMES_FR, rideReviewCloseDate } from '@/app/lib/ride-review';
import type { RideReviewSettings } from '@/app/lib/ride-review-settings';

/** Monday first, as a club week reads. */
const WEEKDAY_OPTIONS = [1, 2, 3, 4, 5, 6, 0].map((day) => ({
  value: String(day),
  label: WEEKDAY_NAMES_FR[day].charAt(0).toUpperCase() + WEEKDAY_NAMES_FR[day].slice(1),
}));

/** A Saturday, to print what the setting means for the usual weekend ride. */
const SAMPLE_SATURDAY = '2026-12-05';

const ENDPOINT = '/api/admin/ride-review-settings';

/** Days between two ISO dates, calendar only. */
function daysBetween(fromIso: string, toIso: string): number {
  return Math.round(
    (Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000
  );
}

/**
 * Admin setting of the post-ride review request: the weekday it closes on. Drives the « Votre
 * avis » strip on the member home page and how long a push waits on a phone that is off.
 */
export default function RideReviewCard(): React.ReactElement {
  const [settings, setSettings] = useState<RideReviewSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const labelId = useId();
  const hintId = useId();

  useEffect(() => {
    let cancelled = false;
    fetch(ENDPOINT, { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((json: { settings: RideReviewSettings }) => {
        if (!cancelled) setSettings(json.settings);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async (closeWeekday: number): Promise<void> => {
    if (!settings || closeWeekday === settings.closeWeekday) return;
    const previous = settings;
    setSettings({ ...settings, closeWeekday });
    setSaving(true);
    try {
      const res = await fetch(ENDPOINT, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ closeWeekday }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const json = (await res.json()) as { settings: RideReviewSettings };
      setSettings(json.settings);
      toast.success(`Avis ouverts jusqu’au ${WEEKDAY_NAMES_FR[json.settings.closeWeekday]}.`);
    } catch {
      setSettings(previous);
      toast.error("Impossible d'enregistrer le réglage.");
    } finally {
      setSaving(false);
    }
  };

  const closeDay = settings ? rideReviewCloseDate(SAMPLE_SATURDAY, settings.closeWeekday) : null;

  return (
    <AdminSection
      id="settings-ride-review-section"
      title="Avis après la sortie"
      description="Le lendemain d’une sortie, ceux qui l’ont roulée sont invités à noter le parcours : bandeau « Votre avis » sur l’accueil et notification."
    >
      <div className="space-y-3">
        {loadError && (
          <p role="alert" className="text-xs font-semibold text-brand-strong dark:text-brand-soft">
            Impossible de charger le réglage.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span id={labelId} className={adminEyebrowClass}>
            Ouvert jusqu’au
          </span>
          <Select
            aria-labelledby={labelId}
            aria-describedby={hintId}
            value={settings ? String(settings.closeWeekday) : ''}
            placeholder="Chargement…"
            options={WEEKDAY_OPTIONS}
            searchable={false}
            disabled={!settings || saving}
            onValueChange={(value) => void save(Number(value))}
            className="w-44"
          />
        </div>

        <p id={hintId} className="text-xs text-ink-3 dark:text-snow-3">
          {settings && closeDay ? (
            <>
              Une sortie du samedi reste à noter jusqu’au {WEEKDAY_NAMES_FR[settings.closeWeekday]}{' '}
              soir suivant (
              <span className="tabular-nums">{daysBetween(SAMPLE_SATURDAY, closeDay)}</span> jours).
              La notification attend jusque-là sur un téléphone éteint. Une sortie en semaine garde
              toujours au moins une journée après sa notification.
            </>
          ) : (
            'Le bandeau et la notification se ferment le soir du jour choisi.'
          )}
        </p>
      </div>
    </AdminSection>
  );
}
