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
import Badge from '@/app/components/ui/Badge';
import { cn } from '@/app/utils/cn';
import {
  adminRowClass,
  adminTableClass,
  adminTbodyClass,
  adminTdClass,
  adminThClass,
  adminTheadClass,
} from '../../../components/admin-ui';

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
      <table className={cn(adminTableClass, 'text-left')}>
        <thead className={adminTheadClass}>
          <tr>
            <SortableTh table={table} column="membre" className={adminThClass} />
            <SortableTh table={table} column="disponibilite" className={adminThClass} />
            <SortableTh table={table} column="groupe" className={adminThClass} />
            <th scope="col" className={adminThClass}>Remarques / Réponses</th>
            <SortableTh table={table} column="date" className={adminThClass} />
            <th scope="col" className={cn(adminThClass, 'w-10 text-right')}>Action</th>
          </tr>
        </thead>
        <tbody className={adminTbodyClass}>
          {table.rows.map((r) => (
            <tr key={r.id} className={adminRowClass}>
              <td className={cn(adminTdClass, 'font-bold text-ink dark:text-snow')}>
                {r.memberName}
              </td>
              <td data-label="Disponibilité" className={adminTdClass}>
                <Badge size="sm" variant={responseSlots(r).length === 0 ? 'paper' : 'success'}>
                  {slotsLabel(responseSlots(r))}
                </Badge>
              </td>
              <td data-label="Groupe" className={cn(adminTdClass, 'font-semibold text-ink-2 dark:text-snow-2')}>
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
              <td data-label="Remarques / Réponses" className={cn(adminTdClass, 'max-w-sm text-ink-2 dark:text-snow-3')}>
                {r.customAnswers && Object.keys(r.customAnswers).length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-1">
                    {Object.values(r.customAnswers).map((ans, idx) => (
                      <Badge key={idx} size="sm" variant="warning">
                        {withoutEmoji(Array.isArray(ans) ? ans.join(', ') : String(ans))}
                      </Badge>
                    ))}
                  </div>
                )}
                {r.comment ? (
                  <span className="italic text-ink-2 dark:text-snow-2 block">« {r.comment} »</span>
                ) : (
                  (!r.customAnswers || Object.keys(r.customAnswers).length === 0) && '—'
                )}
              </td>
              <td data-label="Date" className={cn(adminTdClass, 'whitespace-nowrap tabular-nums text-ink-3 dark:text-snow-3')}>
                {r.dateLabel}
              </td>
              <td data-label="Action" className={cn(adminTdClass, 'text-right')}>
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
