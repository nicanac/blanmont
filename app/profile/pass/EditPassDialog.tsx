'use client';

import React from 'react';
import { ArrowPathIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { BLOOD_GROUPS } from '@/app/lib/blood-group';
import { PACE_GROUPS, type CyclingGroup } from '@/app/constants/cycling';
import { Select } from '@/app/components/ui/Select';
import type { PassEditForm } from './pass-types';

/** Edit dialog of the pass: phone, FFBC licence, pace group, ICE contact and blood group. */
export default function EditPassDialog({
  editForm,
  onChange,
  onSubmit,
  onClose,
  isSaving,
  groupFullName,
}: {
  editForm: PassEditForm;
  /** Merges the changed fields into the form. */
  onChange: (patch: Partial<PassEditForm>) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
  isSaving: boolean;
  groupFullName: (id: CyclingGroup) => string;
}): React.ReactElement {
  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 animate-in fade-in duration-200 motion-reduce:animate-none"
    >
      <div className="bg-white dark:bg-night-2 rounded-lg border border-line dark:border-night-line max-w-lg w-full p-6 space-y-5 shadow-2xl overflow-y-auto max-h-[90vh]">
        <div className="flex items-center justify-between border-b border-paper-2 dark:border-night-line pb-3">
          <h2 className="text-base font-bold text-ink dark:text-snow">
            Mettre à jour ma carte et mes coordonnées
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre d'édition"
            className="p-1.5 rounded-md text-ink-3 hover:text-ink dark:hover:text-white transition-colors min-h-[44px] min-w-[44px] inline-flex items-center justify-center"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-4 text-xs">
          {/* Phone and FFBC License */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-ink-2 dark:text-snow-2 mb-1">
                Mon GSM Personnel
              </label>
              <input
                type="tel"
                value={editForm.phone}
                onChange={(e) => onChange({ phone: e.target.value })}
                placeholder="+32 470 12 34 56"
                className="w-full rounded-md border border-line dark:border-night-line dark:bg-night px-3 py-2 text-ink dark:text-snow focus:border-brand focus:outline-hidden min-h-[44px]"
              />
            </div>

            <div>
              <label className="block font-bold text-ink-2 dark:text-snow-2 mb-1">
                N° de Licence FFBC
              </label>
              <input
                type="text"
                value={editForm.ffbcLicenseNumber}
                onChange={(e) =>
                  onChange({ ffbcLicenseNumber: e.target.value })
                }
                placeholder="ex. : 2026-B-12345"
                className="w-full rounded-md border border-line dark:border-night-line dark:bg-night px-3 py-2 text-ink dark:text-snow focus:border-brand focus:outline-hidden min-h-[44px]"
              />
            </div>
          </div>

          {/* Speed Group */}
          <div>
            <label className="block font-bold text-ink-2 dark:text-snow-2 mb-1">
              Allure de peloton préférée
            </label>
            <Select
              value={editForm.preferredGroup}
              onChange={(e) =>
                onChange({
                  preferredGroup: e.target.value as CyclingGroup,
                })
              }
              className="w-full rounded-md border border-line dark:border-night-line bg-white dark:bg-night px-3 py-2 text-ink dark:text-snow focus:border-brand focus:outline-hidden min-h-[44px]"
            >
              {PACE_GROUPS.map((g) => (
                <option key={g.id} value={g.id}>
                  {groupFullName(g.id)} ({g.speed})
                </option>
              ))}
            </Select>
          </div>

          {/* ICE Contact Info */}
          <div className="pt-2 border-t border-paper-2 dark:border-night-line space-y-3">
            <span className="block font-bold uppercase tracking-wider text-brand">
              Contact d&apos;urgence (ICE)
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-ink-2 dark:text-snow-2 mb-1">
                  Nom du contact ICE *
                </label>
                <input
                  type="text"
                  required
                  value={editForm.iceContactName}
                  onChange={(e) =>
                    onChange({ iceContactName: e.target.value })
                  }
                  placeholder="ex. : Marie Dupont"
                  className="w-full rounded-md border border-line dark:border-night-line dark:bg-night px-3 py-2 text-ink dark:text-snow focus:border-brand focus:outline-hidden min-h-[44px]"
                />
              </div>

              <div>
                <label className="block font-bold text-ink-2 dark:text-snow-2 mb-1">
                  Téléphone ICE *
                </label>
                <input
                  type="tel"
                  required
                  value={editForm.iceContactPhone}
                  onChange={(e) =>
                    onChange({ iceContactPhone: e.target.value })
                  }
                  placeholder="+32 470 98 76 54"
                  className="w-full rounded-md border border-line dark:border-night-line dark:bg-night px-3 py-2 text-ink dark:text-snow focus:border-brand focus:outline-hidden min-h-[44px]"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-ink-2 dark:text-snow-2 mb-1">
                Lien de parenté / relation
              </label>
              <input
                type="text"
                value={editForm.iceRelationship}
                onChange={(e) =>
                  onChange({ iceRelationship: e.target.value })
                }
                placeholder="Conjoint(e), Parent, Ami(e), etc."
                className="w-full rounded-md border border-line dark:border-night-line dark:bg-night px-3 py-2 text-ink dark:text-snow focus:border-brand focus:outline-hidden min-h-[44px]"
              />
            </div>

            <div>
              <label htmlFor="pass-blood-group" className="block font-bold text-ink-2 dark:text-snow-2 mb-1">
                Groupe sanguin (facultatif)
              </label>
              <Select
                id="pass-blood-group"
                value={editForm.bloodGroup}
                onChange={(e) => onChange({ bloodGroup: e.target.value })}
                className="w-full rounded-md border border-line dark:border-night-line dark:bg-night px-3 py-2 text-ink dark:text-snow focus:border-brand focus:outline-hidden min-h-[44px]"
              >
                <option value="">Non renseigné</option>
                {BLOOD_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </Select>
              <p className="mt-1 text-legend text-ink-3 dark:text-snow-3">
                Utile aux secours en cas d’accident. Visible sur votre pass et dans le QR code ICE, jamais publié.
              </p>
            </div>
          </div>

          {/* Form Buttons */}
          <div className="flex justify-end gap-2.5 pt-4 border-t border-paper-2 dark:border-night-line">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 min-h-[44px] inline-flex items-center justify-center font-semibold text-ink-2 dark:text-snow-2 hover:bg-paper dark:hover:bg-night-3 rounded-md transition-colors"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center justify-center gap-2 px-5 py-2 min-h-[44px] bg-brand hover:bg-brand-strong text-white font-bold uppercase tracking-wider rounded-md shadow-xs transition-colors disabled:opacity-50"
            >
              {isSaving && <ArrowPathIcon className="h-4 w-4 animate-spin" />}
              <span>{isSaving ? 'Enregistrement...' : 'Enregistrer'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
