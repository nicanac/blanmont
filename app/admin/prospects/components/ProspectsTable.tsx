'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { foldSearchText } from '@/app/lib/search-fold';
import {
  MagnifyingGlassIcon,
  PhoneIcon,
  EnvelopeIcon,
  ChatBubbleLeftEllipsisIcon,
  XMarkIcon,
  ArrowPathIcon,
} from '@heroicons/react/24/outline';
import Badge, { type BadgeVariant } from '@/app/components/ui/Badge';
import { RoadSwatch } from '@/app/components/carte/RoadSwatch';
import type { PaceGroupCode } from '@/app/constants/cycling';
import { cn } from '@/app/utils/cn';
import AdminSection from '../../components/AdminSection';
import {
  adminQuietLinkClass,
  adminRowClass,
  adminTableClass,
  adminTbodyClass,
  adminTextLinkClass,
  adminThClass,
  adminTheadClass,
} from '../../components/admin-ui';
import { TrialRideRequest, TrialRideStatus, Member } from '@/app/types';
import ProspectDetailModal from './ProspectDetailModal';
import { memberNameParts } from '@/app/lib/member-name';
import { formatShortDate } from '@/app/utils/date';
import {
  updateProspectStatusAction,
  updateProspectDetailsAction,
  convertProspectToMemberAction,
  deleteProspectAction,
} from '../actions';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import { CYCLING_GROUPS, PACE_GROUPS } from '@/app/constants/cycling';
import { groupChip } from '@/app/lib/groupChip';
import FilterChips from '../../components/FilterChips';
import { useTableSort } from '../../components/useTableSort';
import { SortableTh, TableSortPicker, TableSortStatus } from '../../components/SortableTable';
import type { SortColumns, SortState } from '../../components/table-sort';
import { Select } from '@/app/components/ui/Select';

interface ProspectsTableProps {
  initialProspects: TrialRideRequest[];
  captains: Member[];
}

type TabFilter = 'all' | 'pending' | 'in_trial' | 'converted' | 'archived';

type ProspectSortKey = 'recu' | 'candidat' | 'groupe' | 'sortie' | 'mentor' | 'statut';

/** The CRM funnel, in the order a candidate goes through it. */
const STATUS_RANK: Record<TrialRideStatus, number> = {
  pending: 0,
  contacted: 1,
  ride_1: 2,
  ride_2: 3,
  ride_3: 4,
  converted: 5,
  completed: 5,
  archived: 6,
};

function candidateName(p: TrialRideRequest): [string, string] {
  const { firstName, lastName } = memberNameParts(p);
  return [lastName || p.name, firstName];
}

const PROSPECT_SORT_COLUMNS: SortColumns<TrialRideRequest, ProspectSortKey> = {
  // No column of its own: the request date, the order the page loads in (newest first).
  recu: { label: 'Date de la demande', value: (p) => p.createdAt },
  candidat: { label: 'Candidat', value: (p) => candidateName(p) },
  groupe: { label: 'Groupe & Vélo', value: (p) => [p.preferredGroup, p.bikeType, ...candidateName(p)] },
  // ISO dates from the form sort as text; « À convenir » (empty) goes last.
  sortie: { label: '1ère Sortie Voulue', value: (p) => [p.firstRideDate, ...candidateName(p)] },
  mentor: { label: 'Capitaine Mentor', value: (p) => [p.mentorCaptainName, ...candidateName(p)] },
  statut: { label: 'Statut CRM', value: (p) => [STATUS_RANK[p.status] ?? 7, ...candidateName(p)] },
};

const PROSPECT_DEFAULT_SORT: SortState<ProspectSortKey> = { key: 'recu', direction: 'desc' };

function cleanPhoneForWhatsApp(phone: string): string {
  let cleaned = phone.replace(/[^0-9+]/g, '');
  if (cleaned.startsWith('+')) {
    cleaned = cleaned.substring(1);
  } else if (cleaned.startsWith('00')) {
    cleaned = cleaned.substring(2);
  } else if (cleaned.startsWith('0')) {
    cleaned = '32' + cleaned.substring(1);
  }
  return cleaned;
}

