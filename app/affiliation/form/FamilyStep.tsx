'use client';

import React from 'react';
import { PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { Button } from '@/app/components/ui/Button';
import { StepperFieldError } from '@/app/components/ui/FormStepper';
import type { AffiliationConfig } from '@/app/types/affiliation';
import { getBrusselsTodayIso } from '@/app/utils/date';
import { DisciplinesInput, FIELD, FieldLabel, HINT, type FamilyMember } from './shared';

interface FamilyStepProps {
  familyFields: AffiliationConfig['familyFields'];
  family: FamilyMember[];
  people: number;
  maxPeople: number;
  fieldErrors: Record<string, string>;
  onUpdateMember: (uid: number, index: number, patch: Partial<FamilyMember>) => void;
  onRemoveMember: (uid: number) => void;
  onAddMember: () => void;
}

export default function FamilyStep({
  familyFields: ff,
  family,
  people,
  maxPeople,
  fieldErrors,
  onUpdateMember,
  onRemoveMember,
  onAddMember,
}: FamilyStepProps): React.ReactElement {
  return (
    <div className="space-y-5">
      {family.length === 0 && (
        <p className="rounded-md border border-dashed border-line bg-paper p-4 text-sm text-ink-2 dark:border-night-line dark:bg-night dark:text-snow-2">
          Vous pouvez continuer directement si vous vous affiliez seul, ou ajouter les autres membres de votre foyer.
        </p>
      )}
      {family.map((m, index) => {
        const base = `aff-family-${index}`;
        const lastNameId = `${base}-lastName`;
        const firstNameId = `${base}-firstName`;
        const birthDateId = `${base}-birthDate`;
        const emailId = `${base}-email`;
        const professionId = `${base}-profession`;

        return (
          <div key={m.uid} className="space-y-4 border-l-2 border-ink pl-4 dark:border-snow-2">
            <div className="flex items-center justify-between gap-3">
              <p className="font-narrow text-sm font-bold uppercase tracking-[0.08em] text-ink dark:text-snow">
                Membre {index + 2}
              </p>
              <Button type="button" variant="ghost" size="sm" onClick={() => onRemoveMember(m.uid)}>
                <TrashIcon className="size-4" aria-hidden="true" />
                Retirer<span className="sr-only"> le membre {index + 2}</span>
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor={lastNameId}>Nom</FieldLabel>
                <input
                  id={lastNameId}
                  name={`family[${index}].lastName`}
                  className={FIELD}
                  required
                  autoComplete="off"
                  maxLength={80}
                  value={m.lastName}
                  aria-invalid={fieldErrors[lastNameId] ? 'true' : 'false'}
                  aria-describedby={fieldErrors[lastNameId] ? `${lastNameId}-error` : undefined}
                  onChange={(e) => onUpdateMember(m.uid, index, { lastName: e.target.value })}
                />
                <StepperFieldError id={`${lastNameId}-error`} message={fieldErrors[lastNameId]} />
              </div>
              <div>
                <FieldLabel htmlFor={firstNameId}>Prénom</FieldLabel>
                <input
                  id={firstNameId}
                  name={`family[${index}].firstName`}
                  className={FIELD}
                  required
                  autoComplete="off"
                  maxLength={80}
                  value={m.firstName}
                  aria-invalid={fieldErrors[firstNameId] ? 'true' : 'false'}
                  aria-describedby={fieldErrors[firstNameId] ? `${firstNameId}-error` : undefined}
                  onChange={(e) => onUpdateMember(m.uid, index, { firstName: e.target.value })}
                />
                <StepperFieldError id={`${firstNameId}-error`} message={fieldErrors[firstNameId]} />
              </div>
              {ff.birthDate.enabled && (
                <div>
                  <FieldLabel htmlFor={birthDateId} setting={ff.birthDate}>
                    {ff.birthDate.label}
                  </FieldLabel>
                  <input
                    id={birthDateId}
                    name={`family[${index}].birthDate`}
                    type="date"
                    className={FIELD}
                    required={ff.birthDate.required}
                    max={getBrusselsTodayIso()}
                    value={m.birthDate}
                    aria-invalid={fieldErrors[birthDateId] ? 'true' : 'false'}
                    aria-describedby={fieldErrors[birthDateId] ? `${birthDateId}-error` : undefined}
                    onChange={(e) => onUpdateMember(m.uid, index, { birthDate: e.target.value })}
                  />
                  <StepperFieldError id={`${birthDateId}-error`} message={fieldErrors[birthDateId]} />
                </div>
              )}
              {ff.email.enabled && (
                <div>
                  <FieldLabel htmlFor={emailId} setting={ff.email}>
                    {ff.email.label}
                  </FieldLabel>
                  <input
                    id={emailId}
                    name={`family[${index}].email`}
                    type="email"
                    className={FIELD}
                    required={ff.email.required}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    maxLength={120}
                    value={m.email}
                    aria-invalid={fieldErrors[emailId] ? 'true' : 'false'}
                    aria-describedby={
                      [ff.email.hint ? `${emailId}-hint` : '', fieldErrors[emailId] ? `${emailId}-error` : '']
                        .filter(Boolean)
                        .join(' ') || undefined
                    }
                    onChange={(e) => onUpdateMember(m.uid, index, { email: e.target.value })}
                  />
                  {ff.email.hint && (
                    <p id={`${emailId}-hint`} className={HINT}>
                      {ff.email.hint}
                    </p>
                  )}
                  <StepperFieldError id={`${emailId}-error`} message={fieldErrors[emailId]} />
                </div>
              )}
              {ff.profession.enabled && (
                <div>
                  <FieldLabel htmlFor={professionId} setting={ff.profession}>
                    {ff.profession.label}
                  </FieldLabel>
                  <input
                    id={professionId}
                    name={`family[${index}].profession`}
                    className={FIELD}
                    required={ff.profession.required}
                    autoComplete="off"
                    maxLength={80}
                    value={m.profession}
                    aria-invalid={fieldErrors[professionId] ? 'true' : 'false'}
                    aria-describedby={fieldErrors[professionId] ? `${professionId}-error` : undefined}
                    onChange={(e) => onUpdateMember(m.uid, index, { profession: e.target.value })}
                  />
                  <StepperFieldError id={`${professionId}-error`} message={fieldErrors[professionId]} />
                </div>
              )}
            </div>
            {ff.disciplines.enabled && (
              <DisciplinesInput
                id={`${base}-disciplines`}
                setting={ff.disciplines}
                value={m.disciplines}
                error={fieldErrors[`${base}-disciplines`]}
                onChange={(next) => onUpdateMember(m.uid, index, { disciplines: next })}
              />
            )}
          </div>
        );
      })}
      {people < maxPeople && (
        <Button type="button" variant="outline" onClick={onAddMember}>
          <PlusIcon className="size-4" aria-hidden="true" />
          Ajouter un membre de la famille
        </Button>
      )}
    </div>
  );
}
