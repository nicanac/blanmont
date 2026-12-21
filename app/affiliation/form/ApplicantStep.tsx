'use client';

import React from 'react';
import { labelClass } from '@/app/components/ui/Field';
import { StepperFieldError } from '@/app/components/ui/FormStepper';
import { cn } from '@/app/utils/cn';
import { CIVILITY_LABELS } from '@/app/lib/affiliation/status';
import type { AffiliationCivility, AffiliationConfig } from '@/app/types/affiliation';
import { getBrusselsTodayIso } from '@/app/utils/date';
import {
  ApplicantTextField,
  BELGIAN_PROVINCES,
  HINT,
  PILL,
  PILL_IDLE,
  PILL_SELECTED,
  type Applicant,
} from './shared';

interface ApplicantStepProps {
  fields: AffiliationConfig['fields'];
  applicant: Applicant;
  fieldErrors: Record<string, string>;
  onChange: <K extends keyof Applicant>(key: K, value: Applicant[K]) => void;
}

export default function ApplicantStep({
  fields: f,
  applicant,
  fieldErrors,
  onChange,
}: ApplicantStepProps): React.ReactElement {
  return (
    <div className="space-y-4">
      {f.civility.enabled && (
        <fieldset
          id="aff-applicant-civility"
          tabIndex={-1}
          aria-invalid={fieldErrors['aff-applicant-civility'] ? 'true' : 'false'}
          aria-describedby={
            fieldErrors['aff-applicant-civility'] ? 'aff-applicant-civility-error' : undefined
          }
          className="focus:outline-none"
        >
          <legend className={cn(labelClass, 'flex flex-wrap items-baseline gap-x-2 gap-y-0.5')}>
            <span>
              {f.civility.label}
              {f.civility.required && <span aria-hidden="true"> *</span>}
            </span>
            {!f.civility.required && (
              <span className="font-normal normal-case tracking-normal text-ink-3 dark:text-snow-3">
                Facultatif
              </span>
            )}
          </legend>
          <div className="grid max-w-md grid-cols-3 gap-2">
            {(Object.keys(CIVILITY_LABELS) as AffiliationCivility[]).map((c) => {
              const selected = applicant.civility === c;
              return (
                <label key={c} className={cn(PILL, selected ? PILL_SELECTED : PILL_IDLE)}>
                  <input
                    type="radio"
                    name="civility"
                    className="sr-only"
                    required={f.civility.required}
                    checked={selected}
                    onChange={() => onChange('civility', c)}
                  />
                  <span>{CIVILITY_LABELS[c]}</span>
                </label>
              );
            })}
          </div>
          <StepperFieldError
            id="aff-applicant-civility-error"
            message={fieldErrors['aff-applicant-civility']}
          />
        </fieldset>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <ApplicantTextField
          fieldKey="lastName"
          setting={{ enabled: true, required: true, label: 'Nom' }}
          value={applicant.lastName}
          error={fieldErrors['aff-applicant-lastName']}
          onChange={(v) => onChange('lastName', v)}
          inputProps={{ autoComplete: 'family-name', maxLength: 80, placeholder: 'ex. : Dupont', enterKeyHint: 'next' }}
        />
        <ApplicantTextField
          fieldKey="firstName"
          setting={{ enabled: true, required: true, label: 'Prénom' }}
          value={applicant.firstName}
          error={fieldErrors['aff-applicant-firstName']}
          onChange={(v) => onChange('firstName', v)}
          inputProps={{ autoComplete: 'given-name', maxLength: 80, placeholder: 'ex. : Jean', enterKeyHint: 'next' }}
        />
        <ApplicantTextField
          fieldKey="email"
          setting={{ enabled: true, required: true, label: 'E-mail' }}
          value={applicant.email}
          error={fieldErrors['aff-applicant-email']}
          onChange={(v) => onChange('email', v)}
          inputProps={{
            type: 'email',
            autoComplete: 'email',
            autoCorrect: 'off',
            autoCapitalize: 'none',
            spellCheck: false,
            maxLength: 120,
            placeholder: 'ex. : jean.dupont@email.be',
            enterKeyHint: 'next',
          }}
        />
        <ApplicantTextField
          fieldKey="birthDate"
          setting={f.birthDate}
          value={applicant.birthDate}
          error={fieldErrors['aff-applicant-birthDate']}
          onChange={(v) => onChange('birthDate', v)}
          inputProps={{ type: 'date', autoComplete: 'bday', max: getBrusselsTodayIso() }}
        />
      </div>

      {f.address.enabled && (
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_7rem]">
          <ApplicantTextField
            fieldKey="street"
            setting={f.address}
            value={applicant.street}
            error={fieldErrors['aff-applicant-street']}
            onChange={(v) => onChange('street', v)}
            inputProps={{ autoComplete: 'address-line1', maxLength: 120, enterKeyHint: 'next' }}
            labelOverride="Rue et numéro"
          />
          <ApplicantTextField
            fieldKey="box"
            setting={{ ...f.address, required: false, hint: undefined }}
            value={applicant.box}
            error={fieldErrors['aff-applicant-box']}
            onChange={(v) => onChange('box', v)}
            inputProps={{ autoComplete: 'address-line2', maxLength: 10, enterKeyHint: 'next' }}
            labelOverride="Boîte"
          />
          <div className="grid gap-4 sm:col-span-2 sm:grid-cols-[8rem_minmax(0,1fr)]">
            <ApplicantTextField
              fieldKey="postalCode"
              setting={{ ...f.address, hint: undefined }}
              value={applicant.postalCode}
              error={fieldErrors['aff-applicant-postalCode']}
              onChange={(v) => onChange('postalCode', v)}
              inputProps={{ autoComplete: 'postal-code', inputMode: 'numeric', maxLength: 10, enterKeyHint: 'next' }}
              labelOverride="Code postal"
            />
            <ApplicantTextField
              fieldKey="city"
              setting={{ ...f.address, hint: undefined }}
              value={applicant.city}
              error={fieldErrors['aff-applicant-city']}
              onChange={(v) => onChange('city', v)}
              inputProps={{ autoComplete: 'address-level2', maxLength: 80, enterKeyHint: 'next' }}
              labelOverride="Commune"
            />
          </div>
          {f.address.hint && <p className={cn(HINT, 'sm:col-span-2')}>{f.address.hint}</p>}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {f.province.enabled && (
          <>
            <ApplicantTextField
              fieldKey="province"
              setting={f.province}
              value={applicant.province}
              error={fieldErrors['aff-applicant-province']}
              onChange={(v) => onChange('province', v)}
              inputProps={{ autoComplete: 'address-level1', list: 'aff-provinces', maxLength: 60, enterKeyHint: 'next' }}
            />
            <datalist id="aff-provinces">
              {BELGIAN_PROVINCES.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </>
        )}
        <ApplicantTextField
          fieldKey="profession"
          setting={f.profession}
          value={applicant.profession}
          error={fieldErrors['aff-applicant-profession']}
          onChange={(v) => onChange('profession', v)}
          inputProps={{ autoComplete: 'organization-title', maxLength: 80, enterKeyHint: 'next' }}
        />
        <ApplicantTextField
          fieldKey="mobile"
          setting={f.mobile}
          value={applicant.mobile}
          error={fieldErrors['aff-applicant-mobile']}
          onChange={(v) => onChange('mobile', v)}
          inputProps={{ type: 'tel', autoComplete: 'mobile tel', maxLength: 25, placeholder: 'ex. : +32 470 12 34 56', enterKeyHint: 'next' }}
        />
        <ApplicantTextField
          fieldKey="phone"
          setting={f.phone}
          value={applicant.phone}
          error={fieldErrors['aff-applicant-phone']}
          onChange={(v) => onChange('phone', v)}
          inputProps={{ type: 'tel', autoComplete: 'home tel', maxLength: 25, enterKeyHint: 'next' }}
        />
        <ApplicantTextField
          fieldKey="emergencyPhone"
          setting={f.emergencyPhone}
          value={applicant.emergencyPhone}
          error={fieldErrors['aff-applicant-emergencyPhone']}
          onChange={(v) => onChange('emergencyPhone', v)}
          inputProps={{ type: 'tel', autoComplete: 'off', maxLength: 25, enterKeyHint: 'next' }}
        />
      </div>
    </div>
  );
}
