'use client';

import React, { useDeferredValue, useId, useState } from 'react';
import Link from 'next/link';
import { MagnifyingGlassIcon } from '@heroicons/react/20/solid';
import { MemberAvatar } from '@/app/components/ui/MemberAvatar';
import { fieldClass, labelClass } from '@/app/components/ui/Field';
import { PHOTO_WIDTH } from '@/app/lib/cloudinary-url';
import type { MessageContact } from '@/app/lib/messages/model';
import { cn } from '@/app/utils/cn';

/** Accents and case ignored: « helene » finds « Hélène ». */
const fold = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Search box over the club's members; each result opens the conversation with that member. */
export default function ContactPicker({
  contacts,
}: {
  contacts: MessageContact[];
}): React.ReactElement {
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);
  const inputId = useId();
  const statusId = useId();

  const needle = fold(deferred.trim());
  const results = needle ? contacts.filter((c) => fold(c.name).includes(needle)) : contacts;

  return (
    <div>
      <label htmlFor={inputId} className={labelClass}>
        Rechercher un membre
      </label>
      <div className="relative">
        <MagnifyingGlassIcon
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
          aria-hidden="true"
        />
        <input
          id={inputId}
          type="search"
          autoComplete="off"
          enterKeyHint="search"
          placeholder="Prénom ou nom"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-describedby={statusId}
          className={cn(fieldClass, 'pl-9')}
        />
      </div>
      <p
        id={statusId}
        role="status"
        className="mt-2 text-xs tabular-nums text-ink-3 dark:text-snow-3"
      >
        {results.length === 0
          ? 'Aucun membre ne correspond.'
          : `${results.length} membre${results.length > 1 ? 's' : ''}`}
      </p>

      {results.length > 0 && (
        <ul className="mt-3 divide-y divide-line rounded-md border border-line bg-white dark:divide-night-line dark:border-night-line dark:bg-night-2">
          {results.map((c, i) => (
            <li key={c.id} className="row-rise" style={{ '--i': i } as React.CSSProperties}>
              <Link
                href={`/messages/${c.id}`}
                className="group flex items-center gap-3 px-4 py-3 text-sm font-semibold text-ink transition-colors duration-150 hover:bg-paper-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand dark:text-snow dark:hover:bg-night-3"
              >
                <MemberAvatar
                  name={c.name}
                  photoUrl={c.photoUrl}
                  width={PHOTO_WIDTH.avatar}
                  sizes="36px"
                  className="size-9 shrink-0 text-xs transition-transform duration-300 ease-(--ease-stamp) group-hover:scale-110 group-active:scale-100"
                />
                <span className="truncate">{c.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
