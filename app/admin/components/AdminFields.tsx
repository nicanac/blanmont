'use client';

import React, { useId, useRef, useState } from 'react';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import {
  adminCheckboxClass,
  adminInputClass,
  adminLabelClass,
  adminTextareaClass,
} from './admin-field-classes';
import { Select, type SelectProps } from '@/app/components/ui/Select';

/**
 * Shared form pieces of the back-office (design-system/components/Input): a white field with a
 * 1px hairline, narrow uppercase label, route-red focus ring, red-accent checkbox and one styled
 * file picker. Every admin form uses these classes, so labels, fills, radii and sizes match.
 */
export { adminInputClass, adminLabelClass, adminCheckboxClass, adminTextareaClass };

export interface AdminFieldProps {
  /** id of the wrapper (guided tours target it). */
  id?: string;
  label: string;
  /** id of the control: the label points at it. */
  htmlFor: string;
  required?: boolean;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  className?: string;
  /** The control: an input, select, textarea or AdminFileInput. */
  children: React.ReactNode;
}

/** Label + control + optional hint or error line. */
export function AdminField({
  id,
  label,
  htmlFor,
  required,
  hint,
  error,
  className,
  children,
}: AdminFieldProps): React.ReactElement {
  return (
    <div id={id} className={className}>
      <label htmlFor={htmlFor} className={adminLabelClass}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      {children}
      {hint && !error && <p className="mt-1.5 text-xs text-ink-3 dark:text-snow-3">{hint}</p>}
      {error && (
        <p role="alert" className="mt-1.5 text-xs font-semibold text-brand-strong dark:text-brand-soft">
          {error}
        </p>
      )}
    </div>
  );
}

export const AdminInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => <input ref={ref} className={cn(adminInputClass, className)} {...props} />
);
AdminInput.displayName = 'AdminInput';

export const AdminTextarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cn(adminTextareaClass, className)} {...props} />
));
AdminTextarea.displayName = 'AdminTextarea';

/** The admin dropdown: the shared searchable `Select` in the admin field skin. */
export function AdminSelect({ className, ...props }: SelectProps): React.ReactElement {
  return <Select className={cn(adminInputClass, className)} {...props} />;
}

export interface AdminCheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: React.ReactNode;
  hint?: React.ReactNode;
}

/** Checkbox with its label, red accent (never the browser blue). */
export function AdminCheckbox({ label, hint, id, className, ...props }: AdminCheckboxProps): React.ReactElement {
  const generated = useId();
  const inputId = id ?? generated;
  return (
    <div className={cn('flex items-start gap-3', className)}>
      <input id={inputId} type="checkbox" className={cn(adminCheckboxClass, 'mt-0.5')} {...props} />
      <label htmlFor={inputId} className="cursor-pointer text-sm text-ink dark:text-snow">
        {label}
        {hint && <span className="mt-0.5 block text-xs text-ink-3 dark:text-snow-3">{hint}</span>}
      </label>
    </div>
  );
}

export interface AdminFileInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'> {
  /** Text of the picker button. */
  buttonLabel?: string;
  /** Shown while no file is chosen. */
  emptyLabel?: string;
  className?: string;
}

/**
 * The one file picker: a secondary button and the chosen file name in French, instead of the
 * browser's « Choose File · No file chosen ». The native input stays in the DOM (focusable,
 * keyboard operable) and keeps its onChange / accept / multiple behaviour.
 */
export function AdminFileInput({
  buttonLabel = 'Choisir un fichier',
  emptyLabel = 'Aucun fichier choisi',
  className,
  id,
  onChange,
  ...props
}: AdminFileInputProps): React.ReactElement {
  const generated = useId();
  const inputId = id ?? generated;
  const [names, setNames] = useState<string>('');
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className={cn('flex flex-wrap items-center gap-3', className)}>
      <input
        {...props}
        ref={inputRef}
        id={inputId}
        type="file"
        className="peer sr-only"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          setNames(files.length > 1 ? `${files.length} fichiers choisis` : (files[0]?.name ?? ''));
          onChange?.(event);
        }}
      />
      <label
        htmlFor={inputId}
        className={cn(
          buttonVariants({ variant: 'admin-secondary', size: 'sm' }),
          'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand',
          props.disabled && 'pointer-events-none opacity-50'
        )}
      >
        {buttonLabel}
      </label>
      <span className="min-w-0 truncate text-xs text-ink-3 dark:text-snow-3" aria-live="polite">
        {names || emptyLabel}
      </span>
    </div>
  );
}
