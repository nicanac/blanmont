'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRightIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  PaperAirplaneIcon,
} from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import { Button } from '@/app/components/ui/Button';
import { CONTACT_TOPICS, contactTopicLabel } from '@/app/constants/contact';
import { CreateContactRequestSchema } from '@/app/lib/validation';
import type { ContactRequestTopic } from '@/app/types';

type FieldName = 'fullName' | 'email' | 'phone' | 'subject' | 'message';

type FormValues = {
  fullName: string;
  email: string;
  phone: string;
  topic: ContactRequestTopic;
  subject: string;
  message: string;
  website: string;
};

type FieldErrors = Partial<Record<FieldName, string>>;

const INITIAL_VALUES: FormValues = {
  fullName: '',
  email: '',
  phone: '',
  topic: 'general',
  subject: '',
  message: '',
  website: '',
};

const FIELD_ORDER: FieldName[] = ['fullName', 'email', 'phone', 'subject', 'message'];

const inputClassName =
  'ign-field w-full min-h-[48px] rounded-md border border-line bg-white px-3.5 py-2.5 text-base text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand caret-brand dark:border-night-line dark:bg-night dark:text-snow dark:placeholder:text-snow-3';

function validateSingleField(field: FieldName, values: FormValues): string | undefined {
  const fieldSchema = CreateContactRequestSchema.shape[field];
  const parsed = fieldSchema.safeParse(values[field]);
  if (parsed.success) return undefined;
  return parsed.error.issues[0]?.message;
}

