'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  PlusIcon,
  TrashIcon,
  MagnifyingGlassIcon,
} from '@heroicons/react/24/outline';
import { JerseyIcon } from '@/app/components/ui/CyclingIcons';
import { formatEuro, pluralize } from '@/app/utils/format';
import { Equipment } from '../../types/equipment';
import { EQUIPMENT_CATEGORIES } from '../../data/equipment';
import { toast } from 'sonner';
import EquipementsTutorialModal from './components/EquipementsTutorialModal';
import { useAdminTours } from '../components/tours/adminTours';
import AdminPageHeader from '../components/AdminPageHeader';
import Badge from '@/app/components/ui/Badge';
import EquipmentPhoto from '@/app/components/equipment/EquipmentPhoto';
import { availabilityOf, totalStock } from '@/app/utils/equipment';
import { AdminEditLink, AdminRowActions, AdminViewLink, adminRowActionClass } from '../components/AdminRowActions';
import FilterChips from '../components/FilterChips';
import { useTableSort } from '../components/useTableSort';
import { SortableTh, TableSortPicker, TableSortStatus } from '../components/SortableTable';
import type { SortColumns } from '../components/table-sort';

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
        const matchesSearch =
          item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          item.description.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesCategory = selectedCategory === 'Tous' || item.category === selectedCategory;
        return matchesSearch && matchesCategory;
      }),
    [equipment, searchTerm, selectedCategory]
  );

  const table = useTableSort({ rows: filteredEquipment, columns: EQUIPMENT_SORT_COLUMNS });

  // Headline facts live in the cartouche legend, not in a row of stat cards.
  // Availability and stock come from the shared helpers of the catalogue (#322).
  const totalPieces = equipment.reduce((sum, e) => sum + totalStock(e), 0);
  const stockValue = equipment.reduce((sum, e) => sum + e.price * totalStock(e), 0);
  const availableCount = equipment.filter((e) => availabilityOf(e) === 'in-stock').length;
  const legend = [
    { term: 'ARTICLES', value: `${equipment.length}`, hint: `${availableCount} disponible${availableCount !== 1 ? 's' : ''}` },
    { term: 'STOCK TOTAL', value: pluralize(totalPieces, 'pièce') },
    { term: 'VALEUR DU STOCK', value: formatEuro(stockValue) },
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
    <div className="space-y-8">
      <EquipementsTutorialModal
        isOpen={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        onStartTour={() => {
          setTimeout(() => {
            startEquipementsTour();
          }, 200);
        }}
      />
      
      {/* Header */}
      <AdminPageHeader
        id="equipements-header-section"
        title="Équipements Gobik"
        sheet="Boutique Gobik"
        badge={{ icon: JerseyIcon, label: 'Catalogue Officiel' }}
        description="Gérez le stock, les tailles et les articles officiels du club."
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

      {/* Filters */}
      <div id="equipements-search-filter" className="flex flex-col sm:flex-row sm:items-center gap-4">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-3 dark:text-snow-3" />
          <input
            id="equipements-search-input"
            type="text"
            placeholder="Rechercher un équipement..."
            aria-label="Rechercher un équipement"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-md border border-line bg-white py-2 pl-10 pr-4 text-xs sm:text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none transition-colors shadow-xs dark:bg-night-2 dark:text-snow dark:border-night-line dark:placeholder:text-snow-3"
          />
        </div>

        <FilterChips
          label="Filtrer par catégorie"
          value={selectedCategory}
          onChange={setSelectedCategory}
          options={EQUIPMENT_CATEGORIES.map((category) => ({ value: category, label: category }))}
        />
      </div>

      {/* Equipment Table */}
      <div id="equipements-grid-section" className="overflow-hidden rounded-lg border border-line bg-white shadow-xs dark:bg-night-2 dark:border-night-line">
        <div className="overflow-x-auto table-stack">
          <TableSortPicker table={table} />
          <table className="min-w-full divide-y divide-line dark:divide-night-line">
            <thead className="bg-paper-2 dark:bg-night-3">
              <tr>
                <SortableTh table={table} column="equipement" className="px-6 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3" />
                <SortableTh table={table} column="categorie" className="px-6 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3" />
                <SortableTh table={table} column="prix" className="px-6 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3" />
                <SortableTh table={table} column="stock" className="px-6 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3" />
                <SortableTh table={table} column="statut" className="px-6 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3" />
                <th className="px-6 py-3.5 text-right text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-2 bg-white text-xs dark:bg-night-2">
              {table.rows.map((item) => (
                <tr key={item.id} className="hover:bg-paper transition-colors">
                  <td className="whitespace-nowrap px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md bg-paper-2 border border-line flex items-center justify-center dark:bg-night-3 dark:border-night-line">
                        <EquipmentPhoto
                          src={item.imageUrl}
                          alt={item.name}
                          sizes="40px"
                          fallback={<JerseyIcon className="h-5 w-5 text-ink-3 dark:text-snow-3" />}
                        />
                      </div>
                      <div>
                        <p className="font-bold text-ink dark:text-snow">{item.name}</p>
                        <p className="text-xs text-ink-3 line-clamp-1 max-w-xs dark:text-snow-3">
                          {item.description}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td data-label="Catégorie" className="whitespace-nowrap px-6 py-4">
                    <span className="inline-flex rounded-full bg-paper-2 border border-line px-2.5 py-0.5 text-xs font-semibold text-ink-3 dark:bg-night-3 dark:text-snow-3 dark:border-night-line">
                      {item.category}
                    </span>
                  </td>
                  <td data-label="Prix" className="whitespace-nowrap px-6 py-4 text-xs font-bold text-ink tabular-nums dark:text-snow">
                    {formatEuro(item.price)}
                  </td>
                  <td data-label="Stock" className="whitespace-nowrap px-6 py-4">
                    <div className="text-xs font-bold text-ink tabular-nums dark:text-snow">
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
                  <td data-label="Statut" className="whitespace-nowrap px-6 py-4">
                    {(() => {
                      const availability = availabilityOf(item);
                      if (availability === 'unlisted') return <Badge variant="neutral" size="sm">Masqué</Badge>;
                      if (availability === 'sold-out') return <Badge variant="danger" size="sm">Épuisé</Badge>;
                      return <Badge variant="success" size="sm">En stock</Badge>;
                    })()}
                  </td>
                  <td data-label="Actions" className="whitespace-nowrap px-6 py-4 text-right">
                    <AdminRowActions>
                      <AdminViewLink href={`/admin/equipements/${item.id}`} itemName={item.name} />
                      <AdminEditLink href={`/admin/equipements/${item.id}/edit`} itemName={item.name} />
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className={`${adminRowActionClass} hover:border-brand/30 hover:bg-brand-tint hover:text-brand-strong`}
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

        {filteredEquipment.length === 0 && (
          <div className="px-6 py-12 text-center text-xs text-ink-3 dark:text-snow-3">
            Aucun équipement trouvé.
          </div>
        )}
      </div>
    </div>
  );
}
