'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { PhotoAlbum } from '@/app/types';
import {
  CameraIcon,
  PlusIcon,
  TrashIcon,
  PencilSquareIcon,
  ArrowTopRightOnSquareIcon,
  XMarkIcon,
  MagnifyingGlassIcon,
  LockClosedIcon,
} from '@heroicons/react/24/outline';
import { toast } from 'sonner';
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
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import GalerieTutorialModal from './components/GalerieTutorialModal';
import { useAdminTours } from '../components/tours/adminTours';
import FilterChips from '../components/FilterChips';
import { useTableSort } from '../components/useTableSort';
import { SortableTh, TableSortPicker, TableSortStatus } from '../components/SortableTable';
import type { SortColumns } from '../components/table-sort';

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
}

export default function AdminGalerieClient({
  initialAlbums,
}: AdminGalerieClientProps): React.ReactElement {
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const { startGalerieTour } = useAdminTours();
  const initialFormState = {
    title: '',
    description: '',
    year: new Date().getFullYear(),
    category: 'Sorties' as 'Sorties' | 'Ardennes & Stages' | 'Événements' | 'Équipements',
    coverUrl: '',
    externalAlbumUrl: '',
    photoCount: 20,
    featured: false,
    isPublic: false,
  };

  const [albums, setAlbums] = useState<PhotoAlbum[]>(initialAlbums);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSeason, setSelectedSeason] = useState<number | 'all'>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAlbum, setEditingAlbum] = useState<PhotoAlbum | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [form, setForm] = useState(initialFormState);

  const handleOpenCreateModal = (): void => {
    setEditingAlbum(null);
    setForm(initialFormState);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (album: PhotoAlbum): void => {
    setEditingAlbum(album);
    setForm({
      title: album.title,
      description: album.description || '',
      year: album.year,
      category: album.category as 'Sorties' | 'Ardennes & Stages' | 'Événements' | 'Équipements',
      coverUrl: album.coverUrl,
      externalAlbumUrl: album.externalAlbumUrl || '',
      photoCount: album.photoCount || 0,
      featured: Boolean(album.featured),
      isPublic: Boolean(album.isPublic),
    });
    setIsModalOpen(true);
  };

  const handleCloseModal = (): void => {
    setIsModalOpen(false);
    setEditingAlbum(null);
    setForm(initialFormState);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && isModalOpen) {
        handleCloseModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen]);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setIsSubmitting(true);
    const isEdit = Boolean(editingAlbum);
    const toastId = toast.loading(
      isEdit ? 'Modification de l’album photo...' : 'Création de l’album photo...'
    );

    try {
      const res = await fetch('/api/admin/galerie', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isEdit ? { id: editingAlbum!.id, ...form } : form),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Erreur lors de la ${isEdit ? 'modification' : 'création'}`);
      }

      if (isEdit) {
        setAlbums(albums.map((a) => (a.id === editingAlbum!.id ? data.album : a)));
        toast.success('Album photo mis à jour avec succès !', { id: toastId });
      } else {
        setAlbums([data.album, ...albums]);
        toast.success('Album photo ajouté avec succès !', { id: toastId });
      }

      handleCloseModal();
    } catch (err: unknown) {
      const error = err as Error;
      toast.error(error.message || `Erreur lors de la ${isEdit ? 'modification' : 'création'}`, {
        id: toastId,
      });
    } finally {
      setIsSubmitting(false);
    }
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
          const q = searchQuery.toLowerCase();
          return (
            album.title.toLowerCase().includes(q) ||
            album.description?.toLowerCase().includes(q) ||
            album.category.toLowerCase().includes(q)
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
          {
            label: 'Nouvel album',
            onClick: handleOpenCreateModal,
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

      <AdminSection
        id="galerie-table-section"
        tone="band"
        flush
        title="Albums"
        aside={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <Link
              href="/galerie"
              target="_blank"
              rel="noopener noreferrer"
              className={adminQuietLinkClass}
            >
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
              onClick={handleOpenCreateModal}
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
                    Lien externe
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
                      <div className="relative h-12 w-20 shrink-0 overflow-hidden rounded-md border border-line bg-night-2 dark:border-night-line">
                        <Image
                          src={album.coverUrl}
                          alt={album.title}
                          fill
                          unoptimized
                          sizes="80px"
                          className="object-cover"
                        />
                      </div>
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
                      className={cn(adminTdClass, 'font-bold tabular-nums text-ink dark:text-snow')}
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
                    <td data-label="Lien externe" className={adminTdClass}>
                      {album.externalAlbumUrl ? (
                        <a
                          href={album.externalAlbumUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={adminTextLinkClass}
                          aria-label={`Ouvrir l’album externe « ${album.title} » (nouvel onglet)`}
                        >
                          <span>Ouvrir</span>
                          <ArrowTopRightOnSquareIcon className="h-3 w-3" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="text-ink-3 dark:text-snow-3">—</span>
                      )}
                    </td>
                    <td data-label="Actions" className={cn(adminTdClass, 'text-right')}>
                      <AdminRowActions>
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(album)}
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

      {/* Modal: New / Edit Album */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="galerie-modal-title"
          onClick={handleCloseModal}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-paper dark:bg-night-2 rounded-md border border-line dark:border-night-line w-full max-w-lg overflow-hidden shadow-2xl animate-in zoom-in-95"
          >
            <div className="p-4 border-b border-line dark:border-night-line flex items-center justify-between">
              <h3
                id="galerie-modal-title"
                className="text-sm font-bold text-ink dark:text-white uppercase tracking-wider"
              >
                {editingAlbum ? 'Modifier l’album photo' : 'Ajouter un album photo'}
              </h3>
              <button
                type="button"
                onClick={handleCloseModal}
                className="p-1 rounded-md text-ink-3 dark:text-snow-3 hover:text-ink dark:hover:text-white"
                aria-label="Fermer"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
              <div>
                <label
                  htmlFor="galerie-album-title"
                  className="block font-semibold text-ink-2 dark:text-snow-2 mb-1"
                >
                  Titre de l&apos;album *
                </label>
                <input
                  id="galerie-album-title"
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="ex: Sortie de rentrée · Saison 2026"
                  className="w-full rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night-3 px-3 py-2 text-ink dark:text-white placeholder:text-ink-3 dark:placeholder:text-snow-3 focus:border-brand focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="galerie-album-year"
                    className="block font-semibold text-ink-2 dark:text-snow-2 mb-1"
                  >
                    Saison (Année) *
                  </label>
                  <input
                    id="galerie-album-year"
                    type="number"
                    required
                    value={form.year}
                    onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}
                    className="w-full rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night-3 px-3 py-2 text-ink dark:text-white focus:border-brand focus:outline-hidden"
                  />
                </div>

                <div>
                  <label
                    htmlFor="galerie-album-category"
                    className="block font-semibold text-ink-2 dark:text-snow-2 mb-1"
                  >
                    Thème / Catégorie *
                  </label>
                  <select
                    id="galerie-album-category"
                    value={form.category}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        category: e.target.value as
                          | 'Sorties'
                          | 'Ardennes & Stages'
                          | 'Événements'
                          | 'Équipements',
                      })
                    }
                    className="w-full rounded-md border border-line dark:border-night-line px-3 py-2 text-ink dark:text-white bg-paper-2 dark:bg-night-3 focus:border-brand focus:outline-hidden"
                  >
                    <option value="Sorties">Sorties</option>
                    <option value="Ardennes & Stages">Ardennes &amp; Stages</option>
                    <option value="Événements">Événements</option>
                    <option value="Équipements">Équipements</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="galerie-album-cover"
                  className="block font-semibold text-ink-2 dark:text-snow-2 mb-1"
                >
                  URL de l&apos;image de couverture *
                </label>
                <input
                  id="galerie-album-cover"
                  type="text"
                  required
                  value={form.coverUrl}
                  onChange={(e) => setForm({ ...form, coverUrl: e.target.value })}
                  placeholder="/images/home-hero.jpg ou https://..."
                  className="w-full rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night-3 px-3 py-2 text-ink dark:text-white placeholder:text-ink-3 dark:placeholder:text-snow-3 focus:border-brand focus:outline-hidden font-narrow tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="galerie-album-external-url"
                  className="block font-semibold text-ink-2 dark:text-snow-2 mb-1"
                >
                  Lien de l&apos;album externe (Google Photos, OneDrive...)
                </label>
                <input
                  id="galerie-album-external-url"
                  type="url"
                  value={form.externalAlbumUrl}
                  onChange={(e) => setForm({ ...form, externalAlbumUrl: e.target.value })}
                  placeholder="https://photos.google.com/..."
                  className="w-full rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night-3 px-3 py-2 text-ink dark:text-white placeholder:text-ink-3 dark:placeholder:text-snow-3 focus:border-brand focus:outline-hidden font-narrow tabular-nums"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="galerie-album-photo-count"
                    className="block font-semibold text-ink-2 dark:text-snow-2 mb-1"
                  >
                    Nombre estimé de photos
                  </label>
                  <input
                    id="galerie-album-photo-count"
                    type="number"
                    value={form.photoCount}
                    onChange={(e) => setForm({ ...form, photoCount: Number(e.target.value) })}
                    className="w-full rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night-3 px-3 py-2 text-ink dark:text-white focus:border-brand focus:outline-hidden"
                  />
                </div>

                <div className="flex flex-col gap-2 pt-3">
                  <label
                    htmlFor="galerie-album-featured"
                    className="flex items-center gap-2 cursor-pointer"
                  >
                    <input
                      id="galerie-album-featured"
                      type="checkbox"
                      checked={form.featured}
                      onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                      className="rounded border-line dark:border-night-line accent-brand"
                    />
                    <span className="font-semibold text-ink dark:text-white">Mettre à la Une</span>
                  </label>

                  <label
                    htmlFor="galerie-album-is-public"
                    className="flex items-center gap-2 cursor-pointer"
                  >
                    <input
                      id="galerie-album-is-public"
                      type="checkbox"
                      checked={form.isPublic}
                      onChange={(e) => setForm({ ...form, isPublic: e.target.checked })}
                      className="rounded border-line dark:border-night-line accent-brand"
                    />
                    <span className="font-semibold text-ink dark:text-white">
                      Album public (visible par les visiteurs non connectés)
                    </span>
                  </label>
                  <p className="text-legend text-ink-3 dark:text-snow-3">
                    Par défaut, les albums restent réservés aux membres connectés pour respecter la
                    vie privée des coureurs.
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="galerie-album-description"
                  className="block font-semibold text-ink-2 dark:text-snow-2 mb-1"
                >
                  Description / Récit de la sortie
                </label>
                <textarea
                  id="galerie-album-description"
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Quelques phrases pour situer le contexte, la météo, le parcours..."
                  className="w-full rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night-3 px-3 py-2 text-ink dark:text-white placeholder:text-ink-3 dark:placeholder:text-snow-3 focus:border-brand focus:outline-hidden"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-4 border-t border-line dark:border-night-line">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={isSubmitting}
                  className={buttonVariants({ variant: 'admin-secondary' })}
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={buttonVariants({ variant: 'admin-primary' })}
                >
                  {isSubmitting
                    ? 'Enregistrement...'
                    : editingAlbum
                      ? 'Enregistrer les modifications'
                      : 'Créer l’album'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