/** CRM status as a dashboard badge: new in amber, in trial in hydro, validated in green. */
function getStatusBadge(status: TrialRideStatus): { label: string; variant: BadgeVariant; className?: string } {
  const inTrial = 'border-hydro/30 bg-hydro/8 text-hydro dark:bg-hydro/15 dark:text-hydro-soft';
  switch (status) {
    case 'pending':
      return { label: 'Nouveau', variant: 'warning' };
    case 'contacted':
      return { label: 'Contacté', variant: 'paper', className: inTrial };
    case 'ride_1':
      return { label: 'Sortie 1 faite', variant: 'paper', className: inTrial };
    case 'ride_2':
      return { label: 'Sortie 2 faite', variant: 'paper', className: inTrial };
    case 'ride_3':
      return { label: 'Sortie 3 faite', variant: 'paper', className: inTrial };
    case 'converted':
    case 'completed':
      return { label: 'Membre validé', variant: 'success' };
    case 'archived':
    default:
      return { label: 'Sans suite / Archivé', variant: 'paper' };
  }
}

export default function ProspectsTable({
  initialProspects,
  captains,
}: ProspectsTableProps): React.ReactElement {
  const { settings: groupSettings, fullName: groupFullName, key: groupBucket } = useGroupLabels();
  const [prospects, setProspects] = useState<TrialRideRequest[]>(initialProspects);
  const [searchTerm, setSearchTerm] = useState('');
  const [tabFilter, setTabFilter] = useState<TabFilter>('all');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [bikeFilter, setBikeFilter] = useState<string>('all');
  const [selectedProspect, setSelectedProspect] = useState<TrialRideRequest | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Tab counts
  const pendingCount = useMemo(
    () => prospects.filter((p) => p.status === 'pending').length,
    [prospects]
  );
  const inTrialCount = useMemo(
    () =>
      prospects.filter((p) =>
        ['contacted', 'ride_1', 'ride_2', 'ride_3'].includes(p.status)
      ).length,
    [prospects]
  );
  const convertedCount = useMemo(
    () =>
      prospects.filter((p) => ['converted', 'completed'].includes(p.status)).length,
    [prospects]
  );
  const archivedCount = useMemo(
    () => prospects.filter((p) => p.status === 'archived').length,
    [prospects]
  );

  // Filtered prospects
  const filteredProspects = useMemo(() => {
    return prospects.filter((p) => {
      // Tab filter
      if (tabFilter === 'pending' && p.status !== 'pending') return false;
      if (
        tabFilter === 'in_trial' &&
        !['contacted', 'ride_1', 'ride_2', 'ride_3'].includes(p.status)
      ) {
        return false;
      }
      if (
        tabFilter === 'converted' &&
        !['converted', 'completed'].includes(p.status)
      ) {
        return false;
      }
      if (tabFilter === 'archived' && p.status !== 'archived') return false;

      // Group filter
      if (groupFilter !== 'all' && groupBucket(p.preferredGroup) !== groupBucket(groupFilter)) return false;

      // Bike filter
      if (bikeFilter !== 'all' && p.bikeType !== bikeFilter) return false;

      // Search term
      if (searchTerm.trim()) {
        // Accent-insensitive: "sebastien" finds "Sébastien".
        const query = foldSearchText(searchTerm).trim();
        const matchesName = foldSearchText(p.name).includes(query);
        const matchesEmail = foldSearchText(p.email).includes(query);
        const matchesPhone = foldSearchText(p.phone).includes(query);
        const matchesNotes = foldSearchText(p.adminNotes).includes(query);
        const matchesMessage = foldSearchText(p.message).includes(query);
        const matchesMentor = foldSearchText(p.mentorCaptainName).includes(query);
        if (
          !matchesName &&
          !matchesEmail &&
          !matchesPhone &&
          !matchesNotes &&
          !matchesMessage &&
          !matchesMentor
        ) {
          return false;
        }
      }

      return true;
    });
  }, [prospects, tabFilter, groupFilter, bikeFilter, searchTerm, groupBucket]);

  const table = useTableSort({
    rows: filteredProspects,
    columns: PROSPECT_SORT_COLUMNS,
    defaultSort: PROSPECT_DEFAULT_SORT,
  });

  // Actions
  const handleOpenDetail = (prospect: TrialRideRequest): void => {
    setSelectedProspect(prospect);
    setIsModalOpen(true);
  };

  const handleStatusChange = async (
    id: string,
    status: TrialRideStatus
  ): Promise<boolean> => {
    const res = await updateProspectStatusAction(id, status);
    if (res.success) {
      setProspects((prev) =>
        prev.map((p) => (p.id === id ? { ...p, status, updatedAt: new Date().toISOString() } : p))
      );
      if (selectedProspect && selectedProspect.id === id) {
        setSelectedProspect((prev) => (prev ? { ...prev, status } : null));
      }
      return true;
    }
    return false;
  };

  const handleSaveDetails = async (
    id: string,
    data: {
      adminNotes?: string;
      mentorCaptainId?: string;
      mentorCaptainName?: string;
      status?: TrialRideStatus;
    }
  ): Promise<boolean> => {
    const res = await updateProspectDetailsAction(id, data);
    if (res.success) {
      setProspects((prev) =>
        prev.map((p) =>
          p.id === id
            ? {
                ...p,
                ...data,
                updatedAt: new Date().toISOString(),
              }
            : p
        )
      );
      if (selectedProspect && selectedProspect.id === id) {
        setSelectedProspect((prev) => (prev ? { ...prev, ...data } : null));
      }
      return true;
    }
    return false;
  };

  const handleConvertToMember = async (
    id: string
  ): Promise<{ success: boolean; memberId?: string; error?: string }> => {
    const res = await convertProspectToMemberAction(id);
    if (res.success) {
      setProspects((prev) =>
        prev.map((p) =>
          p.id === id
            ? {
                ...p,
                status: 'converted',
                convertedMemberId: res.memberId,
                updatedAt: new Date().toISOString(),
              }
            : p
        )
      );
      if (selectedProspect && selectedProspect.id === id) {
        setSelectedProspect((prev) =>
          prev
            ? {
                ...prev,
                status: 'converted',
                convertedMemberId: res.memberId,
              }
            : null
        );
      }
    }
    return res;
  };

  const handleDelete = async (id: string): Promise<boolean> => {
    const res = await deleteProspectAction(id);
    if (res.success) {
      setProspects((prev) => prev.filter((p) => p.id !== id));
      return true;
    }
    return false;
  };

  const resetFilters = (): void => {
    setSearchTerm('');
    setTabFilter('all');
    setGroupFilter('all');
    setBikeFilter('all');
  };

  const filtersActive = Boolean(searchTerm || groupFilter !== 'all' || bikeFilter !== 'all' || tabFilter !== 'all');

  return (
    <>
      <AdminSection
        id="prospects-table-section"
        tone="band"
        flush
        title="Dossiers des candidats"
        aside={
          filtersActive ? (
            <button type="button" onClick={resetFilters} className={adminQuietLinkClass}>
              <ArrowPathIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Réinitialiser</span>
            </button>
          ) : undefined
        }
      >
        {/* Toolbar of the list: status chips, then search and the two selects. */}
        <div className="space-y-3 border-b border-line px-5 py-3 dark:border-night-line">
          <FilterChips<TabFilter>
            label="Filtrer les candidatures par statut"
            value={tabFilter}
            onChange={setTabFilter}
            options={[
              { value: 'all', label: 'Tous', count: prospects.length },
              { value: 'pending', label: 'À contacter', count: pendingCount },
              { value: 'in_trial', label: 'En essai', count: inTrialCount },
              { value: 'converted', label: 'Convertis Membres', count: convertedCount },
              { value: 'archived', label: 'Sans suite / Archivés', count: archivedCount },
            ]}
          />

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative w-full sm:w-72">
              <MagnifyingGlassIcon
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Rechercher un candidat"
                placeholder="Rechercher par nom, email, notes…"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className={cn(FIELD, 'w-full pl-9 pr-8 [&::-webkit-search-cancel-button]:appearance-none')}
              />
              {searchTerm && (
                <button
                  type="button"
                  aria-label="Effacer la recherche"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow"
                >
                  <XMarkIcon className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <Select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              className={FIELD}
              aria-label="Filtrer par groupe de vitesse"
            >
              <option value="all">Tous les groupes</option>
              {PACE_GROUPS.map((g) => (
                <option key={g.id} value={g.id}>
                  {groupFullName(g.id)}
                </option>
              ))}
            </Select>

            <Select
              value={bikeFilter}
              onChange={(e) => setBikeFilter(e.target.value)}
              className={FIELD}
              aria-label="Filtrer par type de vélo"
            >
              <option value="all">Tous les vélos</option>
              <option value="Route">Route</option>
              <option value="Gravel">Gravel</option>
              <option value="VTT">VTT</option>
              <option value="VAE">VAE</option>
            </Select>
          </div>
        </div>

        {filteredProspects.length === 0 ? (
          <p className="px-5 py-8 text-xs text-ink-3 dark:text-snow-3">
            {prospects.length === 0 ? (
              <>
                Aucune demande de sortie d’essai pour le moment : elles arrivent du formulaire{' '}
                <Link href="/rejoindre" className={EMPTY_LINK}>
                  /rejoindre
                </Link>
                .
              </>
            ) : (
              <>
                Aucun candidat ne correspond aux filtres.{' '}
                <button type="button" onClick={resetFilters} className={EMPTY_LINK}>
                  Afficher toutes les candidatures
                </button>
              </>
            )}
          </p>
        ) : (
          <div className="overflow-x-auto table-stack">
            <TableSortPicker table={table} />
            <table className={adminTableClass}>
              <thead className={adminTheadClass}>
                <tr>
                  <SortableTh table={table} column="candidat" className={cn(adminThClass, CELL_X)} />
                  <th scope="col" className={cn(adminThClass, CELL_X)}>
                    Contact Rapide
                  </th>
                  <SortableTh table={table} column="groupe" className={cn(adminThClass, CELL_X)} />
                  <SortableTh table={table} column="sortie" className={cn(adminThClass, CELL_X)} />
                  <SortableTh table={table} column="mentor" className={cn(adminThClass, CELL_X)} />
                  <SortableTh table={table} column="statut" className={cn(adminThClass, CELL_X)} />
                  <th scope="col" className={cn(adminThClass, CELL_X, 'text-right')}>
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className={cn(adminTbodyClass, 'bg-white')}>
                {table.rows.map((p) => {
                  const statusInfo = getStatusBadge(p.status);
                  const groupInfo = groupChip(p.preferredGroup, groupSettings);
                  const cleanPhone = cleanPhoneForWhatsApp(p.phone);
                  const firstName = memberNameParts(p).firstName || p.name;
                  const mentorGreeting = p.mentorCaptainName
                    ? `C'est ${p.mentorCaptainName}, capitaine au CC Saint-Martin Blanmont`
                    : `C'est le secrétariat du CC Saint-Martin Blanmont`;
                  const waMsg = encodeURIComponent(
                    `Bonjour ${firstName} ! 👋\n${mentorGreeting}.\nNous avons bien reçu ta demande de sortie d'essai dans le ${groupFullName(p.preferredGroup)} (${p.bikeType}). Serais-tu disponible pour rouler ce weekend ? 🚴‍♂️`
                  );
                  // Not wa.me: its redirect turns 4-byte emoji (👋, 🚴) into �.
                  const waUrl = `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${waMsg}`;
                  const bucket = groupBucket(p.preferredGroup);

                  return (
                    <tr key={p.id} className={cn(adminRowClass, 'cursor-pointer')} onClick={() => handleOpenDetail(p)}>
                      {/* Candidate: name, then email */}
                      <td className={CELL}>
                        <div className="font-bold text-ink dark:text-snow">{p.name}</div>
                        <div className="max-w-52 truncate text-ink-3 dark:text-snow-3">{p.email}</div>
                      </td>

                      {/* One-click contact: WhatsApp, call, email */}
                      <td data-label="Contact Rapide" className={cn(CELL, 'whitespace-nowrap')} onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-0.5">
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={cn(ICON_LINK, 'hover:text-vert-strong dark:hover:text-vert-vif')}
                            title={`Envoyer un WhatsApp à ${p.name}`}
                            aria-label={`Envoyer un WhatsApp à ${p.name}`}
                          >
                            <ChatBubbleLeftEllipsisIcon className="h-4 w-4" aria-hidden="true" />
                          </a>
                          <a
                            href={`tel:${p.phone}`}
                            className={ICON_LINK}
                            title={`Appeler ${p.phone}`}
                            aria-label={`Appeler ${p.phone}`}
                          >
                            <PhoneIcon className="h-4 w-4" aria-hidden="true" />
                          </a>
                          <a
                            href={`mailto:${p.email}?subject=Votre sortie d'essai au CC Saint-Martin Blanmont`}
                            className={ICON_LINK}
                            title={`Écrire à ${p.email}`}
                            aria-label={`Écrire à ${p.email}`}
                          >
                            <EnvelopeIcon className="h-4 w-4" aria-hidden="true" />
                          </a>
                          <span className="ml-1.5 tabular-nums text-ink-3 dark:text-snow-3">{p.phone}</span>
                        </div>
                      </td>

                      {/* Group (road swatch as on the dashboard), then the bike */}
                      <td data-label="Groupe &amp; Vélo" className={cn(CELL, 'whitespace-nowrap')}>
                        <div className="flex items-center gap-2 font-semibold text-ink dark:text-snow">
                          {isPaceGroup(bucket) && <RoadSwatch group={bucket} className="w-6" />}
                          <span>{groupInfo.label}</span>
                        </div>
                        <div className="text-ink-3 dark:text-snow-3">{p.bikeType}</div>
                      </td>

                      <td
                        data-label="1ère Sortie Voulue"
                        className={cn(CELL, 'whitespace-nowrap font-narrow font-bold uppercase tracking-wider tabular-nums text-ink-2 dark:text-snow-2')}
                      >
                        {p.firstRideDate ? formatShortDate(p.firstRideDate) : 'À convenir'}
                      </td>

                      <td data-label="Capitaine Mentor" className={cn(CELL, 'whitespace-nowrap')}>
                        {p.mentorCaptainName ? (
                          <span className="font-semibold text-ink dark:text-snow">{p.mentorCaptainName}</span>
                        ) : (
                          <span className="text-ink-3 dark:text-snow-3">Non assigné</span>
                        )}
                      </td>

                      <td data-label="Statut CRM" className={cn(CELL, 'whitespace-nowrap')}>
                        <Badge variant={statusInfo.variant} size="sm" className={statusInfo.className}>
                          {statusInfo.label}
                        </Badge>
                      </td>

                      <td data-label="Action" className={cn(CELL, 'whitespace-nowrap text-right')}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenDetail(p);
                          }}
                          className={adminTextLinkClass}
                        >
                          Fiche
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <TableSortStatus table={table} />
          </div>
        )}
      </AdminSection>

      <ProspectDetailModal
        isOpen={isModalOpen}
        prospect={selectedProspect}
        captains={captains}
        onClose={() => {
          setIsModalOpen(false);
          setSelectedProspect(null);
        }}
        onStatusChange={handleStatusChange}
        onSaveDetails={handleSaveDetails}
        onConvertToMember={handleConvertToMember}
        onDelete={handleDelete}
      />
    </>
  );
}

/** Cell padding: tight, the first and last cells aligned with the band heading. */
const CELL_X = 'px-3 first:pl-5 last:pr-5';
const CELL = cn('py-3', CELL_X);

const FIELD =
  'rounded-md border border-line bg-paper px-3 py-2 text-xs text-ink placeholder:text-ink-3 transition-colors focus:border-brand focus:bg-white focus:outline-none dark:border-night-line dark:bg-night dark:text-snow dark:placeholder:text-snow-3';

const ICON_LINK =
  'inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-3 transition-colors hover:bg-paper-2 hover:text-ink dark:text-snow-3 dark:hover:bg-night-3 dark:hover:text-snow';

const EMPTY_LINK = 'font-semibold text-brand-strong hover:underline dark:text-brand-soft';

const PACE_GROUP_CODES: readonly string[] = CYCLING_GROUPS;

function isPaceGroup(code: string | undefined): code is PaceGroupCode {
  return Boolean(code) && PACE_GROUP_CODES.includes(code as string);
}
