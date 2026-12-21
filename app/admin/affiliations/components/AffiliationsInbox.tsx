'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { foldSearchText } from '@/app/lib/search-fold';
import {
  AdjustmentsHorizontalIcon,
  ArrowDownTrayIcon,
  ArrowTopRightOnSquareIcon,
  IdentificationIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';
import AdminSection from '@/app/admin/components/AdminSection';
import FilterChips from '@/app/admin/components/FilterChips';
import Badge from '@/app/components/ui/Badge';
import { Select } from '@/app/components/ui/Select';
import { cn } from '@/app/utils/cn';
import { adminInputClass } from '@/app/admin/components/admin-field-classes';
import {
  adminRowClass,
  adminTableClass,
  adminTbodyClass,
  adminTdClass,
  adminTextLinkClass,
  adminThClass,
  adminTheadClass,
} from '@/app/admin/components/admin-ui';
import { csvCell } from '@/app/lib/csv';
import { formatEuros } from '@/app/lib/affiliation/pricing';
import {
  AFFILIATION_STATUSES,
  TARIFF_KIND_LABELS,
  affiliationStatusMeta,
  applicantName,
  disciplinesLabel,
  requestTotal,
} from '@/app/lib/affiliation/status';
import type { AffiliationRequest, AffiliationRequestStatus } from '@/app/types/affiliation';
import { getBrusselsTodayIso } from '@/app/utils/date';

type StatusFilter = 'all' | AffiliationRequestStatus;

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fr-BE', { timeZone: 'Europe/Brussels', day: '2-digit', month: '2-digit', year: 'numeric' }).format(
      new Date(iso)
    );
  } catch {
    return iso;
  }
}

