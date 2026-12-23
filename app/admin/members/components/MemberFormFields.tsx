'use client';

import React from 'react';
import Link from 'next/link';
import AdminSection from '../../components/AdminSection';
import { adminInputClass, adminLabelClass, adminTextareaClass } from '../../components/AdminFields';
import { adminEyebrowClass, adminInsetClass, adminQuietLinkClass } from '../../components/admin-ui';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import { PACE_GROUPS, type CyclingGroup } from '@/app/constants/cycling';
import MemberPhotoField from './MemberPhotoField';
import MemberRoleSelector from './MemberRoleSelector';
import { Select } from '@/app/components/ui/Select';
import { clubSeasonYear, cotisationPaidThrough } from '@/app/lib/member-pass';
import { brusselsTodayIso } from '@/app/lib/poll-selection';

export type CotisationStatus = 'paid' | 'pending' | 'exempt' | 'honorary';

export interface MemberFormData {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  bio: string;
  photoUrl: string;
  photoPosition: string;
  stravaId: string;
  role: string[];
  cotisation2026Status: CotisationStatus;
  cotisation2026PaidAt: string;
  ffbcLicenseNumber: string;
  iceContactName: string;
  iceContactPhone: string;
  iceRelationship: string;
  /** `''` = « Non défini »: only offered when editing, a new member starts in group B. */
  preferredGroup: CyclingGroup | '';
}

/** Blank member: base role « Member », cotisation still to pay, group B. */
export const EMPTY_MEMBER_FORM: MemberFormData = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  bio: '',
  photoUrl: '',
  photoPosition: 'center center',
  stravaId: '',
  role: ['Member'],
  cotisation2026Status: 'pending',
  cotisation2026PaidAt: '',
  ffbcLicenseNumber: '',
  iceContactName: '',
  iceContactPhone: '',
  iceRelationship: '',
  preferredGroup: 'B',
};

interface MemberFormFieldsProps {
  /** `new` or `edit`: prefixes the field ids (`member-new-…`) and picks the placeholders. */
  mode: 'new' | 'edit';
  value: MemberFormData;
  onChange: (patch: Partial<MemberFormData>) => void;
  /** Storage path of an uploaded portrait. */
  buildUploadPath: (timestamp: number) => string;
}

/**
 * Fields of the create and edit member forms, cut like the dashboard: the identity in the main
 * band with the portrait beside it, then cotisation + emergency contact and the roles in cards.
 * One component so both forms stay field-for-field identical (#287).
 */
