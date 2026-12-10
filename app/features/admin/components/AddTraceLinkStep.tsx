'use client';

import { useId, useState } from 'react';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import { UploadProgress } from '@/app/components/ui/UploadProgress';
import { AdminInput, adminLabelClass } from '@/app/admin/components/AdminFields';
import {
  adminBandClass,
  adminBandTitleClass,
  adminPanelHeadClass,
  adminPanelSubtitleClass,
} from '@/app/admin/components/admin-ui';
import { prefillTraceFromLinkAction } from '@/app/admin/add-trace/actions';
import { cn } from '@/app/utils/cn';
import {
  extractFirstUrl,
  guessTraceLinkSource,
  TRACE_LINK_SOURCE_LABELS,
  type TraceLinkFailure,
  type TraceLinkPrefill,
} from '../trace-link';

export interface AddTraceLinkStepProps {
  /** The link to show again when the admin comes back to change it. */
  initialUrl?: string;
  /** The link was read: open the form with its values. */
  onPrefilled: (prefill: TraceLinkPrefill) => void;
  /** Go on without reading a link (`url` = the unreadable link, kept as the map link). */
  onSkip: (url?: string) => void;
}

interface LinkError {
  message: string;
  reason: TraceLinkFailure | 'failed';
  stravaAuthUrl?: string;
}

/**
 * Step 1 of « Ajouter un parcours »: one field for the trace link. Reading it fills the form of
 * step 2 (name, distance, climb, direction, start, end, terrain, track); a link that cannot be read
 * still lets the admin go on by hand.
 */
export default function AddTraceLinkStep({
  initialUrl = '',
  onPrefilled,
  onSkip,
}: AddTraceLinkStepProps): React.ReactElement {
  const [url, setUrl] = useState(initialUrl);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<LinkError | null>(null);
  const titleId = useId();
  const hintId = useId();
  const errorId = useId();

  const pastedLink = extractFirstUrl(url.trim());
  const source = pastedLink ? guessTraceLinkSource(pastedLink) : null;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!pastedLink) {
      setError({ reason: 'invalid', message: 'Collez un lien complet, qui commence par https://' });
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await prefillTraceFromLinkAction(url);
      if (result.ok) {
        onPrefilled(result.prefill);
        return;
      }
      setError({ reason: result.reason, message: result.error, stravaAuthUrl: result.stravaAuthUrl });
    } catch {
      setError({
        reason: 'failed',
        message: 'Le lien n’a pas pu être lu (session expirée ou réseau). Rechargez la page et réessayez.',
      });
    } finally {
      setLoading(false);
    }
  };

  // An unreadable or redirect-only link can be kept as the trace's map link; known-wrong links are blocked.
  const BLOCKED_REASONS = new Set<LinkError['reason']>(['invalid', 'garmin-activity', 'blocked-link']);
  const keepLink = error && !BLOCKED_REASONS.has(error.reason) && pastedLink ? pastedLink : undefined;

  return (
    <section className={adminBandClass} aria-labelledby={titleId}>
      <div className={cn(adminPanelHeadClass, 'px-5 py-4')}>
        <div className="min-w-0">
          <h2 id={titleId} className={adminBandTitleClass}>
            Lien du parcours
          </h2>
          <p className={cn(adminPanelSubtitleClass, 'max-w-[72ch] leading-relaxed')}>
            Collez le lien : nom, distance, dénivelé, direction, départ, arrivée et tracé se remplissent. Vous
            ajustez ensuite avant d’enregistrer.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate aria-labelledby={titleId} className="p-5 sm:p-6">
        <label htmlFor="add-trace-link" className={adminLabelClass}>
          Lien Garmin Connect, Komoot, Strava ou fichier .gpx
        </label>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <AdminInput
            id="add-trace-link"
            name="lien"
            type="url"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            autoFocus
            required
            placeholder="https://connect.garmin.com/app/course/…"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              if (error) setError(null);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${errorId} ${hintId}` : hintId}
            className="min-w-0 sm:flex-1"
          />
          <Button type="submit" variant="admin-primary" isLoading={loading} disabled={loading} className="sm:w-auto">
            {loading ? 'Lecture du lien…' : 'Lire le lien'}
          </Button>
        </div>
        <p id={hintId} className="mt-1.5 text-xs text-ink-3 dark:text-snow-3">
          Le parcours doit être visible par tous, ou partagé avec son lien. Strava : compte du club connecté.
        </p>

        {loading && (
          <UploadProgress className="mt-4" value={null} label={`Lecture du lien ${source ? TRACE_LINK_SOURCE_LABELS[source] : ''}…`} />
        )}

        {error && (
          <div
            id={errorId}
            role="alert"
            className="mt-4 rounded-md border border-brand/30 bg-brand-tint px-4 py-3 text-xs text-brand-strong dark:bg-brand/15 dark:text-brand-soft"
          >
            <p className="font-semibold">{error.message}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {error.stravaAuthUrl && (
                <a href={error.stravaAuthUrl} className={buttonVariants({ variant: 'admin-primary', size: 'sm' })}>
                  Connecter Strava
                </a>
              )}
              {keepLink && (
                <Button type="button" variant="admin-secondary" size="sm" onClick={() => onSkip(keepLink)}>
                  Continuer à la main avec ce lien
                </Button>
              )}
            </div>
          </div>
        )}
      </form>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-5 py-4 text-xs text-ink-3 dark:border-night-line dark:text-snow-3 sm:px-6">
        <span>Pas de lien ?</span>
        <Button type="button" variant="admin-secondary" size="sm" disabled={loading} onClick={() => onSkip()}>
          Saisir à la main
        </Button>
        <span>Vous pourrez y importer un fichier GPX.</span>
      </div>
    </section>
  );
}
