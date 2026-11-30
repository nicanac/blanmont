'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRightIcon, CheckBadgeIcon, ShieldCheckIcon, TruckIcon } from '@heroicons/react/24/outline';
import { EQUIPMENT_CATEGORIES } from '@/app/data/equipment';
import type { Equipment } from '@/app/types/equipment';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import Badge from '@/app/components/ui/Badge';
import { buttonVariants } from '@/app/components/ui/Button';
import EquipmentPhoto from '@/app/components/equipment/EquipmentPhoto';
import { formatCampaignDeadline } from '@/app/components/payments/format';
import OrderHowTo from '@/app/components/payments/OrderHowTo';
import { formatPriceEur } from '@/app/utils/format';
import { availabilityOf, cleanDescription, isOrderable, sizesInStock } from '@/app/utils/equipment';
import EquipmentIllustration from './EquipmentIllustration';
import EquipmentOrderSheet from './EquipmentOrderSheet';

export interface OpenCampaign {
  id: string;
  title: string;
  closesAt: string;
  equipmentIds: string[];
}

interface EquipementCatalogueProps {
  /** Live catalogue, loaded on the server so the first paint is the real one. */
  equipment: Equipment[];
  campaign: OpenCampaign | null;
}

const SECTION_TITLE =
  'text-balance font-semiwide text-2xl sm:text-3xl font-extrabold uppercase leading-tight text-ink dark:text-snow';

const QUIET_LINK =
  'inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold text-ink-2 underline-offset-4 hover:text-ink hover:underline dark:text-snow-2 dark:hover:text-snow';

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

