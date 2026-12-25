import React from 'react';
import AdminSection from '@/app/admin/components/AdminSection';
import { getAdminAccessMatrix, sectionsOfRoles } from '@/app/lib/auth/admin-access';
import { isOwnerEmail } from '@/app/lib/auth/session-token';
import { ADMIN_SECTION_IDS } from '@/app/constants/admin-sections';
import { checkIsAdmin } from '@/app/constants/roles';
import { committeeCardOf } from '@/app/lib/comite/cards';
import { officerRows, orphanStages, type OfficerRow } from '@/app/lib/comite/officers';
import { getMembers } from '@/app/lib/firebase';
import { listBrevetProgress } from '@/app/lib/firebase/brevet';
import { cn } from '@/app/utils/cn';
import { formatDateShort, pluralize } from '@/app/utils/format';
import { PETAL_FILL } from './CloverMap';

async function loadOfficers(): Promise<OfficerRow[]> {
  const [progress, members, matrix] = await Promise.all([listBrevetProgress(), getMembers(), getAdminAccessMatrix()]);
  return officerRows(
    members.map((m) => {
      const isOwner = isOwnerEmail(m.email);
      const isAdmin = isOwner || checkIsAdmin(m);
      return { id: m.id, name: m.name, roles: m.role ?? [], access: { isAdmin, isOwner, sections: isAdmin ? ADMIN_SECTION_IDS : sectionsOfRoles(m.role, matrix) } };
    }),
    progress
  );
}

/** For the administrators: who of the committee has taken the course, and the pages nobody has learnt yet. */
export async function OfficersProgress(): Promise<React.ReactElement> {
  const rows = await loadOfficers();
  const orphans = orphanStages(rows);
  const waiting = rows.filter((r) => !r.last).length;
  return (
    <AdminSection
      tone="band"
      title="Où en est le comité"
      description={`${pluralize(rows.length, 'officier')}, ${waiting === 0 ? 'tous partis' : `${waiting} pas encore ${waiting > 1 ? 'partis' : 'parti'}`}. Seuls les administrateurs voient ce tableau.`}
    >
      {orphans.length > 0 && orphans.length <= 8 && (
        <p className="mb-4 max-w-[80ch] text-sm leading-relaxed text-ink-2 dark:text-snow-2">
          Personne n’a encore passé : {orphans.map((id) => committeeCardOf(id)?.title.toLowerCase()).join(', ')}.
        </p>
      )}
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Progression du comité">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
            <tr className="border-b border-ink dark:border-snow-3">
              <th className="py-2.5 pr-4">Officier</th>
              <th className="py-2.5 pr-4">Étapes de son rôle</th>
              <th className="py-2.5 pr-4 text-right">Épreuve</th>
              <th className="py-2.5 text-right">Dernier tampon</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line dark:divide-night-line">
            {rows.map((row) => (
              <tr key={row.id}>
                <th scope="row" className="py-3 pr-4">
                  <span className="block font-semibold">{row.name}</span>
                  <span className="block text-xs font-normal text-ink-3 dark:text-snow-3">{row.roles}</span>
                </th>
                <td className="py-3 pr-4">
                  <span className="flex items-center gap-3">
                    <span className="flex h-3 border border-ink dark:border-snow-3" aria-hidden="true">
                      {row.stages.map((s) => (
                        <span key={s.id} title={committeeCardOf(s.id)?.title} className={cn('w-2.5 border-r border-ink last:border-r-0 dark:border-snow-3', s.level > 0 && PETAL_FILL[s.petal])} />
                      ))}
                    </span>
                    <span className="whitespace-nowrap tabular-nums">
                      {row.stages.filter((s) => s.level > 0).length} / {row.stages.length}
                    </span>
                  </span>
                </td>
                <td className="py-3 pr-4 text-right tabular-nums">{row.score === null ? '–' : `${row.score} %`}</td>
                <td className="py-3 text-right tabular-nums text-ink-2 dark:text-snow-2">{row.last ? formatDateShort(row.last) : 'Pas encore parti'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminSection>
  );
}
