'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { cloudinaryRendition, PHOTO_WIDTH } from '@/app/lib/cloudinary-url';
import {
  KeyIcon,
  MagnifyingGlassIcon,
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
import Badge, { type BadgeVariant } from '@/app/components/ui/Badge';
import { RoadSwatch } from '@/app/components/carte/RoadSwatch';
import { CYCLING_GROUPS, type PaceGroupCode } from '@/app/constants/cycling';
import { cn } from '@/app/utils/cn';
import AdminSection from '../../components/AdminSection';
import {
  adminTableClass,
  adminTheadClass,
  adminThClass,
  adminTbodyClass,
  adminRowClass,
  adminTextLinkClass,
} from '../../components/admin-ui';
import { memberRoleRank, roleLabel } from '@/app/constants/roles';
import FilterChips from '../../components/FilterChips';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import MembersCsvActions from './MembersCsvActions';
import { memberNameParts } from '@/app/lib/member-name';
import { memberCotisationState, type CotisationState } from '@/app/lib/member-pass';
import { foldSearchText } from '@/app/lib/search-fold';
import { useTableSort } from '../../components/useTableSort';
import { SortableTh, TableSortPicker, TableSortStatus } from '../../components/SortableTable';
import type { SortColumns, SortState } from '../../components/table-sort';

interface MembersTableProps {
  initialMembers: Member[];
}

type MemberTabFilter = 'all' | 'capitaines' | 'bureau' | 'admin' | 'paid' | 'pending' | 'no-ice';

type MemberSortKey = 'nom' | 'prenom' | 'email' | 'roles' | 'groupe' | 'cotisation' | 'ice';

/** Cotisation order: settled first, then honorary, not affiliated, still to pay. */
const COTISATION_RANK: Record<CotisationState, number> = {
  'a-jour': 0,
  honneur: 1,
  'non-affilie': 2,
  expiree: 3,
  'en-attente': 4,
};

/** Still to pay for the season in progress: nothing recorded, or paid for an earlier season only. */
function owesCotisation(member: Member): boolean {
  const state = memberCotisationState(member);
  return state === 'en-attente' || state === 'expiree';
}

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
    value: (m) => [COTISATION_RANK[memberCotisationState(m)], ...nameKey(m)],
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

/** Flat sheet ground behind the initials, picked from the name so a member keeps the same one. */
function getAvatarGround(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash << 5) - hash + name.charCodeAt(i);
    hash |= 0;
  }
  // The ink ground lifts to night-3 by night, or it would vanish into the night-2 table rows.
  const grounds = ['bg-ink dark:bg-night-3', 'bg-brand-strong', 'bg-hydro', 'bg-vert-strong'];
  return grounds[Math.abs(hash) % grounds.length];
}

