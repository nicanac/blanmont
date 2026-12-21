'use client';

import React, { useState, useMemo, useRef } from 'react';
import Image from 'next/image';
import { cloudinaryRendition, PHOTO_WIDTH } from '@/app/lib/cloudinary-url';
import { foldSearchText } from '@/app/lib/search-fold';
import {
  CheckIcon,
  ArrowPathIcon,
  MagnifyingGlassIcon,
  ArrowTopRightOnSquareIcon,
  ArrowUpTrayIcon,
  ShieldCheckIcon,
  Squares2X2Icon,
  ListBulletIcon,
  UserCircleIcon,
} from '@heroicons/react/24/outline';
import Link from 'next/link';
import Badge from '@/app/components/ui/Badge';
import AdminSection from '../../components/AdminSection';
import {
  adminQuietLinkClass,
  adminRowClass,
  adminTableClass,
  adminTbodyClass,
  adminTdClass,
  adminTextLinkClass,
  adminThClass,
  adminTheadClass,
} from '../../components/admin-ui';
import { BicycleIcon } from '@/app/components/ui/CyclingIcons';
import { toast } from 'sonner';
import { Member } from '@/app/types';
import { useImageUpload } from '@/app/hooks/useImageUpload';
import {
  parseVerticalPosition,
  formatVerticalPosition,
  VERTICAL_PRESETS,
} from '@/app/lib/imagePosition';
import MemberCropModal from '../components/MemberCropModal';
import AdminPageHeader from '../../components/AdminPageHeader';
import MemberPhotosTutorialModal from './components/MemberPhotosTutorialModal';
import { useAdminTours } from '../../components/tours/adminTours';
import { cn } from '@/app/utils/cn';
import FilterChips from '../../components/FilterChips';
import { useTableSort } from '../../components/useTableSort';
import { SortableTh, TableSortPicker, TableSortStatus } from '../../components/SortableTable';
import type { SortColumns } from '../../components/table-sort';
import { memberNameParts } from '@/app/lib/member-name';
import { canOptimizeImage } from '@/app/lib/image-optimizable';

const PHOTO_SORT_COLUMNS: SortColumns<Member, 'membre'> = {
  membre: {
    label: 'Portrait & Membre',
    value: (m) => {
      const { firstName, lastName } = memberNameParts(m);
      return [lastName, firstName];
    },
  },
};

interface MemberPhotosManagerProps {
  initialMembers: Member[];
}

type RoleFilter = 'all' | 'with-photo' | 'bureau' | 'capitaines' | 'without-photo';
type ViewMode = 'grid' | 'table';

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
  const gradients = ['bg-night-2', 'bg-brand-strong', 'bg-hydro', 'bg-vert-strong', 'bg-bistre-ink'];
  return gradients[Math.abs(hash) % gradients.length];
}

const readFile = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(reader.result as string), false);
    reader.addEventListener('error', (err) => reject(err));
    reader.readAsDataURL(file);
  });
};

