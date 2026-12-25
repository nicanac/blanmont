'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { MagnifyingGlassIcon, PlusIcon } from '@heroicons/react/24/outline';
import { Field } from '@/app/components/ui/Field';
import { SECTION_HEADLINE } from '@/app/components/ui/sectionHeadline';
import type { MissionCard } from '@/app/lib/brevet/catalogue';
import type { HowTo } from '@/app/lib/brevet/howto';
import { searchHowTos } from '@/app/lib/brevet/howto-search';
import { cn } from '@/app/utils/cn';
import { pluralize } from '@/app/utils/format';
import { useCourseKit } from './course-kit';
import { Rich } from './Rich';

/** « Comment faire… »: the answer to one question, without riding the mission again. */
export function HowToList({
  entries,
  placeholder = 'maillot, QR code, agenda…',
  className = 'mx-auto max-w-7xl px-4 pt-16 sm:px-6 sm:pt-24 lg:px-8',
  onNone,
}: {
  entries: readonly HowTo[];
  placeholder?: string;
  className?: string;
  /** What to try when no answer holds the words. */
  onNone: React.ReactNode;
}): React.ReactElement {
  const { cards } = useCourseKit();
  const [query, setQuery] = useState('');
  const found = searchHowTos(query, entries);
  return (
    <section id="comment" aria-labelledby="comment-titre" className={cn('scroll-mt-20', className)}>
      <div className="grid gap-x-14 gap-y-8 lg:grid-cols-12">
        <div className="lg:sticky lg:top-24 lg:col-span-4 lg:self-start">
          <h2 id="comment-titre" className={SECTION_HEADLINE}>
            Comment faire…
          </h2>
          <p className="mt-3 text-base leading-relaxed text-ink-2 dark:text-snow-2">La réponse courte, le jour où vous en avez besoin.</p>
          <div className="mt-6">
            <Field
              label="Que voulez-vous faire ?"
              type="search"
              placeholder={placeholder}
              icon={MagnifyingGlassIcon}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoComplete="off"
            />
            <p className="mt-2 text-sm text-ink-3 dark:text-snow-3" role="status">
              {query.trim() && pluralize(found.length, 'réponse')}
            </p>
          </div>
        </div>
        <div className="lg:col-span-8">
          {found.length === 0 ? (
            <p className="border-t border-ink py-6 text-base leading-relaxed dark:border-snow-3">
              Rien sous ce mot. {onNone}
            </p>
          ) : (
            <ul className="border-t border-ink dark:border-snow-3">
              {found.map((h) => (
                <Entry key={h.id} howto={h} mission={cards.find((m) => m.id === h.mission)} open={query.trim() !== '' && found.length <= 2} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

function Entry({ howto, mission, open }: { howto: HowTo; mission?: MissionCard; open: boolean }): React.ReactElement {
  const { hrefOf } = useCourseKit();
  return (
    <li className="border-b border-line dark:border-night-line">
      {/* The key opens the entry when the search leaves one or two of them. */}
      <details key={String(open)} open={open} className="group" id={`comment-${howto.id}`}>
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-4 py-3 text-base font-bold hover:text-brand-strong [&::-webkit-details-marker]:hidden dark:hover:text-brand-soft">
          <span className="min-w-0 flex-1">{howto.ask}</span>
          <PlusIcon className="size-5 shrink-0 text-ink-3 transition-transform duration-200 ease-plot group-open:rotate-45 dark:text-snow-3" aria-hidden="true" />
        </summary>
        <div className="max-w-[64ch] pb-5">
          <p className="text-base leading-relaxed text-ink-2 dark:text-snow-2">
            <Rich text={howto.answer} />
          </p>
          <p className="mt-2 flex flex-wrap gap-x-6 text-sm font-semibold">
            <Link href={howto.href} className="inline-flex min-h-11 items-center text-brand-strong underline-offset-4 hover:underline dark:text-brand-soft">
              Ouvrir : {howto.page}
            </Link>
            {mission && (
              <a href={hrefOf(mission.id)} className="inline-flex min-h-11 items-center text-ink-2 underline-offset-4 hover:underline dark:text-snow-2">
                S’entraîner, {mission.minutes} min
              </a>
            )}
          </p>
        </div>
      </details>
    </li>
  );
}
