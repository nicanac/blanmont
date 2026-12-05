import React from 'react';
import { ExclamationTriangleIcon, PencilSquareIcon, PhoneIcon, ShieldCheckIcon } from '@heroicons/react/24/outline';
import type { MemberPassData } from './pass-types';

/** In Case of Emergency card: the ICE contact with a one-tap call, 112, or a prompt to fill it in. */
export default function IceCard({
  memberData,
  hasIce,
  onEdit,
}: {
  memberData: MemberPassData;
  hasIce: boolean;
  onEdit: () => void;
}): React.ReactElement {
  return (
    <div className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-2 p-6 space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheckIcon className="h-5 w-5 text-brand" />
            <h3 className="text-base font-bold text-ink dark:text-snow">
              Sécurité en peloton et contact d&apos;urgence (ICE)
            </h3>
          </div>
          <p className="text-xs text-ink-3 dark:text-snow-3 leading-relaxed">
            Accessible aux capitaines de route, secouristes et membres du peloton en cas
            d&apos;incident ou chute.
          </p>
        </div>

        <button
          type="button"
          onClick={onEdit}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-line dark:border-night-line text-xs font-semibold text-ink dark:text-snow hover:bg-paper dark:hover:bg-night-3 transition-colors min-h-[44px]"
        >
          <PencilSquareIcon className="h-3.5 w-3.5 text-brand" />
          <span>Modifier</span>
        </button>
      </div>

      {hasIce ? (
        <div className="space-y-4">
          {/* ICE Contact Details */}
          <div className="rounded-md bg-paper dark:bg-night border border-line dark:border-night-line p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                Personne à contacter (ICE)
              </span>
              <p className="text-sm font-bold text-ink dark:text-snow mt-0.5">
                {memberData.iceContactName}
              </p>
              {memberData.iceRelationship && (
                <p className="text-ink-3 dark:text-snow-3 mt-0.5">
                  Lien : {memberData.iceRelationship}
                </p>
              )}
            </div>

            <div className="text-left sm:text-right">
              <span className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                Numéro de téléphone
              </span>
              <p className="text-sm font-narrow font-bold text-ink dark:text-snow mt-0.5 tabular-nums select-all">
                {memberData.iceContactPhone}
              </p>
              {memberData.bloodGroup && (
                <p className="text-ink-3 dark:text-snow-3 mt-1.5">
                  Groupe sanguin : <strong className="text-ink dark:text-snow tabular-nums">{memberData.bloodGroup}</strong>
                </p>
              )}
            </div>
          </div>

          {/* 1-TAP DIRECT CALL BUTTON */}
          <a
            href={`tel:${memberData.iceContactPhone}`}
            className="w-full inline-flex items-center justify-center gap-3 px-6 py-3.5 rounded-md bg-brand hover:bg-brand-strong active:scale-[0.99] text-white text-sm font-bold uppercase tracking-wider shadow-sm transition-all min-h-[48px]"
          >
            <PhoneIcon className="h-5 w-5 animate-pulse motion-reduce:animate-none" />
            <span>Appel direct ICE : {memberData.iceContactPhone}</span>
          </a>

          {/* Emergency Services 112 Quick Button */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            <a
              href="tel:112"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border border-line dark:border-night-line text-xs font-semibold text-ink dark:text-snow hover:bg-paper dark:hover:bg-night-3 transition-colors min-h-[44px]"
            >
              <ShieldCheckIcon className="h-4 w-4 text-brand" />
              <span>Appeler le 112 (secours européens)</span>
            </a>

            <span className="text-xs text-ink-3 dark:text-snow-3 text-center sm:text-right">
              Protocole : Protéger &bull; Alerter &bull; Secourir
            </span>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-ambre/40 bg-ambre/80 dark:border-ambre/60 dark:bg-ambre-ink/30 p-4 text-xs text-ambre-ink dark:text-ambre space-y-2">
          <div className="flex items-center gap-2 font-bold text-ambre-ink dark:text-ambre">
            <ExclamationTriangleIcon className="h-4 w-4 text-ambre-ink dark:text-ambre shrink-0" />
            <span>Aucun contact ICE renseigné</span>
          </div>
          <p className="text-ambre-ink dark:text-ambre leading-relaxed">
            Pour rouler en toute sérénité au sein des pelotons de Blanmont, renseignez une
            personne de confiance à prévenir en cas de pépin mécanique ou d&apos;accident.
          </p>
          <button
            type="button"
            onClick={onEdit}
            className="mt-2 inline-flex items-center justify-center px-4 py-2 rounded-md bg-brand hover:bg-brand-strong text-white text-xs font-semibold uppercase tracking-wider transition-colors min-h-[44px]"
          >
            Renseigner mon contact d&apos;urgence maintenant
          </button>
        </div>
      )}
    </div>
  );
}
