'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircleIcon } from '@heroicons/react/24/outline';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import { adminBandClass, adminBandTitleClass, adminPanelHeadClass } from '@/app/admin/components/admin-ui';
import { cn } from '@/app/utils/cn';
import AddTraceLinkStep from './AddTraceLinkStep';
import AddTraceForm from './AddTraceForm';
import type { TraceLinkPrefill } from '../trace-link';

type Step =
  | { kind: 'link' }
  | { kind: 'form'; prefill: TraceLinkPrefill | null; fallbackLink?: string }
  | { kind: 'done'; id: string; name: string };

/**
 * « Ajouter un parcours », link first: (1) paste the trace link, (2) check and complete the
 * prefilled form, (3) open, edit or add the next one. Manual entry stays one click away.
 */
export default function AddTraceFlow(): React.ReactElement {
  const [step, setStep] = useState<Step>({ kind: 'link' });
  // The last link typed, shown again when the admin comes back to change it.
  const [lastUrl, setLastUrl] = useState('');
  // Remounts the form for every new prefill, so its fields start from the new values.
  const [formKey, setFormKey] = useState(0);

  if (step.kind === 'link') {
    return (
      <AddTraceLinkStep
        initialUrl={lastUrl}
        onPrefilled={(prefill) => {
          setLastUrl(prefill.url);
          setFormKey((k) => k + 1);
          setStep({ kind: 'form', prefill });
        }}
        onSkip={(url) => {
          if (url) setLastUrl(url);
          setFormKey((k) => k + 1);
          setStep({ kind: 'form', prefill: null, fallbackLink: url });
        }}
      />
    );
  }

  if (step.kind === 'form') {
    return (
      <AddTraceForm
        key={formKey}
        prefill={step.prefill}
        fallbackLink={step.fallbackLink}
        onChangeLink={() => setStep({ kind: 'link' })}
        onCreated={({ id, name }) => setStep({ kind: 'done', id, name })}
      />
    );
  }

  return (
    <AddTraceDone
      id={step.id}
      name={step.name}
      onAddAnother={() => {
        setLastUrl('');
        setStep({ kind: 'link' });
      }}
    />
  );
}

function AddTraceDone({
  id,
  name,
  onAddAnother,
}: {
  id: string;
  name: string;
  onAddAnother: () => void;
}): React.ReactElement {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);

  return (
    <section className={adminBandClass} aria-labelledby="add-trace-done-title">
      <div className={cn(adminPanelHeadClass, 'px-5 py-4')}>
        <h2 id="add-trace-done-title" ref={headingRef} tabIndex={-1} className={cn(adminBandTitleClass, 'outline-none')}>
          Parcours ajouté
        </h2>
      </div>
      <div className="p-5 sm:p-6">
        <div className="flex items-start gap-3 rounded-md border border-vert/30 bg-vert-tint px-4 py-3 dark:bg-vert/15">
          <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-vert-strong dark:text-vert-vif" aria-hidden="true" />
          <p className="text-sm font-semibold text-vert-strong dark:text-vert-vif">
            « {name} » est dans le catalogue des parcours.
          </p>
        </div>
        <div className="action-row mt-5 flex flex-wrap gap-3">
          <Link href={`/traces/${id}`} className={buttonVariants({ variant: 'admin-primary', size: 'sm' })}>
            Voir la fiche
          </Link>
          <Link href={`/admin/traces/${id}/edit`} className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}>
            Modifier
          </Link>
          <Button type="button" variant="admin-secondary" size="sm" onClick={onAddAnother}>
            Ajouter un autre parcours
          </Button>
          <Link href="/admin/traces" className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}>
            Retour à la bibliothèque
          </Link>
        </div>
      </div>
    </section>
  );
}
