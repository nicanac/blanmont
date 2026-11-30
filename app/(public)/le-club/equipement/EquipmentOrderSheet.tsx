'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  XMarkIcon,
  ArrowRightIcon,
  MinusIcon,
  PlusIcon,
  ClipboardDocumentIcon,
  ClipboardDocumentCheckIcon,
  QuestionMarkCircleIcon,
} from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import { JerseyIcon } from '@/app/components/ui/CyclingIcons';
import GobikSizeGuide from '@/app/components/equipment/GobikSizeGuide';
import EquipmentPhoto from '@/app/components/equipment/EquipmentPhoto';
import { useAuth } from '@/app/context/AuthContext';
import { formatPriceEur } from '@/app/utils/format';
import { cutLabel, isOrderable, type EquipmentAvailability } from '@/app/utils/equipment';
import type { Equipment } from '@/app/types/equipment';
import EquipmentIllustration from './EquipmentIllustration';

interface EquipmentOrderSheetProps {
  product: Equipment;
  availability: EquipmentAvailability;
  onClose: () => void;
}

const INPUT_CLASS =
  'w-full rounded-md border border-line dark:border-night-line bg-white dark:bg-night px-3 py-2 text-xs text-ink dark:text-snow placeholder-ink-3 focus:border-brand focus:outline-hidden';

