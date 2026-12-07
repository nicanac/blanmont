'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ArrowUturnLeftIcon, ShieldCheckIcon } from '@heroicons/react/24/outline';
import AdminPageHeader from '../components/AdminPageHeader';
import AdminSection from '../components/AdminSection';
import Badge from '@/app/components/ui/Badge';
import { cn } from '@/app/utils/cn';
import { adminEyebrowClass, adminRowClass, adminThClass, adminTheadClass } from '../components/admin-ui';
import { CLUB_ROLES } from '@/app/constants/roles';
import type { AdminSection as AdminSectionDef } from '@/app/constants/admin-sections';
import type { AdminAccessMatrix } from '@/app/lib/auth/admin-access';
import { getAdminAccessAction, resetAdminAccessAction, saveAdminAccessAction } from './actions';
import { buttonVariants } from '@/app/components/ui/Button';
import { adminCheckboxClass } from '../components/admin-field-classes';
import ViewAsPanel from './ViewAsPanel';

type Roles = Record<string, string[]>;
interface Loaded {
  matrix: AdminAccessMatrix;
  sections: readonly AdminSectionDef[];
  roles: { key: string; label: string }[];
}

const ADMIN_ROLE_LABELS = CLUB_ROLES.filter((r) => r.isAdmin).map((r) => r.label).join(' · ');
const sameRoles = (a: Roles, b: Roles): boolean =>
  Object.keys({ ...a, ...b }).every((k) => [...(a[k] ?? [])].sort().join() === [...(b[k] ?? [])].sort().join());