export default function MemberPhotosManager({
  initialMembers,
}: MemberPhotosManagerProps): React.ReactElement {
  // Members state dictionary for fast lookup and modification
  const [membersMap, setMembersMap] = useState<Record<string, Member>>(() => {
    const map: Record<string, Member> = {};
    for (const m of initialMembers) {
      map[m.id] = { ...m };
    }
    return map;
  });

  // Track modified member IDs
  const [modifiedIds, setModifiedIds] = useState<Set<string>>(new Set());
  const [savingIds, setSavingIds] = useState<Set<string>>(new Set());
  const [isSavingAll, setIsSavingAll] = useState(false);

  // Filter & Search state
  const [search, setSearch] = useState('');
  // Open on « Avec photo » only when at least one member has a portrait; otherwise list everyone (#295).
  const [roleFilter, setRoleFilter] = useState<RoleFilter>(() =>
    initialMembers.some((m) => isValidPhotoUrl(m.photoUrl)) ? 'with-photo' : 'all'
  );
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const { startMemberPhotosTour } = useAdminTours();

  // Image Upload Hook
  const { uploadImage, isUploading, progress } = useImageUpload();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadTargetMemberId, setUploadTargetMemberId] = useState<string | null>(null);

  // Modal Cropper State
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [cropModalImageSrc, setCropModalImageSrc] = useState<string | null>(null);
  const [cropModalMemberId, setCropModalMemberId] = useState<string | null>(null);

  // Filtered members list
  const memberList = useMemo(() => {
    return Object.values(membersMap);
  }, [membersMap]);

  const filteredMembers = useMemo(() => {
    // Accent-insensitive: "sebastien" finds "Sébastien".
    const query = foldSearchText(search).trim();
    return memberList.filter((member) => {
      const rolesString = Array.isArray(member.role) ? member.role.join(' ') : String(member.role || '');
      const hasPhoto = isValidPhotoUrl(member.photoUrl) && !brokenImages[member.id];

      // Search filter
      const matchesSearch =
        !query ||
        foldSearchText(member.name).includes(query) ||
        foldSearchText(rolesString).includes(query) ||
        (member.email && foldSearchText(member.email).includes(query));

      if (!matchesSearch) return false;

      // Role filter
      if (roleFilter === 'with-photo') return hasPhoto;
      if (roleFilter === 'without-photo') return !hasPhoto;
      if (roleFilter === 'bureau') {
        return /président|tresorier|trésorier|secrétaire|secretaire|vice|comité|comite/i.test(rolesString);
      }
      if (roleFilter === 'capitaines') {
        return /capitaine/i.test(rolesString);
      }
      return true;
    });
  }, [memberList, search, roleFilter, brokenImages]);

  // Table view only: the grid keeps the directory order. Not on the position value, which
  // changes while a slider moves and would make the row jump under the cursor.
  const table = useTableSort({ rows: filteredMembers, columns: PHOTO_SORT_COLUMNS });

  // Member position changer
  const handleSetPosition = (id: string, newPosition: string): void => {
    setMembersMap((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        photoPosition: newPosition,
      },
    }));
    setModifiedIds((prev) => new Set(prev).add(id));
  };

  // Open cropper for existing photo
  const handleOpenRecrop = (id: string): void => {
    const member = membersMap[id];
    if (!member || !member.photoUrl) return;

    setCropModalMemberId(id);
    setCropModalImageSrc(member.photoUrl);
    setCropModalOpen(true);
  };

  // Upload file selection handler
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file || !uploadTargetMemberId) return;

    try {
      const dataUrl = await readFile(file);
      setCropModalMemberId(uploadTargetMemberId);
      setCropModalImageSrc(dataUrl);
      setCropModalOpen(true);
    } catch {
      toast.error('Impossible de lire le fichier image sélectionné.');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // Trigger file selection for a specific member
  const triggerUploadForMember = (id: string): void => {
    setUploadTargetMemberId(id);
    fileInputRef.current?.click();
  };

  // Confirm crop & upload
  const handleCropConfirmed = async (croppedBlob: Blob): Promise<void> => {
    if (!cropModalMemberId) return;

    const toastId = toast.loading('Téléversement de la photo recadrée...');
    try {
      const timestamp = Date.now();
      const fileName = `member-${cropModalMemberId}-${timestamp}.jpg`;
      const file = new File([croppedBlob], fileName, { type: 'image/jpeg' });
      const path = `members/${cropModalMemberId}/${fileName}`;

      const uploadedUrl = await uploadImage(file, path);

      // Update state
      setMembersMap((prev) => ({
        ...prev,
        [cropModalMemberId]: {
          ...prev[cropModalMemberId],
          photoUrl: uploadedUrl,
          photoPosition: prev[cropModalMemberId].photoPosition || 'center center',
        },
      }));
      setModifiedIds((prev) => new Set(prev).add(cropModalMemberId));
      setBrokenImages((prev) => ({ ...prev, [cropModalMemberId]: false }));

      toast.success('Photo mise à jour avec succès ! Pensez à enregistrer.', { id: toastId });
    } catch (err: unknown) {
      console.error('Error uploading cropped image:', err);
      const message = err instanceof Error ? err.message : 'Échec du téléversement';
      toast.error(`Erreur: ${message}`, { id: toastId });
      throw err;
    }
  };

  // Save single member
  const handleSaveSingle = async (id: string): Promise<void> => {
    const member = membersMap[id];
    if (!member) return;

    setSavingIds((prev) => new Set(prev).add(id));
    const toastId = toast.loading(`Enregistrement pour ${member.name}...`);

    try {
      const res = await fetch(`/api/admin/members/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photoPosition: member.photoPosition || 'center center',
          photoUrl: member.photoUrl,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Erreur lors de la sauvegarde');
      }

      setModifiedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      toast.success(`Cadrage de ${member.name} enregistré !`, { id: toastId });
    } catch (err: unknown) {
      console.error('Error saving member:', err);
      const message = err instanceof Error ? err.message : 'Impossible d\'enregistrer';
      toast.error(`Erreur: ${message}`, { id: toastId });
    } finally {
      setSavingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  // Save all modified members
  const handleSaveAll = async (): Promise<void> => {
    if (modifiedIds.size === 0) return;

    setIsSavingAll(true);
    const toastId = toast.loading(`Enregistrement de ${modifiedIds.size} membre(s)...`);

    try {
      const promises = Array.from(modifiedIds).map(async (id) => {
        const member = membersMap[id];
        if (!member) return;
        const res = await fetch(`/api/admin/members/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            photoPosition: member.photoPosition || 'center center',
            photoUrl: member.photoUrl,
          }),
        });
        if (!res.ok) {
          throw new Error(`Échec pour ${member.name}`);
        }
      });

      await Promise.all(promises);
      setModifiedIds(new Set());
      toast.success('Tous les cadrages ont été enregistrés et publiés !', { id: toastId });
    } catch (err: unknown) {
      console.error('Error saving all members:', err);
      const message = err instanceof Error ? err.message : 'Erreur lors de l\'enregistrement groupé';
      toast.error(message, { id: toastId });
    } finally {
      setIsSavingAll(false);
    }
  };

  const withPhotoCount = useMemo(() => {
    return memberList.filter((m) => isValidPhotoUrl(m.photoUrl) && !brokenImages[m.id]).length;
  }, [memberList, brokenImages]);

  const activeTargetMemberName = cropModalMemberId ? membersMap[cropModalMemberId]?.name : undefined;

  const noPhotoCount = memberList.length - withPhotoCount;

  return (
    <div className={cn('space-y-6', modifiedIds.size > 0 && 'pb-24')}>
      {/* Hidden file input for uploading */}
      <input
        id="member-photos-file-upload"
        ref={fileInputRef}
        type="file"
        accept="image/*"
        aria-label="Téléverser une photo pour le trombinoscope"
        onChange={handleFileSelect}
        className="hidden"
      />

      <AdminPageHeader
        id="member-photos-header-section"
        title="Portraits & Cadrage"
        icon={UserCircleIcon}
        sheet="Portraits & Cadrage"
        legend={[
          { term: 'Portraits', value: `${withPhotoCount} / ${memberList.length}`, hint: `${noPhotoCount} sans photo` },
          ...(modifiedIds.size > 0 ? [{ term: 'À enregistrer', value: modifiedIds.size }] : []),
        ]}
        onOpenTutorial={() => setTutorialOpen(true)}
        tutorialButtonId="member-photos-tutorial-btn"
        actions={[
          {
            label: 'Voir le trombinoscope',
            href: '/members',
            icon: ArrowTopRightOnSquareIcon,
            variant: 'secondary',
            tooltip: 'Voir la page publique du trombinoscope',
          },
          {
            label: 'Annuaire Membres',
            href: '/admin/members',
            variant: 'secondary',
            tooltip: 'Retourner à la gestion des membres',
          },
        ]}
        rightExtra={
          <button
            id="member-photos-save-all-btn"
            type="button"
            onClick={handleSaveAll}
            disabled={modifiedIds.size === 0 || isSavingAll}
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-md px-3.5 py-1.5 font-narrow text-xs font-bold uppercase tracking-wider transition-colors',
              modifiedIds.size > 0
                ? 'cursor-pointer bg-brand text-white hover:bg-brand-strong'
                : 'cursor-not-allowed border border-line bg-paper-2 text-ink-3 dark:border-night-line dark:bg-night-2 dark:text-snow-3'
            )}
          >
            {isSavingAll ? (
              <>
                <ArrowPathIcon className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                <span>Enregistrement...</span>
              </>
            ) : (
              <>
                <CheckIcon className="h-4 w-4" aria-hidden="true" />
                <span>{modifiedIds.size > 0 ? `Enregistrer (${modifiedIds.size})` : 'Tout est enregistré'}</span>
              </>
            )}
          </button>
        }
      />

      <MemberPhotosTutorialModal
        isOpen={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        onStartTour={() => {
          setTimeout(() => {
            startMemberPhotosTour();
          }, 200);
        }}
      />

      <AdminSection tone="band" flush title="Portraits du trombinoscope">
        {/* Toolbar: search, filters and the grid / list switch, inside the band. */}
        <div
          id="member-photos-controls-bar"
          className="flex flex-col gap-3 border-b border-line px-5 py-3 lg:flex-row lg:items-center dark:border-night-line"
        >
          <div className="relative w-full lg:w-64 lg:shrink-0">
            <MagnifyingGlassIcon
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
              aria-hidden="true"
            />
            <input
              id="member-photos-search-input"
              type="search"
              aria-label="Rechercher un membre par nom ou rôle"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nom, rôle ou email…"
              className="w-full rounded-md border border-line bg-paper py-2 pl-9 pr-16 text-xs text-ink placeholder:text-ink-3 transition-colors focus:border-brand focus:bg-white focus:outline-none dark:border-night-line dark:bg-night dark:text-snow dark:placeholder:text-snow-3 [&::-webkit-search-cancel-button]:appearance-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow"
              >
                Effacer
              </button>
            )}
          </div>

          <FilterChips<RoleFilter>
            label="Filtrer les portraits"
            value={roleFilter}
            onChange={setRoleFilter}
            options={[
              { value: 'with-photo', label: 'Avec photo', count: withPhotoCount },
              { value: 'all', label: 'Tous', count: memberList.length },
              { value: 'without-photo', label: 'Sans photo', count: noPhotoCount },
              { value: 'bureau', label: 'Bureau', icon: ShieldCheckIcon },
              { value: 'capitaines', label: 'Capitaines', icon: BicycleIcon },
            ]}
          />

          {/* Grid / list switch */}
          <div role="group" aria-label="Affichage" className="flex items-center gap-1 lg:ml-auto">
            {(
              [
                ['grid', Squares2X2Icon, 'Vue cartes (ratio 4:5)'],
                ['table', ListBulletIcon, 'Vue liste compacte'],
              ] as const
            ).map(([mode, Icon, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={viewMode === mode}
                aria-label={label}
                title={label}
                onClick={() => setViewMode(mode)}
                className={cn(
                  'rounded-md border p-1.5 transition-colors',
                  viewMode === mode
                    ? 'border-ink bg-ink text-white dark:border-snow dark:bg-snow dark:text-night'
                    : 'border-line bg-white text-ink-3 hover:border-ink hover:text-ink dark:border-night-line dark:bg-night-2 dark:text-snow-3'
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>

        {viewMode === 'grid' ? (
          <ul
            id="member-photos-grid-section"
            className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
          >
            {filteredMembers.map((member) => {
              const hasPhoto = isValidPhotoUrl(member.photoUrl) && !brokenImages[member.id];
              const currentY = parseVerticalPosition(member.photoPosition);
              const isModified = modifiedIds.has(member.id);
              const isSaving = savingIds.has(member.id);

              return (
                <li
                  key={member.id}
                  className={cn(
                    'flex flex-col overflow-hidden rounded-md border bg-paper dark:bg-night',
                    isModified ? 'border-brand' : 'border-line dark:border-night-line'
                  )}
                >
                  {/* Portrait at the 4:5 ratio of /members, the framing printed in the corner. */}
                  <div className="relative aspect-[4/5] w-full overflow-hidden bg-night-2">
                    {hasPhoto ? (
                      <>
                        <Image
                          src={member.photoUrl}
                          alt={member.name}
                          fill
                          unoptimized={!canOptimizeImage(member.photoUrl)}
                          sizes="(max-width: 640px) 50vw, (max-width: 1280px) 25vw, 16vw"
                          style={{ objectPosition: member.photoPosition || 'center center' }}
                          onError={() => setBrokenImages((prev) => ({ ...prev, [member.id]: true }))}
                          className="object-cover"
                        />
                        <span className="absolute right-2 top-2 rounded-sm bg-night/80 px-1.5 py-0.5 font-narrow text-xs font-bold tabular-nums text-white">
                          {currentY}% Y
                        </span>
                      </>
                    ) : (
                      // Calm paper ground: a missing portrait reads as a blank, not as a coloured tile.
                      <div className="flex h-full w-full select-none flex-col items-center justify-center gap-1 bg-paper-2 dark:bg-night-3">
                        <span aria-hidden="true" className="font-wide text-xl font-extrabold uppercase text-ink-3 dark:text-snow-3">
                          {getInitials(member.name)}
                        </span>
                        <span className="font-narrow text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                          Pas de photo
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col gap-2.5 p-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate font-bold text-ink dark:text-snow">{member.name}</h3>
                        <p className="truncate text-ink-3 dark:text-snow-3">{member.email || 'Membre actif'}</p>
                      </div>
                      {isModified && (
                        <Badge variant="warning" size="sm">
                          Modifié
                        </Badge>
                      )}
                    </div>

                    {hasPhoto ? (
                      <>
                        <div className="space-y-1.5">
                          <div className="flex gap-1">
                            {VERTICAL_PRESETS.map((preset) => {
                              const selected = Math.abs(currentY - preset.percent) <= 12;
                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  aria-pressed={selected}
                                  onClick={() => handleSetPosition(member.id, preset.position)}
                                  className={cn(
  'rounded-full border px-2 py-0.5 font-narrow text-xs font-bold uppercase tracking-wider transition-colors',
  selected
    ? 'border-ink bg-ink text-white dark:border-snow dark:bg-snow dark:text-night'
    : 'border-line bg-white text-ink-3 hover:border-ink hover:text-ink dark:border-night-line dark:bg-night-2 dark:text-snow-3 dark:hover:text-snow'
)}
                                  title={preset.label}
                                >
                                  {preset.shortLabel}
                                </button>
                              );
                            })}
                          </div>
                          <input
                            id={`member-photo-y-${member.id}`}
                            type="range"
                            min={0}
                            max={100}
                            step={1}
                            aria-label={`Ajuster la position verticale de la photo pour ${member.name}`}
                            value={currentY}
                            onChange={(e) => handleSetPosition(member.id, formatVerticalPosition(Number(e.target.value)))}
                            className="w-full cursor-pointer accent-brand"
                          />
                        </div>

                        <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-2 dark:border-night-line">
                          <div className="flex items-center gap-3">
                            <button type="button" onClick={() => handleOpenRecrop(member.id)} className={adminQuietLinkClass}>
                              Recadrer
                            </button>
                            <button
                              type="button"
                              onClick={() => triggerUploadForMember(member.id)}
                              disabled={isUploading}
                              className={adminQuietLinkClass}
                            >
                              Changer
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSaveSingle(member.id)}
                            disabled={!isModified || isSaving}
                            className={cn(adminTextLinkClass, 'disabled:cursor-not-allowed disabled:text-ink-3 disabled:no-underline dark:disabled:text-snow-3')}
                          >
                            {isSaving ? 'Enregistrement…' : 'Sauver'}
                          </button>
                        </div>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => triggerUploadForMember(member.id)}
                        disabled={isUploading}
                        className={cn(adminTextLinkClass, 'mt-auto self-start')}
                        title="Téléverser et cadrer une photo"
                        aria-label={`Téléverser et cadrer une photo pour ${member.name}`}
                      >
                        <ArrowUpTrayIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Téléverser</span>
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="overflow-x-auto table-stack">
            <TableSortPicker table={table} />
            <table className={adminTableClass}>
              <thead className={adminTheadClass}>
                <tr>
                  <SortableTh table={table} column="membre" className={adminThClass} />
                  <th scope="col" className={adminThClass}>
                    Positionnement vertical
                  </th>
                  <th scope="col" className={cn(adminThClass, 'text-center')}>
                    Valeur
                  </th>
                  <th scope="col" className={cn(adminThClass, 'text-right')}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className={cn(adminTbodyClass, 'bg-white')}>
                {table.rows.map((member) => {
                  const hasPhoto = isValidPhotoUrl(member.photoUrl) && !brokenImages[member.id];
                  const currentY = parseVerticalPosition(member.photoPosition);
                  const isModified = modifiedIds.has(member.id);
                  const isSaving = savingIds.has(member.id);

                  return (
                    <tr key={member.id} className={adminRowClass}>
                      <td className={cn(adminTdClass, 'whitespace-nowrap')}>
                        <div className="flex items-center gap-3">
                          <div className="relative h-10 w-8 shrink-0 overflow-hidden rounded-sm bg-night-2">
                            {hasPhoto ? (
                              <Image
                                src={cloudinaryRendition(member.photoUrl, PHOTO_WIDTH.avatar)}
                                alt={member.name}
                                fill
                                unoptimized
                                sizes="32px"
                                style={{ objectPosition: member.photoPosition || 'center center' }}
                                className="object-cover"
                              />
                            ) : (
                              <div
                                aria-hidden="true"
                                className={cn(
                                  'flex h-full w-full items-center justify-center font-narrow text-xs font-bold text-white',
                                  getAvatarGradient(member.name)
                                )}
                              >
                                {getInitials(member.name)}
                              </div>
                            )}
                          </div>
                          <div>
                            <p className="font-bold text-ink dark:text-snow">{member.name}</p>
                            <p className="text-ink-3 dark:text-snow-3">{member.email || '-'}</p>
                          </div>
                        </div>
                      </td>

                      <td data-label="Positionnement vertical" className={cn(adminTdClass, 'max-w-xs')}>
                        {hasPhoto ? (
                          <div className="space-y-1">
                            <div className="flex items-center gap-1">
                              {VERTICAL_PRESETS.map((preset) => {
                                const selected = Math.abs(currentY - preset.percent) <= 12;
                                return (
                                  <button
                                    key={preset.id}
                                    type="button"
                                    aria-pressed={selected}
                                    onClick={() => handleSetPosition(member.id, preset.position)}
                                    className={cn(
  'rounded-full border px-2 py-0.5 font-narrow text-xs font-bold uppercase tracking-wider transition-colors',
  selected
    ? 'border-ink bg-ink text-white dark:border-snow dark:bg-snow dark:text-night'
    : 'border-line bg-white text-ink-3 hover:border-ink hover:text-ink dark:border-night-line dark:bg-night-2 dark:text-snow-3 dark:hover:text-snow'
)}
                                  >
                                    {preset.shortLabel}
                                  </button>
                                );
                              })}
                            </div>
                            <input
                              id={`member-table-photo-y-${member.id}`}
                              type="range"
                              min={0}
                              max={100}
                              step={1}
                              aria-label={`Ajuster la position verticale de la photo pour ${member.name}`}
                              value={currentY}
                              onChange={(e) =>
                                handleSetPosition(member.id, formatVerticalPosition(Number(e.target.value)))
                              }
                              className="w-full cursor-pointer accent-brand"
                            />
                          </div>
                        ) : (
                          <span className="text-ink-3 dark:text-snow-3">Pas de photo</span>
                        )}
                      </td>

                      <td
                        data-label="Valeur"
                        className={cn(adminTdClass, 'whitespace-nowrap text-center font-narrow font-bold tabular-nums text-ink dark:text-snow')}
                      >
                        {hasPhoto ? `${currentY}%` : '-'}
                      </td>

                      <td data-label="Actions" className={cn(adminTdClass, 'whitespace-nowrap text-right')}>
                        <div className="flex items-center justify-end gap-3">
                          {hasPhoto && (
                            <button
                              type="button"
                              onClick={() => handleOpenRecrop(member.id)}
                              className={adminQuietLinkClass}
                              title="Recadrer l'image"
                            >
                              Recadrer 4:5
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => triggerUploadForMember(member.id)}
                            className={adminQuietLinkClass}
                            title="Changer l'image"
                          >
                            Téléverser
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveSingle(member.id)}
                            disabled={!isModified || isSaving}
                            className={cn(adminTextLinkClass, 'disabled:cursor-not-allowed disabled:text-ink-3 disabled:no-underline dark:disabled:text-snow-3')}
                          >
                            {isSaving ? '...' : 'Sauver'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <TableSortStatus table={table} />
          </div>
        )}

        {/* Empty state: one line, the next action in route red. */}
        {filteredMembers.length === 0 && (
          <p className="px-5 py-8 text-xs text-ink-3 dark:text-snow-3">
            {search.trim() || roleFilter !== 'all' ? (
              roleFilter === 'with-photo' && !search.trim() && withPhotoCount === 0 ? (
                <>
                  Aucune photo de membre pour le moment.{' '}
                  <button type="button" onClick={() => setRoleFilter('without-photo')} className={EMPTY_LINK}>
                    Voir les membres sans photo
                  </button>
                </>
              ) : (
                <>
                  Aucun membre trouvé.{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setRoleFilter('all');
                    }}
                    className={EMPTY_LINK}
                  >
                    Réinitialiser les filtres
                  </button>
                </>
              )
            ) : (
              <>
                Aucun membre enregistré.{' '}
                <Link href="/admin/members/new" className={EMPTY_LINK}>
                  Créer un membre
                </Link>
              </>
            )}
          </p>
        )}
      </AdminSection>

      <MemberCropModal
        isOpen={cropModalOpen}
        imageSrc={cropModalImageSrc}
        memberName={activeTargetMemberName}
        aspectRatio={4 / 5}
        onClose={() => {
          setCropModalOpen(false);
          setCropModalImageSrc(null);
          setCropModalMemberId(null);
        }}
        onCropConfirmed={handleCropConfirmed}
        uploadProgress={isUploading ? progress : undefined}
      />

      {/* Save bar pinned to the viewport while changes wait, the header button being out of sight in a long grid. */}
      {modifiedIds.size > 0 && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-40 flex items-center gap-4 rounded-md border-t-2 border-brand bg-night-2 px-4 py-3 text-white shadow-lg"
        >
          <p className="font-narrow text-xs font-bold uppercase tracking-wider">
            {modifiedIds.size} modification(s) en attente
          </p>
          <button
            type="button"
            onClick={handleSaveAll}
            disabled={isSavingAll}
            className="cursor-pointer rounded-md bg-brand px-3.5 py-1.5 font-narrow text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-brand-strong"
          >
            {isSavingAll ? 'Enregistrement...' : 'Enregistrer tout'}
          </button>
        </div>
      )}
    </div>
  );
}

const EMPTY_LINK = 'font-semibold text-brand-strong hover:underline dark:text-brand-soft';
