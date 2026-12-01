'use client';

import React, { useMemo, useState } from 'react';
import { CheckBadgeIcon, ShieldCheckIcon, ShoppingBagIcon, TruckIcon } from '@heroicons/react/24/outline';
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

interface EquipmentCatalogueProps {
  equipment: Equipment[];
  campaign: ShopCampaign | null;
  isMember: boolean;
  /** Club payment contact for the help block; null = the treasurer in general. */
  paymentContact?: PaymentContact | null;
}

const ALL = 'Tous';
const GROUP_ORDER = 'Commande groupée';

const FILTER_BUTTON =
  'inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 font-narrow text-xs font-bold uppercase tracking-[0.08em] transition-colors';

export default function EquipmentCatalogue({
  equipment,
  campaign,
  isMember,
  paymentContact = null,
}: EquipmentCatalogueProps): React.ReactElement {
  const { cart } = useCart();
  const [filter, setFilter] = useState(ALL);
  const [onlyOrderable, setOnlyOrderable] = useState(false);
  const [selected, setSelected] = useState<Equipment | null>(null);

  // Filters come from the real catalogue, so no article can hide behind a category that is not listed.
  const filters = useMemo(() => {
    const categories = [...new Set(equipment.map((item) => item.category))];
    return [ALL, ...(campaign ? [GROUP_ORDER] : []), ...categories];
  }, [equipment, campaign]);

  const visible = equipment.filter((item) => {
    if (onlyOrderable && !isOrderable(item, campaign)) return false;
    if (filter === ALL) return true;
    if (filter === GROUP_ORDER) return inCampaign(item, campaign);
    return item.category === filter;
  });

  const resetFilters = (): void => {
    setFilter(ALL);
    setOnlyOrderable(false);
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

        <div className="flex flex-col gap-4 rounded-lg border border-line bg-white p-4 sm:p-5 dark:border-night-line dark:bg-ink">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 inline-flex items-center gap-2 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
              <CheckBadgeIcon className="h-4 w-4 text-brand" aria-hidden="true" />
              Catégories
            </span>
            {filters.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setFilter(name)}
                aria-pressed={filter === name}
                className={`${FILTER_BUTTON} ${
                  filter === name
                    ? 'bg-ink text-white dark:bg-white dark:text-ink'
                    : 'bg-paper-2 text-ink-3 hover:bg-line hover:text-ink dark:bg-night-3 dark:text-snow-3 dark:hover:bg-night-line dark:hover:text-white'
                }`}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 dark:border-night-line">
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm text-ink dark:text-snow">
              <input
                type="checkbox"
                checked={onlyOrderable}
                onChange={(e) => setOnlyOrderable(e.target.checked)}
                className="h-4 w-4 accent-brand"
              />
              Seulement ce que je peux commander maintenant
            </label>
            <p role="status" className="text-xs font-semibold tabular-nums text-ink-3 dark:text-snow-3">
              {visible.length} article{visible.length > 1 ? 's' : ''}
            </p>
          </div>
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
                  <article className="group relative flex w-full flex-col overflow-hidden rounded-lg border border-line bg-white transition-colors focus-within:border-brand hover:border-brand/40 dark:border-night-line dark:bg-ink">
                    <div className="relative">
                      <ProductPhoto
                        product={item}
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                        className="aspect-[4/5] w-full"
                        imageClassName="transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none"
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
                          {item.gobikReference || item.description}
                        </p>
                      </div>

                      <div className="space-y-3 border-t border-line pt-3 dark:border-night-line">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-2xl font-extrabold tabular-nums tracking-tight text-ink dark:text-white">
                            {formatEuro(item.price)}
                          </span>
                          <span className="text-xs font-medium text-ink-3 dark:text-snow-3">
                            {item.sizes[0]} – {item.sizes[item.sizes.length - 1]}
                          </span>
                        </div>

                        {inStock.length > 0 ? (
                          <ul aria-label="En stock" className="flex flex-wrap items-center gap-1.5">
                            <li className="text-xs font-semibold text-ink-3 dark:text-snow-3">En stock</li>
                            {inStock.map((size) => (
                              <li key={size}>
                                <Badge variant="success" size="sm" className="tabular-nums">
                                  {size} · {stockOf(item, size)}
                                </Badge>
                              </li>
                            ))}
                          </ul>
                        ) : viaCampaign ? (
                          <p className="text-xs font-semibold text-brand-strong dark:text-brand-soft">
                            Commandable dans la commande groupée
                          </p>
                        ) : (
                          <p className="text-xs font-semibold text-ink-3 dark:text-snow-3">
                            Pas de stock pour l’instant.
                          </p>
                        )}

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

        <section className="rounded-lg border border-line bg-white p-8 text-ink transition-colors sm:p-10 dark:border-night-line dark:bg-ink dark:text-white">
          <div className="mb-8 max-w-3xl space-y-2">
            <h2 className="text-2xl font-bold tracking-[-0.015em] text-ink sm:text-3xl dark:text-white">
              Une tenue club pensée pour durer
            </h2>
            <p className="text-sm leading-relaxed text-ink-3 dark:text-snow-3">
              Le Club Cyclo Saint-Martin de Blanmont a sélectionné le fabricant GOBIK pour équiper ses membres avec des
              matériaux professionnels.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 border-t border-line pt-6 md:grid-cols-3 dark:border-night-line">
            {[
              {
                Icon: ShieldCheckIcon,
                title: 'Peaux de chamois K10 & K9',
                text: 'Inserts ergonomiques conçus pour plus de 8 heures en selle, éliminant les frottements lors des longues sorties d’endurance.',
              },
              {
                Icon: TruckIcon,
                title: 'Distribution locale gratuite',
                text: 'Toutes les commandes sont remises en mains propres sur la Place de Blanmont au départ des sorties du club, sans frais de port.',
              },
              {
                Icon: CheckBadgeIcon,
                title: 'Essayage & échantillons',
                text: 'Des tenues témoins sont disponibles auprès des membres du comité pour essayer votre taille avant de passer commande.',
              },
            ].map(({ Icon, title, text }) => (
              <div key={title} className="space-y-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-sm border border-line bg-paper text-ink dark:border-night-line dark:bg-night-2 dark:text-white">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="text-base font-bold text-ink dark:text-white">{title}</h3>
                <p className="text-xs leading-relaxed text-ink-3 dark:text-snow-3">{text}</p>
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
