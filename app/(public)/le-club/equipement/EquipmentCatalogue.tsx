'use client';

import React, { useMemo, useState } from 'react';
import { ShoppingBagIcon } from '@heroicons/react/24/outline';
import type { Equipment } from '@/app/types/equipment';
import Badge from '@/app/components/ui/Badge';
import EmptyState from '@/app/components/ui/EmptyState';
import OrderHowTo from '@/app/components/payments/OrderHowTo';
import type { PaymentContact } from '@/app/lib/payments/settings';
import { formatCampaignDeadline, formatEuro } from '@/app/components/payments/format';
import CartBar from '@/app/components/shop/CartBar';
import ProductDialog from '@/app/components/shop/ProductDialog';
import ProductPhoto from '@/app/components/shop/ProductPhoto';
import { inCampaign, isOrderable, stockOf, type ShopCampaign } from '@/app/lib/shop/availability';
import { useCart } from '@/app/lib/shop/useCart';
import { sizeRun } from '@/app/lib/shop/size-run';
import { CampaignCountdown } from './CampaignCountdown';
import EquipmentFilterBar, { type CategoryOption } from './EquipmentFilterBar';
import { SizeRun } from './SizeRun';
import { cleanDescription } from '@/app/utils/equipment';

interface EquipmentCatalogueProps {
  equipment: Equipment[];
  campaign: ShopCampaign | null;
  isMember: boolean;
  /** Club payment contact for the help block; null = the treasurer in general. */
  paymentContact?: PaymentContact | null;
}

const CLUB_KIT_POINTS = [
  {
    title: 'Peaux de chamois K10 et K9',
    text: 'Inserts ergonomiques conçus pour plus de 8 heures en selle, éliminant les frottements lors des longues sorties d’endurance.',
  },
  {
    title: 'Distribution locale gratuite',
    text: 'Toutes les commandes sont remises en mains propres sur la Place de Blanmont au départ des sorties du club, sans frais de port.',
  },
  {
    title: 'Essayage et échantillons',
    text: 'Des tenues témoins sont disponibles auprès des membres du comité pour essayer votre taille avant de passer commande.',
  },
];

const ALL = 'Tous';
const GROUP_ORDER = 'Commande groupée';

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