export default function ContactForm(): React.ReactElement {
  const uid = useId();
  const headingId = `${uid}-heading`;
  const emailHintId = `${uid}-email-hint`;
  const messageHintId = `${uid}-message-hint`;
  const liveId = `${uid}-live`;

  const [values, setValues] = useState<FormValues>(INITIAL_VALUES);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [dirtyFields, setDirtyFields] = useState<Partial<Record<FieldName, boolean>>>({});
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState<{
    fullName: string;
    email: string;
    topic: ContactRequestTopic;
    subject: string;
  } | null>(null);

  const fullNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const successRef = useRef<HTMLDivElement>(null);

  const fieldRefs: Record<
    FieldName,
    React.RefObject<HTMLInputElement | HTMLTextAreaElement | null>
  > = {
    fullName: fullNameRef,
    email: emailRef,
    phone: phoneRef,
    subject: subjectRef,
    message: messageRef,
  };

  useEffect(() => {
    if (submittedRecord) {
      successRef.current?.focus();
    }
  }, [submittedRecord]);

  const handleFieldChange = (field: FieldName, nextValue: string): void => {
    const nextValues = { ...values, [field]: nextValue };
    setValues(nextValues);
    setDirtyFields((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
    setServerError(null);

    if (errors[field]) {
      const nextErr = validateSingleField(field, nextValues);
      if (!nextErr) {
        setErrors((prev) => {
          const copy = { ...prev };
          delete copy[field];
          return copy;
        });
      }
    }
  };

  const handleFieldBlur = (field: FieldName): void => {
    if (!dirtyFields[field]) return;
    const err = validateSingleField(field, values);
    setErrors((prev) => {
      if (!err) {
        if (!prev[field]) return prev;
        const copy = { ...prev };
        delete copy[field];
        return copy;
      }
      return { ...prev, [field]: err };
    });
    if (err) {
      setLiveAnnouncement(err);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    setServerError(null);

    const parsed = CreateContactRequestSchema.safeParse(values);
    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as FieldName | undefined;
        if (key && FIELD_ORDER.includes(key) && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      setDirtyFields({
        fullName: true,
        email: true,
        phone: true,
        subject: true,
        message: true,
      });

      const firstInvalid = FIELD_ORDER.find((name) => Boolean(nextErrors[name]));
      if (firstInvalid) {
        fieldRefs[firstInvalid].current?.focus();
        const count = Object.keys(nextErrors).length;
        setLiveAnnouncement(
          `${count} ${count > 1 ? 'champs nécessitent' : 'champ nécessite'} une correction : ${nextErrors[firstInvalid]}`
        );
      }
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || data.error) {
        if (data.fieldErrors && typeof data.fieldErrors === 'object') {
          const apiErrors: FieldErrors = {};
          for (const key of FIELD_ORDER) {
            const firstMsg = Array.isArray(data.fieldErrors[key])
              ? data.fieldErrors[key][0]
              : undefined;
            if (typeof firstMsg === 'string') {
              apiErrors[key] = firstMsg;
            }
          }
          if (Object.keys(apiErrors).length > 0) {
            setErrors(apiErrors);
            const firstInvalid = FIELD_ORDER.find((name) => Boolean(apiErrors[name]));
            if (firstInvalid) fieldRefs[firstInvalid].current?.focus();
          }
        }
        const msg =
          typeof data.error === 'string'
            ? data.error
            : 'Impossible d’envoyer votre message pour le moment.';
        setServerError(msg);
        setLiveAnnouncement(msg);
        toast.error(msg);
        return;
      }

      setSubmittedRecord({
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        topic: parsed.data.topic,
        subject: parsed.data.subject,
      });
      setLiveAnnouncement('Votre message a bien été transmis au comité du club.');
      toast.success('Message transmis au comité du club.');
    } catch {
      const msg = 'Erreur réseau lors de l’envoi. Veuillez réessayer.';
      setServerError(msg);
      setLiveAnnouncement(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submittedRecord) {
    return (
      <div
        ref={successRef}
        role="status"
        tabIndex={-1}
        className="corner-ticks rounded-md border border-line bg-white p-8 sm:p-10 focus:outline-none dark:border-night-line dark:bg-night-2"
      >
        <div className="flex items-start gap-4">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-md border border-vert/25 bg-vert-tint text-vert-strong dark:border-vert-vif/30 dark:bg-vert/15 dark:text-vert-vif">
            <CheckCircleIcon className="size-6" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-2">
            <p className="font-narrow text-xs font-bold uppercase tracking-[0.12em] text-vert-strong dark:text-vert-vif">
              Message enregistré
            </p>
            <h2 className="font-wide text-2xl font-extrabold uppercase leading-tight text-ink dark:text-snow">
              Merci {submittedRecord.fullName}
            </h2>
            <p className="max-w-[58ch] text-base leading-relaxed text-ink-2 dark:text-snow-2">
              Votre demande concernant « {submittedRecord.subject} » (
              {contactTopicLabel(submittedRecord.topic)}) a bien été transmise au secrétariat du
              club. Nous vous répondrons à l’adresse{' '}
              <strong className="font-semibold text-ink dark:text-snow">
                {submittedRecord.email}
              </strong>
              .
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-line pt-6 dark:border-night-line">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setSubmittedRecord(null);
              setValues(INITIAL_VALUES);
              setErrors({});
              setDirtyFields({});
              setLiveAnnouncement('');
            }}
          >
            Envoyer un autre message
          </Button>
          <Link
            href="/rejoindre"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-brand px-5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white transition-colors hover:bg-brand-strong"
          >
            Réserver une sortie d&apos;essai
            <ArrowRightIcon className="size-4" aria-hidden="true" />
          </Link>
          <Link
            href="/calendrier"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-line px-4 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:bg-paper-2 dark:border-night-line dark:text-snow dark:hover:bg-night-3"
          >
            Voir le calendrier
          </Link>
        </div>
      </div>
    );
  }

  const errorId = (field: FieldName): string => `${uid}-${field}-error`;
  const describedBy = (field: FieldName, hintId?: string): string | undefined => {
    const ids: string[] = [];
    if (hintId) ids.push(hintId);
    if (errors[field]) ids.push(errorId(field));
    return ids.length > 0 ? ids.join(' ') : undefined;
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby={headingId}
      className="rounded-md border border-line bg-white p-6 sm:p-10 dark:border-night-line dark:bg-night-2"
    >
      <div className="border-b border-line pb-5 dark:border-night-line">
        <h2
          id={headingId}
          className="font-semiwide text-xl font-extrabold uppercase leading-tight text-ink sm:text-2xl dark:text-snow"
        >
          Écrire au comité du club
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-2 dark:text-snow-2">
          Les champs marqués d’un astérisque (<span aria-hidden="true" className="text-brand">*</span>
          <span className="sr-only">obligatoire</span>) sont requis.
        </p>
      </div>

      {/* Single polite live region for form-level and blur announcements */}
      <div id={liveId} aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      {serverError && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-md border border-brand/40 bg-brand-tint px-4 py-3 text-sm text-brand-strong dark:border-brand/40 dark:bg-brand/15 dark:text-brand-soft"
        >
          <ExclamationCircleIcon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      )}

      {/* Honeypot field hidden from keyboard and assistive technology */}
      <div className="sr-only" aria-hidden="true">
        <label htmlFor={`${uid}-website`}>Site web</label>
        <input
          id={`${uid}-website`}
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={values.website}
          onChange={(e) => setValues((prev) => ({ ...prev, website: e.target.value }))}
        />
      </div>

      <div className="mt-7 space-y-6">
        {/* Full Name */}
        <div className="flex flex-col">
          <label
            htmlFor={`${uid}-fullName`}
            className="mb-1.5 font-narrow text-xs font-bold uppercase tracking-[0.09em] text-ink dark:text-snow"
          >
            Nom et prénom <span aria-hidden="true" className="text-brand">*</span>
          </label>
          <input
            ref={fullNameRef}
            id={`${uid}-fullName`}
            name="fullName"
            type="text"
            required
            minLength={2}
            maxLength={120}
            autoComplete="name"
            enterKeyHint="next"
            aria-invalid={errors.fullName ? 'true' : 'false'}
            aria-describedby={describedBy('fullName')}
            value={values.fullName}
            onChange={(e) => handleFieldChange('fullName', e.target.value)}
            onBlur={() => handleFieldBlur('fullName')}
            placeholder="Ex. Jean Dupont"
            className={inputClassName}
          />
          {errors.fullName && (
            <p
              id={errorId('fullName')}
              className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-brand-strong dark:text-brand-soft"
            >
              <ExclamationCircleIcon className="size-4 shrink-0" aria-hidden="true" />
              <span>Erreur&nbsp;: {errors.fullName}</span>
            </p>
          )}
        </div>

        {/* Email */}
        <div className="flex flex-col">
          <label
            htmlFor={`${uid}-email`}
            className="mb-1 font-narrow text-xs font-bold uppercase tracking-[0.09em] text-ink dark:text-snow"
          >
            Adresse e-mail <span aria-hidden="true" className="text-brand">*</span>
          </label>
          <span id={emailHintId} className="mb-1.5 text-xs text-ink-3 dark:text-snow-3">
            Format&nbsp;: prenom@domaine.be
          </span>
          <input
            ref={emailRef}
            id={`${uid}-email`}
            name="email"
            type="email"
            required
            maxLength={160}
            autoComplete="email"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="next"
            aria-invalid={errors.email ? 'true' : 'false'}
            aria-describedby={describedBy('email', emailHintId)}
            value={values.email}
            onChange={(e) => handleFieldChange('email', e.target.value)}
            onBlur={() => handleFieldBlur('email')}
            placeholder="Ex. jean.dupont@exemple.be"
            className={inputClassName}
          />
          {errors.email && (
            <p
              id={errorId('email')}
              className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-brand-strong dark:text-brand-soft"
            >
              <ExclamationCircleIcon className="size-4 shrink-0" aria-hidden="true" />
              <span>Erreur&nbsp;: {errors.email}</span>
            </p>
          )}
        </div>

        {/* Phone (optional) */}
        <div className="flex flex-col">
          <label
            htmlFor={`${uid}-phone`}
            className="mb-1.5 font-narrow text-xs font-bold uppercase tracking-[0.09em] text-ink dark:text-snow"
          >
            Téléphone <span className="font-sans font-normal normal-case tracking-normal text-ink-3 dark:text-snow-3">(optionnel)</span>
          </label>
          <input
            ref={phoneRef}
            id={`${uid}-phone`}
            name="phone"
            type="tel"
            maxLength={40}
            autoComplete="tel"
            inputMode="tel"
            enterKeyHint="next"
            aria-invalid={errors.phone ? 'true' : 'false'}
            aria-describedby={describedBy('phone')}
            value={values.phone}
            onChange={(e) => handleFieldChange('phone', e.target.value)}
            onBlur={() => handleFieldBlur('phone')}
            placeholder="Ex. +32 470 12 34 56"
            className={inputClassName}
          />
          {errors.phone && (
            <p
              id={errorId('phone')}
              className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-brand-strong dark:text-brand-soft"
            >
              <ExclamationCircleIcon className="size-4 shrink-0" aria-hidden="true" />
              <span>Erreur&nbsp;: {errors.phone}</span>
            </p>
          )}
        </div>

        {/* Topic (2-5 exclusive options => visible native radio group) */}
        <fieldset className="space-y-2.5">
          <legend className="font-narrow text-xs font-bold uppercase tracking-[0.09em] text-ink dark:text-snow">
            Sujet de votre demande <span aria-hidden="true" className="text-brand">*</span>
          </legend>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {CONTACT_TOPICS.map((topic) => {
              const checked = values.topic === topic.id;
              const radioId = `${uid}-topic-${topic.id}`;
              return (
                <label
                  key={topic.id}
                  htmlFor={radioId}
                  className={`flex min-h-[48px] cursor-pointer items-start gap-3 rounded-md border p-3.5 transition-colors ${
                    checked
                      ? 'border-brand bg-brand-tint/40 dark:bg-brand/15'
                      : 'border-line bg-paper hover:border-ink/40 dark:border-night-line dark:bg-night dark:hover:border-snow-3'
                  }`}
                >
                  <input
                    id={radioId}
                    type="radio"
                    name="topic"
                    value={topic.id}
                    checked={checked}
                    onChange={() => setValues((prev) => ({ ...prev, topic: topic.id }))}
                    className="mt-0.5 size-4 shrink-0 accent-brand"
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-ink dark:text-snow">
                      {topic.label}
                    </span>
                    <span className="mt-0.5 block text-xs text-ink-3 dark:text-snow-3">
                      {topic.hint}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* Subject */}
        <div className="flex flex-col">
          <label
            htmlFor={`${uid}-subject`}
            className="mb-1.5 font-narrow text-xs font-bold uppercase tracking-[0.09em] text-ink dark:text-snow"
          >
            Objet <span aria-hidden="true" className="text-brand">*</span>
          </label>
          <input
            ref={subjectRef}
            id={`${uid}-subject`}
            name="subject"
            type="text"
            required
            minLength={3}
            maxLength={140}
            enterKeyHint="next"
            aria-invalid={errors.subject ? 'true' : 'false'}
            aria-describedby={describedBy('subject')}
            value={values.subject}
            onChange={(e) => handleFieldChange('subject', e.target.value)}
            onBlur={() => handleFieldBlur('subject')}
            placeholder="Ex. Renseignement sur l’allure du groupe GR2"
            className={inputClassName}
          />
          {errors.subject && (
            <p
              id={errorId('subject')}
              className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-brand-strong dark:text-brand-soft"
            >
              <ExclamationCircleIcon className="size-4 shrink-0" aria-hidden="true" />
              <span>Erreur&nbsp;: {errors.subject}</span>
            </p>
          )}
        </div>

        {/* Message */}
        <div className="flex flex-col">
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <label
              htmlFor={`${uid}-message`}
              className="font-narrow text-xs font-bold uppercase tracking-[0.09em] text-ink dark:text-snow"
            >
              Votre message <span aria-hidden="true" className="text-brand">*</span>
            </label>
            <span className="font-narrow text-xs tabular-nums text-ink-3 dark:text-snow-3">
              {values.message.length}&nbsp;/&nbsp;2&nbsp;000
            </span>
          </div>
          <span id={messageHintId} className="mb-1.5 text-xs text-ink-3 dark:text-snow-3">
            10 caractères minimum
          </span>
          <textarea
            ref={messageRef}
            id={`${uid}-message`}
            name="message"
            rows={5}
            required
            minLength={10}
            maxLength={2000}
            aria-invalid={errors.message ? 'true' : 'false'}
            aria-describedby={describedBy('message', messageHintId)}
            value={values.message}
            onChange={(e) => handleFieldChange('message', e.target.value)}
            onBlur={() => handleFieldBlur('message')}
            placeholder="Décrivez votre question ou votre demande…"
            className={`${inputClassName} min-h-[140px] resize-y`}
          />
          {errors.message && (
            <p
              id={errorId('message')}
              className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-brand-strong dark:text-brand-soft"
            >
              <ExclamationCircleIcon className="size-4 shrink-0" aria-hidden="true" />
              <span>Erreur&nbsp;: {errors.message}</span>
            </p>
          )}
        </div>

        {/* Submit */}
        <div className="border-t border-line pt-6 dark:border-night-line">
          <Button
            type="submit"
            variant="default"
            size="lg"
            isLoading={isSubmitting}
            rightIcon={PaperAirplaneIcon}
            className="w-full sm:w-auto"
          >
            {isSubmitting ? 'Envoi en cours…' : 'Envoyer le message'}
          </Button>
        </div>
      </div>
    </form>
  );
}
