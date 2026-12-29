import React from 'react';
import Link from 'next/link';
import { adminTextLinkClass } from '@/app/admin/components/admin-ui';
import type { ArticleForecast } from '@/app/lib/shop/stock-forecast';
import { pluralize } from '@/app/utils/format';

/** Why the proposal may still be wrong. Nothing when the history is long and complete. */
export default function HistoryNotice({
  forecast,
  unexplained,
  missing,
  today,
}: {
  forecast: ArticleForecast[];
  /** Units in stock or sold without a recorded purchase. */
  unexplained: number;
  /** Supplier orders the numbering skips (« Commande 2 – 2026 »). */
  missing: string[];
  today: string;
}): React.ReactElement | null {
  const yearAgo = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  const sold = forecast.filter((a) => a.sold > 0);
  const recent = sold.filter((a) => a.since && a.since > yearAgo);
  if (unexplained === 0 && recent.length === 0 && missing.length === 0) return null;
  return (
    <div className="space-y-2 rounded-md border border-ambre/40 bg-ambre/10 p-4 text-sm text-ink dark:text-snow">
      <p className="font-bold">Historique incomplet : proposition provisoire</p>
      {unexplained > 0 && (
        <p>
          {pluralize(unexplained, 'pièce')} en stock ou vendues sans achat enregistré. Il manque des commandes passées,
          ou le stock du catalogue est à recompter.
        </p>
      )}
      {missing.length > 0 && (
        <p>
          Absentes de l’historique : {missing.join(', ')}. Leurs pièces ne sont pas comptées : si ces commandes ont eu lieu,
          le besoin réel est plus élevé.
        </p>
      )}
      {recent.length > 0 && (
        <p>
          Moins d’un an de recul pour{' '}
          {recent.length === sold.length ? 'tous les articles' : recent.map((a) => a.name).join(', ')} : la moyenne par
          an peut encore changer.
        </p>
      )}
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        <a href="#commandes-gobik" className={adminTextLinkClass}>
          Compléter les commandes passées
        </a>
        {unexplained > 0 && (
          <Link href="/admin/equipements/inventaire" className={adminTextLinkClass}>
            Compter le stock
          </Link>
        )}
      </div>
    </div>
  );
}
