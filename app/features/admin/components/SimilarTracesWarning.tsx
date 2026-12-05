'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { findSimilarTracesAction } from '@/app/admin/add-trace/actions';
import type { DuplicateCandidate, SimilarTrace } from '../trace-duplicates';

const km = new Intl.NumberFormat('fr-BE', { maximumFractionDigits: 1 });

/**
 * « Un parcours proche existe déjà » before saving: asks the catalogue (debounced) for routes
 * with the same name or the same departure and nearly the same length, and lists them with a
 * link, so the admin opens the existing sheet instead of saving a second copy. Renders nothing
 * while the catalogue has no match; a failed lookup stays silent (saving is never blocked).
 */
export default function SimilarTracesWarning({
  candidate,
  delayMs = 400,
}: {
  candidate: DuplicateCandidate;
  delayMs?: number;
}): React.ReactElement | null {
  const [matches, setMatches] = useState<SimilarTrace[]>([]);
  const { name, distanceKm, start } = candidate;
  const startKey = start ? `${start[0].toFixed(4)},${start[1].toFixed(4)}` : '';

  useEffect(() => {
    let cancelled = false;
    // The departure travels as its rounded key, so a new array with the same point does not refetch.
    const point = startKey ? (startKey.split(',').map(Number) as [number, number]) : null;
    const timer = setTimeout(() => {
      findSimilarTracesAction({ name, distanceKm, start: point })
        .then((found) => {
          if (!cancelled) setMatches(Array.isArray(found) ? found : []);
        })
        .catch(() => {
          if (!cancelled) setMatches([]);
        });
    }, delayMs);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [name, distanceKm, startKey, delayMs]);

  if (matches.length === 0) return null;

  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-md border border-ambre/50 bg-ambre/10 px-4 py-3 text-sm text-ink dark:border-ambre/40 dark:bg-ambre-ink/20 dark:text-snow"
    >
      <ExclamationTriangleIcon className="mt-0.5 h-5 w-5 shrink-0 text-ambre-ink dark:text-ambre" aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        <p className="font-semibold">
          {matches.length === 1 ? 'Un parcours proche existe déjà dans le catalogue' : 'Des parcours proches existent déjà dans le catalogue'}
        </p>
        <ul className="space-y-0.5 text-xs text-ink-2 dark:text-snow-2">
          {matches.map((m) => (
            <li key={m.id}>
              <Link
                href={`/traces/${m.id}`}
                target="_blank"
                className="font-bold text-ink underline underline-offset-2 hover:text-brand dark:text-snow dark:hover:text-brand-vif"
              >
                {m.name}
              </Link>{' '}
              <span className="tabular-nums">· {km.format(m.distanceKm)}&nbsp;km</span> ·{' '}
              {m.reason === 'name' ? 'même nom' : 'même départ, distance proche'}
            </li>
          ))}
        </ul>
        <p className="text-xs text-ink-3 dark:text-snow-3">Vérifiez avant d’enregistrer pour ne pas créer de doublon.</p>
      </div>
    </div>
  );
}
