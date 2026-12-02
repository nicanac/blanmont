'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { cloudinaryRendition, PHOTO_WIDTH } from '@/app/lib/cloudinary-url';
import {
  PencilIcon,
  KeyIcon,
  MagnifyingGlassIcon,
  UsersIcon,
  ShieldCheckIcon,
  PhotoIcon,
  PhoneIcon,
  XMarkIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
} from '@heroicons/react/24/outline';
import { BicycleIcon } from '@/app/components/ui/CyclingIcons';
import DeleteMemberButton from './DeleteMemberButton';
import { Member } from '@/app/types';
import GroupName from '@/app/components/shared/GroupName';
import { memberRoleRank, roleLabel } from '@/app/constants/roles';
import FilterChips from '../../components/FilterChips';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import MembersCsvActions from './MembersCsvActions';
import { memberNameParts } from '@/app/lib/member-name';
import { useTableSort } from '../../components/useTableSort';
import { SortableTh, TableSortPicker, TableSortStatus } from '../../components/SortableTable';
import type { SortColumns, SortState } from '../../components/table-sort';

interface MembersTableProps {
  initialMembers: Member[];
}

type MemberTabFilter = 'all' | 'capitaines' | 'bureau' | 'admin' | 'paid' | 'pending' | 'no-ice';

type MemberSortKey = 'nom' | 'prenom' | 'email' | 'roles' | 'groupe' | 'cotisation' | 'ice';

/** Cotisation order: settled first, then honorary, not affiliated, still to pay. */
const COTISATION_RANK: Record<string, number> = { paid: 0, honorary: 1, exempt: 2 };

function nameKey(member: Member): [string, string] {
  const { firstName, lastName } = memberNameParts(member);
  return [lastName, firstName];
}

const MEMBER_SORT_COLUMNS: SortColumns<Member, MemberSortKey> = {
  nom: { label: 'Nom', value: (m) => nameKey(m) },
  prenom: { label: 'Prénom', value: (m) => [nameKey(m)[1], nameKey(m)[0]] },
  email: { label: 'Email & Tél', value: (m) => m.email },
  // Role importance (Président first), then the directory order.
  roles: { label: 'Rôle(s)', value: (m) => [memberRoleRank(m.role), ...nameKey(m)] },
  groupe: { label: 'Groupe', value: (m) => [m.preferredGroup ? 0 : 1, m.preferredGroup ?? '', ...nameKey(m)] },
  cotisation: {
    label: 'Cotisation',
    value: (m) => [COTISATION_RANK[m.cotisation2026Status ?? ''] ?? 3, ...nameKey(m)],
  },
  // Filled-in emergency contacts first (by contact name), missing ones last.
  ice: { label: 'Sécurité ICE', value: (m) => [m.iceContactPhone ? 0 : 1, m.iceContactName, ...nameKey(m)] },
};

/** The page already sends the directory by Nom, then Prénom (#362). */
const MEMBER_DEFAULT_SORT: SortState<MemberSortKey> = { key: 'nom', direction: 'asc' };

function isValidPhotoUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  if (
    !trimmed ||
    trimmed.includes('placehold.co') ||
    trimmed.includes('via.placeholder') ||
    trimmed.includes('placeholder') ||
    trimmed.includes('default-avatar') ||
    trimmed === 'null' ||
    trimmed === 'undefined'
  ) {
    return false;
  }
  return true;
}

function getInitials(name: string): string {
  if (!name) return 'CC';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getAvatarGradient(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash << 5) - hash + name.charCodeAt(i);
    hash |= 0;
  }
  // Flat sheet grounds, no gradient: initials read in white on each.
  const gradients = ['bg-night-2', 'bg-brand-strong', 'bg-hydro', 'bg-vert-strong'];
  return gradients[Math.abs(hash) % gradients.length];
}

