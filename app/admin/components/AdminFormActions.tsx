import React from 'react';
import Link from 'next/link';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';

export interface AdminFormActionsProps {
  /** Verb first, French: « Enregistrer », « Créer l’article ». Uppercase comes from the Button. */
  submitLabel: string;
  isSubmitting?: boolean;
  submitDisabled?: boolean;
  /** id of the submit button (guided tours target it). */
  submitId?: string;
  /** Label while submitting, e.g. « Enregistrement… ». */
  submittingLabel?: string;
  cancelHref: string;
  cancelLabel?: string;
  className?: string;
  /** Extra controls aligned on the left (a delete button). */
  children?: React.ReactNode;
}

/**
 * Save bar of every admin form: one primary (submit) and a secondary cancel link, same height,
 * case and radius everywhere (the shared Button variants).
 */
export default function AdminFormActions({
  submitLabel,
  isSubmitting = false,
  submitDisabled = false,
  submitId,
  submittingLabel = 'Enregistrement…',
  cancelHref,
  cancelLabel = 'Annuler',
  className,
  children,
}: AdminFormActionsProps): React.ReactElement {
  return (
    <div
      className={cn(
        'flex flex-col-reverse gap-3 border-t border-line pt-5 dark:border-night-line sm:flex-row sm:items-center sm:justify-between',
        className
      )}
    >
      <div className="flex items-center gap-2">{children}</div>
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
        <Link href={cancelHref} className={buttonVariants({ variant: 'admin-secondary' })}>
          {cancelLabel}
        </Link>
        <Button id={submitId} type="submit" variant="admin-primary" isLoading={isSubmitting} disabled={submitDisabled}>
          {isSubmitting ? submittingLabel : submitLabel}
        </Button>
      </div>
    </div>
  );
}