export default function EquipmentCatalogue({
  equipment,
  campaign,
  isMember,
  paymentContact = null,
}: EquipmentCatalogueProps): React.ReactElement {
  const { cart } = useCart();
  const [filter, setFilter] = useState(ALL);
  const [onlyOrderable, setOnlyOrderable] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selected, setSelected] = useState<Equipment | null>(null);
  // Read once: the countdown counts whole days, so it does not need to tick.
  const [now] = useState(() => Date.now());

  // Category chips with live counts from the catalogue (matching /galerie filter chips).
  const categoryOptions = useMemo<CategoryOption[]>(() => {
    const counts = new Map<string, number>();
    for (const item of equipment) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    const list: CategoryOption[] = [{ value: ALL, count: equipment.length }];
    if (campaign) {
      const campaignCount = equipment.filter((item) => inCampaign(item, campaign)).length;
      list.push({ value: GROUP_ORDER, count: campaignCount, tone: 'brand' });
    }
    for (const [category, count] of counts) {
      list.push({ value: category, count });
    }
    return list;
  }, [equipment, campaign]);

  const orderableCount = useMemo(
    () => equipment.filter((item) => isOrderable(item, campaign)).length,
    [equipment, campaign]
  );

  const visible = useMemo(() => {
    const terms = normalizeSearch(searchQuery).trim().split(/\s+/).filter(Boolean);
    return equipment.filter((item) => {
      if (onlyOrderable && !isOrderable(item, campaign)) return false;
      if (filter === GROUP_ORDER && !inCampaign(item, campaign)) return false;
      if (filter !== ALL && filter !== GROUP_ORDER && item.category !== filter) return false;
      if (terms.length > 0) {
        const haystack = normalizeSearch(`${item.name} ${item.category} ${cleanDescription(item.description)}`);
        if (!terms.every((t) => haystack.includes(t))) return false;
      }
      return true;
    });
  }, [equipment, campaign, filter, onlyOrderable, searchQuery]);

  const clearFacets = (): void => {
    setFilter(ALL);
    setOnlyOrderable(false);
  };

  const resetFilters = (): void => {
    clearFacets();
    setSearchQuery('');
  };

  return (
    <>
      <div
        className={`mx-auto max-w-7xl space-y-10 px-4 py-10 sm:px-6 sm:py-14 lg:px-8 ${cart.length > 0 ? 'pb-28' : ''}`}
      >
        {campaign && (
          <aside
            aria-label="Commande groupée ouverte"
            className="flex flex-col items-start justify-between gap-4 rounded-lg border border-brand bg-brand-tint p-5 sm:flex-row sm:items-center dark:bg-brand/10"
          >
            <div className="space-y-1">
              <Badge variant="brand">Commande groupée ouverte</Badge>
              <p className="text-sm font-bold text-ink dark:text-white">{campaign.title}</p>
              <p className="text-xs text-ink-2 dark:text-snow-2">
                Clôture le <span className="tabular-nums">{formatCampaignDeadline(campaign.closesAt)}</span> ·{' '}
                {campaign.equipmentIds.length} article{campaign.equipmentIds.length > 1 ? 's' : ''} concerné
                {campaign.equipmentIds.length > 1 ? 's' : ''}. Même les tailles épuisées peuvent y être commandées.
              </p>
              <div className="pt-2">
                <CampaignCountdown opensAt={campaign.opensAt} closesAt={campaign.closesAt} now={now} />
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFilter(GROUP_ORDER)}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-md bg-brand px-4 py-2.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] whitespace-nowrap text-white transition-colors hover:bg-brand-strong"
            >
              Voir ces articles
            </button>
          </aside>
        )}

        <div className="space-y-4">
          <EquipmentFilterBar
            categories={categoryOptions}
            selectedCategory={filter}
            allValue={ALL}
            onSelectCategory={setFilter}
            onlyOrderable={onlyOrderable}
            onOnlyOrderableChange={setOnlyOrderable}
            orderableCount={orderableCount}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            visibleCount={visible.length}
            totalCount={equipment.length}
            drawerOpen={drawerOpen}
            onDrawerOpenChange={setDrawerOpen}
            onClearFacets={clearFacets}
            onResetAll={resetFilters}
          />
        </div>

        {visible.length === 0 ? (
          <EmptyState
            icon={ShoppingBagIcon}
            title="Aucun article"
            description="Aucun article ne correspond à ce filtre."
            primaryAction={{ label: 'Tout afficher', onClick: resetFilters }}
          />
        ) : (
          <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {visible.map((item) => {
              const orderable = isOrderable(item, campaign);
              const inStock = item.sizes.filter((size) => stockOf(item, size) > 0);
              const viaCampaign = inCampaign(item, campaign);
              return (
                <li key={item.id} className="flex">
                  <article className="group relative flex w-full flex-col overflow-hidden rounded-lg border border-line bg-white transition-colors focus-within:border-brand hover:border-brand/40 dark:border-night-line dark:bg-night-2">
                    <div className="relative">
                      <ProductPhoto
                        product={item}
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                        className="aspect-[4/5] w-full"
                      />
                      <span className="absolute left-3 top-3 inline-flex items-center rounded-full bg-ink px-2.5 py-0.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white">
                        {item.category}
                      </span>
                      {!orderable && (
                        <span className="absolute right-3 top-3 inline-flex rounded-full bg-brand-strong px-2.5 py-0.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white">
                          {item.isAvailable ? 'Épuisé' : 'Indisponible'}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                      <div className="space-y-1">
                        <h2 className="text-base font-bold leading-snug tracking-tight text-ink dark:text-white">
                          <button
                            type="button"
                            onClick={() => setSelected(item)}
                            className="cursor-pointer text-left after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
                          >
                            {item.name}
                          </button>
                        </h2>
                        <p className="line-clamp-2 text-xs leading-relaxed text-ink-3 dark:text-snow-3">
                          {cleanDescription(item.description)}
                        </p>
                      </div>

                      <div className="space-y-3 border-t border-line pt-3 dark:border-night-line">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-2xl font-extrabold tabular-nums tracking-tight text-ink dark:text-white">
                            {formatEuro(item.price)}
                          </span>
                          <span className="text-xs font-medium text-ink-3 dark:text-snow-3">
                            {item.sizes[0]}–{item.sizes[item.sizes.length - 1]}
                          </span>
                        </div>

                        <SizeRun cells={sizeRun(item, campaign)} />
                        {inStock.length === 0 &&
                          (viaCampaign ? (
                            <p className="text-xs font-semibold text-brand-strong dark:text-brand-soft">
                              Commandable dans la commande groupée
                            </p>
                          ) : (
                            <p className="text-xs font-semibold text-ink-3 dark:text-snow-3">
                              Pas de stock pour l’instant.
                            </p>
                          ))}

                        <span
                          aria-hidden="true"
                          className={`inline-flex items-center font-narrow text-xs font-bold uppercase tracking-[0.08em] ${
                            orderable ? 'text-brand-strong group-hover:underline dark:text-brand-soft' : 'text-ink-3 dark:text-snow-3'
                          }`}
                        >
                          {orderable ? 'Choisir la taille' : 'Voir la fiche'}
                        </span>
                      </div>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        )}

        <OrderHowTo contact={paymentContact} />

        <section
          aria-labelledby="tenue-club-title"
          className="space-y-6 rounded-lg border border-line bg-white p-6 text-ink dark:border-night-line dark:bg-night-2 dark:text-snow"
        >
          <div className="max-w-3xl space-y-2">
            <h2
              id="tenue-club-title"
              className="text-balance font-semiwide text-2xl font-extrabold uppercase leading-tight text-ink dark:text-snow"
            >
              Une tenue club pensée pour durer
            </h2>
            <p className="text-sm leading-relaxed text-ink-2 dark:text-snow-2">
              Le Club Cyclo Saint-Martin de Blanmont a choisi Gobik pour équiper ses membres avec des matériaux
              professionnels.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 border-t border-line pt-6 md:grid-cols-3 dark:border-night-line">
            {CLUB_KIT_POINTS.map(({ title, text }) => (
              <div key={title} className="space-y-2">
                <h3 className="text-base font-bold text-ink dark:text-snow">{title}</h3>
                <p className="text-sm leading-relaxed text-ink-2 dark:text-snow-2">{text}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {selected && (
        <ProductDialog key={selected.id} product={selected} campaign={campaign} onClose={() => setSelected(null)} />
      )}
      <CartBar equipment={equipment} isMember={isMember} />
    </>
  );
}
