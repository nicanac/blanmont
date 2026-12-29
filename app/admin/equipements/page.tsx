'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { foldSearchText } from '@/app/lib/search-fold';
import { PlusIcon, TrashIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { JerseyIcon } from '@/app/components/ui/CyclingIcons';
import { formatEuro, pluralize } from '@/app/utils/format';
import { Equipment } from '../../types/equipment';
import { EQUIPMENT_CATEGORIES } from '../../data/equipment';
import { toast } from 'sonner';
import EquipementsTutorialModal from './components/EquipementsTutorialModal';
import { useAdminTours } from '../components/tours/adminTours';
import AdminPageHeader from '../components/AdminPageHeader';
import AdminSection from '../components/AdminSection';
import {
  adminQuietLinkClass,
  adminRowClass,
  adminTableClass,
  adminTableFrameClass,
  adminTbodyClass,
  adminTdClass,
  adminTheadClass,
  adminThClass,
} from '../components/admin-ui';
import { cn } from '@/app/utils/cn';
import Badge from '@/app/components/ui/Badge';
import EquipmentPhoto from '@/app/components/equipment/EquipmentPhoto';
import { availabilityOf, equipmentPhotoUrl, totalStock } from '@/app/utils/equipment';
import {
  AdminEditLink,
  AdminRowActions,
  AdminViewLink,
  adminRowActionClass,
} from '../components/AdminRowActions';
import FilterChips from '../components/FilterChips';
import { useTableSort } from '../components/useTableSort';
import { SortableTh, TableSortPicker, TableSortStatus } from '../components/SortableTable';
import type { SortColumns } from '../components/table-sort';

/** Search field of a list toolbar (same cut as the members list). */
const SEARCH_INPUT_CLASS =
  'block w-full rounded-md border border-line bg-paper py-2 pl-9 pr-3 text-xs text-ink placeholder:text-ink-3 transition-colors focus:border-brand focus:bg-white focus:outline-none dark:border-night-line dark:bg-night dark:text-snow dark:placeholder:text-snow-3';

type EquipmentSortKey = 'equipement' | 'categorie' | 'prix' | 'stock' | 'statut';

/** Status order as the badge reads: on sale (a campaign item shows « En stock » too), sold out, hidden. */
const AVAILABILITY_RANK: Record<ReturnType<typeof availabilityOf>, number> = {
  'in-stock': 0,
  campaign: 0,
  'sold-out': 1,
  unlisted: 2,
};

// No default order: the catalogue keeps the API order until a header is clicked.
const EQUIPMENT_SORT_COLUMNS: SortColumns<Equipment, EquipmentSortKey> = {
  equipement: { label: 'Équipement', value: (e) => e.name },
  categorie: { label: 'Catégorie', value: (e) => [e.category, e.name] },
  prix: { label: 'Prix', value: (e) => [e.price, e.name] },
  stock: { label: 'Stock', value: (e) => [totalStock(e), e.name] },
  statut: { label: 'Statut', value: (e) => [AVAILABILITY_RANK[availabilityOf(e)], e.name] },
};

export default function AdminEquipementsPage() {
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Tous');
  const [isLoading, setIsLoading] = useState(true);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const { startEquipementsTour } = useAdminTours();

  useEffect(() => {
    const fetchEquipment = async () => {
      try {
        const response = await fetch('/api/admin/equipements');
        if (response.ok) {
          const data = await response.json();
          setEquipment(data);
        }
      } catch (error) {
        console.error('Failed to fetch equipment', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchEquipment();
  }, []);

  const filteredEquipment = useMemo(
    () =>
      equipment.filter((item) => {
        // Accent-insensitive: "velo" finds "Vélo".
        const term = foldSearchText(searchTerm);
        const matchesSearch =
          foldSearchText(item.name).includes(term) ||
          foldSearchText(item.description).includes(term);
        const matchesCategory = selectedCategory === 'Tous' || item.category === selectedCategory;
        return matchesSearch && matchesCategory;
      }),
    [equipment, searchTerm, selectedCategory]
  );

  // Two articles with one name cannot be told apart on an order.
  const sharedNames = useMemo(() => {
    const names = equipment.map((e) => foldSearchText(e.name));
    return new Set(names.filter((name, i) => names.indexOf(name) !== i));
  }, [equipment]);

  const table = useTableSort({ rows: filteredEquipment, columns: EQUIPMENT_SORT_COLUMNS });

  // Headline facts live in the cartouche legend, not in a row of stat cards.
  // Availability and stock come from the shared helpers of the catalogue (#322).
  const totalPieces = equipment.reduce((sum, e) => sum + totalStock(e), 0);
  const stockValue = equipment.reduce((sum, e) => sum + e.price * totalStock(e), 0);
  const availableCount = equipment.filter((e) => availabilityOf(e) === 'in-stock').length;
  const legend = [
    {
      term: 'Articles',
      value: `${equipment.length}`,
      hint: `${availableCount} disponible${availableCount !== 1 ? 's' : ''}`,
    },
    { term: 'Stock total', value: pluralize(totalPieces, 'pièce') },
    { term: 'Valeur du stock', value: formatEuro(stockValue) },
  ];

  const handleDelete = async (id: string) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer cet équipement ?')) return;

    setIsLoading(true);
    try {
      const response = await fetch(`/api/admin/equipements/${id}`, {
        method: 'DELETE',
      });
      if (response.ok) {
        setEquipment((prev) => prev.filter((item) => item.id !== id));
        toast.success('Équipement supprimé avec succès.');
      } else {
        toast.error('Erreur lors de la suppression.');
      }
    } catch (error) {
      console.error('Error deleting equipment:', error);
      toast.error('Erreur lors de la suppression.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <EquipementsTutorialModal
        isOpen={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        onStartTour={() => {
          setTimeout(() => {
            startEquipementsTour();
          }, 200);
        }}
      />

      <AdminPageHeader
        id="equipements-header-section"
        title="Équipements Club"
        sheet="Boutique Gobik"
        icon={JerseyIcon}
        legend={legend}
        onOpenTutorial={() => setTutorialOpen(true)}
        tutorialButtonId="equipements-tutorial-btn"
        actions={[
          {
            id: 'equipements-new-btn',
            label: 'Ajouter un équipement',
            href: '/admin/equipements/new',
            icon: PlusIcon,
            variant: 'primary',
          },
        ]}
      />

      <AdminSection
        id="equipements-grid-section"
        tone="band"
        flush
        title="Catalogue officiel"
        aside={
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <Link href="/admin/equipements/inventaire" className={adminQuietLinkClass}>
              Compter le stock
            </Link>
            <Link href="/admin/equipements/previsions" className={adminQuietLinkClass}>
              Prévisions de stock
            </Link>
            <Link href="/admin/commandes" className={adminQuietLinkClass}>
              Commandes
            </Link>
          </div>
        }
      >
        {/* Toolbar of the list: search on the left, category filters beside it. */}
        <div
          id="equipements-search-filter"
          className="flex flex-col gap-3 border-b border-line px-5 py-3 lg:flex-row lg:items-center dark:border-night-line"
        >
          <div className="relative w-full lg:w-72 lg:shrink-0">
            <MagnifyingGlassIcon
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
              aria-hidden="true"
            />
            <input
              id="equipements-search-input"
              type="text"
              placeholder="Nom ou description…"
              aria-label="Rechercher un équipement"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={SEARCH_INPUT_CLASS}
            />
          </div>

          <FilterChips
            label="Filtrer par catégorie"
            value={selectedCategory}
            onChange={setSelectedCategory}
            options={EQUIPMENT_CATEGORIES.map((category) => ({ value: category, label: category }))}
          />
        </div>

        <div className={cn(adminTableFrameClass, 'table-stack')}>
          <TableSortPicker table={table} />
          <table className={adminTableClass}>
            <caption className="sr-only">Articles du catalogue officiel</caption>
            <thead className={adminTheadClass}>
              <tr>
                <SortableTh table={table} column="equipement" className={adminThClass} />
                <SortableTh table={table} column="categorie" className={adminThClass} />
                <SortableTh table={table} column="prix" className={adminThClass} />
                <SortableTh table={table} column="stock" className={adminThClass} />
                <SortableTh table={table} column="statut" className={adminThClass} />
                <th scope="col" className={cn(adminThClass, 'text-right')}>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className={adminTbodyClass}>
              {table.rows.map((item) => (
                <tr key={item.id} className={adminRowClass}>
                  <td className={adminTdClass}>
                    <div className="flex items-center gap-3">
                      {/* Product photo, not a decorative tile: the jersey outline only stands in when it is missing. */}
                      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-paper-2 dark:border-night-line dark:bg-night-3">
                        <EquipmentPhoto
                          src={equipmentPhotoUrl(item)}
                          alt={item.name}
                          sizes="40px"
                          fallback={<JerseyIcon className="h-5 w-5 text-ink-3 dark:text-snow-3" />}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-ink dark:text-snow">{item.name}</p>
                        {sharedNames.has(foldSearchText(item.name)) && (
                          <p className="text-ambre-ink dark:text-ambre">Un autre article porte ce nom</p>
                        )}
                        <p className="max-w-xs truncate text-ink-3 dark:text-snow-3">
                          {item.description}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td
                    data-label="Catégorie"
                    className={cn(adminTdClass, 'whitespace-nowrap text-ink-2 dark:text-snow-2')}
                  >
                    {item.category}
                  </td>
                  <td
                    data-label="Prix"
                    className={cn(
                      adminTdClass,
                      'whitespace-nowrap font-bold tabular-nums text-ink dark:text-snow'
                    )}
                  >
                    {formatEuro(item.price)}
                  </td>
                  <td data-label="Stock" className={adminTdClass}>
                    <div className="font-bold tabular-nums text-ink dark:text-snow">
                      {pluralize(totalStock(item), 'pièce')}
                    </div>
                    <div className="mt-1 flex max-w-[16rem] flex-wrap gap-1">
                      {item.sizes.map((size) => (
                        <Badge
                          key={size}
                          size="sm"
                          variant={(item.stock[size] ?? 0) > 0 ? 'success' : 'paper'}
                          className="tabular-nums"
                        >
                          {size} · {item.stock[size] ?? 0}
                        </Badge>
                      ))}
                    </div>
                  </td>
                  <td data-label="Statut" className={cn(adminTdClass, 'whitespace-nowrap')}>
                    {(() => {
                      const availability = availabilityOf(item);
                      if (availability === 'unlisted')
                        return (
                          <Badge variant="paper" size="sm">
                            Masqué
                          </Badge>
                        );
                      if (availability === 'sold-out')
                        return (
                          <Badge variant="danger" size="sm">
                            Épuisé
                          </Badge>
                        );
                      return (
                        <Badge variant="success" size="sm">
                          En stock
                        </Badge>
                      );
                    })()}
                  </td>
                  <td
                    data-label="Actions"
                    className={cn(adminTdClass, 'whitespace-nowrap text-right')}
                  >
                    <AdminRowActions>
                      <AdminViewLink href={`/admin/equipements/${item.id}`} itemName={item.name} />
                      <AdminEditLink
                        href={`/admin/equipements/${item.id}/edit`}
                        itemName={item.name}
                      />
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className={cn(
                          adminRowActionClass,
                          'hover:border-brand/30 hover:bg-brand-tint hover:text-brand-strong'
                        )}
                        title="Supprimer"
                        aria-label={`Supprimer « ${item.name} »`}
                        disabled={isLoading}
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

        {!isLoading && filteredEquipment.length === 0 && (
          <p className="px-5 py-6 text-xs text-ink-3 dark:text-snow-3">
            Aucun équipement trouvé.{' '}
            <Link
              href="/admin/equipements/new"
              className="font-semibold text-brand-strong hover:underline dark:text-brand-soft"
            >
              Ajouter un équipement
            </Link>
          </p>
        )}
      </AdminSection>
    </div>
  );
}
