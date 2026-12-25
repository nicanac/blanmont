'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ShieldCheckIcon, XMarkIcon, CheckIcon } from '@heroicons/react/24/outline';
import {
  getCookieConsent,
  saveCookieConsent,
  OPEN_CONSENT_MODAL_EVENT,
} from '@/app/lib/consent/cookieConsent';
import { isPracticePath } from '@/app/lib/brevet/paths';
import { Button } from '@/app/components/ui/Button';

export default function CookieConsentCartouche(): React.JSX.Element | null {
  const [mounted, setMounted] = useState(false);
  const [bannerVisible, setBannerVisible] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  // The coach of « Le Brevet » stands where the banner does; no optional tracker runs before a choice anyway.
  const practising = isPracticePath(usePathname());

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync with cookie consent (external browser state) on mount
    setMounted(true);
    const existing = getCookieConsent();
    if (!existing) {
      setBannerVisible(true);
      // GDPR/ePrivacy: optional trackers must default to false until explicitly accepted.
      setAnalyticsEnabled(false);
    } else {
      setAnalyticsEnabled(existing.analytics);
    }

    // Listen for manual triggers from footer or privacy policy page
    const handleOpenModal = () => {
      const current = getCookieConsent();
      setAnalyticsEnabled(current?.analytics ?? false);
      setModalOpen(true);
    };

    window.addEventListener(OPEN_CONSENT_MODAL_EVENT, handleOpenModal);
    return () => window.removeEventListener(OPEN_CONSENT_MODAL_EVENT, handleOpenModal);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (modalOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [modalOpen]);

  if (!mounted || practising) return null;

  const handleAcceptAll = () => {
    saveCookieConsent(true);
    setAnalyticsEnabled(true);
    setBannerVisible(false);
    setModalOpen(false);
  };

  const handleRefuseAll = () => {
    saveCookieConsent(false);
    setAnalyticsEnabled(false);
    setBannerVisible(false);
    setModalOpen(false);
  };

  const handleSavePreferences = () => {
    saveCookieConsent(analyticsEnabled);
    setBannerVisible(false);
    setModalOpen(false);
  };

  return (
    <>
      {/* Consent strip: a non-modal bar along the bottom edge of the sheet. One line of text
          and the two choices, so it covers a small slice of a phone screen and never the
          departure card. The full text and the granular choice live in the « Réglages » panel. */}
      {bannerVisible && !modalOpen && (
        <aside
          role="region"
          aria-label="Consentement aux traceurs et cookies"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-ink bg-paper pb-[env(safe-area-inset-bottom)] motion-reduce:animate-none animate-in fade-in slide-in-from-bottom-2 duration-300 sm:inset-x-auto sm:bottom-4 sm:right-4 sm:max-w-md sm:border sm:pb-0 dark:border-snow-3 dark:bg-night-2"
        >
          <div className="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:gap-3 sm:px-3.5 sm:py-2.5">
            <p className="text-xs leading-snug text-ink-2 dark:text-snow-2">
              Mesure anonyme des parcours.{' '}
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="inline-flex min-h-6 items-center font-semibold text-ink underline decoration-brand decoration-1 underline-offset-2 hover:decoration-2 dark:text-snow"
              >
                Réglages
              </button>
            </p>
            <div className="grid shrink-0 grid-cols-2 gap-2">
              <Button type="button" size="sm" variant="outline" onClick={handleRefuseAll}>
                Refuser
              </Button>
              <Button type="button" size="sm" onClick={handleAcceptAll}>
                Accepter
              </Button>
            </div>
          </div>
        </aside>
      )}

      {/* Granular Modal: native <dialog> gives focus trap, Escape handling, and focus restoration. */}
      {modalOpen && (
        <dialog
          ref={dialogRef}
          aria-labelledby="cookie-modal-title"
          onCancel={(e) => {
            e.preventDefault();
            setModalOpen(false);
          }}
          onClick={(e) => {
            if (e.target === dialogRef.current) setModalOpen(false);
          }}
          className="m-auto w-[calc(100%-2rem)] max-w-lg border border-line bg-paper p-0 text-ink shadow-2xl backdrop:bg-black/60 dark:border-night-line dark:bg-night dark:text-snow sm:rounded-sm"
        >
          <div className="p-6">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-line pb-4 dark:border-night-line">
              <div className="flex items-center gap-2.5">
                <div className="flex size-8 items-center justify-center rounded-sm bg-brand text-white">
                  <ShieldCheckIcon className="size-5" aria-hidden="true" />
                </div>
                <div>
                  <h2
                    id="cookie-modal-title"
                    className="font-wide text-base font-extrabold uppercase tracking-tight text-ink dark:text-snow"
                  >
                    Paramètres des cookies
                  </h2>
                  <p className="font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                    Choix valable 6 mois
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="inline-flex size-11 items-center justify-center rounded-sm text-ink-3 hover:bg-ink hover:text-white dark:text-snow-3 dark:hover:bg-snow dark:hover:text-night"
                aria-label="Fermer le panneau"
              >
                <XMarkIcon className="size-5" aria-hidden="true" />
              </button>
            </div>

            {/* Granular sections */}
            <div className="space-y-4 py-5 text-xs text-ink-2 dark:text-snow-2">
              <p className="leading-relaxed">
                Le club utilise des cookies essentiels à votre connexion et à la sécurité du site.
                Avec votre accord, il mesure anonymement la consultation des parcours GPX et des
                sorties (adresse IP masquée, conservation 90 jours). Aucune donnée n&apos;est cédée
                à des tiers.
              </p>

              {/* Essential cookies */}
              <div className="border border-line bg-paper-2 p-3.5 dark:border-night-line dark:bg-night-2 sm:rounded-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-ink dark:text-snow">
                    <span>Témoins indispensables &amp; sécurité</span>
                  </div>
                  <span className="inline-flex items-center rounded-full border border-vert/30 bg-vert-tint px-2.5 py-0.5 font-narrow text-micro font-bold uppercase tracking-wider text-vert-strong dark:border-vert-vif/30 dark:bg-vert/15 dark:text-vert-vif">
                    Toujours actif
                  </span>
                </div>
                <p className="mt-2 text-legend leading-relaxed text-ink-3 dark:text-snow-3">
                  Nécessaires à l&apos;authentification de l&apos;espace membre, à la protection
                  CSRF, à la sécurité des requêtes et à la sauvegarde de votre choix de consentement.
                </p>
              </div>

              {/* Analytics cookies */}
              <div className="border border-line bg-paper-2 p-3.5 dark:border-night-line dark:bg-night-2 sm:rounded-sm">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="analytics-toggle"
                    className="cursor-pointer font-bold text-ink dark:text-snow"
                  >
                    Mesure d&apos;audience &amp; téléchargements GPX
                  </label>
                  <input
                    id="analytics-toggle"
                    type="checkbox"
                    checked={analyticsEnabled}
                    onChange={(e) => setAnalyticsEnabled(e.target.checked)}
                    className="size-4 cursor-pointer accent-brand rounded-xs"
                  />
                </div>
                <p className="mt-2 text-legend leading-relaxed text-ink-3 dark:text-snow-3">
                  Permet de comptabiliser anonymement les consultations de parcours, les
                  téléchargements de traces GPX et l&apos;affluence des sorties du samedi.
                  L&apos;adresse IP est masquée dès l&apos;ingestion (conformité RGPD) et aucune
                  donnée n&apos;est partagée avec des régies publicitaires.
                </p>
              </div>

              {/* Notice */}
              <p className="border-l-2 border-ambre pl-2.5 font-narrow tabular-nums text-legend text-ink-3 dark:text-snow-3">
                Vous pouvez modifier votre choix à tout moment depuis le pied de page ou sur la page{' '}
                <Link
                  href="/confidentialite"
                  onClick={() => setModalOpen(false)}
                  className="underline hover:text-brand dark:hover:text-brand-soft"
                >
                  Confidentialité
                </Link>
                .
              </p>
            </div>

            {/* Actions */}
            <div className="action-row flex flex-wrap items-center justify-end gap-2.5 border-t border-line pt-4 dark:border-night-line">
              <Button type="button" size="sm" variant="outline" onClick={handleRefuseAll}>
                Tout refuser
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={handleAcceptAll}>
                Tout accepter
              </Button>
              <Button type="button" size="sm" leftIcon={CheckIcon} onClick={handleSavePreferences}>
                Enregistrer mes choix
              </Button>
            </div>
          </div>
        </dialog>
      )}
    </>
  );
}