export default function MemberFormFields({
  mode,
  value,
  onChange,
  buildUploadPath,
}: MemberFormFieldsProps): React.ReactElement {
  const { fullName: groupFullName } = useGroupLabels();
  const id = (name: string): string => `member-${mode}-${name}`;
  const isNew = mode === 'new';
  const season = clubSeasonYear();
  const isExpired =
    value.cotisation2026Status === 'paid' && cotisationPaidThrough(value.cotisation2026PaidAt) < season;

  /** « À jour » without a date for this season is stamped with today's: the date decides the season. */
  const changeCotisation = (status: CotisationStatus): void => {
    const needsDate = status === 'paid' && cotisationPaidThrough(value.cotisation2026PaidAt) < season;
    onChange({
      cotisation2026Status: status,
      ...(needsDate || (status === 'paid' && !value.cotisation2026PaidAt)
        ? { cotisation2026PaidAt: brusselsTodayIso() }
        : {}),
    });
  };

  return (
    <div className="space-y-6">
      {/* Identity in the main band, the portrait beside it (dashboard 8/4 split). */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <AdminSection tone="band" title="Identité" className="lg:col-span-8">
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Nom + Prénom (#362): the directory sorts on Nom */}
            <div>
              <label htmlFor="lastName" className={adminLabelClass}>
                Nom *
              </label>
              <input
                type="text"
                id="lastName"
                required
                autoComplete="family-name"
                placeholder={isNew ? 'ex: Szustak' : undefined}
                value={value.lastName}
                onChange={(e) => onChange({ lastName: e.target.value })}
                className={adminInputClass}
              />
            </div>
            <div>
              <label htmlFor="firstName" className={adminLabelClass}>
                Prénom *
              </label>
              <input
                type="text"
                id="firstName"
                required
                autoComplete="given-name"
                placeholder={isNew ? 'ex: Lucien' : undefined}
                value={value.firstName}
                onChange={(e) => onChange({ firstName: e.target.value })}
                className={adminInputClass}
              />
            </div>
            <div>
              <label htmlFor="email" className={adminLabelClass}>
                Email
              </label>
              <input
                type="email"
                id="email"
                autoComplete="email"
                placeholder={isNew ? 'membre@blanmont.be' : undefined}
                value={value.email}
                onChange={(e) => onChange({ email: e.target.value })}
                className={adminInputClass}
              />
            </div>
            <div>
              <label htmlFor="stravaId" className={adminLabelClass}>
                Identifiant Strava
              </label>
              <input
                type="text"
                id="stravaId"
                inputMode="numeric"
                placeholder="ex: 12345678"
                value={value.stravaId}
                onChange={(e) => onChange({ stravaId: e.target.value })}
                className={adminInputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="bio" className={adminLabelClass}>
                Bio &amp; Présentation
              </label>
              <textarea
                id="bio"
                rows={3}
                placeholder={
                  isNew
                    ? 'Quelques mots sur le cycliste, ses allures favorites...'
                    : 'Courte présentation, anecdotes ou parcours du cycliste...'
                }
                value={value.bio}
                onChange={(e) => onChange({ bio: e.target.value })}
                className={adminTextareaClass}
              />
            </div>
          </div>
        </AdminSection>

        <AdminSection
          title="Photo de profil"
          className="lg:col-span-4"
          aside={
            <Link href="/admin/members/photos" className={adminQuietLinkClass}>
              Atelier de cadrage
            </Link>
          }
        >
          <MemberPhotoField
            photoUrl={value.photoUrl}
            photoPosition={value.photoPosition}
            onChange={onChange}
            buildUploadPath={buildUploadPath}
          />
        </AdminSection>
      </div>

      <AdminSection title="Cotisation, licence et sécurité">
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor={id('cotisation')} className={adminLabelClass}>
                Statut Cotisation Annuelle
              </label>
              <Select
                id={id('cotisation')}
                value={value.cotisation2026Status}
                onChange={(e) => changeCotisation(e.target.value as CotisationStatus)}
                className={adminInputClass}
              >
                <option value="pending">En attente de paiement</option>
                <option value="paid">À jour (payée)</option>
                <option value="exempt">Non affilié</option>
                <option value="honorary">Membre d&apos;Honneur</option>
              </Select>
            </div>
            <div>
              <label htmlFor={id('cotisation-date')} className={adminLabelClass}>
                Date de règlement
              </label>
              <input
                id={id('cotisation-date')}
                type="date"
                value={value.cotisation2026PaidAt}
                onChange={(e) => onChange({ cotisation2026PaidAt: e.target.value })}
                aria-describedby={isExpired ? id('cotisation-expired') : undefined}
                className={adminInputClass}
              />
              {isExpired && (
                <p id={id('cotisation-expired')} className="mt-1 text-xs text-ambre-ink dark:text-ambre">
                  Payée pour {cotisationPaidThrough(value.cotisation2026PaidAt)}. Indiquez la date du paiement {season}.
                </p>
              )}
            </div>
            <div>
              <label htmlFor={id('licence')} className={adminLabelClass}>
                N° Licence FFBC
              </label>
              <input
                id={id('licence')}
                type="text"
                placeholder="ex: FFBC-2026-8491"
                value={value.ffbcLicenseNumber}
                onChange={(e) => onChange({ ffbcLicenseNumber: e.target.value })}
                className={adminInputClass}
              />
            </div>
            <div>
              <label htmlFor={id('phone')} className={adminLabelClass}>
                Mobile ou téléphone
              </label>
              <input
                id={id('phone')}
                type="tel"
                autoComplete="tel"
                placeholder="ex: +32 479 12 34 56"
                value={value.phone}
                onChange={(e) => onChange({ phone: e.target.value })}
                className={adminInputClass}
              />
            </div>
          </div>

          {/* Emergency contact: an inset group, the captains read it on the road. */}
          <fieldset className={`${adminInsetClass} space-y-3 p-4`}>
            <legend className="sr-only">Contact d&apos;urgence en peloton</legend>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p aria-hidden="true" className={adminEyebrowClass}>
                Contact d&apos;urgence en peloton
              </p>
              <p className="text-xs text-ink-3 dark:text-snow-3">Accessible aux capitaines</p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor={id('ice-name')} className={adminLabelClass}>
                  Nom du proche
                </label>
                <input
                  id={id('ice-name')}
                  type="text"
                  placeholder="ex: Marie Dupont"
                  value={value.iceContactName}
                  onChange={(e) => onChange({ iceContactName: e.target.value })}
                  className={adminInputClass}
                />
              </div>
              <div>
                <label htmlFor={id('ice-phone')} className={adminLabelClass}>
                  Téléphone d&apos;urgence
                </label>
                <input
                  id={id('ice-phone')}
                  type="tel"
                  placeholder="ex: +32 479 98 76 54"
                  value={value.iceContactPhone}
                  onChange={(e) => onChange({ iceContactPhone: e.target.value })}
                  className={adminInputClass}
                />
              </div>
              <div>
                <label htmlFor={id('ice-relation')} className={adminLabelClass}>
                  Lien de parenté
                </label>
                <input
                  id={id('ice-relation')}
                  type="text"
                  placeholder="ex: Épouse, Parent, Ami"
                  value={value.iceRelationship}
                  onChange={(e) => onChange({ iceRelationship: e.target.value })}
                  className={adminInputClass}
                />
              </div>
            </div>
          </fieldset>

          <div className="sm:max-w-xs">
            <label htmlFor={id('group')} className={adminLabelClass}>
              Groupe habituel d&apos;allure
            </label>
            <Select
              id={id('group')}
              name="preferredGroup"
              value={value.preferredGroup}
              onChange={(e) => onChange({ preferredGroup: e.target.value as CyclingGroup | '' })}
              className={adminInputClass}
            >
              {mode === 'edit' && <option value="">Non défini</option>}
              {PACE_GROUPS.map((g) => (
                <option key={g.id} value={g.id}>
                  {groupFullName(g.id)} ({g.speed})
                </option>
              ))}
            </Select>
          </div>
        </div>
      </AdminSection>

      <AdminSection
        title="Rôles et responsabilités"
        aside={
          <span className="text-xs text-ink-3 dark:text-snow-3">Plusieurs choix possibles</span>
        }
      >
        <MemberRoleSelector roles={value.role} onChange={(role) => onChange({ role })} />
      </AdminSection>
    </div>
  );
}
