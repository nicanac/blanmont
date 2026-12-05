import * as React from 'react';
import { cn } from '@/app/utils/cn';

/**
 * The one field of member and public forms (login, auth, join, search, checkout): white field on
 * `rule`, `night-3` by night, brand caret and focus ring, 16 px text below `sm` so iOS Safari does
 * not zoom the page on focus. Use `fieldClass` for a `<textarea>`, or as the `className` of the searchable `Select` (ui/Select.tsx), which replaces every native `<select>`.
 */
export const fieldClass =
  'block min-h-11 w-full rounded-md border border-line bg-white px-3 py-2 text-base text-ink caret-brand placeholder:text-ink-3 transition-colors duration-150 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-brand-strong sm:text-sm dark:border-night-line dark:bg-night-3 dark:text-snow dark:placeholder:text-snow-3';

/** Label of a field: narrow uppercase, always visible (a placeholder never stands in for it). */
export const labelClass =
  'mb-1.5 block font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-2 dark:text-snow-2';

export interface FieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'id'> {
  /** French label printed above the field. */
  label: string;
  id?: string;
  /** Help line under the field. */
  hint?: string;
  /** Error line under the field; also marks it invalid. */
  error?: string;
  /** Leading icon (heroicon), decorative. */
  icon?: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  /** Control laid over the right end of the field (a show/hide password button). */
  trailing?: React.ReactNode;
}

/** Label + input (+ icon, hint, error) wired together. */
export const Field = React.forwardRef<HTMLInputElement, FieldProps>(function Field(
  { label, id, hint, error, icon: Icon, trailing, className, ...props },
  ref
) {
  const autoId = React.useId();
  const inputId = id ?? autoId;
  const describedBy = [hint ? `${inputId}-hint` : '', error ? `${inputId}-error` : '']
    .filter(Boolean)
    .join(' ');

  return (
    <div>
      <label htmlFor={inputId} className={labelClass}>
        {label}
      </label>
      <div className="relative">
        {Icon && (
          <Icon
            className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-ink-3 dark:text-snow-3"
            aria-hidden
          />
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={cn(fieldClass, Icon && 'pl-10', trailing && 'pr-12', className)}
          {...props}
        />
        {trailing && <div className="absolute right-0 top-0 flex h-full items-center">{trailing}</div>}
      </div>
      {hint && (
        <p id={`${inputId}-hint`} className="mt-1.5 text-xs text-ink-3 dark:text-snow-3">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${inputId}-error`} role="alert" className="mt-1.5 text-xs font-semibold text-brand-strong dark:text-brand-soft">
          {error}
        </p>
      )}
    </div>
  );
});

export default Field;
