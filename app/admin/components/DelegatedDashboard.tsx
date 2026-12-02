import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { cn } from '@/app/utils/cn';
import AdminPageHeader from './AdminPageHeader';
import AdminSection from './AdminSection';
import { adminEyebrowClass, adminLedgerClass } from './admin-ui';
import { ADMIN_SECTIONS, type AdminSectionId } from '@/app/constants/admin-sections';

/**
 * Dashboard for a non-admin role (docs/admin-rbac.md): links to its sections only, no club-wide widgets,
 * so no data from other sections (members, prospects…) is read or shown. Cut like the « Index du
 * Back-Office » block of the admin dashboard: one band, the sections grouped as in the sidebar.
 * shortcut: no per-section widgets; add them here if officers ask for figures on the dashboard.
 */
export default function DelegatedDashboard({
  sections,
  denied,
}: {
  sections: AdminSectionId[];
  denied: boolean;
}): React.ReactElement {
  const mine = ADMIN_SECTIONS.filter((s) => sections.includes(s.id));
  // Sidebar order: ADMIN_SECTIONS is already grouped.
  const groups = [...new Set(mine.map((s) => s.group))];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        sheet="Quartier Général"
        title="Tableau de bord"
        legend={[{ term: 'Sections ouvertes', value: mine.length }]}
      />

      {denied && (
        <p
          role="status"
          className="rounded-md border border-ambre/40 bg-ambre/10 px-4 py-3 text-sm text-ink dark:text-snow"
        >
          Cette page n’est pas ouverte à votre rôle. Un administrateur peut changer cela dans « Accès &amp; rôles ».
        </p>
      )}

      <AdminSection
        tone="band"
        title="Vos sections"
        description="Les parties de l’administration ouvertes à votre rôle."
      >
        <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map((group) => (
            <div key={group} className="space-y-1.5">
              <h3 className={adminEyebrowClass}>{group}</h3>
              <ul className={cn(adminLedgerClass, 'text-xs')}>
                {mine
                  .filter((s) => s.group === group)
                  .map((s) => (
                    <li key={s.id}>
                      <Link
                        href={s.pages[0]}
                        className="group flex min-h-11 items-center justify-between gap-3 py-2 font-semibold text-ink transition-colors hover:text-brand-strong dark:text-snow dark:hover:text-brand-soft"
                      >
                        <span>{s.label}</span>
                        <ArrowRightIcon
                          className="h-3.5 w-3.5 shrink-0 text-ink-3 group-hover:text-brand"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      </AdminSection>
    </div>
  );
}
