'use client';

import React, { useState, useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { foldSearchText } from '@/app/lib/search-fold';
import type { PhotoAlbum } from '@/app/types';
import {
  CameraIcon,
  PlusIcon,
  TrashIcon,
  PencilSquareIcon,
  MagnifyingGlassIcon,
  LockClosedIcon,
  CalendarDaysIcon,
} from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import AlbumWizard from './components/AlbumWizard';
import type { AlbumRideOption, AlbumTraceOption } from '@/app/lib/album-links';
import { albumNeedsRead } from '@/app/lib/googlePhotos';
import AdminPageHeader from '../components/AdminPageHeader';
import AdminSection from '../components/AdminSection';
import { AdminRowActions, adminRowActionClass } from '../components/AdminRowActions';
import {
  adminQuietLinkClass,
  adminRowClass,
  adminTableClass,
  adminTableFrameClass,
  adminTbodyClass,
  adminTdClass,
  adminTextLinkClass,
  adminTheadClass,
  adminThClass,
} from '../components/admin-ui';
import Badge from '@/app/components/ui/Badge';
import { cn } from '@/app/utils/cn';
import GalerieTutorialModal from './components/GalerieTutorialModal';
import { useAdminTours } from '../components/tours/adminTours';
import FilterChips from '../components/FilterChips';
import { useTableSort } from '../components/useTableSort';
import { SortableTh, TableSortPicker, TableSortStatus } from '../components/SortableTable';
import type { SortColumns } from '../components/table-sort';
import { canOptimizeImage } from '@/app/lib/image-optimizable';
import { pluralize } from '@/app/utils/format';

/** Cover thumbnail; a dead URL shows a placeholder instead of a broken-image icon. */
function AlbumCover({ src, title }: { src: string; title: string }): React.ReactElement {
  const [failed, setFailed] = useState(false);
  return (
    <div className="relative flex h-12 w-20 shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-night-2 dark:border-night-line">
      {failed || !src ? (
        <span role="img" aria-label="Couverture introuvable">
          <CameraIcon className="h-5 w-5 text-snow-3" aria-hidden="true" />
        </span>
      ) : (
        <Image
          src={src}
          alt={title}
          fill
          unoptimized={!canOptimizeImage(src)}
          sizes="80px"
          className="object-cover"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}

type AlbumSortKey = 'titre' | 'saison' | 'categorie' | 'visibilite' | 'photos';

// No default order: the albums stay in the order the page loads them until a header is clicked.
const ALBUM_SORT_COLUMNS: SortColumns<PhotoAlbum, AlbumSortKey> = {
  titre: { label: 'Titre & Description', value: (a) => a.title },
  saison: { label: 'Saison', value: (a) => [a.year, a.title] },
  categorie: { label: 'Catégorie', value: (a) => [a.category, a.title] },
  // Public first, then the members-only albums.
  visibilite: { label: 'Visibilité', value: (a) => [a.isPublic ? 0 : 1, a.title] },
  photos: { label: 'Photos', value: (a) => [a.photoCount, a.title] },
};

interface AdminGalerieClientProps {
  initialAlbums: PhotoAlbum[];
  /** Past calendar rides an album can be linked to, latest first. */
  rideOptions?: AlbumRideOption[];
  /** Catalogue traces an album can be linked to. */
  traceOptions?: AlbumTraceOption[];
  /** Ride to link a new album to: `/admin/galerie?event=<id>` (from the ride's sheet in the calendar). */
  initialEventId?: string;
}

export default function AdminGalerieClient({
  initialAlbums,
  rideOptions = [],
  traceOptions = [],
  initialEventId,
}: AdminGalerieClientProps): React.ReactElement {
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const { startGalerieTour } = useAdminTours();
  const [albums, setAlbums] = useState<PhotoAlbum[]>(initialAlbums);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSeason, setSelectedSeason] = useState<number | 'all'>('all');
  // Inline wizard: `null` = closed, `{ album: null }` = new album, `{ album }` = edit.
  // Opened from a ride's sheet: a new album already linked to that ride.
  const [wizard, setWizard] = useState<{ album: PhotoAlbum | null; eventId?: string } | null>(
    initialEventId ? { album: null, eventId: initialEventId } : null
  );
  // Albums never read for the days their photos were taken or for their videos (created before that was read).
  const undatedCount = albums.filter(albumNeedsRead).length;
  const [dating, setDating] = useState(false);

  // Reads the photo days of the undated albums, a batch per call, until none is left.
  const dateAlbums = async (): Promise<void> => {
    setDating(true);
    const toastId = toast.loading('Lecture des dates des photos…');
    let dated = 0;
    try {
      for (let round = 0; round < 60; round += 1) {
        const res = await fetch('/api/admin/galerie/dates', { method: 'POST' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Lecture des dates impossible.');
        dated += Number(data.dated) || 0;
        toast.loading(`Lecture des dates des photos… encore ${pluralize(Number(data.remaining) || 0, 'album')}`, { id: toastId });
        if (!data.remaining || !data.checked) break;
      }
      const list = await fetch('/api/admin/galerie').then((r) => r.json());
      if (Array.isArray(list.albums)) setAlbums(list.albums);
      toast.success(`${pluralize(dated, 'album daté', 'albums datés')}. Un album daté est proposé sur les sorties du même jour.`, { id: toastId });
    } catch (error) {
      toast.error((error as Error).message, { id: toastId });
    } finally {
      setDating(false);
    }
  };
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleSaved = (saved: PhotoAlbum, isEdit: boolean): void => {
    setAlbums((prev) =>
      isEdit ? prev.map((a) => (a.id === saved.id ? saved : a)) : [saved, ...prev]
    );
    setWizard(null);
  };

  const handleDelete = async (id: string, title: string): Promise<void> => {
    if (!window.confirm(`Êtes-vous sûr de vouloir supprimer l'album "${title}" ?`)) {
      return;
    }

    setDeletingId(id);
    const toastId = toast.loading('Suppression de l’album...');

    try {
      const res = await fetch(`/api/admin/galerie?id=${id}`, {
        method: 'DELETE',
      });

      if (!res.ok) {
        throw new Error('Erreur lors de la suppression');
      }

      setAlbums(albums.filter((a) => a.id !== id));
      toast.success('Album supprimé avec succès', { id: toastId });
    } catch {
      toast.error('Erreur lors de la suppression de l’album', { id: toastId });
    } finally {
      setDeletingId(null);
    }
  };

  const filteredAlbums = useMemo(
    () =>
      albums.filter((album) => {
        if (selectedSeason !== 'all' && album.year !== selectedSeason) return false;
        if (searchQuery.trim()) {
          // Accent-insensitive: "ete" finds "Été".
          const q = foldSearchText(searchQuery);
          return (
            foldSearchText(album.title).includes(q) ||
            foldSearchText(album.description).includes(q) ||
            foldSearchText(album.category).includes(q)
          );
        }
        return true;
      }),
    [albums, selectedSeason, searchQuery]
  );

  const table = useTableSort({ rows: filteredAlbums, columns: ALBUM_SORT_COLUMNS });

  // Key figures of the command bar.
  const photoTotal = albums.reduce((sum, a) => sum + (a.photoCount || 0), 0);
  const publicCount = albums.filter((a) => a.isPublic).length;
  const featuredCount = albums.filter((a) => a.featured).length;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        id="galerie-header-section"
        title="Galeries Photos"
        sheet="Galeries Photos"
        icon={CameraIcon}
        legend={[
          { term: 'Albums', value: albums.length },
          { term: 'Photos', value: photoTotal },
          { term: 'Publics', value: publicCount, hint: `${albums.length - publicCount} membres` },
          { term: 'À la une', value: featuredCount },
        ]}
        onOpenTutorial={() => setTutorialOpen(true)}
        tutorialButtonId="galerie-tutorial-btn"
        actions={[
          ...(undatedCount > 0
            ? [
                {
                  label: dating ? 'Lecture des dates…' : `Dater les albums (${undatedCount})`,
                  onClick: () => {
                    if (!dating) void dateAlbums();
                  },
                  icon: CalendarDaysIcon,
                  variant: 'secondary' as const,
                  tooltip: 'Lit dans Google Photos le jour où les photos ont été prises (pour proposer chaque album sur la sortie de ce jour) et repère les vidéos, lues dans la visionneuse.',
                },
              ]
            : []),
          {
            label: 'Nouvel album',
            onClick: () => setWizard({ album: null }),
            icon: PlusIcon,
            variant: 'primary',
          },
        ]}
      />

      <GalerieTutorialModal
        isOpen={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        onStartTour={() => {
          setTimeout(() => {
            startGalerieTour();
          }, 200);
        }}
      />

      {wizard ? (
        <AlbumWizard
          key={wizard.album?.id ?? 'new'}
          album={wizard.album}
          initialEventId={wizard.eventId}
          rideOptions={rideOptions}
          traceOptions={traceOptions}
          onCancel={() => setWizard(null)}
          onSaved={handleSaved}
        />
      ) : (
        <AdminSection
          id="galerie-table-section"
          tone="band"
          flush
          title="Albums"
          aside={
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <Link href="/galerie" className={adminQuietLinkClass}>
                Voir la galerie publique
              </Link>
              <Link href="/admin/hero" className={adminQuietLinkClass}>
                Bannière accueil
              </Link>
            </div>
          }
        >
          {/* Toolbar of the list: search on the left, season filters beside it. */}
          <div
            id="galerie-search-filter"
            className="flex flex-col gap-3 border-b border-line px-5 py-3 lg:flex-row lg:items-center dark:border-night-line"
          >
            <div className="relative w-full lg:w-72 lg:shrink-0">
              <MagnifyingGlassIcon
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="Rechercher un album"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Titre, description, catégorie…"
                className="block w-full rounded-md border border-line bg-paper py-2 pl-9 pr-3 text-xs text-ink placeholder:text-ink-3 transition-colors focus:border-brand focus:bg-white focus:outline-none dark:border-night-line dark:bg-night dark:text-snow dark:placeholder:text-snow-3"
              />
            </div>
            <FilterChips
              label="Filtrer par saison"
              value={String(selectedSeason)}
              onChange={(value) => setSelectedSeason(value === 'all' ? 'all' : Number(value))}
              options={[
                { value: 'all', label: 'Toutes les saisons' },
                ...Array.from(new Set(albums.map((a) => a.year)))
                  .sort((a, b) => b - a)
                  .map((yr) => ({ value: String(yr), label: `Saison ${yr}` })),
              ]}
            />
          </div>

          {filteredAlbums.length === 0 ? (
            <p className="px-5 py-6 text-xs text-ink-3 dark:text-snow-3">
              Aucun album trouvé.{' '}
              <button
                type="button"
                onClick={() => setWizard({ album: null })}
                className="cursor-pointer font-semibold text-brand-strong hover:underline dark:text-brand-soft"
              >
                Créer un album
              </button>
            </p>
          ) : (
            <div className={cn(adminTableFrameClass, 'table-stack')}>
              <TableSortPicker table={table} />
              <table className={adminTableClass}>
                <caption className="sr-only">Albums photos du club</caption>
                <thead className={adminTheadClass}>
                  <tr>
                    <th scope="col" className={adminThClass}>
                      Couverture
                    </th>
                    <SortableTh table={table} column="titre" className={adminThClass} />
                    <SortableTh table={table} column="saison" className={adminThClass} />
                    <SortableTh table={table} column="categorie" className={adminThClass} />
                    <SortableTh table={table} column="visibilite" className={adminThClass} />
                    <SortableTh table={table} column="photos" className={adminThClass} />
                    <th scope="col" className={adminThClass}>
                      Galerie
                    </th>
                    <th scope="col" className={cn(adminThClass, 'text-right')}>
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className={adminTbodyClass}>
                  {table.rows.map((album) => (
                    <tr key={album.id} className={adminRowClass}>
                      <td data-label="Couverture" className={adminTdClass}>
                        <AlbumCover src={album.coverUrl} title={album.title} />
                      </td>
                      <td className={cn(adminTdClass, 'max-w-xs')}>
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-bold text-ink dark:text-snow">
                          <span>{album.title}</span>
                          {album.featured && (
                            <Badge variant="warning" size="sm">
                              À la une
                            </Badge>
                          )}
                        </p>
                        <p className="mt-0.5 line-clamp-1 text-ink-3 dark:text-snow-3">
                          {album.description}
                        </p>
                      </td>
                      <td
                        data-label="Saison"
                        className={cn(
                          adminTdClass,
                          'font-bold tabular-nums text-ink dark:text-snow'
                        )}
                      >
                        {album.year}
                      </td>
                      <td
                        data-label="Catégorie"
                        className={cn(adminTdClass, 'text-ink-2 dark:text-snow-2')}
                      >
                        {album.category}
                      </td>
                      <td data-label="Visibilité" className={cn(adminTdClass, 'whitespace-nowrap')}>
                        {album.isPublic ? (
                          <Badge variant="success" size="sm">
                            Public
                          </Badge>
                        ) : (
                          <Badge variant="paper" size="sm" icon={LockClosedIcon}>
                            Membres
                          </Badge>
                        )}
                      </td>
                      <td
                        data-label="Photos"
                        className={cn(
                          adminTdClass,
                          'font-semibold tabular-nums text-ink dark:text-snow'
                        )}
                      >
                        {album.photoCount}
                      </td>
                      <td data-label="Galerie" className={adminTdClass}>
                        <Link
                          href={`/galerie?album=${encodeURIComponent(album.id)}`}
                          className={adminTextLinkClass}
                          aria-label={`Voir l’album « ${album.title} » dans la galerie`}
                        >
                          <span>Voir</span>
                        </Link>
                      </td>
                      <td data-label="Actions" className={cn(adminTdClass, 'text-right')}>
                        <AdminRowActions>
                          <button
                            type="button"
                            onClick={() => setWizard({ album })}
                            className={adminRowActionClass}
                            title="Modifier l'album"
                            aria-label={`Modifier l'album ${album.title}`}
                          >
                            <PencilSquareIcon className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(album.id, album.title)}
                            disabled={deletingId === album.id}
                            className={cn(
                              adminRowActionClass,
                              'hover:border-brand/30 hover:bg-brand-tint hover:text-brand-strong'
                            )}
                            title="Supprimer l'album"
                            aria-label={`Supprimer l'album ${album.title}`}
                          >
                            <TrashIcon className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </AdminRowActions>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <TableSortStatus table={table} />
            </div>
          )}
        </AdminSection>
      )}
    </div>
  );
}
