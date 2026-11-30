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
import MembersCsvActions from './MembersCsvActions';
import { memberNameParts } from '@/app/lib/member-name';

interface MembersTableProps {
  initialMembers: Member[];
}

type MemberTabFilter = 'all' | 'capitaines' | 'bureau' | 'admin' | 'paid' | 'pending' | 'no-ice';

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
  const gradients = [
    'from-night-2 to-night',
    'from-[#2e1216] to-ink',
    'from-[#112233] to-night',
    'from-[#14261c] to-night',
  ];
  return gradients[Math.abs(hash) % gradients.length];
}

export default function MembersTable({ initialMembers }: MembersTableProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [tabFilter, setTabFilter] = useState<MemberTabFilter>('all');
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});
  const [selectedIceMember, setSelectedIceMember] = useState<Member | null>(null);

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
      const matchesSearch =
        !term ||
        member.name.toLowerCase().includes(term) ||
        directoryName.includes(term) ||
        (member.email && member.email.toLowerCase().includes(term)) ||
        (member.phone && member.phone.toLowerCase().includes(term)) ||
        (member.iceContactName && member.iceContactName.toLowerCase().includes(term)) ||
        rolesStr.toLowerCase().includes(term);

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
  }, [initialMembers, searchTerm, tabFilter]);

  const getRoleBadgeStyle = (role: string): string => {
    const r = role.toLowerCase();
    if (r.includes('président') || r.includes('president')) {
      return 'bg-brand/10 text-brand border-brand/30 font-bold';
    }
    if (r.includes('trésorier') || r.includes('tresorier') || r.includes('treasurer')) {
      return 'bg-amber-50 text-amber-700 border-amber-200 font-semibold';
    }
    if (r.includes('secrétaire') || r.includes('secretaire') || r.includes('secretary')) {
      return 'bg-sky-50 text-sky-700 border-sky-200 font-semibold';
    }
    if (r.includes('admin') || r.includes('webmaster')) {
      return 'bg-ink text-white border-white/10 font-bold';
    }
    if (r.includes('capitaine')) {
      return 'bg-emerald-50 text-emerald-800 border-emerald-300 font-bold';
    }
    return 'bg-paper-2 text-ink-3 border-line';
  };

  return (
    <div className="space-y-4">
      {/* Controls Bar: Search & Quick Role Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 p-3.5 sm:p-4 rounded-lg border border-line bg-white shadow-xs">
        {/* Search Input Bar */}
        {/* Fixed width on desktop (the filter pills used to squeeze it to an icon), widened
            while the field has focus or a query so the whole term stays readable (#233). */}
        <div
          id="members-search-bar"
          data-expanded={searchTerm ? 'true' : undefined}
          className="relative w-full lg:w-64 lg:shrink-0 lg:transition-[width] lg:duration-200 lg:ease-out lg:focus-within:w-96 lg:data-expanded:w-96 motion-reduce:transition-none"
        >
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-3" />
          <input
            id="admin-members-search-input"
            type="text"
            aria-label="Rechercher par nom, rôle ou email"
            className="block w-full rounded-md border border-line bg-paper py-2 pl-10 pr-4 text-xs sm:text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:bg-white focus:outline-none transition-colors"
            placeholder="Rechercher par nom, rôle ou email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-ink-3 hover:text-ink"
            >
              Effacer
            </button>
          )}
        </div>

        {/* Quick Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setTabFilter('all')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
              tabFilter === 'all'
                ? 'bg-ink text-white'
                : 'bg-paper-2 text-ink-3 hover:bg-line hover:text-ink'
            }`}
          >
            <span>Tous</span>
            <span className={`text-xs tabular-nums ${tabFilter === 'all' ? 'text-snow-3' : 'text-ink-3'}`}>
              ({initialMembers.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTabFilter('capitaines')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
              tabFilter === 'capitaines'
                ? 'bg-emerald-700 text-white'
                : 'bg-paper-2 text-ink-3 hover:bg-line hover:text-ink'
            }`}
          >
            <BicycleIcon className={`h-3.5 w-3.5 ${tabFilter === 'capitaines' ? 'text-white' : 'text-brand'}`} />
            <span>Capitaines</span>
            <span className={`text-xs tabular-nums ${tabFilter === 'capitaines' ? 'text-white/80' : 'text-ink-3'}`}>
              ({captainsCount})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTabFilter('paid')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
              tabFilter === 'paid'
                ? 'bg-emerald-600 text-white'
                : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            <CheckCircleIcon className="h-3.5 w-3.5" />
            <span>Cotisation Payée</span>
            <span className="text-xs tabular-nums font-bold">
              ({paidCount})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTabFilter('pending')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
              tabFilter === 'pending'
                ? 'bg-amber-600 text-white'
                : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
            }`}
          >
            <ClockIcon className="h-3.5 w-3.5" />
            <span>En attente</span>
            <span className="text-xs tabular-nums font-bold">
              ({pendingCount})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTabFilter('no-ice')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
              tabFilter === 'no-ice'
                ? 'bg-brand text-white'
                : 'bg-brand-tint text-brand border border-brand/30 hover:bg-brand-tint'
            }`}
          >
            <ExclamationTriangleIcon className="h-3.5 w-3.5" />
            <span>Sans ICE</span>
            <span className="text-xs tabular-nums font-bold">
              ({noIceCount})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTabFilter('admin')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
              tabFilter === 'admin'
                ? 'bg-ink text-white ring-1 ring-white/20'
                : 'bg-paper-2 text-ink-3 hover:bg-line hover:text-ink'
            }`}
          >
            <KeyIcon className="h-3.5 w-3.5" />
            <span>Admins</span>
            <span className={`text-xs tabular-nums ${tabFilter === 'admin' ? 'text-white/80' : 'text-ink-3'}`}>
              ({adminCount})
            </span>
          </button>
        </div>

        <MembersCsvActions members={filteredMembers} />
      </div>

      {/* Table Container */}
      <div id="members-table-section" className="overflow-hidden rounded-lg border border-line bg-white shadow-xs">
        <div className="overflow-x-auto table-stack">
          <table className="min-w-full divide-y divide-line">
            <thead className="bg-paper-2">
              <tr>
                <th className="px-3 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-3">
                  Nom
                </th>
                <th className="px-3 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-3">
                  Prénom
                </th>
                <th className="px-3 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-3">
                  Email &amp; Tél
                </th>
                <th className="px-3 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-3">
                  Rôle(s)
                </th>
                <th className="px-3 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-3">
                  Cotisation
                </th>
                <th className="px-3 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-3">
                  Sécurité ICE
                </th>
                <th className="bg-paper-2 px-3 py-3.5 text-right text-xs font-semibold uppercase tracking-wider text-ink-3 @min-[640px]:sticky @min-[640px]:right-0">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-2 bg-white text-xs">
              {filteredMembers.map((member) => {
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
                        <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full bg-night-2 border border-line flex items-center justify-center font-bold text-xs text-white">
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
                            <div className={`h-full w-full bg-gradient-to-br ${gradient} flex items-center justify-center text-xs font-extrabold text-white`}>
                              {initials}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-ink">{lastName || '-'}</p>
                          {member.bio && (
                            <p className="text-xs text-ink-3 line-clamp-2 max-w-xs">{member.bio}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td data-label="Prénom" className="px-3 py-4 font-bold text-ink">
                      {firstName || '-'}
                    </td>
                    <td data-label="Email &amp; Tél" className="px-3 py-4 text-ink-3 wrap-anywhere">
                      <div className="space-y-0.5">
                        <p>{member.email || '-'}</p>
                        {member.phone && (
                          <p className="text-xs text-ink-3 font-mono">{member.phone}</p>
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
                              <span>{roleStr}</span>
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    <td data-label="Cotisation" className="whitespace-nowrap px-3 py-4">
                      {isCotisationPaid ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 text-xs font-bold">
                          <CheckCircleIcon className="h-3.5 w-3.5 text-emerald-600" />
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
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-0.5 text-xs font-bold">
                          <ClockIcon className="h-3.5 w-3.5 text-amber-600" />
                          <span>En attente</span>
                        </span>
                      )}
                    </td>
                    <td data-label="Sécurité ICE" className="px-3 py-4">
                      {hasIce ? (
                        <button
                          type="button"
                          onClick={() => setSelectedIceMember(member)}
                          className="inline-flex max-w-44 items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-left text-xs font-bold text-amber-900 hover:bg-amber-500/20 transition-colors duration-150 cursor-pointer"
                          title="Afficher la fiche d'urgence ICE"
                        >
                          <PhoneIcon className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                          <span className="min-w-0 wrap-anywhere">{member.iceContactName || 'ICE renseigné'}</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-ink-3">
                          <ExclamationTriangleIcon className="h-3.5 w-3.5 text-amber-500" />
                          <span>Non renseigné</span>
                        </span>
                      )}
                    </td>
                    <td data-label="Actions" className="whitespace-nowrap bg-white px-3 py-4 text-right group-hover:bg-paper @min-[640px]:sticky @min-[640px]:right-0">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          href="/admin/members/photos"
                          className="rounded-md p-1.5 text-ink-3 hover:bg-paper-2 hover:text-brand transition-colors"
                          title="Cadrage et positionnement photo"
                        >
                          <PhotoIcon className="h-4 w-4" />
                        </Link>
                        <Link
                          href={`/admin/members/${member.id}/edit`}
                          className="rounded-md p-1.5 text-ink-3 hover:bg-paper-2 hover:text-ink transition-colors"
                          title="Modifier"
                        >
                          <PencilIcon className="h-4 w-4" />
                        </Link>
                        <Link
                          href={`/admin/members/${member.id}/reset-password`}
                          className="rounded-md p-1.5 text-ink-3 hover:bg-sky-50 hover:text-sky-600 transition-colors"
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
        </div>

        {filteredMembers.length === 0 && (
          <div className="py-12 px-4 text-center space-y-2">
            <UsersIcon className="mx-auto h-8 w-8 md:h-8 md:w-8 text-ink-3" />
            <p className="text-sm font-semibold text-ink">
              Aucun membre trouvé
            </p>
            <p className="text-xs text-ink-3 max-w-sm mx-auto">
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
                className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-paper-2 transition-colors shadow-xs"
              >
                Réinitialiser les filtres
              </button>
            )}
          </div>
        )}
      </div>

      {/* ICE Emergency Modal */}
      {selectedIceMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="relative w-full max-w-md rounded-lg border border-line bg-white p-6 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-line pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-amber-500/10 text-amber-700">
                  <ShieldCheckIcon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-ink">Fiche d&apos;Urgence Peloton (ICE)</h3>
                  <p className="text-xs text-ink-3">{selectedIceMember.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedIceMember(null)}
                className="rounded p-1 text-ink-3 hover:text-ink hover:bg-paper-2"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="rounded-md border border-line bg-paper p-3.5 space-y-2">
                <div className="flex justify-between">
                  <span className="text-ink-3">Contact d&apos;urgence :</span>
                  <span className="font-bold text-ink">{selectedIceMember.iceContactName || 'Non précisé'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-3">Lien de parenté :</span>
                  <span className="font-semibold text-ink">{selectedIceMember.iceRelationship || 'Proche'}</span>
                </div>
                <div className="flex justify-between items-center pt-2 border-t border-line">
                  <span className="text-ink-3">Téléphone d&apos;urgence :</span>
                  {selectedIceMember.iceContactPhone ? (
                    <a
                      href={`tel:${selectedIceMember.iceContactPhone}`}
                      className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1 text-xs font-bold text-white hover:bg-brand-strong transition-colors"
                    >
                      <PhoneIcon className="h-3.5 w-3.5" />
                      <span>{selectedIceMember.iceContactPhone}</span>
                    </a>
                  ) : (
                    <span className="text-amber-700 font-semibold">Non renseigné</span>
                  )}
                </div>
              </div>

              <div className="space-y-1 pt-1 text-xs text-ink-3">
                <p>• <strong>Téléphone du membre</strong> : {selectedIceMember.phone || 'Non renseigné'}</p>
                <p>• <strong>N° Licence FFBC</strong> : {selectedIceMember.ffbcLicenseNumber || 'Non renseigné'}</p>
                <p>• <strong>Groupe habituel</strong> : <GroupName code={selectedIceMember.preferredGroup || 'B'} variant="full" /></p>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-line">
              <button
                type="button"
                onClick={() => setSelectedIceMember(null)}
                className="rounded-md border border-line bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-paper-2"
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
