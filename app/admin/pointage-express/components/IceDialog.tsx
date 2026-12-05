'use client';

import React from 'react';
import { PhoneIcon, ShieldCheckIcon, XMarkIcon } from '@heroicons/react/24/outline';
import type { Member } from '@/app/types';
import { cn } from '@/app/utils/cn';
import { adminBandClass } from '../../components/admin-ui';

/** Emergency sheet of one rider: ICE contact and the rider's own phone, one tap to call. */
export default function IceDialog({
  member,
  onClose,
}: {
  member: Member;
  onClose: () => void;
}): React.ReactElement {
  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/70 dark:bg-black/80 p-4"
    >
      <div
        className={cn(
          adminBandClass,
          'w-full max-w-md overflow-hidden animate-in slide-in-from-bottom-6 sm:zoom-in-95'
        )}
      >
        <div className="p-4 border-b border-line dark:border-night-line bg-paper-2 dark:bg-night flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheckIcon className="h-5 w-5 text-brand" />
            <h3 className="text-sm font-bold text-ink dark:text-snow uppercase tracking-wider font-narrow tabular-nums">
              Contact Urgence ICE — {member.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fiche ICE"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm text-ink-3 hover:text-ink dark:hover:text-snow sm:min-h-9 sm:min-w-9"
          >
            <XMarkIcon className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {member.iceContactPhone ? (
            <>
              <div className="rounded-sm bg-paper-2 dark:bg-night p-4 border border-line dark:border-night-line space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-ink-3 dark:text-snow-3 font-narrow tabular-nums">
                    Contact ICE
                  </span>
                  <span className="font-bold text-ink dark:text-snow">
                    {member.iceContactName || 'Non spécifié'}
                  </span>
                </div>
                {member.iceRelationship && (
                  <div className="flex justify-between text-xs">
                    <span className="text-ink-3 dark:text-snow-3 font-narrow tabular-nums">
                      Lien de parenté
                    </span>
                    <span className="text-ink dark:text-snow">{member.iceRelationship}</span>
                  </div>
                )}
                <div className="flex justify-between text-xs font-narrow tabular-nums">
                  <span className="text-ink-3 dark:text-snow-3">Téléphone ICE</span>
                  <span className="font-bold text-brand tabular-nums">
                    {member.iceContactPhone}
                  </span>
                </div>
              </div>

              <a
                href={`tel:${member.iceContactPhone}`}
                className="w-full flex items-center justify-center gap-2 py-3 bg-brand hover:bg-brand-strong text-white rounded-sm font-bold text-xs uppercase tracking-wider transition-colors min-h-[48px] font-narrow tabular-nums"
              >
                <PhoneIcon className="h-4 w-4" />
                <span>Appeler le contact ICE ({member.iceContactPhone})</span>
              </a>
            </>
          ) : (
            <div className="rounded-sm bg-ambre/10 border border-ambre/30 p-4 text-xs text-ambre-ink dark:text-ambre font-narrow tabular-nums">
              <p className="font-bold">Aucun contact ICE renseigné pour ce coureur.</p>
              <p className="mt-1">
                Invitez le membre à compléter son profil dans l&apos;espace membre ou mettez-le à
                jour dans la gestion des membres.
              </p>
            </div>
          )}

          {/* Rider's own phone */}
          {member.phone && (
            <a
              href={`tel:${member.phone}`}
              className="w-full flex items-center justify-center gap-2 py-2.5 bg-paper-2 dark:bg-night hover:bg-line dark:hover:bg-night-line text-ink dark:text-snow rounded-sm font-semibold text-xs transition-colors min-h-[44px] font-narrow tabular-nums"
            >
              <PhoneIcon className="h-4 w-4 text-ink-3 dark:text-snow-3" />
              <span>Appeler le coureur ({member.phone})</span>
            </a>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 text-xs font-semibold text-ink-3 hover:text-ink dark:hover:text-snow font-narrow tabular-nums cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