/** Admin-only matrix: which club role opens which back-office section (spec: docs/admin-rbac.md). */
export default function AdminAccesPage(): React.ReactElement {
  const [data, setData] = useState<Loaded | null>(null);
  const [draft, setDraft] = useState<Roles>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const apply = (loaded: Loaded): void => {
    setData(loaded);
    setDraft(loaded.matrix.roles);
  };

  useEffect(() => {
    getAdminAccessAction().then((res) => (res.success ? apply(res) : setError(res.error)));
  }, []);

  const dirty = useMemo(() => (data ? !sameRoles(draft, data.matrix.roles) : false), [draft, data]);

  // Sidebar groups, in registry order.
  const groups = useMemo(() => {
    const byGroup = new Map<string, AdminSectionDef[]>();
    for (const s of data?.sections ?? []) byGroup.set(s.group, [...(byGroup.get(s.group) ?? []), s]);
    return [...byGroup];
  }, [data]);

  const toggle = (role: string, section: string): void =>
    setDraft((prev) => {
      const current = prev[role] ?? [];
      return {
        ...prev,
        [role]: current.includes(section) ? current.filter((id) => id !== section) : [...current, section],
      };
    });

  const save = async (): Promise<void> => {
    if (!data) return;
    setBusy(true);
    const res = await saveAdminAccessAction({ roles: draft });
    setBusy(false);
    if (!res.success) return void toast.error(res.error);
    apply({ ...data, matrix: res.matrix });
    toast.success('Accès enregistrés. Ils s’appliquent dans la minute.');
  };

  const reset = async (): Promise<void> => {
    if (!data || !window.confirm('Rétablir les accès suggérés pour tous les rôles ?')) return;
    setBusy(true);
    const res = await resetAdminAccessAction();
    setBusy(false);
    if (!res.success) return void toast.error(res.error);
    apply({ ...data, matrix: res.matrix });
    toast.success('Valeurs suggérées rétablies.');
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Accès & Rôles"
        icon={ShieldCheckIcon}
        sheet="Accès & rôles"
        description="Administrateurs et président ont toujours tout ; cette page reste réservée aux administrateurs, les Paramètres au propriétaire du site."
        legend={
          data
            ? [
                { term: 'Sections', value: data.sections.length },
                { term: 'Rôles réglables', value: data.roles.length },
              ]
            : undefined
        }
      />

      {error && (
        <p role="alert" className="rounded-md border border-brand/40 bg-brand-tint px-4 py-3 text-xs text-ink dark:bg-brand/15 dark:text-snow">
          {error}
        </p>
      )}

      {!data && !error && <p className="text-xs text-ink-3 dark:text-snow-3">Chargement de la matrice…</p>}

      {data && (
        <AdminSection
          tone="band"
          flush
          title="Matrice des accès"
          description="Cochez les sections que chaque rôle du club peut ouvrir."
          aside={
            dirty ? (
              <Badge variant="warning" size="sm">
                Modifications non enregistrées
              </Badge>
            ) : undefined
          }
        >
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="acces-caption"
            className="hidden overflow-x-auto md:block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/40"
          >
            <table className="w-full border-separate border-spacing-0 text-xs">
              <caption id="acces-caption" className="sr-only">
                Accès aux sections de l’administration par rôle
              </caption>
              <thead className={adminTheadClass}>
                <tr>
                  <th scope="col" className={cn(adminThClass, 'sticky left-0 border-b border-line bg-paper-2 dark:border-night-line dark:bg-night')}>
                    Section
                  </th>
                  <th scope="col" className={cn(adminThClass, 'border-b border-line px-3 text-center dark:border-night-line')}>
                    {ADMIN_ROLE_LABELS}
                    <span className="block font-normal normal-case tracking-normal">accès total</span>
                  </th>
                  {data.roles.map((r) => (
                    <th key={r.key} scope="col" className={cn(adminThClass, 'border-b border-line px-3 text-center dark:border-night-line')}>
                      {r.label}
                    </th>
                  ))}
                </tr>
              </thead>
              {groups.map(([group, sections]) => (
                <tbody key={group}>
                  <tr>
                    <th scope="colgroup" colSpan={data.roles.length + 2} className={cn(adminEyebrowClass, 'px-5 pb-1.5 pt-4 text-left')}>
                      {group}
                    </th>
                  </tr>
                  {sections.map((s) => (
                    <tr key={s.id} className={cn('group', adminRowClass)}>
                      <th
                        scope="row"
                        className="sticky left-0 border-t border-line bg-white px-5 py-1 text-left font-bold text-ink group-hover:bg-paper-2 dark:border-night-line dark:bg-night-2 dark:text-snow dark:group-hover:bg-night-3"
                      >
                        {s.label}
                      </th>
                      <td className="border-t border-line px-3 py-1 text-center dark:border-night-line">
                        <span className="inline-flex min-h-11 min-w-11 items-center justify-center">
                          <input type="checkbox" checked disabled aria-label={`${ADMIN_ROLE_LABELS} — ${s.label} (toujours)`} className={adminCheckboxClass} />
                        </span>
                      </td>
                      {data.roles.map((r) => (
                        <td key={r.key} className="border-t border-line px-3 py-1 text-center dark:border-night-line">
                          <label className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center">
                            <input
                              type="checkbox"
                              checked={draft[r.key]?.includes(s.id) ?? false}
                              onChange={() => toggle(r.key, s.id)}
                              disabled={busy}
                              aria-label={`${r.label} — ${s.label}`}
                              className={adminCheckboxClass}
                            />
                          </label>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>

          {/* Phones: one block per section, every role toggle stacked (44 px rows) instead of a hidden-scroll table. */}
          <div className="space-y-5 p-5 md:hidden">
            {groups.map(([group, sections]) => (
              <section key={group} aria-label={group} className="space-y-2.5">
                <h3 className={adminEyebrowClass}>{group}</h3>
                {sections.map((s) => (
                  <fieldset key={s.id} className="rounded-md border border-line bg-paper dark:border-night-line dark:bg-night-2">
                    <legend className="sr-only">{s.label}</legend>
                    <p aria-hidden="true" className="border-b border-line bg-paper-2 px-4 py-2.5 text-xs font-bold text-ink dark:border-night-line dark:bg-night dark:text-snow">
                      {s.label}
                    </p>
                    <ul className="divide-y divide-line/60 dark:divide-night-line">
                      <li>
                        <label className="flex min-h-11 items-center justify-between gap-3 px-4 py-2 text-xs text-ink-3 dark:text-snow-3">
                          <span>
                            {ADMIN_ROLE_LABELS}
                            <span className="block">accès total</span>
                          </span>
                          <input type="checkbox" checked disabled aria-label={`${ADMIN_ROLE_LABELS} — ${s.label} (toujours)`} className="h-5 w-5 shrink-0 accent-brand" />
                        </label>
                      </li>
                      {data.roles.map((r) => (
                        <li key={r.key}>
                          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 py-2 text-xs text-ink dark:text-snow">
                            <span>{r.label}</span>
                            <input
                              type="checkbox"
                              checked={draft[r.key]?.includes(s.id) ?? false}
                              onChange={() => toggle(r.key, s.id)}
                              disabled={busy}
                              aria-label={`${r.label} — ${s.label}`}
                              className="h-5 w-5 shrink-0 cursor-pointer accent-brand"
                            />
                          </label>
                        </li>
                      ))}
                    </ul>
                  </fieldset>
                ))}
              </section>
            ))}
          </div>

          {/* Save bar of the matrix, at the foot of the band. */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4 dark:border-night-line">
            <p className="text-xs text-ink-3 dark:text-snow-3">
              {data.matrix.updatedAt
                ? `Dernière modification le ${new Date(data.matrix.updatedAt).toLocaleString('fr-BE')}${data.matrix.updatedBy ? ` par ${data.matrix.updatedBy.name}` : ''}.`
                : 'Valeurs suggérées, jamais modifiées.'}
            </p>
            <div className="action-row flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={reset}
                disabled={busy}
                className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}
              >
                <ArrowUturnLeftIcon className="h-4 w-4" aria-hidden="true" />
                Rétablir les valeurs suggérées
              </button>
              <button
                type="button"
                onClick={save}
                disabled={busy || !dirty}
                className={buttonVariants({ variant: 'admin-primary', size: 'sm' })}
              >
                {busy ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </AdminSection>
      )}

      <ViewAsPanel />
    </div>
  );
}
