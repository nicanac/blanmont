'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDownTrayIcon } from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import AdminSection from '@/app/admin/components/AdminSection';
import { adminInputClass } from '@/app/admin/components/admin-field-classes';
import { adminLedgerClass, adminQuietLinkClass, adminTextLinkClass } from '@/app/admin/components/admin-ui';
import Badge from '@/app/components/ui/Badge';
import { Button } from '@/app/components/ui/Button';
import type { StockForecastSettings } from '@/app/types/equipment';
import type { ArticleForecast } from '@/app/lib/shop/stock-forecast';
import { downloadCsv } from '@/app/lib/csv';
import { cn } from '@/app/utils/cn';
import { formatEuro, formatNumber, pluralize } from '@/app/utils/format';
import { savePurchasesAction } from '../actions';
import { lastingLabel, STATE_LABELS } from './labels';

const cellKey = (articleId: string, size: string): string => `${articleId}|${size}`;

/** The next supplier order, ready to correct, export and record. */
export default function OrderProposal({
  forecast,
  settings,
  today,
  settingsSlot,
}: {
  forecast: ArticleForecast[];
  settings: StockForecastSettings;
  today: string;
  settingsSlot: React.ReactNode;
}): React.ReactElement {
  const router = useRouter();
  /** Quantities corrected by hand, as typed; every other cell follows the forecast. */
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);

  const listed = forecast.filter((a) => a.listed);
  const quantity = (article: ArticleForecast, size: string): number => {
    const raw = typed[cellKey(article.id, size)];
    if (raw === undefined) return article.sizes.find((s) => s.size === size)?.toOrder ?? 0;
    return Math.min(999, Math.max(0, Math.trunc(Number(raw)) || 0));
  };
  const unitsOf = (article: ArticleForecast): number =>
    article.sizes.reduce((sum, s) => sum + quantity(article, s.size), 0);
  const isTyped = (article: ArticleForecast): boolean =>
    article.sizes.some((s) => typed[cellKey(article.id, s.size)] !== undefined);

  const shown = showAll ? listed : listed.filter((a) => a.toOrder > 0 || isTyped(a));
  const hidden = listed.length - shown.length;
  const lines = listed.flatMap((article) =>
    article.sizes
      .map((s) => ({ article, size: s.size, quantity: quantity(article, s.size) }))
      .filter((l) => l.quantity > 0)
  );
  const units = lines.reduce((sum, l) => sum + l.quantity, 0);
  const value = lines.reduce((sum, l) => sum + l.quantity * l.article.price, 0);

  // Same columns as the CSV of a group campaign: Gobik gets one shape of order.
  const exportCsv = (): void =>
    downloadCsv(`commande-gobik-stock-${today}.csv`, [
      ['Article', 'Référence Gobik', 'Taille', 'Quantité'],
      ...lines.map((l) => [l.article.name, l.article.gobikReference, l.size, l.quantity]),
    ]);

  const record = async (): Promise<void> => {
    if (
      !confirm(
        `Noter ${pluralize(units, 'pièce')} comme commandées aujourd’hui ? Rien n’est envoyé à Gobik : exportez le CSV pour passer la commande.`
      )
    )
      return;
    setBusy(true);
    const res = await savePurchasesAction([
      {
        orderedAt: today,
        status: 'ordered',
        lines: lines.map((l) => ({ equipmentId: l.article.id, size: l.size, quantity: l.quantity })),
      },
    ]);
    setBusy(false);
    if (!res.success) {
      toast.error(res.error);
      return;
    }
    if (res.added === 0) {
      toast.error('Cette commande est déjà notée aujourd’hui.');
      return;
    }
    setTyped({});
    toast.success('Commande notée. À son arrivée, cliquez sur « Reçue » plus bas.');
    router.refresh();
  };

  return (
    <AdminSection
      id="prochaine-commande"
      tone="band"
      flush
      title="Prochaine commande"
      description="La quantité proposée ramène chaque taille à son objectif. Sous chaque case : les pièces en stock ou en route, sur l’objectif."
      aside={
        <button
          type="button"
          onClick={exportCsv}
          disabled={units === 0}
          className={cn(
            adminTextLinkClass,
            'min-h-11 cursor-pointer disabled:cursor-default disabled:opacity-50 sm:min-h-0'
          )}
        >
          <ArrowDownTrayIcon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Exporter CSV</span>
        </button>
      }
    >
      {settingsSlot}

      {shown.length === 0 ? (
        <p className="px-5 py-6 text-sm text-ink-2 dark:text-snow-2">
          Rien à commander : le stock couvre {settings.coverMonths} mois et le délai de livraison.
        </p>
      ) : (
        <ul className={adminLedgerClass}>
          {shown.map((article) => {
            const articleUnits = unitsOf(article);
            return (
              <li key={article.id} className="grid gap-3 px-5 py-4 lg:grid-cols-[16rem_minmax(0,1fr)_10rem] lg:gap-5">
                <div className="min-w-0 space-y-1">
                  <h3 className="text-sm font-bold text-ink dark:text-snow">{article.name}</h3>
                  <p className="text-xs tabular-nums text-ink-3 dark:text-snow-3">
                    {formatNumber(article.perYear, 1)} par an · tient {lastingLabel(article.monthsLeft)}
                  </p>
                  <Badge size="sm" variant={STATE_LABELS[article.state].variant}>
                    {STATE_LABELS[article.state].label}
                  </Badge>
                </div>
                <div className="flex flex-wrap gap-2">
                  {article.sizes.map((s) => {
                    const id = `commande-${article.id}-${s.size}`;
                    const held = s.stock + s.incoming;
                    return (
                      <div key={s.size} className="w-[4.75rem]">
                        <label
                          htmlFor={id}
                          className="mb-1 block text-center font-narrow text-xs font-bold text-ink-2 dark:text-snow-2"
                        >
                          {s.size}
                          <span className="sr-only">, {article.name} : quantité à commander</span>
                        </label>
                        <input
                          id={id}
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={999}
                          aria-describedby={`${id}-stock`}
                          className={cn(
                            adminInputClass,
                            'px-1 text-center font-bold tabular-nums',
                            quantity(article, s.size) === 0 && 'font-normal text-ink-3 dark:text-snow-3',
                            (s.state === 'out' || s.state === 'now') && 'border-brand dark:border-brand-soft'
                          )}
                          value={typed[cellKey(article.id, s.size)] ?? s.toOrder}
                          onChange={(e) =>
                            setTyped((prev) => ({ ...prev, [cellKey(article.id, s.size)]: e.target.value }))
                          }
                        />
                        <p
                          id={`${id}-stock`}
                          className="mt-1 text-center text-legend tabular-nums text-ink-3 dark:text-snow-3"
                        >
                          {held} sur {s.target}
                          <span className="sr-only"> en stock ou en route, objectif {s.target}</span>
                        </p>
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-baseline justify-between gap-3 text-xs tabular-nums lg:block lg:text-right">
                  <p className="font-semiwide text-lg font-bold text-ink dark:text-snow">{articleUnits}</p>
                  <p className="text-ink-3 dark:text-snow-3">{formatEuro(articleUnits * article.price)}</p>
                  {articleUnits > 0 && articleUnits < settings.minPerModel && (
                    <p className="font-semibold text-ambre-ink dark:text-ambre">
                      Minimum {settings.minPerModel} : ajoutez {settings.minPerModel - articleUnits}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line px-5 py-4 dark:border-night-line">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {(hidden > 0 || showAll) && (
            <button type="button" onClick={() => setShowAll((v) => !v)} className={cn(adminQuietLinkClass, 'cursor-pointer')}>
              {showAll ? 'Masquer les articles suffisants' : `Afficher ${pluralize(hidden, 'autre article', 'autres articles')}`}
            </button>
          )}
          {Object.keys(typed).length > 0 && (
            <button type="button" onClick={() => setTyped({})} className={cn(adminQuietLinkClass, 'cursor-pointer')}>
              Revenir à la proposition
            </button>
          )}
        </div>
        <div className="flex w-full flex-wrap items-center justify-between gap-4 sm:w-auto">
          <p className="text-sm tabular-nums text-ink dark:text-snow" aria-live="polite">
            <strong className="font-semiwide text-lg">{pluralize(units, 'pièce')}</strong> · {formatEuro(value)}
            <span className="block text-xs text-ink-3 dark:text-snow-3">au prix de vente du catalogue</span>
          </p>
          <Button
            type="button"
            variant="admin-primary"
            isLoading={busy}
            disabled={units === 0}
            onClick={() => void record()}
          >
            Noter comme commandée
          </Button>
        </div>
      </div>
    </AdminSection>
  );
}