export default function AffiliationsInbox({
  initialRequests,
  season,
  open,
}: {
  initialRequests: AffiliationRequest[];
  season: number;
  open: boolean;
}): React.ReactElement {
  const seasons = useMemo(
    () => [...new Set([season, ...initialRequests.map((r) => r.season)])].sort((a, b) => b - a),
    [initialRequests, season]
  );
  const [seasonFilter, setSeasonFilter] = useState<number>(season);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');

  const ofSeason = useMemo(() => initialRequests.filter((r) => r.season === seasonFilter), [initialRequests, seasonFilter]);

  const counts = useMemo(() => {
    const out: Record<StatusFilter, number> = { all: ofSeason.length, new: 0, confirmed: 0, paid: 0, converted: 0, rejected: 0 };
    for (const r of ofSeason) out[r.status] = (out[r.status] ?? 0) + 1;
    return out;
  }, [ofSeason]);

  const people = useMemo(
    () => ofSeason.filter((r) => r.status !== 'rejected').reduce((sum, r) => sum + 1 + r.family.length, 0),
    [ofSeason]
  );

  const filtered = useMemo(() => {
    // Accent-insensitive: "sebastien" finds "Sébastien".
    const q = foldSearchText(query).trim();
    return ofSeason.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = foldSearchText(
        [
          r.applicant.firstName,
          r.applicant.lastName,
          r.applicant.email,
          r.applicant.city,
          ...r.family.flatMap((m) => [m.firstName, m.lastName]),
        ]
          .filter(Boolean)
          .join(' ')
      );
      return haystack.includes(q);
    });
  }, [ofSeason, statusFilter, query]);

  const exportCsv = (): void => {
    if (filtered.length === 0) return;
    const headers = [
      'Reçue le', 'Statut', 'Rôle', 'Nom', 'Prénom', 'E-mail', 'Date de naissance', 'Rue', 'Boîte', 'Code postal',
      'Commune', 'Province', 'GSM', 'Téléphone', 'Urgence', 'Disciplines', 'Fonction', 'N° FFBC', 'Formule', 'Total (€)', 'Total confirmé',
    ];
    const rows: string[] = [];
    for (const r of filtered) {
      const total = requestTotal(r);
      const common = [
        formatDate(r.createdAt),
        affiliationStatusMeta(r.status).label,
      ];
      const tail = [TARIFF_KIND_LABELS[r.quote.tariff], (total.cents / 100).toFixed(2).replace('.', ','), total.confirmed ? 'oui' : 'non'];
      const a = r.applicant;
      rows.push(
        [...common, 'Affilié principal', a.lastName, a.firstName, a.email, a.birthDate ?? '', a.street ?? '', a.box ?? '', a.postalCode ?? '',
          a.city ?? '', a.province ?? '', a.mobile ?? '', a.phone ?? '', a.emergencyPhone ?? '', disciplinesLabel(a.disciplines),
          a.membershipType === 'supporter' ? 'Sympathisant' : 'Membre', a.ffbcNumber ?? '', ...tail]
          .map(csvCell)
          .join(';')
      );
      for (const m of r.family) {
        rows.push(
          [...common, 'Famille', m.lastName, m.firstName, m.email ?? '', m.birthDate ?? '', a.street ?? '', a.box ?? '', a.postalCode ?? '',
            a.city ?? '', a.province ?? '', '', '', a.emergencyPhone ?? '', disciplinesLabel(m.disciplines), 'Membre', '', ...tail]
            .map(csvCell)
            .join(';')
        );
      }
    }
    const csv = '﻿' + [headers.map(csvCell).join(';'), ...rows].join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `affiliations_${seasonFilter}_${getBrusselsTodayIso()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        sheet="Secrétariat"
        title={`Affiliations ${seasonFilter}`}
        icon={IdentificationIcon}
        titleStatus={
          seasonFilter === season ? (
            <Badge variant={open ? 'success' : 'outline'} size="sm">
              {open ? 'Bulletin ouvert' : 'Bulletin fermé'}
            </Badge>
          ) : undefined
        }
        legend={[
          { term: 'À traiter', value: counts.new },
          { term: 'Attente paiement', value: counts.confirmed },
          { term: 'Payées', value: counts.paid, hint: counts.paid > 0 ? 'membres à créer' : undefined },
          { term: 'Personnes', value: people },
        ]}
        actions={[
          { label: 'Page publique', href: '/affiliation', external: true, icon: ArrowTopRightOnSquareIcon, variant: 'secondary' },
          { label: 'Exporter CSV', onClick: exportCsv, icon: ArrowDownTrayIcon, variant: 'secondary', tooltip: 'Une ligne par personne, filtres appliqués' },
          { label: 'Régler le formulaire', href: '/admin/affiliations/formulaire', icon: AdjustmentsHorizontalIcon, variant: 'primary' },
        ]}
      />

      <AdminSection tone="band" flush title="Bulletins reçus" description="Ouvrez une demande pour confirmer le total, noter le paiement et créer les membres.">
        <div role="search" className="space-y-3 border-b border-line px-5 py-3 dark:border-night-line">
          <FilterChips<StatusFilter>
            label="Filtrer par statut"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'all', label: 'Toutes', count: counts.all },
              ...AFFILIATION_STATUSES.map((s) => ({ value: s.id, label: s.label, count: counts[s.id] })),
            ]}
          />
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-80">
              <label htmlFor="aff-search" className="sr-only">
                Rechercher une demande
              </label>
              <MagnifyingGlassIcon
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
                aria-hidden="true"
              />
              <input
                id="aff-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Nom, e-mail ou commune…"
                className={cn(adminInputClass, 'pl-9 pr-9 [&::-webkit-search-cancel-button]:appearance-none')}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Effacer la recherche"
                  className="absolute right-1 top-1/2 flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-sm text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow"
                >
                  <XMarkIcon className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>
            {seasons.length > 1 && (
              <>
                <label htmlFor="aff-season-filter" className="sr-only">
                  Saison
                </label>
                <Select
                  id="aff-season-filter"
                  value={String(seasonFilter)}
                  onValueChange={(v) => setSeasonFilter(Number(v))}
                  className={cn(adminInputClass, 'sm:w-40')}
                >
                  {seasons.map((s) => (
                    <option key={s} value={String(s)}>
                      Saison {s}
                    </option>
                  ))}
                </Select>
              </>
            )}
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="px-5 py-8 text-sm text-ink-3 dark:text-snow-3">
            {ofSeason.length === 0 ? (
              <>
                Aucun bulletin {seasonFilter} pour le moment. Les bulletins envoyés depuis{' '}
                <Link href="/affiliation" className={adminTextLinkClass}>
                  /affiliation
                </Link>{' '}
                arrivent ici.
              </>
            ) : (
              <>
                Aucune demande ne correspond à ces filtres.{' '}
                <button
                  type="button"
                  className={cn(adminTextLinkClass, 'cursor-pointer')}
                  onClick={() => {
                    setStatusFilter('all');
                    setQuery('');
                  }}
                >
                  Réinitialiser les filtres
                </button>
              </>
            )}
          </p>
        ) : (
          <div className="table-stack overflow-x-auto">
            <table className={adminTableClass}>
              <caption className="sr-only">Bulletins d’affiliation {seasonFilter}</caption>
              <thead className={adminTheadClass}>
                <tr>
                  <th scope="col" className={adminThClass}>Affilié</th>
                  <th scope="col" className={adminThClass}>Formule</th>
                  <th scope="col" className={cn(adminThClass, 'text-right')}>Total</th>
                  <th scope="col" className={adminThClass}>Reçue le</th>
                  <th scope="col" className={adminThClass}>Statut</th>
                </tr>
              </thead>
              <tbody className={cn(adminTbodyClass, 'bg-white')}>
                {filtered.map((r) => {
                  const total = requestTotal(r);
                  const meta = affiliationStatusMeta(r.status);
                  const count = 1 + r.family.length;
                  return (
                    <tr key={r.id} className={adminRowClass}>
                      <td className={cn(adminTdClass, 'align-top')}>
                        <Link href={`/admin/affiliations/${r.id}`} className="font-bold text-ink hover:text-brand-strong hover:underline dark:text-snow dark:hover:text-brand-soft">
                          {applicantName(r)}
                        </Link>
                        <div className="truncate text-xs text-ink-3 dark:text-snow-3">
                          {r.applicant.email}
                          {r.applicant.city ? ` · ${r.applicant.city}` : ''}
                        </div>
                      </td>
                      <td data-label="Formule" className={cn(adminTdClass, 'align-top text-sm text-ink-2 dark:text-snow-2')}>
                        {TARIFF_KIND_LABELS[r.quote.tariff]}
                        <span className="text-ink-3 dark:text-snow-3">
                          {' · '}
                          {count} personne{count > 1 ? 's' : ''}
                          {r.jerseys > 0 ? ` · ${r.jerseys} maillot${r.jerseys > 1 ? 's' : ''}` : ''}
                        </span>
                      </td>
                      <td data-label="Total" className={cn(adminTdClass, 'whitespace-nowrap text-right align-top font-bold tabular-nums text-ink dark:text-snow')}>
                        {formatEuros(total.cents)}
                        <div className="text-xs font-normal text-ink-3 dark:text-snow-3">{total.confirmed ? 'confirmé' : 'estimé'}</div>
                      </td>
                      <td data-label="Reçue le" className={cn(adminTdClass, 'whitespace-nowrap align-top tabular-nums text-sm text-ink-2 dark:text-snow-2')}>
                        {formatDate(r.createdAt)}
                      </td>
                      <td data-label="Statut" className={cn(adminTdClass, 'whitespace-nowrap align-top')}>
                        <Badge variant={meta.badgeVariant} size="sm">
                          {meta.label}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </AdminSection>
    </div>
  );
}
