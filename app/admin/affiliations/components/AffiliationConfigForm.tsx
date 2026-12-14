'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  ArrowDownIcon,
  ArrowTopRightOnSquareIcon,
  ArrowUpIcon,
  PlusIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';
import AdminSection from '@/app/admin/components/AdminSection';
import AdminFormActions from '@/app/admin/components/AdminFormActions';
import {
  AdminCheckbox,
  AdminField,
  AdminInput,
  AdminSelect,
  AdminTextarea,
  adminCheckboxClass,
} from '@/app/admin/components/AdminFields';
import { Button } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import {
  AFFILIATION_FAMILY_FIELD_KEYS,
  AFFILIATION_FIELD_KEYS,
  type AffiliationConfig,
  type AffiliationFieldSetting,
  type AffiliationQuestion,
  type AffiliationQuestionType,
  type AffiliationTariffKind,
} from '@/app/types/affiliation';
import { MAX_PEOPLE_LIMIT, MAX_QUESTIONS, defaultTariffs, formatIban, newQuestionId } from '@/app/lib/affiliation/config';
import { TARIFF_KIND_LABELS } from '@/app/lib/affiliation/status';
import { saveAffiliationConfigAction } from '../actions';

/** What each field of the bulletin asks, for the admin (the label the public sees is editable). */
const FIELD_HELP: Record<string, string> = {
  civility: 'Madame, Mademoiselle ou Monsieur',
  address: 'Rue et numéro, boîte, code postal, commune',
  province: 'Province de résidence',
  birthDate: 'Fixe le tarif moins de 16 ans et l’accord parental',
  profession: 'Texte libre',
  phone: 'Numéro fixe',
  mobile: 'Numéro mobile, repris comme téléphone du membre',
  emergencyPhone: 'Repris comme contact d’urgence (ICE) du membre',
  disciplines: 'Route et/ou VTT',
  membershipType: 'Membre ou membre sympathisant (tarif sympathisant)',
  ffbcNumber: 'Toujours exigé d’un membre sympathisant',
  email: 'Adresse e-mail du membre de la famille',
};

const TARIFF_ORDER: AffiliationTariffKind[] = ['single', 'youth', 'supporter', 'family'];

const QUESTION_TYPES: { value: AffiliationQuestionType; label: string }[] = [
  { value: 'text', label: 'Réponse libre' },
  { value: 'checkbox', label: 'Case à cocher' },
  { value: 'select', label: 'Liste de choix' },
];

interface FieldRowsProps<K extends string> {
  idPrefix: string;
  keys: readonly K[];
  values: Record<K, AffiliationFieldSetting>;
  onChange: (key: K, next: AffiliationFieldSetting) => void;
}

