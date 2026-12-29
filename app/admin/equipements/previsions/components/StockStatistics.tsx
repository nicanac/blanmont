'use client';

import React from 'react';
import AdminSection from '@/app/admin/components/AdminSection';
import {
  adminRowClass,
  adminTableClass,
  adminTableFrameClass,
  adminTbodyClass,
  adminTdClass,
  adminThClass,
  adminTheadClass,
} from '@/app/admin/components/admin-ui';
import { HeatGrid } from '@/app/components/carte/HeatGrid';
import Badge from '@/app/components/ui/Badge';
import type { ArticleForecast } from '@/app/lib/shop/stock-forecast';
import { SIZE_RUN } from '@/app/admin/commandes/campagnes/components/size-grid';
import { cn } from '@/app/utils/cn';
import { formatDateShort, formatNumber, pluralize } from '@/app/utils/format';
import { lastingLabel, STATE_LABELS } from './labels';

const NUMBER_CELL = cn(adminTdClass, 'whitespace-nowrap text-right tabular-nums');

/** The figures behind the proposal: what comes in, what goes out, in which sizes, in which years. */
export default function StockStatistics({
  forecast,
  today,
}: {
  forecast: ArticleForecast[];
  today: string;
}): React.ReactElement {
  const known = forecast.filter((a) => a.bought > 0 || a.sold > 0 || a.incoming > 0);
  const sold = known.filter((a) => a.sold > 0);
  const years = [...new Set(known.flatMap((a) => Object.keys(a.orderedByYear)))].sort();
  const sizes = [...new Set(sold.flatMap((a) => a.sizes.map((s) => s.size)))];
  const rank = (size: string): number => {
    const i = SIZE_RUN.indexOf(size);
    return i < 0 ? SIZE_RUN.length : i;
  };
  sizes.sort((a, b) => rank(a) - rank(b));
  const numericHeads = ['Achetées', 'Sorties', 'Par an', 'En stock', 'En route', 'Tient encore', 'Commander avant'];

  return (
    <>
      <AdminSection
        id="statistiques-stock"
        tone="band"
        flush
        title="Statistiques par article"
        description="Une pièce sortie est une pièce achetée qui n’est plus en stock, ou commandée par un membre sur le site."
      >
        <div className={cn(adminTableFrameClass, 'table-stack')}>
          <table className={adminTableClass}>
            <caption className="sr-only">Achats, sorties et stock par article</caption>
            <thead className={adminTheadClass}>
              <tr>
                <th scope="col" className={adminThClass}>
                  Article
                </th>
                {numericHeads.map((label) => (
                  <th key={label} scope="col" className={cn(adminThClass, 'text-right')}>
                    {label}
                  </th>
                ))}
                <th scope="col" className={adminThClass}>
                  État
                </th>
              </tr>
            </thead>
            <tbody className={cn(adminTbodyClass, 'text-ink dark:text-snow')}>
              {known.map((a) => {
                const values = [
                  a.bought,
                  a.sold,
                  formatNumber(a.perYear, 1),
                  a.stock,
                  a.incoming,
                  lastingLabel(a.monthsLeft),
                  !a.orderBy ? '–' : a.orderBy <= today ? 'maintenant' : formatDateShort(a.orderBy),
                ];
                return (
                  <tr key={a.id} className={adminRowClass}>
                    <th scope="row" className={cn(adminTdClass, 'text-left font-bold')}>
                      {a.name}
                    </th>
                    {values.map((v, i) => (
                      <td key={numericHeads[i]} data-label={numericHeads[i]} className={NUMBER_CELL}>
                        {v}
                      </td>
                    ))}
                    <td data-label="État" className={cn(adminTdClass, 'whitespace-nowrap')}>
                      {a.listed ? (
                        <Badge size="sm" variant={STATE_LABELS[a.state].variant}>
                          {STATE_LABELS[a.state].label}
                        </Badge>
                      ) : (
                        <Badge size="sm" variant="paper">
                          Masqué
                        </Badge>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </AdminSection>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <AdminSection id="sorties-par-taille" title="Sorties par taille" description="Depuis le début de l’historique.">
          <HeatGrid
            caption="Pièces sorties par article et par taille"
            ink="hydro"
            rows={sold.map((a) => ({ key: a.id, label: a.name }))}
            cols={sizes.map((size) => ({ key: size, label: size }))}
            value={(id, size) => sold.find((a) => a.id === id)?.sizes.find((s) => s.size === size)?.sold ?? 0}
            cellLabel={(r, c, n) => `${r.label}, taille ${c.label} : ${pluralize(n, 'pièce sortie', 'pièces sorties')}`}
          />
        </AdminSection>
        {years.length > 0 && (
          <AdminSection
            id="commandes-par-annee"
            title="Commandé par année"
            description="Pièces commandées chez Gobik, commandes groupées comprises."
          >
            <HeatGrid
              caption="Pièces commandées chez Gobik par article et par année"
              ink="bistre"
              rows={known.map((a) => ({ key: a.id, label: a.name }))}
              cols={years.map((year) => ({ key: year, label: year }))}
              value={(id, year) => known.find((a) => a.id === id)?.orderedByYear[year] ?? 0}
              cellLabel={(r, c, n) => `${r.label}, ${c.label} : ${pluralize(n, 'pièce commandée', 'pièces commandées')}`}
            />
          </AdminSection>
        )}
      </div>
    </>
  );
}