export default function EquipementCatalogue({ equipment, campaign }: EquipementCatalogueProps) {
  const [selectedCategory, setSelectedCategory] = useState('Tous');
  const [campaignOnly, setCampaignOnly] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Equipment | null>(null);

  const campaignIds = campaign?.equipmentIds ?? [];
  const campaignItems = equipment.filter((item) => campaignIds.includes(item.id));

  const filteredEquipment = equipment.filter((item) => {
    if (campaignOnly && !campaignIds.includes(item.id)) return false;
    if (selectedCategory === 'Tous') return true;
    if (selectedCategory === 'Short') return item.category === 'Short' || item.category === 'Collant';
    return item.category === selectedCategory;
  });

  const pickCategory = (category: string) => {
    setSelectedCategory(category);
    setCampaignOnly(false);
  };

  const showCampaignItems = () => {
    setSelectedCategory('Tous');
    setCampaignOnly(true);
    document.getElementById('catalogue')?.scrollIntoView();
  };

  return (
    <main className="min-h-screen bg-paper dark:bg-night text-ink dark:text-snow transition-colors duration-200">
      <SheetHeader
        sheet="Équipement officiel"
        focus={{ x: 55, y: 44 }}
        title="Tenues & équipements"
        description="Portez les couleurs officielles du CC Saint-Martin Blanmont. Vêtements cyclistes haute performance développés par Gobik pour le confort et la vitesse en peloton."
        legend={[
          { term: 'Catalogue officiel', value: plural(equipment.length, 'article') },
          { term: 'Partenaire technique', value: 'Gobik (Espagne)' },
          { term: 'Distribution club', value: 'Remise le samedi' },
        ]}
      />

      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8 space-y-8">
        {/* One notice, one primary action: the group order and what it covers */}
        {campaign && campaignItems.length > 0 && (
          <aside
            aria-label="Commande groupée ouverte"
            className="flex flex-col gap-3 rounded-lg border border-line bg-white p-4 dark:border-night-line dark:bg-night-2 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 space-y-1">
              <Badge variant="brand">Commande groupée ouverte</Badge>
              <p className="text-sm font-bold text-ink dark:text-snow">{campaign.title}</p>
              <p className="text-xs text-ink-2 dark:text-snow-2">
                Clôture le <span className="tabular-nums">{formatCampaignDeadline(campaign.closesAt)}</span> ·{' '}
                {plural(campaignItems.length, 'article')}
              </p>
            </div>
            {campaignItems.length === 1 ? (
              <Link
                href={`/checkout?product=${encodeURIComponent(campaignItems[0].id)}`}
                className={buttonVariants({ size: 'sm' })}
              >
                Commander {campaignItems[0].name}
              </Link>
            ) : campaignOnly ? (
              <button type="button" onClick={() => setCampaignOnly(false)} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                Afficher tout le catalogue
              </button>
            ) : (
              <button type="button" onClick={showCampaignItems} className={buttonVariants({ size: 'sm' })}>
                Voir les {campaignItems.length} articles
              </button>
            )}
          </aside>
        )}

        {/* Filters and the secondary entries to the order form and its help */}
        <div
          id="catalogue"
          className="flex scroll-mt-20 flex-col gap-3 border-y border-line py-3 dark:border-night-line sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Catégories">
            {EQUIPMENT_CATEGORIES.map((category) => {
              const active = !campaignOnly && selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => pickCategory(category)}
                  aria-pressed={active}
                  className={`inline-flex min-h-[44px] items-center rounded-full px-4 py-2 font-narrow text-xs font-bold uppercase tracking-[0.08em] transition-colors ${
                    active
                      ? 'bg-ink text-white dark:bg-snow dark:text-night'
                      : 'bg-paper-2 text-ink-2 hover:bg-line hover:text-ink dark:bg-night-3 dark:text-snow-2 dark:hover:bg-night-line dark:hover:text-snow'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span role="status" className="text-xs font-semibold tabular-nums text-ink-3 dark:text-snow-3">
              {plural(filteredEquipment.length, 'article')}
            </span>
            <a href="#comment-commander" className={QUIET_LINK}>
              Comment commander ?
            </a>
            <Link href="/checkout" className={QUIET_LINK}>
              <span>Bon de commande</span>
              <ArrowRightIcon className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Equipment grid */}
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredEquipment.map((item) => {
            const availability = availabilityOf(item, campaignIds);
            const orderable = isOrderable(availability);
            const inStockSizes = sizesInStock(item);

            return (
              <article
                key={item.id}
                onClick={() => setSelectedProduct(item)}
                className="flex cursor-pointer flex-col overflow-hidden rounded-lg border border-line bg-white transition-colors hover:border-line-strong dark:border-night-line dark:bg-night-2 dark:hover:border-night-line-strong"
              >
                <div className="relative aspect-[4/5] w-full overflow-hidden bg-paper-2 dark:bg-night-3">
                  <EquipmentPhoto
                    src={item.imageUrl}
                    alt={item.name}
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                    fallback={
                      <EquipmentIllustration category={item.category} name={item.name} productCode={item.productCode} />
                    }
                  />

                  <div className="absolute left-3 top-3 z-10">
                    <Badge variant="paper" size="sm">
                      {item.category}
                    </Badge>
                  </div>

                  {availability !== 'in-stock' && (
                    <div className="absolute right-3 top-3 z-10">
                      {availability === 'unlisted' && (
                        <Badge variant="neutral" size="sm">
                          Indisponible
                        </Badge>
                      )}
                      {availability === 'sold-out' && (
                        <Badge variant="danger" size="sm">
                          Épuisé
                        </Badge>
                      )}
                      {availability === 'campaign' && (
                        <Badge variant="paper" size="sm">
                          Commande groupée
                        </Badge>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-grow flex-col justify-between gap-4 p-5">
                  <div className="space-y-1">
                    <h3 className="text-base font-bold leading-snug tracking-tight text-ink dark:text-snow">{item.name}</h3>
                    <p className="line-clamp-2 text-xs leading-relaxed text-ink-3 dark:text-snow-3">
                      {cleanDescription(item.description)}
                    </p>
                  </div>

                  <div className="flex items-end justify-between border-t border-line pt-3 dark:border-night-line">
                    <div>
                      <div className="text-2xl font-extrabold tabular-nums tracking-tight text-ink dark:text-snow">
                        {formatPriceEur(item.price)}
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-ink-3 dark:text-snow-3">
                        Tailles : {item.sizes.join(' · ')}
                      </div>
                      {availability === 'in-stock' && (
                        <ul aria-label="En stock" className="mt-2 flex flex-wrap items-center gap-1.5">
                          <li className="text-xs font-semibold text-ink-3 dark:text-snow-3">En stock</li>
                          {inStockSizes.map((size) => (
                            <li key={size}>
                              <Badge variant="success" size="sm" className="tabular-nums">
                                {size} · {item.stock[size]}
                              </Badge>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setSelectedProduct(item);
                      }}
                      aria-label={`${orderable ? 'Commander' : 'Voir la fiche de'} ${item.name}`}
                      className={QUIET_LINK}
                    >
                      <span>{orderable ? 'Commander' : 'Voir la fiche'}</span>
                      <ArrowRightIcon className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        <div id="comment-commander" className="scroll-mt-20 pt-6">
          <OrderHowTo />
        </div>

        {/* Quality and club commitments */}
        <section
          aria-labelledby="equipement-qualite-title"
          className="rounded-lg border border-line bg-white p-8 text-ink transition-colors dark:border-night-line dark:bg-night-2 dark:text-snow sm:p-10"
        >
          <div className="mb-8 max-w-3xl space-y-3">
            <h2 id="equipement-qualite-title" className={SECTION_TITLE}>
              Une tenue club pensée pour durer
            </h2>
            <p className="text-sm leading-relaxed text-ink-2 dark:text-snow-2">
              Le Club Cyclo Saint-Martin de Blanmont a sélectionné le fabricant Gobik pour équiper ses membres avec des
              matériaux professionnels.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 border-t border-line pt-6 dark:border-night-line md:grid-cols-3">
            <div className="space-y-2">
              <h3 className="flex items-center gap-2 text-base font-bold text-ink dark:text-snow">
                <ShieldCheckIcon className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                Peaux de chamois K10 et K9
              </h3>
              <p className="text-xs leading-relaxed text-ink-2 dark:text-snow-2">
                Inserts ergonomiques conçus pour plus de 8&nbsp;heures en selle, éliminant les frottements lors des longues
                sorties d&apos;endurance.
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="flex items-center gap-2 text-base font-bold text-ink dark:text-snow">
                <TruckIcon className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                Distribution locale gratuite
              </h3>
              <p className="text-xs leading-relaxed text-ink-2 dark:text-snow-2">
                Toutes les commandes sont remises en mains propres sur la Place de Blanmont au départ des sorties du club,
                sans frais de port.
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="flex items-center gap-2 text-base font-bold text-ink dark:text-snow">
                <CheckBadgeIcon className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                Essayage et échantillons
              </h3>
              <p className="text-xs leading-relaxed text-ink-2 dark:text-snow-2">
                Des tenues témoins sont disponibles auprès des membres du comité pour essayer votre taille avant de passer
                commande.
              </p>
            </div>
          </div>
        </section>
      </section>

      {selectedProduct && (
        <EquipmentOrderSheet
          key={selectedProduct.id}
          product={selectedProduct}
          availability={availabilityOf(selectedProduct, campaignIds)}
          onClose={() => setSelectedProduct(null)}
        />
      )}
    </main>
  );
}