/** One row per field: public label, help line, shown, required. A hidden field cannot be required. */
function FieldRows<K extends string>({ idPrefix, keys, values, onChange }: FieldRowsProps<K>): React.ReactElement {
  return (
    <ul className="divide-y divide-line border-y border-line dark:divide-night-line dark:border-night-line">
      {keys.map((key) => {
        const s = values[key];
        const base = `${idPrefix}-${key}`;
        return (
          <li key={key} className={cn('grid gap-3 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto] lg:items-start', !s.enabled && 'opacity-70')}>
            <AdminField label="Libellé affiché" htmlFor={`${base}-label`} hint={FIELD_HELP[key]}>
              <AdminInput
                id={`${base}-label`}
                value={s.label}
                maxLength={80}
                required
                onChange={(e) => onChange(key, { ...s, label: e.target.value })}
              />
            </AdminField>
            <AdminField label="Aide sous le champ" htmlFor={`${base}-hint`}>
              <AdminInput
                id={`${base}-hint`}
                value={s.hint ?? ''}
                maxLength={240}
                placeholder="Facultatif"
                onChange={(e) => onChange(key, { ...s, hint: e.target.value || undefined })}
              />
            </AdminField>
            <div className="flex gap-5 lg:flex-col lg:gap-2 lg:pt-7">
              <AdminCheckbox
                id={`${base}-enabled`}
                label="Affiché"
                checked={s.enabled}
                onChange={(e) => onChange(key, { ...s, enabled: e.target.checked, required: e.target.checked && s.required })}
              />
              <AdminCheckbox
                id={`${base}-required`}
                label="Obligatoire"
                checked={s.required}
                disabled={!s.enabled}
                onChange={(e) => onChange(key, { ...s, required: e.target.checked })}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default function AffiliationConfigForm({ initialConfig }: { initialConfig: AffiliationConfig }): React.ReactElement {
  const router = useRouter();
  const [config, setConfig] = useState<AffiliationConfig>(initialConfig);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const update = (patch: Partial<AffiliationConfig>): void => {
    setConfig((c) => ({ ...c, ...patch }));
    setDirty(true);
  };

  const setQuestion = (index: number, next: AffiliationQuestion): void =>
    update({ questions: config.questions.map((q, i) => (i === index ? next : q)) });

  const moveQuestion = (index: number, delta: -1 | 1): void => {
    const target = index + delta;
    if (target < 0 || target >= config.questions.length) return;
    const list = [...config.questions];
    [list[index], list[target]] = [list[target], list[index]];
    update({ questions: list });
  };

  const handleSubmit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    // A question keeps the id it got when added, so renaming it keeps the answers already received.
    const questions = config.questions.map((q) => ({
      ...q,
      options: q.type === 'select' ? (q.options ?? []).map((o) => o.trim()).filter(Boolean) : undefined,
    }));
    const res = await saveAffiliationConfigAction({ ...config, questions });
    setSaving(false);
    if (!res.success) {
      setError(res.error);
      toast.error(res.error);
      return;
    }
    setConfig(res.config);
    setDirty(false);
    toast.success(`Formulaire ${res.config.season} enregistré.`);
    router.refresh();
  };

  const seasonTariffsOutdated = !config.tariffs.single.description.includes(String(config.season));

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate={false}>
      <AdminPageHeader
        variant="compact"
        backHref="/admin/affiliations"
        backLabel="Affiliations"
        title={`Formulaire d’affiliation ${config.season}`}
        description="Ce que voit un nouveau membre sur la page publique /affiliation : saison, champs, tarifs, maillot, paiement et questions."
        actions={[
          {
            label: 'Voir la page publique',
            href: '/affiliation',
            external: true,
            icon: ArrowTopRightOnSquareIcon,
            variant: 'secondary',
          },
        ]}
      />

      <AdminSection title="Saison et ouverture" description="Fermé, la page publique l’annonce et n’accepte aucun bulletin.">
        <div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <AdminField label="Saison" htmlFor="aff-season" required>
            <AdminInput
              id="aff-season"
              type="number"
              inputMode="numeric"
              min={2024}
              max={2100}
              required
              value={config.season}
              onChange={(e) => update({ season: Number(e.target.value) })}
              className="tabular-nums"
            />
          </AdminField>
          <AdminField label="Titre de la page" htmlFor="aff-title" required>
            <AdminInput id="aff-title" value={config.title} maxLength={120} required onChange={(e) => update({ title: e.target.value })} />
          </AdminField>
          <AdminField label="Introduction" htmlFor="aff-intro" className="sm:col-span-2">
            <AdminTextarea id="aff-intro" rows={3} maxLength={1500} value={config.intro} onChange={(e) => update({ intro: e.target.value })} />
          </AdminField>
          <AdminCheckbox
            id="aff-open"
            className="sm:col-span-2"
            label={`Accepter les bulletins ${config.season}`}
            hint="Décochez pour fermer les inscriptions sans perdre le réglage."
            checked={config.open}
            onChange={(e) => update({ open: e.target.checked })}
          />
        </div>
      </AdminSection>

      <AdminSection
        title="Affilié principal"
        description="Prénom, nom et e-mail sont toujours demandés. Les autres champs se montrent, se cachent et se renomment ici."
      >
        <FieldRows
          idPrefix="aff-field"
          keys={AFFILIATION_FIELD_KEYS}
          values={config.fields}
          onChange={(key, next) => update({ fields: { ...config.fields, [key]: next } })}
        />
      </AdminSection>

      <AdminSection title="Membres de la famille" description="Prénom et nom sont toujours demandés pour chaque membre ajouté.">
        <AdminField
          label="Personnes par bulletin"
          htmlFor="aff-max-people"
          hint="Affilié principal compris. Au-delà, la famille remplit un deuxième bulletin."
          className="mb-4 max-w-56"
        >
          <AdminInput
            id="aff-max-people"
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_PEOPLE_LIMIT}
            value={config.maxPeople}
            onChange={(e) => update({ maxPeople: Number(e.target.value) })}
            className="tabular-nums"
          />
        </AdminField>
        <FieldRows
          idPrefix="aff-family"
          keys={AFFILIATION_FAMILY_FIELD_KEYS}
          values={config.familyFields}
          onChange={(key, next) => update({ familyFields: { ...config.familyFields, [key]: next } })}
        />
      </AdminSection>

      <AdminSection
        title="Cotisations"
        description="Le formulaire calcule une estimation : plusieurs personnes → tarif famille ; une personne → sympathisant, moins de 16 ans ou membre unique. Le trésorier confirme le total."
        aside={
          seasonTariffsOutdated ? (
            <Button
              type="button"
              variant="admin-secondary"
              size="sm"
              onClick={() => update({ tariffs: defaultTariffs(config.season) })}
            >
              Reprendre les textes {config.season}
            </Button>
          ) : undefined
        }
      >
        <div className="mb-5 grid gap-4 sm:grid-cols-2">
          <AdminField label="Âge du tarif jeune" htmlFor="aff-youth-age" hint={`Moins de ${config.youthAge} ans au 31 décembre ${config.season}.`}>
            <AdminInput
              id="aff-youth-age"
              type="number"
              inputMode="numeric"
              min={1}
              max={30}
              value={config.youthAge}
              onChange={(e) => update({ youthAge: Number(e.target.value) })}
              className="tabular-nums"
            />
          </AdminField>
          <AdminField label="Âge de l’accord parental" htmlFor="aff-minor-age" hint={`Un parent autorise l’affiliation des moins de ${config.minorAge} ans.`}>
            <AdminInput
              id="aff-minor-age"
              type="number"
              inputMode="numeric"
              min={1}
              max={30}
              value={config.minorAge}
              onChange={(e) => update({ minorAge: Number(e.target.value) })}
              className="tabular-nums"
            />
          </AdminField>
        </div>

        <ul className="divide-y divide-line border-y border-line dark:divide-night-line dark:border-night-line">
          {TARIFF_ORDER.map((kind) => {
            const t = config.tariffs[kind];
            const setTariff = (patch: Partial<typeof t>): void =>
              update({ tariffs: { ...config.tariffs, [kind]: { ...t, ...patch } } });
            return (
              <li key={kind} className={cn('grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_9rem]', !t.enabled && 'opacity-70')}>
                <div className="space-y-3">
                  <AdminCheckbox
                    id={`aff-tariff-${kind}-enabled`}
                    label={<strong className="font-bold">{TARIFF_KIND_LABELS[kind]}</strong>}
                    checked={t.enabled}
                    onChange={(e) => setTariff({ enabled: e.target.checked })}
                  />
                  <AdminField label="Intitulé" htmlFor={`aff-tariff-${kind}-label`}>
                    <AdminInput id={`aff-tariff-${kind}-label`} value={t.label} maxLength={120} onChange={(e) => setTariff({ label: e.target.value })} />
                  </AdminField>
                  <AdminField label="Ce qui est compris" htmlFor={`aff-tariff-${kind}-desc`}>
                    <AdminTextarea
                      id={`aff-tariff-${kind}-desc`}
                      rows={2}
                      maxLength={600}
                      value={t.description}
                      onChange={(e) => setTariff({ description: e.target.value })}
                    />
                  </AdminField>
                </div>
                <div className="space-y-3">
                  <AdminField label={kind === 'family' ? 'Base (€)' : 'Montant (€)'} htmlFor={`aff-tariff-${kind}-amount`}>
                    <AdminInput
                      id={`aff-tariff-${kind}-amount`}
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step={0.01}
                      value={t.amount}
                      onChange={(e) => setTariff({ amount: Number(e.target.value) })}
                      className="tabular-nums"
                    />
                  </AdminField>
                  {kind === 'family' && (
                    <AdminField label="Par membre en plus (€)" htmlFor="aff-tariff-family-extra">
                      <AdminInput
                        id="aff-tariff-family-extra"
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step={0.01}
                        value={t.perExtraMember ?? 0}
                        onChange={(e) => setTariff({ perExtraMember: Number(e.target.value) })}
                        className="tabular-nums"
                      />
                    </AdminField>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </AdminSection>

      <div className="grid gap-6 lg:grid-cols-2">
        <AdminSection title="Maillot" description="Option ajoutée au total, un maillot par membre au plus.">
          <div className="space-y-4">
            <AdminCheckbox
              id="aff-jersey-enabled"
              label="Proposer le maillot sur le bulletin"
              checked={config.jersey.enabled}
              onChange={(e) => update({ jersey: { ...config.jersey, enabled: e.target.checked } })}
            />
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem]">
              <AdminField label="Libellé" htmlFor="aff-jersey-label">
                <AdminInput
                  id="aff-jersey-label"
                  value={config.jersey.label}
                  maxLength={80}
                  onChange={(e) => update({ jersey: { ...config.jersey, label: e.target.value } })}
                />
              </AdminField>
              <AdminField label="Prix (€)" htmlFor="aff-jersey-price">
                <AdminInput
                  id="aff-jersey-price"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={0.01}
                  value={config.jersey.price}
                  onChange={(e) => update({ jersey: { ...config.jersey, price: Number(e.target.value) } })}
                  className="tabular-nums"
                />
              </AdminField>
            </div>
            <AdminField label="Note" htmlFor="aff-jersey-note">
              <AdminTextarea
                id="aff-jersey-note"
                rows={2}
                maxLength={300}
                value={config.jersey.note}
                onChange={(e) => update({ jersey: { ...config.jersey, note: e.target.value } })}
              />
            </AdminField>
          </div>
        </AdminSection>

        <AdminSection title="Paiement" description="Montré après l’envoi, avec le total estimé.">
          <div className="space-y-4">
            <AdminField label="Bénéficiaire" htmlFor="aff-beneficiary">
              <AdminInput
                id="aff-beneficiary"
                value={config.payment.beneficiary}
                maxLength={70}
                onChange={(e) => update({ payment: { ...config.payment, beneficiary: e.target.value } })}
              />
            </AdminField>
            <AdminField label="IBAN" htmlFor="aff-iban" hint="Vide : aucun compte n’est affiché.">
              <AdminInput
                id="aff-iban"
                value={formatIban(config.payment.iban)}
                maxLength={42}
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => update({ payment: { ...config.payment, iban: e.target.value.replace(/\s+/g, '').toUpperCase() } })}
                className="tabular-nums"
              />
            </AdminField>
            <AdminField label="Consigne" htmlFor="aff-payment-note">
              <AdminTextarea
                id="aff-payment-note"
                rows={2}
                maxLength={300}
                value={config.payment.note}
                onChange={(e) => update({ payment: { ...config.payment, note: e.target.value } })}
              />
            </AdminField>
          </div>
        </AdminSection>
      </div>

      <AdminSection
        title="Questions supplémentaires"
        description="Ajoutées en fin de bulletin. Les réponses s’affichent sur la demande."
        aside={
          <Button
            type="button"
            variant="admin-secondary"
            size="sm"
            disabled={config.questions.length >= MAX_QUESTIONS}
            onClick={() =>
              update({ questions: [...config.questions, { id: newQuestionId('question'), label: '', type: 'text', required: false }] })
            }
          >
            <PlusIcon className="size-4" aria-hidden="true" />
            Ajouter une question
          </Button>
        }
      >
        {config.questions.length === 0 ? (
          <p className="text-sm text-ink-3 dark:text-snow-3">
            Aucune question. Exemple : « Comment avez-vous connu le club ? » ou « Taille de maillot ».
          </p>
        ) : (
          <ol className="divide-y divide-line border-y border-line dark:divide-night-line dark:border-night-line">
            {config.questions.map((q, index) => {
              const base = `aff-q-${index}`;
              return (
                <li key={q.id} className="grid gap-3 py-4 lg:grid-cols-[minmax(0,1.4fr)_12rem_auto]">
                  <AdminField label={`Question ${index + 1}`} htmlFor={`${base}-label`} required>
                    <AdminInput
                      id={`${base}-label`}
                      value={q.label}
                      maxLength={160}
                      required
                      onChange={(e) => setQuestion(index, { ...q, label: e.target.value })}
                    />
                  </AdminField>
                  <AdminField label="Type de réponse" htmlFor={`${base}-type`}>
                    <AdminSelect
                      id={`${base}-type`}
                      value={q.type}
                      onValueChange={(value) => setQuestion(index, { ...q, type: value as AffiliationQuestionType })}
                    >
                      {QUESTION_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </AdminSelect>
                  </AdminField>
                  <div className="flex items-end gap-1 lg:pb-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Monter la question ${index + 1}`}
                      disabled={index === 0}
                      onClick={() => moveQuestion(index, -1)}
                    >
                      <ArrowUpIcon className="size-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Descendre la question ${index + 1}`}
                      disabled={index === config.questions.length - 1}
                      onClick={() => moveQuestion(index, 1)}
                    >
                      <ArrowDownIcon className="size-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Supprimer la question ${index + 1}`}
                      onClick={() => update({ questions: config.questions.filter((_, i) => i !== index) })}
                    >
                      <TrashIcon className="size-4 text-brand-strong dark:text-brand-soft" aria-hidden="true" />
                    </Button>
                  </div>
                  <AdminField label="Aide" htmlFor={`${base}-hint`} className="lg:col-span-2">
                    <AdminInput
                      id={`${base}-hint`}
                      value={q.hint ?? ''}
                      maxLength={240}
                      placeholder="Facultatif"
                      onChange={(e) => setQuestion(index, { ...q, hint: e.target.value || undefined })}
                    />
                  </AdminField>
                  <div className="flex items-center lg:pt-6">
                    <label className="flex cursor-pointer items-center gap-2 text-sm text-ink dark:text-snow">
                      <input
                        type="checkbox"
                        className={adminCheckboxClass}
                        checked={q.required}
                        onChange={(e) => setQuestion(index, { ...q, required: e.target.checked })}
                      />
                      Obligatoire
                    </label>
                  </div>
                  {q.type === 'select' && (
                    <AdminField
                      label="Choix proposés"
                      htmlFor={`${base}-options`}
                      hint="Un choix par ligne, deux au moins."
                      className="lg:col-span-3"
                    >
                      <AdminTextarea
                        id={`${base}-options`}
                        rows={3}
                        value={(q.options ?? []).join('\n')}
                        onChange={(e) => setQuestion(index, { ...q, options: e.target.value.split('\n') })}
                      />
                    </AdminField>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </AdminSection>

      <AdminSection title="Accord" description="Case à cocher obligatoire avant l’envoi.">
        <AdminField label="Texte de l’accord" htmlFor="aff-consent" required>
          <AdminTextarea
            id="aff-consent"
            rows={2}
            maxLength={800}
            required
            value={config.consentText}
            onChange={(e) => update({ consentText: e.target.value })}
          />
        </AdminField>
      </AdminSection>

      {error && (
        <p role="alert" className="text-sm font-semibold text-brand-strong dark:text-brand-soft">
          {error}
        </p>
      )}

      <div className="sticky bottom-0 z-10 bg-paper pb-4 dark:bg-night">
        <AdminFormActions
          submitLabel={dirty ? 'Enregistrer le formulaire' : 'Formulaire enregistré'}
          submitDisabled={!dirty}
          isSubmitting={saving}
          cancelHref="/admin/affiliations"
          cancelLabel="Retour aux demandes"
        />
      </div>
    </form>
  );
}