export default function MembersTable({ initialMembers }: MembersTableProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [tabFilter, setTabFilter] = useState<MemberTabFilter>('all');
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});
  const [selectedIceMember, setSelectedIceMember] = useState<Member | null>(null);
  const { label: groupLabel } = useGroupLabels();

  const captainsCount = useMemo(() => {
    return initialMembers.filter((m) => {
      const rolesStr = Array.isArray(m.role) ? m.role.join(' ') : String(m.role || '');
      return /capitaine/i.test(rolesStr);
    }).length;
  }, [initialMembers]);

  const adminCount = useMemo(() => {
    return initialMembers.filter((m) => {
      const rolesStr = Array.isArray(m.role) ? m.role.join(' ') : String(m.role || '');
      return /admin|webmaster/i.test(rolesStr);
    }).length;
  }, [initialMembers]);

  const paidCount = useMemo(() => {
    return initialMembers.filter((m) => m.cotisation2026Status === 'paid').length;
  }, [initialMembers]);

  const pendingCount = useMemo(() => {
    return initialMembers.filter((m) => !m.cotisation2026Status || m.cotisation2026Status === 'pending').length;
  }, [initialMembers]);

  const noIceCount = useMemo(() => {
    return initialMembers.filter((m) => !m.iceContactPhone).length;
  }, [initialMembers]);

  const filteredMembers = useMemo(() => {
    return initialMembers.filter((member) => {
      const term = searchTerm.toLowerCase().trim();
      const rolesStr = Array.isArray(member.role) ? member.role.join(' ') : String(member.role || '');
      // "Nom Prénom", the order the two columns read in.
      const parts = memberNameParts(member);
      const directoryName = `${parts.lastName} ${parts.firstName}`.toLowerCase();

      // Text search match
      const groupCode = member.preferredGroup || '';
      const resolvedGroupLabel = groupCode ? groupLabel(groupCode).toLowerCase() : '';
      const matchesSearch =
        !term ||
        member.name.toLowerCase().includes(term) ||
        directoryName.includes(term) ||
        (member.email && member.email.toLowerCase().includes(term)) ||
        (member.phone && member.phone.toLowerCase().includes(term)) ||
        (member.iceContactName && member.iceContactName.toLowerCase().includes(term)) ||
        rolesStr.toLowerCase().includes(term) ||
        (groupCode && (groupCode.toLowerCase().includes(term) || resolvedGroupLabel.includes(term)));

      if (!matchesSearch) return false;

      // Tab filter match
      if (tabFilter === 'capitaines') {
        return /capitaine/i.test(rolesStr);
      }
      if (tabFilter === 'bureau') {
        return /président|president|tresorier|trésorier|treasurer|secrétaire|secretaire|secretary|vice/i.test(rolesStr);
      }
      if (tabFilter === 'admin') {
        return /admin|webmaster/i.test(rolesStr);
      }
      if (tabFilter === 'paid') {
        return member.cotisation2026Status === 'paid';
      }
      if (tabFilter === 'pending') {
        return !member.cotisation2026Status || member.cotisation2026Status === 'pending';
      }
      if (tabFilter === 'no-ice') {
        return !member.iceContactPhone;
      }

      return true;
    });
  }, [initialMembers, searchTerm, tabFilter, groupLabel]);

  const table = useTableSort({
    rows: filteredMembers,
    columns: MEMBER_SORT_COLUMNS,
    defaultSort: MEMBER_DEFAULT_SORT,
  });

  const getRoleBadgeStyle = (role: string): string => {
    const r = role.toLowerCase();
    if (r.includes('président') || r.includes('president')) {
      return 'bg-brand/10 text-brand border-brand/30 font-bold';
    }
    if (r.includes('trésorier') || r.includes('tresorier') || r.includes('treasurer')) {
      return 'bg-ambre/10 text-ambre-ink border-ambre/40 font-semibold';
    }
    if (r.includes('secrétaire') || r.includes('secretaire') || r.includes('secretary')) {
      return 'bg-hydro-tint text-hydro border-hydro/30 font-semibold';
    }
    if (r.includes('admin') || r.includes('webmaster')) {
      return 'bg-ink text-white border-white/10 font-bold';
    }
    if (r.includes('capitaine')) {
      return 'bg-vert-tint text-vert-strong border-vert/30 font-bold';
    }
    return 'bg-paper-2 text-ink-3 border-line';
  };

  const getGroupBadgeStyle = (group?: string): string => {
    switch (group) {
      case 'A':
        return 'bg-brand-tint text-brand border-brand/30 font-bold';
      case 'B':
        return 'bg-ambre/10 text-ambre-ink border-ambre/30 font-bold';
      case 'BC':
        return 'bg-bistre/10 text-bistre border-bistre/30 font-bold';
      case 'C':
        return 'bg-hydro-tint text-hydro border-hydro/30 font-bold';
      case 'VTT':
        return 'bg-vert-tint text-vert border-vert/30 font-bold';
      default:
        return 'bg-paper-2 text-ink-2 border-line font-semibold';
    }
  };

  return (
    <div className="space-y-4">
      {/* Controls Bar: Search & Quick Role Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 p-3.5 sm:p-4 rounded-lg border border-line bg-white shadow-xs dark:bg-night-2 dark:border-night-line">
        {/* Search Input Bar */}
        {/* Fixed width on desktop (the filter pills used to squeeze it to an icon), widened
            while the field has focus or a query so the whole term stays readable (#233). */}
        <div
          id="members-search-bar"
          data-expanded={searchTerm ? 'true' : undefined}
          className="relative w-full lg:w-64 lg:shrink-0 lg:transition-[width] lg:duration-200 lg:ease-out lg:focus-within:w-96 lg:data-expanded:w-96 motion-reduce:transition-none"
        >
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-3 dark:text-snow-3" />
          <input
            id="admin-members-search-input"
            type="text"
            aria-label="Rechercher par nom, rôle ou email"
            className="block w-full rounded-md border border-line bg-paper py-2 pl-10 pr-4 text-xs sm:text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:bg-white focus:outline-none transition-colors dark:bg-night dark:text-snow dark:border-night-line dark:placeholder:text-snow-3"
            placeholder="Rechercher par nom, rôle ou email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow"
            >
              Effacer
            </button>
          )}
        </div>

        {/* Quick filter */}
        <FilterChips<MemberTabFilter>
          label="Filtrer les membres"
          value={tabFilter}
          onChange={setTabFilter}
          options={[
            { value: 'all', label: 'Tous', count: initialMembers.length },
            { value: 'capitaines', label: 'Capitaines', count: captainsCount, icon: BicycleIcon },
            { value: 'paid', label: 'Cotisation payée', count: paidCount, icon: CheckCircleIcon },
            { value: 'pending', label: 'En attente', count: pendingCount, icon: ClockIcon },
            { value: 'no-ice', label: 'Sans contact d’urgence', count: noIceCount, icon: ExclamationTriangleIcon },
            { value: 'admin', label: 'Admins', count: adminCount, icon: KeyIcon },
          ]}
        />

        <MembersCsvActions members={table.rows} />
      </div>

      {/* Table Container */}
      <div id="members-table-section" className="overflow-hidden rounded-lg border border-line bg-white shadow-xs dark:bg-night-2 dark:border-night-line">
        <div
          tabIndex={0}
          role="region"
          aria-label="Membres du club"
          className="overflow-x-auto table-stack focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        >
          <TableSortPicker table={table} />
          <table className="min-w-full divide-y divide-line dark:divide-night-line">
            <thead className="bg-paper-2 dark:bg-night-3">
              <tr>
                {(Object.keys(MEMBER_SORT_COLUMNS) as MemberSortKey[]).map((key) => (
                  <SortableTh
                    key={key}
                    table={table}
                    column={key}
                    className="px-3 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3"
                  />
                ))}
                <th scope="col" className="bg-paper-2 px-3 py-3.5 text-right text-xs font-semibold uppercase tracking-wider text-ink-3 @min-[640px]:sticky @min-[640px]:right-0 dark:bg-night-3 dark:text-snow-3">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-2 bg-white text-xs dark:bg-night-2">
              {table.rows.map((member) => {
                const hasPhoto = isValidPhotoUrl(member.photoUrl) && !imgErrors[member.id];
                const { firstName, lastName } = memberNameParts(member);
                const initials = getInitials(member.name);
                const gradient = getAvatarGradient(member.name);
                const isCotisationPaid = member.cotisation2026Status === 'paid';
                const isCotisationExempt = member.cotisation2026Status === 'exempt';
                const isCotisationHonorary = member.cotisation2026Status === 'honorary';
                const hasIce = Boolean(member.iceContactPhone);

                return (
                  <tr key={member.id} className="group hover:bg-paper transition-colors">
                    <td className="px-3 py-4">
                      <div className="flex items-center gap-3">
                        {/* Avatar with fallback initials */}
                        <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full bg-night-2 border border-line flex items-center justify-center font-bold text-xs text-white dark:border-night-line">
                          {hasPhoto ? (
                            <Image
                              src={cloudinaryRendition(member.photoUrl, PHOTO_WIDTH.avatar)}
                              alt={member.name}
                              fill
                              unoptimized
                              sizes="36px"
                              style={{ objectPosition: member.photoPosition || 'center center' }}
                              onError={() => setImgErrors((prev) => ({ ...prev, [member.id]: true }))}
                              className="object-cover"
                            />
                          ) : (
                            <div className={`h-full w-full ${gradient} flex items-center justify-center text-xs font-extrabold text-white`}>
                              {initials}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-ink dark:text-snow">{lastName || '-'}</p>
                          {member.bio && (
                            <p className="text-xs text-ink-3 line-clamp-2 max-w-xs dark:text-snow-3">{member.bio}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td data-label="Prénom" className="px-3 py-4 font-bold text-ink dark:text-snow">
                      {firstName || '-'}
                    </td>
                    <td data-label="Email &amp; Tél" className="px-3 py-4 text-ink-3 wrap-anywhere dark:text-snow-3">
                      <div className="space-y-0.5">
                        <p>{member.email || '-'}</p>
                        {member.phone && (
                          <p className="text-xs text-ink-3 font-narrow tabular-nums dark:text-snow-3">{member.phone}</p>
                        )}
                      </div>
                    </td>
                    <td data-label="Rôle(s)" className="px-3 py-4">
                      <div className="flex flex-wrap gap-1">
                        {(Array.isArray(member.role) ? member.role : [member.role].filter(Boolean)).map((r) => {
                          const roleStr = String(r);
                          const isCaptain = /capitaine/i.test(roleStr);
                          return (
                            <span
                              key={r}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs whitespace-nowrap border ${getRoleBadgeStyle(
                                roleStr
                              )}`}
                            >
                              {isCaptain && <BicycleIcon className="h-3 w-3 shrink-0 text-brand" />}
                              <span>{roleLabel(roleStr)}</span>
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    <td data-label="Groupe" className="whitespace-nowrap px-3 py-4">
                      {member.preferredGroup ? (
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs border ${getGroupBadgeStyle(
                            member.preferredGroup
                          )}`}
                        >
                          <GroupName code={member.preferredGroup} />
                        </span>
                      ) : (
                        <span className="text-ink-3" title="Non renseigné">
                          —
                        </span>
                      )}
                    </td>
                    <td data-label="Cotisation" className="whitespace-nowrap px-3 py-4">
                      {isCotisationPaid ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-vert-tint text-vert-strong border border-vert/30 px-2.5 py-0.5 text-xs font-bold">
                          <CheckCircleIcon className="h-3.5 w-3.5 text-vert" />
                          <span>À jour</span>
                        </span>
                      ) : isCotisationHonorary ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 text-brand border border-brand/20 px-2.5 py-0.5 text-xs font-bold">
                          <span>Membre d&apos;Honneur</span>
                        </span>
                      ) : isCotisationExempt ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-paper-2 dark:bg-night-3 text-ink-2 dark:text-snow-2 border border-line dark:border-night-line px-2.5 py-0.5 text-xs font-medium">
                          <span>Non affilié</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-ambre/10 text-ambre-ink border border-ambre/40 px-2.5 py-0.5 text-xs font-bold">
                          <ClockIcon className="h-3.5 w-3.5 text-ambre-ink" />
                          <span>En attente</span>
                        </span>
                      )}
                    </td>
                    <td data-label="Sécurité ICE" className="px-3 py-4">
                      {hasIce ? (
                        <button
                          type="button"
                          onClick={() => setSelectedIceMember(member)}
                          className="inline-flex max-w-44 items-center gap-1.5 rounded-md border border-ambre/30 bg-ambre/10 px-2.5 py-1 text-left text-xs font-bold text-ambre-ink hover:bg-ambre/20 transition-colors duration-150 cursor-pointer"
                          title="Afficher la fiche d'urgence ICE"
                        >
                          <PhoneIcon className="h-3.5 w-3.5 shrink-0 text-ambre-ink" />
                          <span className="min-w-0 wrap-anywhere">{member.iceContactName || 'ICE renseigné'}</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-ink-3 dark:text-snow-3">
                          <ExclamationTriangleIcon className="h-3.5 w-3.5 text-ambre-ink" />
                          <span>Non renseigné</span>
                        </span>
                      )}
                    </td>
                    <td data-label="Actions" className="whitespace-nowrap bg-white px-3 py-4 text-right group-hover:bg-paper @min-[640px]:sticky @min-[640px]:right-0 dark:bg-night-2">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          href="/admin/members/photos"
                          className="rounded-md p-1.5 text-ink-3 hover:bg-paper-2 hover:text-brand transition-colors dark:text-snow-3 dark:hover:bg-night-3"
                          title="Cadrage et positionnement photo"
                        >
                          <PhotoIcon className="h-4 w-4" />
                        </Link>
                        <Link
                          href={`/admin/members/${member.id}/edit`}
                          className="rounded-md p-1.5 text-ink-3 hover:bg-paper-2 hover:text-ink transition-colors dark:text-snow-3 dark:hover:bg-night-3 dark:hover:text-snow"
                          title="Modifier"
                        >
                          <PencilIcon className="h-4 w-4" />
                        </Link>
                        <Link
                          href={`/admin/members/${member.id}/reset-password`}
                          className="rounded-md p-1.5 text-ink-3 hover:bg-hydro-tint hover:text-hydro transition-colors dark:text-snow-3"
                          title="Réinitialiser mot de passe"
                        >
                          <KeyIcon className="h-4 w-4" />
                        </Link>
                        <DeleteMemberButton
                          memberId={member.id}
                          memberName={member.name}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <TableSortStatus table={table} />
        </div>

        {filteredMembers.length === 0 && (
          <div className="py-12 px-4 text-center space-y-2">
            <UsersIcon className="mx-auto h-8 w-8 md:h-8 md:w-8 text-ink-3 dark:text-snow-3" />
            <p className="text-sm font-semibold text-ink dark:text-snow">
              Aucun membre trouvé
            </p>
            <p className="text-xs text-ink-3 max-w-sm mx-auto dark:text-snow-3">
              {tabFilter === 'capitaines'
                ? 'Aucun membre n\'a actuellement le statut Capitaine de Route. Modifiez un membre pour lui assigner ce rôle.'
                : tabFilter === 'no-ice'
                ? 'Tous les membres ont renseigné leur contact d\'urgence !'
                : searchTerm
                ? `Aucun résultat ne correspond à « ${searchTerm} ».`
                : 'Aucun membre ne correspond aux critères sélectionnés.'}
            </p>
            {(searchTerm || tabFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setTabFilter('all');
                }}
                className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-paper-2 transition-colors shadow-xs dark:bg-night-2 dark:text-snow dark:border-night-line dark:hover:bg-night-3"
              >
                Réinitialiser les filtres
              </button>
            )}
          </div>
        )}
      </div>

      {/* ICE Emergency Modal */}
      {selectedIceMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="relative w-full max-w-md rounded-lg border border-line bg-white p-6 shadow-2xl space-y-6 dark:bg-night-2 dark:border-night-line">
            <div className="flex items-center justify-between border-b border-line pb-4 dark:border-night-line">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-ambre/10 text-ambre-ink">
                  <ShieldCheckIcon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-ink dark:text-snow">Fiche d&apos;Urgence Peloton (ICE)</h3>
                  <p className="text-xs text-ink-3 dark:text-snow-3">{selectedIceMember.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedIceMember(null)}
                className="rounded p-1 text-ink-3 hover:text-ink hover:bg-paper-2 dark:text-snow-3 dark:hover:bg-night-3 dark:hover:text-snow"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="rounded-md border border-line bg-paper p-3.5 space-y-2 dark:bg-night dark:border-night-line">
                <div className="flex justify-between">
                  <span className="text-ink-3 dark:text-snow-3">Contact d&apos;urgence :</span>
                  <span className="font-bold text-ink dark:text-snow">{selectedIceMember.iceContactName || 'Non précisé'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-3 dark:text-snow-3">Lien de parenté :</span>
                  <span className="font-semibold text-ink dark:text-snow">{selectedIceMember.iceRelationship || 'Proche'}</span>
                </div>
                <div className="flex justify-between items-center pt-2 border-t border-line dark:border-night-line">
                  <span className="text-ink-3 dark:text-snow-3">Téléphone d&apos;urgence :</span>
                  {selectedIceMember.iceContactPhone ? (
                    <a
                      href={`tel:${selectedIceMember.iceContactPhone}`}
                      className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1 text-xs font-bold text-white hover:bg-brand-strong transition-colors"
                    >
                      <PhoneIcon className="h-3.5 w-3.5" />
                      <span>{selectedIceMember.iceContactPhone}</span>
                    </a>
                  ) : (
                    <span className="text-ambre-ink font-semibold">Non renseigné</span>
                  )}
                </div>
              </div>

              <div className="space-y-1 pt-1 text-xs text-ink-3 dark:text-snow-3">
                <p>• <strong>Téléphone du membre</strong> : {selectedIceMember.phone || 'Non renseigné'}</p>
                <p>• <strong>N° Licence FFBC</strong> : {selectedIceMember.ffbcLicenseNumber || 'Non renseigné'}</p>
                <p>• <strong>Groupe habituel</strong> : <GroupName code={selectedIceMember.preferredGroup || 'B'} variant="full" /></p>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-line dark:border-night-line">
              <button
                type="button"
                onClick={() => setSelectedIceMember(null)}
                className="rounded-md border border-line bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-paper-2 dark:bg-night-2 dark:text-snow dark:border-night-line dark:hover:bg-night-3"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
