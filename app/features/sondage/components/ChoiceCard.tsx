import React from 'react';

/** Selectable card shared by the slot checkboxes and the group radios. */
export default function ChoiceCard({
  type,
  name,
  checked,
  onChange,
  title,
  detail,
}: {
  type: 'checkbox' | 'radio';
  name: string;
  checked: boolean;
  onChange: () => void;
  title: string;
  detail: string;
}): React.ReactElement {
  return (
    <label
      className={`flex min-h-[44px] cursor-pointer flex-col gap-1 rounded-md border p-2.5 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand has-disabled:cursor-not-allowed has-disabled:opacity-60 sm:p-3 ${
        checked
          ? 'border-brand bg-brand-tint dark:border-brand-soft dark:bg-brand/15'
          : 'border-line bg-white hover:border-line-strong dark:border-night-line dark:bg-night-2 dark:hover:border-snow-3'
      }`}
    >
      <span className="flex items-center gap-2.5">
        <input
          type={type}
          name={name}
          checked={checked}
          onChange={onChange}
          className="size-[18px] shrink-0 cursor-pointer accent-brand focus-visible:outline-none"
        />
        <span className="text-sm leading-snug text-ink dark:text-snow">{title}</span>
      </span>
      <span className="text-xs leading-snug text-ink-3 sm:text-sm dark:text-snow-3">{detail}</span>
    </label>
  );
}
