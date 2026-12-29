'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import AdminSection from '@/app/admin/components/AdminSection';
import { adminInputClass } from '@/app/admin/components/admin-field-classes';
import { adminLedgerClass, adminQuietLinkClass } from '@/app/admin/components/admin-ui';
import { Button } from '@/app/components/ui/Button';
import { countKey, type CountedArticle, type CountedSize } from '@/app/lib/shop/stock-count';
import { cn } from '@/app/utils/cn';
import { pluralize } from '@/app/utils/format';
import { saveCountAction } from './actions';

const PAGE = '/admin/equipements/inventaire';

/** Whole pieces typed in a cell, null while it holds anything else. */
const piecesIn = (raw: string): number | null => (/^\d{1,3}$/.test(raw.trim()) ? Number(raw) : null);

/** Every article and size on one sheet, to copy a count of the shelf in one go. */
export default function StockCountClient({
  articles,
  proposed,
}: {
  articles: CountedArticle[];
  /** A count brought by the link: shown for checking, saved only by the button. */
  proposed: { counts: Record<string, string>; unknown: string[] } | null;
}): React.ReactElement {
  const router = useRouter();
  const [typed, setTyped] = useState<Record<string, string>>(proposed?.counts ?? {});
  const [busy, setBusy] = useState(false);

  const shelfOf = (s: CountedSize): number => Math.max(0, s.stock) + s.reserved;
  const valueOf = (id: string, s: CountedSize): string => typed[countKey(id, s.size)] ?? String(shelfOf(s));
  /** The catalogue holds what is left once the pieces already ordered are set aside. */
  const freeAfter = (id: string, s: CountedSize): number => Math.max(0, (piecesIn(valueOf(id, s)) ?? 0) - s.reserved);

  const cells = articles.flatMap((article) => article.sizes.map((s) => ({ article, s })));
  const invalid = cells.some(({ article, s }) => piecesIn(valueOf(article.id, s)) === null);
  const total = cells.reduce((sum, { article, s }) => sum + (piecesIn(valueOf(article.id, s)) ?? 0), 0);
  const count = articles
    .map((article) => ({
      equipmentId: article.id,
      changes: article.sizes
        .map((s) => ({ size: s.size, from: s.stock, to: freeAfter(article.id, s) }))
        .filter((c) => c.from !== c.to),
    }))
    .filter((c) => c.changes.length > 0);
  const changed = count.reduce((sum, c) => sum + c.changes.length, 0);

  const save = async (): Promise<void> => {
    if (!confirm(`Enregistrer ce comptage ? ${pluralize(changed, 'taille change', 'tailles changent')} dans le catalogue.`)) return;
    setBusy(true);
    const res = await saveCountAction(count);
    setBusy(false);
    if (!res.success) {
      toast.error(res.error);
      return;
    }
    if (res.moved.length > 0) {
      toast.error(`Le stock a bougé entre-temps, à revérifier : ${res.moved.join(', ')}.`);
    } else {
      setTyped({});
      toast.success('Stock mis à jour.');
      if (proposed) router.replace(PAGE); // or a reload would offer the same count again
    }
    router.refresh();
  };

  return (
    <AdminSection
      id="comptage-stock"
      tone="band"
      flush
      title="Pièces dans l’armoire"
      description="Comptez toutes les pièces présentes. Celles qu’un membre a déjà commandées sont mises de côté automatiquement."
      aside={
        <button
          type="button"
          onClick={() => setTyped(Object.fromEntries(cells.map(({ article, s }) => [countKey(article.id, s.size), '0'])))}
          className={cn(adminQuietLinkClass, 'min-h-11 cursor-pointer sm:min-h-0')}
        >
          Tout mettre à zéro
        </button>
      }
    >
      {proposed && (
        <div className="border-b border-line px-5 py-4 text-sm text-ink dark:border-night-line dark:text-snow">
          <p>
            <strong>Un comptage est déjà rempli.</strong> Les tailles qu’il ne cite pas sont à 0. Vérifiez, corrigez si besoin, puis enregistrez.
          </p>
          {proposed.unknown.length > 0 && (
            <p role="alert" className="mt-1 font-semibold text-brand-strong dark:text-brand-soft">
              Absents du catalogue, à ajouter à la main : {proposed.unknown.join(', ')}.
            </p>
          )}
        </div>
      )}
      <ul className={adminLedgerClass}>
        {articles.map((article) => (
          <li key={article.id} className="grid gap-3 px-5 py-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-5">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-ink dark:text-snow">{article.name}</h3>
              <p className="break-words text-xs text-ink-3 dark:text-snow-3">{article.id}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {article.sizes.map((s) => {
                const id = `comptage-${article.id}-${s.size}`;
                const raw = valueOf(article.id, s);
                const differs = piecesIn(raw) !== shelfOf(s);
                return (
                  <div key={s.size} className="w-[4.75rem]">
                    <label htmlFor={id} className="mb-1 block text-center font-narrow text-xs font-bold text-ink-2 dark:text-snow-2">
                      {s.size}
                      <span className="sr-only">, {article.name} : pièces dans l’armoire</span>
                    </label>
                    <input
                      id={id}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={999}
                      aria-describedby={`${id}-avant`}
                      aria-invalid={piecesIn(raw) === null}
                      className={cn(
                        adminInputClass,
                        'px-1 text-center font-bold tabular-nums',
                        piecesIn(raw) === 0 && 'font-normal text-ink-3 dark:text-snow-3',
                        differs && 'border-brand dark:border-brand-soft'
                      )}
                      value={raw}
                      onChange={(e) => setTyped((prev) => ({ ...prev, [countKey(article.id, s.size)]: e.target.value }))}
                    />
                    <p id={`${id}-avant`} className="mt-1 text-center text-legend tabular-nums text-ink-3 dark:text-snow-3">
                      {differs && <span className="block">avant : {shelfOf(s)}</span>}
                      {s.reserved > 0 && <span className="block">{pluralize(s.reserved, 'réservée', 'réservées')}</span>}
                    </p>
                  </div>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line px-5 py-4 dark:border-night-line">
        <p className="text-sm tabular-nums text-ink dark:text-snow" aria-live="polite">
          <strong className="font-semiwide text-lg">{pluralize(total, 'pièce')}</strong> dans l’armoire
          <span className="block text-xs text-ink-3 dark:text-snow-3">
            {invalid
              ? 'Une case est vide ou incorrecte.'
              : changed === 0
                ? 'Aucun changement.'
                : pluralize(changed, 'taille change', 'tailles changent')}
          </span>
        </p>
        <Button type="button" variant="admin-primary" isLoading={busy} disabled={invalid || changed === 0} onClick={() => void save()}>
          Enregistrer le comptage
        </Button>
      </div>
    </AdminSection>
  );
}