export default function MembersTable({ initialMembers }: MembersTableProps): React.ReactElement {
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
    return initialMembers.filter((m) => memberCotisationState(m) === 'a-jour').length;
  }, [initialMembers]);

  const pendingCount = useMemo(() => {
    return initialMembers.filter(owesCotisation).length;
  }, [initialMembers]);

  const noIceCount = useMemo(() => {
    return initialMembers.filter((m) => !m.iceContactPhone).length;
  }, [initialMembers]);

  const filteredMembers = useMemo(() => {
    return initialMembers.filter((member) => {
      // Accent-insensitive: "sebastien" finds "Sébastien".
      const term = foldSearchText(searchTerm).trim();
      const rolesStr = Array.isArray(member.role) ? member.role.join(' ') : String(member.role || '');
      // "Nom Prénom", the order the two columns read in.
      const parts = memberNameParts(member);
      const directoryName = foldSearchText(`${parts.lastName} ${parts.firstName}`);

      // Text search match
      const groupCode = member.preferredGroup || '';
      const resolvedGroupLabel = groupCode ? foldSearchText(groupLabel(groupCode)) : '';
      const matchesSearch =
        !term ||
        foldSearchText(member.name).includes(term) ||
        directoryName.includes(term) ||
        (member.email && foldSearchText(member.email).includes(term)) ||
        (member.phone && foldSearchText(member.phone).includes(term)) ||
        (member.iceContactName && foldSearchText(member.iceContactName).includes(term)) ||
        foldSearchText(rolesStr).includes(term) ||
        (groupCode && (foldSearchText(groupCode).includes(term) || resolvedGroupLabel.includes(term)));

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
        return memberCotisationState(member) === 'a-jour';
      }
      if (tabFilter === 'pending') {
        return owesCotisation(member);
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

  return (
    <>
      <AdminSection
        id="members-table-section"
        tone="band"
        flush
        title="Annuaire des membres"
        aside={<MembersCsvActions members={table.rows} />}
      >
        {/* Toolbar of the list: search on the left, quick filters beside it. */}
        <div className="flex flex-col gap-3 border-b border-line px-5 py-3 lg:flex-row lg:items-center dark:border-night-line">
          {/* Fixed width on desktop (the filter pills used to squeeze it to an icon), widened
              while the field has focus or a query so the whole term stays readable (#233). */}
          <div
            id="members-search-bar"
            data-expanded={searchTerm ? 'true' : undefined}
            className="relative w-full lg:w-64 lg:shrink-0 lg:transition-[width] lg:duration-200 lg:ease-out lg:focus-within:w-96 lg:data-expanded:w-96 motion-reduce:transition-none"
          >
            <MagnifyingGlassIcon
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
              aria-hidden="true"
            />
            <input
              id="admin-members-search-input"
              type="text"
              aria-label="Rechercher par nom, rôle ou email"
              className="block w-full rounded-md border border-line bg-paper py-2 pl-9 pr-16 text-xs text-ink placeholder:text-ink-3 transition-colors focus:border-brand focus:bg-white focus:outline-none dark:border-night-line dark:bg-night dark:text-snow dark:placeholder:text-snow-3"
              placeholder="Nom, rôle, email, groupe…"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow"
              >
                Effacer
              </button>
            )}
          </div>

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
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Membres du club"
          className="overflow-x-auto table-stack focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/40"
        >
          <TableSortPicker table={table} />
          <table className={adminTableClass}>
            <thead className={adminTheadClass}>
              <tr>
                {(Object.keys(MEMBER_SORT_COLUMNS) as MemberSortKey[]).map((key) => (
                  <SortableTh key={key} table={table} column={key} className={cn(adminThClass, CELL_X)} />
                ))}
                <th
                  scope="col"
                  className={cn(
                    adminThClass,
                    CELL_X,
                    'bg-paper-2 text-right @min-[640px]:sticky @min-[640px]:right-0 dark:bg-night'
                  )}
                >
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className={cn(adminTbodyClass, 'bg-white')}>
              {table.rows.map((member) => {
                const hasPhoto = isValidPhotoUrl(member.photoUrl) && !imgErrors[member.id];
                const { firstName, lastName } = memberNameParts(member);
                const roles = (Array.isArray(member.role) ? member.role : [member.role].filter(Boolean)).map(String);
                const cotisation = COTISATION_BADGE[memberCotisationState(member)];

                return (
                  <tr key={member.id} className={cn('group', adminRowClass)}>
                    <td className={cn(CELL, 'min-w-36')}>
                      <div className="flex items-center gap-2.5">
                        {/* Small avatar: the portrait, or the initials on a flat sheet ground. */}
                        <div className="relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full">
                          {hasPhoto ? (
                            <Image
                              src={cloudinaryRendition(member.photoUrl, PHOTO_WIDTH.avatar)}
                              alt=""
                              fill
                              unoptimized
                              sizes="28px"
                              style={{ objectPosition: member.photoPosition || 'center center' }}
                              onError={() => setImgErrors((prev) => ({ ...prev, [member.id]: true }))}
                              className="object-cover"
                            />
                          ) : (
                            <span
                              aria-hidden="true"
                              className={cn(
                                'flex h-full w-full items-center justify-center font-narrow text-legend font-bold text-white',
                                getAvatarGround(member.name)
                              )}
                            >
                              {getInitials(member.name)}
                            </span>
                          )}
                        </div>
                        <p className="min-w-0 font-bold text-ink dark:text-snow">{lastName || '-'}</p>
                      </div>
                    </td>
                    <td data-label="Prénom" className={cn(CELL, 'font-semibold text-ink dark:text-snow')}>
                      {firstName || '-'}
                    </td>
                    <td data-label="Email &amp; Tél" className={cn(CELL, 'min-w-48 wrap-anywhere')}>
                      <p className="text-ink-2 dark:text-snow-2">{member.email || '-'}</p>
                      {member.phone && <p className="tabular-nums text-ink-3 dark:text-snow-3">{member.phone}</p>}
                    </td>
                    <td data-label="Rôle(s)" className={CELL}>
                      <div className="flex flex-wrap items-center gap-1">
                        {roles.map((role) => {
                          const variant = roleBadgeVariant(role);
                          // The base role reads as plain text; responsibilities get a chip.
                          return variant ? (
                            <Badge key={role} variant={variant} size="sm" className={roleBadgeExtra(role)}>
                              {roleLabel(role)}
                            </Badge>
                          ) : (
                            <span key={role} className="text-ink-3 dark:text-snow-3">
                              {roleLabel(role)}
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    <td data-label="Groupe" className={cn(CELL, 'whitespace-nowrap')}>
                      {member.preferredGroup ? (
                        <span className="inline-flex items-center gap-2 font-narrow font-bold uppercase tracking-wider text-ink dark:text-snow">
                          {isPaceGroup(member.preferredGroup) && (
                            <RoadSwatch group={member.preferredGroup} className="w-6" />
                          )}
                          <GroupName code={member.preferredGroup} />
                        </span>
                      ) : (
                        <span className="text-ink-3 dark:text-snow-3" title="Non renseigné">
                          —
                        </span>
                      )}
                    </td>
                    <td data-label="Cotisation" className={cn(CELL, 'whitespace-nowrap')}>
                      <Badge variant={cotisation.variant} size="sm">
                        {cotisation.label}
                      </Badge>
                    </td>
                    <td data-label="Sécurité ICE" className={CELL}>
                      {member.iceContactPhone ? (
                        // Plain two-line cell (contact, then number); a click opens the ICE sheet.
                        <button
                          type="button"
                          onClick={() => setSelectedIceMember(member)}
                          className="group/ice block max-w-44 cursor-pointer text-left"
                          title="Afficher la fiche d'urgence ICE"
                        >
                          <span className="block font-semibold text-ink wrap-anywhere group-hover/ice:underline dark:text-snow">
                            {member.iceContactName || 'ICE renseigné'}
                          </span>
                          <span className="block whitespace-nowrap tabular-nums text-ink-3 dark:text-snow-3">{member.iceContactPhone}</span>
                        </button>
                      ) : (
                        <span className="font-semibold text-ambre-ink dark:text-ambre">Non renseigné</span>
                      )}
                    </td>
                    <td
                      data-label="Actions"
                      className={cn(
                        CELL,
                        'whitespace-nowrap bg-white text-right group-hover:bg-paper-2 @min-[640px]:sticky @min-[640px]:right-0 dark:bg-night-2 dark:group-hover:bg-night-3'
                      )}
                    >
                      <div className="flex items-center justify-end gap-0.5">
                        <Link href={`/admin/members/${member.id}/edit`} className={cn(adminTextLinkClass, 'mr-2')}>
                          Modifier
                        </Link>
                        <Link
                          href="/admin/members/photos"
                          className={ICON_LINK}
                          title="Cadrage et positionnement photo"
                          aria-label={`Cadrer la photo de ${member.name}`}
                        >
                          <PhotoIcon className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        <Link
                          href={`/admin/members/${member.id}/reset-password`}
                          className={ICON_LINK}
                          title="Réinitialiser mot de passe"
                          aria-label={`Réinitialiser le mot de passe de ${member.name}`}
                        >
                          <KeyIcon className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        <DeleteMemberButton memberId={member.id} memberName={member.name} />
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
          <p className="px-5 py-8 text-xs text-ink-3 dark:text-snow-3">
            {tabFilter === 'capitaines'
              ? 'Aucun membre n’a le rôle Capitaine de Route : modifiez un membre pour le lui donner.'
              : tabFilter === 'no-ice'
                ? 'Tous les membres ont renseigné leur contact d’urgence.'
                : searchTerm
                  ? `Aucun membre ne correspond à « ${searchTerm} ».`
                  : 'Aucun membre ne correspond à ce filtre.'}{' '}
            {(searchTerm || tabFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setTabFilter('all');
                }}
                className="font-semibold text-brand-strong hover:underline dark:text-brand-soft"
              >
                Réinitialiser les filtres
              </button>
            )}
          </p>
        )}
      </AdminSection>

      <IceSheetDialog member={selectedIceMember} onClose={() => setSelectedIceMember(null)} />
    </>
  );
}

/** Horizontal padding of every cell: tight, so the eight columns fit a laptop (#269). */
const CELL_X = 'px-3 first:pl-5 last:pr-5';
const CELL = cn('py-3 align-middle', CELL_X);

const ICON_LINK =
  'rounded-md p-1.5 text-ink-3 transition-colors hover:bg-paper-2 hover:text-ink dark:text-snow-3 dark:hover:bg-night-3 dark:hover:text-snow';

const PACE_GROUP_CODES: readonly string[] = CYCLING_GROUPS;

function isPaceGroup(code: string): code is PaceGroupCode {
  return PACE_GROUP_CODES.includes(code);
}

/** Chip of a club responsibility; undefined for the base « Membre » role, printed as plain text. */
function roleBadgeVariant(role: string): BadgeVariant | undefined {
  const r = role.toLowerCase();
  if (/président|president/.test(r)) return 'brand';
  if (/trésorier|tresorier|treasurer/.test(r)) return 'warning';
  if (/secrétaire|secretaire|secretary/.test(r)) return 'paper';
  if (/admin|webmaster/.test(r)) return 'neutral';
  if (/capitaine/.test(r)) return 'success';
  if (r === 'member' || r === 'membre') return undefined;
  return 'paper';
}

/** Secrétaire keeps its hydro ink so the three bureau roles stay apart. */
function roleBadgeExtra(role: string): string | undefined {
  return /secrétaire|secretaire|secretary/i.test(role)
    ? 'border-hydro/30 bg-hydro/8 text-hydro dark:bg-hydro/15 dark:text-hydro-soft'
    : undefined;
}

const COTISATION_BADGE: Record<CotisationState, { variant: BadgeVariant; label: string }> = {
  'a-jour': { variant: 'success', label: 'À jour' },
  honneur: { variant: 'brand', label: 'Membre d’honneur' },
  'non-affilie': { variant: 'paper', label: 'Non affilié' },
  expiree: { variant: 'warning', label: 'Expirée' },
  'en-attente': { variant: 'warning', label: 'En attente' },
};

/** Emergency sheet of a member (ICE), a native modal dialog: Esc, focus return and backdrop for free. */
function IceSheetDialog({ member, onClose }: { member: Member | null; onClose: () => void }): React.ReactElement {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (member && !dialog.open) dialog.showModal?.();
    if (!member && dialog.open) dialog.close?.();
  }, [member]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="members-ice-title"
      onClose={onClose}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="m-auto w-[min(28rem,calc(100vw-1rem))] overscroll-contain rounded-md border border-line bg-paper p-0 text-ink backdrop:bg-night/60 dark:border-night-line dark:bg-night-2 dark:text-snow"
    >
      {member && (
        <div className="space-y-4 p-5">
          <header className="flex items-start justify-between gap-4 border-b border-line pb-3 dark:border-night-line">
            <div>
              <h1 id="members-ice-title" className="font-semiwide text-sm font-bold uppercase tracking-wider">
                Fiche d’urgence (ICE)
              </h1>
              <p className="mt-0.5 text-xs text-ink-3 dark:text-snow-3">{member.name}</p>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Fermer"
              className="rounded-md p-1 text-ink-3 hover:bg-paper-2 hover:text-ink dark:text-snow-3 dark:hover:bg-night-3 dark:hover:text-snow"
            >
              <XMarkIcon className="h-5 w-5" aria-hidden="true" />
            </button>
          </header>

          <dl className="divide-y divide-line text-xs dark:divide-night-line">
            {[
              ['Contact d’urgence', member.iceContactName || 'Non précisé'],
              ['Lien de parenté', member.iceRelationship || 'Proche'],
              ['Téléphone du membre', member.phone || 'Non renseigné'],
              ['N° licence FFBC', member.ffbcLicenseNumber || 'Non renseigné'],
            ].map(([term, value]) => (
              <div key={term} className="flex justify-between gap-4 py-2">
                <dt className="text-ink-3 dark:text-snow-3">{term}</dt>
                <dd className="text-right font-semibold">{value}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-4 py-2">
              <dt className="text-ink-3 dark:text-snow-3">Groupe habituel</dt>
              <dd className="text-right font-semibold">
                <GroupName code={member.preferredGroup || 'B'} variant="full" />
              </dd>
            </div>
          </dl>

          <footer className="flex items-center justify-between gap-3">
            {member.iceContactPhone ? (
              <a
                href={`tel:${member.iceContactPhone}`}
                className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-2 font-narrow text-xs font-bold uppercase tracking-wider text-white hover:bg-brand-strong"
              >
                <PhoneIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Appeler {member.iceContactPhone}</span>
              </a>
            ) : (
              <span className="text-xs font-semibold text-ambre-ink">Téléphone d’urgence non renseigné</span>
            )}
            <button
              type="button"
              autoFocus
              onClick={() => dialogRef.current?.close()}
              className="rounded-md border border-line bg-white px-3 py-2 font-narrow text-xs font-bold uppercase tracking-wider text-ink hover:bg-paper-2 dark:border-night-line dark:bg-night-2 dark:text-snow dark:hover:bg-night-3"
            >
              Fermer
            </button>
          </footer>
        </div>
      )}
    </dialog>
  );
}
