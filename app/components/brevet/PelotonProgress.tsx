import React from 'react';
import { SECTION_HEADLINE } from '@/app/components/ui/sectionHeadline';
import { CATALOGUE } from '@/app/lib/brevet/catalogue';
import { pelotonRows } from '@/app/lib/brevet/peloton';
import { listBrevetProgress } from '@/app/lib/firebase/brevet';
import { getMembers } from '@/app/lib/firebase';
import { cn } from '@/app/utils/cn';
import { formatDateShort, pluralize } from '@/app/utils/format';

/** For the administrators: who took the start, how far they are, and the control where the peloton needs help. */
export async function PelotonProgress(): Promise<React.ReactElement> {
  const [progress, members] = await Promise.all([listBrevetProgress(), getMembers()]);
  const { rows, arrived, hardest } = pelotonRows(progress, new Map(members.map((m) => [m.id, m.name])));
  return (
    <section aria-labelledby="peloton-titre" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 sm:pt-24 lg:px-8">
      <h2 id="peloton-titre" className={SECTION_HEADLINE}>
        Où en est le peloton
      </h2>
      <p className="mt-3 max-w-[64ch] text-base leading-relaxed text-ink-2 dark:text-snow-2">
        {rows.length === 0
          ? 'Personne n’a encore pris le départ. Envoyez le lien de cette page aux nouveaux membres.'
          : `${pluralize(rows.length, 'membre')} en route ou à l’arrivée, ${pluralize(arrived, 'brevet')}.${hardest ? ` Le contrôle qui demande le plus d’aide : ${hardest}.` : ''}`}{' '}
        Seuls les administrateurs voient ce tableau.
      </p>
      {rows.length > 0 && (
        <div className="mt-6 max-h-[32rem] overflow-auto border-y border-ink dark:border-snow-3" tabIndex={0} role="region" aria-label="Progression des membres">
          <table className="w-full min-w-[34rem] text-left text-sm">
            <thead className="sticky top-0 bg-paper font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:bg-night dark:text-snow-3">
              <tr>
                <th className="py-3 pr-4">Membre</th>
                <th className="py-3 pr-4">Contrôles</th>
                <th className="py-3 pr-4 text-right">Épreuve</th>
                <th className="py-3 text-right">Dernier tampon</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line border-t border-line dark:divide-night-line dark:border-night-line">
              {rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row" className="py-3 pr-4 font-semibold">
                    {row.name}
                  </th>
                  <td className="py-3 pr-4">
                    <span className="flex items-center gap-3">
                      <span className="flex h-2.5 w-40 border border-ink dark:border-snow-3" aria-hidden="true">
                        {CATALOGUE.map((m) => (
                          <span
                            key={m.id}
                            className={cn(
                              'flex-1 border-r border-ink last:border-r-0 dark:border-snow-3',
                              row.levels[m.id] === 3 && 'bg-brand-vif',
                              row.levels[m.id] === 2 && 'bg-hydro',
                              row.levels[m.id] === 1 && 'bg-bistre'
                            )}
                          />
                        ))}
                      </span>
                      <span className="tabular-nums">
                        {row.stamps}/{CATALOGUE.length}
                      </span>
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-right tabular-nums">{row.score === null ? '–' : `${row.score} %`}</td>
                  <td className="py-3 text-right tabular-nums text-ink-2 dark:text-snow-2">{row.last ? formatDateShort(row.last) : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