/** Order sheet of one product: size, quantity, member details, then email, copy or checkout. */
export default function EquipmentOrderSheet({ product, availability, onClose }: EquipmentOrderSheetProps) {
  const { user } = useAuth();
  const orderable = isOrderable(availability);
  const [selectedSize, setSelectedSize] = useState<string>(product.sizes[2] || product.sizes[0] || 'M');
  const [quantity, setQuantity] = useState<number>(1);
  const [memberName, setMemberName] = useState<string>('');
  const [memberEmail, setMemberEmail] = useState<string>('');
  const [memberPhone, setMemberPhone] = useState<string>('');
  const [orderNotes, setOrderNotes] = useState<string>('');
  const [isSizeGuideOpen, setIsSizeGuideOpen] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const effectiveMemberName = memberName !== '' ? memberName : user?.name || '';
  const effectiveMemberEmail = memberEmail !== '' ? memberEmail : user?.email || '';
  const total = formatPriceEur(product.price * quantity);

  const orderSummaryText = `COMMANDE ÉQUIPEMENT · CC SAINT-MARTIN BLANMONT
==================================================
Article : ${product.name}
Référence Gobik : ${product.gobikReference || product.productCode || product.id}
Taille choisie : ${selectedSize || 'À préciser'}
Quantité : ${quantity}
Prix unitaire : ${formatPriceEur(product.price)}
Total à régler : ${total}

COORDONNÉES DU MEMBRE :
Nom : ${effectiveMemberName || 'Non renseigné'}
Email : ${effectiveMemberEmail || 'Non renseigné'}
Téléphone : ${memberPhone || 'Non renseigné'}
Remarques / Essayage : ${orderNotes || 'Aucune'}

MODALITÉS CLUB :
- Retrait : Gratuit, Place de Blanmont lors des sorties club
- Paiement : Virement sur le compte du club ou remise en main propre`;

  const handleCopyOrder = () => {
    navigator.clipboard.writeText(orderSummaryText);
    setCopied(true);
    toast.success('Récapitulatif de commande copié dans le presse-papiers !');
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <>
      <div className="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true" aria-label={`Commander : ${product.name}`}>
        <div className="flex min-h-full items-center justify-center p-3 sm:p-6">
          {/* Backdrop */}
          <div className="fixed inset-0 bg-night/75" onClick={onClose} />

          {/* Modal Box */}
          <div className="relative w-full max-w-4xl overflow-hidden rounded-xl bg-white dark:bg-night-2 border border-line dark:border-night-line shadow-2xl z-10 transition-colors">
            {/* Header Bar */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-line dark:border-night-line bg-paper dark:bg-night-2">
              <div>
                <h2 className="font-semiwide text-sm font-extrabold uppercase text-ink dark:text-snow">Bon de commande</h2>
                <p className="text-xs text-ink-3 dark:text-snow-3">CC Saint-Martin Blanmont · Partenaire Gobik</p>
              </div>

              <button
                onClick={onClose}
                className="rounded-full p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center text-ink-3 hover:text-ink dark:hover:text-snow hover:bg-paper-2 dark:hover:bg-night-3 transition-colors cursor-pointer"
                aria-label="Fermer"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            {/* Body Spread */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 sm:p-8">
              {/* Left Column: Product Spec & Selection */}
              <div className="lg:col-span-6 space-y-6">
                <div className="flex gap-4 items-start">
                  {/* Visual thumbnail */}
                  <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-paper-2 dark:bg-night-3 border border-line dark:border-night-line">
                    <EquipmentPhoto
                      src={product.imageUrl}
                      alt={product.name}
                      sizes="96px"
                      fallback={<EquipmentIllustration name={product.name} category={product.category} compact />}
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="inline-flex items-center px-2 py-0.5 rounded-full bg-paper-2 dark:bg-night-3 border border-line dark:border-night-line font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-2 dark:text-snow-2 mb-1">
                      {product.category}
                    </div>
                    <h3 className="text-lg font-bold text-ink dark:text-snow tracking-tight">{product.name}</h3>
                    <div className="text-xs text-ink-3 dark:text-snow-3 tabular-nums mt-0.5">
                      Réf. {(product.productCode || product.id).toUpperCase()} · {cutLabel(product.cut)}
                    </div>
                  </div>
                </div>

                {!orderable && (
                  <p className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night px-3 py-2.5 text-xs text-ink-2 dark:text-snow-2">
                    {availability === 'unlisted'
                      ? 'Cet article n’est pas disponible à la commande pour le moment.'
                      : 'Cet article est épuisé et aucune commande groupée ne le couvre pour le moment.'}
                  </p>
                )}

                {/* Size Selector */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-ink dark:text-snow">
                      Taille sélectionnée :&nbsp;
                      <span className="text-brand font-black">{selectedSize}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsSizeGuideOpen(true)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline cursor-pointer min-h-[44px] py-2"
                    >
                      <QuestionMarkCircleIcon className="h-4 w-4" />
                      <span>Guide des tailles Gobik</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {product.sizes.map((size) => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => setSelectedSize(size)}
                        aria-pressed={selectedSize === size}
                        className={`min-w-[2.75rem] min-h-[44px] rounded-md px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition-colors border cursor-pointer inline-flex items-center justify-center ${
                          selectedSize === size
                            ? 'bg-ink text-white border-ink dark:bg-snow dark:text-night dark:border-snow'
                            : 'bg-paper dark:bg-night-2 text-ink dark:text-snow border-line dark:border-night-line hover:border-line-strong dark:hover:border-night-line-strong'
                        }`}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quantity Stepper & Price Breakdown */}
                <div className="flex items-center justify-between pt-3 border-t border-line dark:border-night-line">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-ink dark:text-snow mb-1.5">Quantité :</div>
                    <div className="inline-flex items-center rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        className="p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center text-ink-3 dark:text-snow-3 hover:text-ink dark:hover:text-snow transition-colors cursor-pointer"
                        aria-label="Diminuer la quantité"
                      >
                        <MinusIcon className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-9 text-center text-xs font-bold tabular-nums text-ink dark:text-snow">{quantity}</span>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                        className="p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center text-ink-3 dark:text-snow-3 hover:text-ink dark:hover:text-snow transition-colors cursor-pointer"
                        aria-label="Augmenter la quantité"
                      >
                        <PlusIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-xs text-ink-3 dark:text-snow-3 tabular-nums">
                      Prix unitaire : {formatPriceEur(product.price)}
                    </div>
                    <div className="text-2xl font-extrabold text-ink dark:text-snow tabular-nums tracking-tight">{total}</div>
                  </div>
                </div>
              </div>

              {/* Right Column: Member Details & Order Receipt Ticket */}
              <div className="lg:col-span-6 flex flex-col justify-between space-y-5 rounded-lg border border-line dark:border-night-line bg-paper dark:bg-night-3 p-5">
                <div className="space-y-4">
                  <div className="text-xs font-bold uppercase tracking-wider text-ink dark:text-snow border-b border-line dark:border-night-line pb-2">
                    Coordonnées de commande
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label htmlFor="equip-order-name" className="block font-semibold text-ink-3 dark:text-snow-3 mb-1">
                        Nom &amp; Prénom
                      </label>
                      <input
                        id="equip-order-name"
                        type="text"
                        value={effectiveMemberName}
                        onChange={(e) => setMemberName(e.target.value)}
                        placeholder="Ex: Laurent Martin"
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor="equip-order-email" className="block font-semibold text-ink-3 dark:text-snow-3 mb-1">
                          Email
                        </label>
                        <input
                          id="equip-order-email"
                          type="email"
                          value={effectiveMemberEmail}
                          onChange={(e) => setMemberEmail(e.target.value)}
                          placeholder="nom@example.be"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label htmlFor="equip-order-phone" className="block font-semibold text-ink-3 dark:text-snow-3 mb-1">
                          Téléphone (optionnel)
                        </label>
                        <input
                          id="equip-order-phone"
                          type="tel"
                          value={memberPhone}
                          onChange={(e) => setMemberPhone(e.target.value)}
                          placeholder="0470 12 34 56"
                          className={INPUT_CLASS}
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="equip-order-notes" className="block font-semibold text-ink-3 dark:text-snow-3 mb-1">
                        Remarque ou demande d&apos;essayage
                      </label>
                      <input
                        id="equip-order-notes"
                        type="text"
                        value={orderNotes}
                        onChange={(e) => setOrderNotes(e.target.value)}
                        placeholder="Ex: souhait d'essayer avant validation..."
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  {/* Receipt Summary Card */}
                  <div className="rounded-md border border-line dark:border-night-line bg-white dark:bg-night p-3.5 space-y-2 text-xs">
                    <div className="flex justify-between items-center text-ink-3 dark:text-snow-3">
                      <span>
                        {quantity}&times; {product.name} ({selectedSize || 'Taille ?'})
                      </span>
                      <span className="font-semibold text-ink dark:text-snow tabular-nums">{total}</span>
                    </div>
                    <div className="flex justify-between items-center text-ink-3 dark:text-snow-3">
                      <span>Retrait Place de Blanmont</span>
                      <span className="font-semibold text-ink dark:text-snow tabular-nums">Gratuit ({formatPriceEur(0)})</span>
                    </div>
                    <div className="border-t border-line dark:border-night-line pt-2 flex justify-between items-baseline">
                      <span className="font-bold text-ink dark:text-snow uppercase tracking-wider text-xs">Total TTC :</span>
                      <span className="text-xl font-extrabold text-brand tabular-nums tracking-tight">{total}</span>
                    </div>
                  </div>
                </div>

                {/* Actions Deck: only for an article the member can order */}
                {orderable && (
                  <div className="space-y-2.5 pt-2">
                    <a
                      href={`mailto:info@blanmont.be?subject=${encodeURIComponent(
                        `[Commande Équipement] ${product.name} (${selectedSize || 'Taille à préciser'}) - ${effectiveMemberName || 'Membre'}`
                      )}&body=${encodeURIComponent(orderSummaryText)}`}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-brand hover:bg-brand-strong text-white px-5 py-3 text-xs font-semibold uppercase tracking-[0.06em] transition-colors active:scale-[0.98] cursor-pointer"
                    >
                      <JerseyIcon className="h-4 w-4" />
                      <span>Confirmer la commande par email</span>
                    </a>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyOrder}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-md border border-line dark:border-night-line bg-white dark:bg-night hover:bg-paper-2 dark:hover:bg-night-2 text-ink dark:text-snow px-4 py-2.5 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer min-h-[44px]"
                      >
                        {copied ? (
                          <>
                            <ClipboardDocumentCheckIcon className="h-4 w-4 text-brand" />
                            <span className="text-brand">Copié !</span>
                          </>
                        ) : (
                          <>
                            <ClipboardDocumentIcon className="h-4 w-4 text-ink-3" />
                            <span>Copier le bon</span>
                          </>
                        )}
                      </button>

                      <Link
                        href={`/checkout?product=${encodeURIComponent(product.id)}&size=${encodeURIComponent(selectedSize)}&qty=${quantity}`}
                        className="inline-flex items-center justify-center gap-1.5 rounded-md border border-line dark:border-night-line bg-white dark:bg-night hover:bg-paper-2 dark:hover:bg-night-2 text-ink-3 dark:text-snow-3 px-3.5 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap min-h-[44px]"
                        title="Ouvrir la page de commande dédiée"
                      >
                        <span>Page de commande</span>
                        <ArrowRightIcon className="h-3 w-3" />
                      </Link>
                    </div>

                    <p className="text-center text-xs text-ink-3 dark:text-snow-3">
                      Paiement par virement ou à la remise en main propre le samedi.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Gobik sizing guide */}
      <GobikSizeGuide
        isOpen={isSizeGuideOpen}
        onClose={() => setIsSizeGuideOpen(false)}
        defaultGender={/femme|women/i.test(product.name) ? 'women' : 'men'}
        currentSize={selectedSize}
        onSelectSize={(sz) => setSelectedSize(sz)}
      />
    </>
  );
}
