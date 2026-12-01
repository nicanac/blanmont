'use client';

import React from 'react';
import type { PollResponse } from '@/app/types';
import GroupName from '@/app/components/shared/GroupName';
import { responseSlots, slotsLabel } from '@/app/lib/poll-slots';
import { withoutEmoji } from '@/app/utils/format';
import AdminDeleteResponseButton from './AdminDeleteResponseButton';
import { useTableSort } from '../../../components/useTableSort';
import { SortableTh, TableSortPicker, TableSortStatus } from '../../../components/SortableTable';
import type { SortColumns } from '../../../components/table-sort';

/** A response plus its date as the page prints it (formatted on the server, Brussels time). */
export type PollResponseRow = PollResponse & { dateLabel: string };

type ResponseSortKey = 'membre' | 'disponibilite' | 'groupe' | 'date';

const RESPONSE_SORT_COLUMNS: SortColumns<PollResponseRow, ResponseSortKey> = {
  membre: { label: 'Membre', value: (r) => r.memberName },
  // Riders first (by slot), absents last.
  disponibilite: {
    label: 'Disponibilité',
    value: (r) => {
      const slots = responseSlots(r);
      return [slots.length === 0 ? 1 : 0, slotsLabel(slots), r.memberName];
    },
  },
  // Only riders have a group; absents and « no group » go last.
  groupe: {
    label: 'Groupe',
    value: (r) => [responseSlots(r).length > 0 ? r.groupChoice : null, r.groupVariant, r.memberName],
  },
  date: { label: 'Date', value: (r) => (r.updatedAt ? Date.parse(r.updatedAt) : null) },
};

/** No default order: the answers stay in the order they were read until a header is clicked. */
export default function PollResponsesTable({
  pollId,
  responses,
}: {
  pollId: string;
  responses: PollResponseRow[];
}): React.ReactElement {
  const table = useTableSort({ rows: responses, columns: RESPONSE_SORT_COLUMNS });

  return (
    <div className="overflow-x-auto table-stack">
      <TableSortPicker table={table} />
      <table className="min-w-full divide-y divide-line dark:divide-night-line text-left text-xs">
        <thead className="bg-paper-2 dark:bg-night text-ink-3 dark:text-snow-3 font-bold font-narrow tabular-nums">
          <tr>
            <SortableTh table={table} column="membre" className="px-5 py-3" />
            <SortableTh table={table} column="disponibilite" className="px-4 py-3" />
            <SortableTh table={table} column="groupe" className="px-4 py-3" />
            <th scope="col" className="px-4 py-3">Remarques / Réponses</th>
            <SortableTh table={table} column="date" className="px-4 py-3" />
            <th scope="col" className="px-4 py-3 w-10 text-center">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/40 dark:divide-night-line">
          {table.rows.map((r) => (
            <tr key={r.id} className="hover:bg-paper-2/60 dark:hover:bg-night-3/60 transition-colors duration-150">
              <td className="px-5 py-3.5 font-bold text-ink dark:text-snow">
                {r.memberName}
              </td>
              <td data-label="Disponibilité" className="px-4 py-3.5">
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    responseSlots(r).length === 0
                      ? 'bg-paper-2 dark:bg-night text-ink-3 dark:text-snow-3 border border-line dark:border-night-line'
                      : 'bg-vert/10 text-vert dark:text-vert-vif border border-vert/30'
                  }`}
                >
                  {slotsLabel(responseSlots(r))}
                </span>
              </td>
              <td data-label="Groupe" className="px-4 py-3.5 font-semibold text-ink-2 dark:text-snow-2">
                {responseSlots(r).length > 0 && r.groupChoice ? (
                  r.groupChoice === 'Autre' ? (
                    r.groupChoice
                  ) : (
                    <>
                      <GroupName code={r.groupChoice} variant="full" />
                      {r.groupVariant === 'plus' ? '+' : r.groupVariant === 'moins' ? '−' : ''}
                    </>
                  )
                ) : '—'}
              </td>
              <td data-label="Remarques / Réponses" className="px-4 py-3.5 text-ink-2 dark:text-snow-3 max-w-sm">
                {r.customAnswers && Object.keys(r.customAnswers).length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-1">
                    {Object.values(r.customAnswers).map((ans, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center rounded-xs bg-ambre/10 border border-ambre/30 px-2 py-0.5 text-xs font-semibold text-ambre-ink dark:text-ambre font-narrow tabular-nums"
                      >
                        {withoutEmoji(Array.isArray(ans) ? ans.join(', ') : String(ans))}
                      </span>
                    ))}
                  </div>
                )}
                {r.comment ? (
                  <span className="italic text-ink-2 dark:text-snow-2 block">« {r.comment} »</span>
                ) : (
                  (!r.customAnswers || Object.keys(r.customAnswers).length === 0) && '—'
                )}
              </td>
              <td data-label="Date" className="px-4 py-3.5 text-ink-3 dark:text-snow-3 font-narrow text-xs tabular-nums">
                {r.dateLabel}
              </td>
              <td data-label="Action" className="px-4 py-3.5 text-center">
                <AdminDeleteResponseButton pollId={pollId} memberId={r.memberId} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <TableSortStatus table={table} />
    </div>
  );
}
