'use client';

import React, { useEffect, useRef } from 'react';
import { PhoneIcon } from '@heroicons/react/24/outline';
import { CHAPTERS } from './data';

const LINK_SELECTOR = 'a[data-chapter]';

function setCurrent(nav: HTMLElement, id: string | null): void {
  nav.querySelectorAll<HTMLAnchorElement>(LINK_SELECTOR).forEach((link) => {
    const active = link.dataset.chapter === id;
    link.classList.toggle('target-current', active);
    if (active) {
      link.setAttribute('aria-current', 'location');
      // Keep the active chapter visible in the horizontal strip on phones,
      // without scrolling the page itself.
      const strip = link.parentElement;
      if (strip && strip.scrollWidth > strip.clientWidth) {
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        strip.scrollTo({ left: link.offsetLeft - 16, behavior: reduce ? 'auto' : 'smooth' });
      }
    } else {
      link.removeAttribute('aria-current');
    }
  });
}

/**
 * Sticky table of contents of the charter. The chapter crossing the middle of
 * the viewport is the current one, marked by class and `aria-current`.
 * Native `scroll-target-group` was tried and dropped: with chapters this tall,
 * Chrome marked the next chapter while the previous one still filled the screen.
 * A 112 call button stays in reach on every screen.
 */
export default function ChapterNav(): React.ReactElement {
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;

    const sections = CHAPTERS.map((c) => document.getElementById(c.id)).filter(
      (el): el is HTMLElement => el !== null
    );
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setCurrent(nav, entry.target.id);
        });
      },
      { rootMargin: '-45% 0px -50% 0px', threshold: 0 }
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  return (
    <nav
      ref={navRef}
      aria-label="Chapitres de la charte"
      className="sticky top-16 z-30 border-b border-line bg-paper dark:border-night-line dark:bg-night"
    >
      <div className="mx-auto flex max-w-7xl items-stretch gap-2 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 flex-1 items-stretch gap-1 overflow-x-auto scrollbar-none">
          {CHAPTERS.map((chapter, index) => (
            <a
              key={chapter.id}
              href={`#${chapter.id}`}
              data-chapter={chapter.id}
              className="group relative inline-flex min-h-12 shrink-0 items-center gap-2 px-3 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 transition-colors hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand dark:text-snow-3 dark:hover:text-snow [&.target-current]:text-ink dark:[&.target-current]:text-snow"
            >
              <span className="tabular-nums text-ink-3 group-[.target-current]:text-brand-strong dark:text-snow-3 dark:group-[.target-current]:text-brand-soft">
                {String(index + 1).padStart(2, '0')}
              </span>
              {chapter.label}
              {/* The current chapter is underlined in route red, not only coloured. */}
              <span
                aria-hidden="true"
                className="absolute inset-x-3 bottom-0 h-0.5 origin-left scale-x-0 bg-brand transition-transform duration-300 ease-(--ease-plot) group-hover:scale-x-50 group-[.target-current]:scale-x-100 motion-reduce:transition-none"
              />
            </a>
          ))}
        </div>
        <a
          href="tel:112"
          aria-label="Appeler le 112"
          className="my-2 inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-md border border-brand px-3 font-narrow text-sm font-bold tracking-[0.06em] text-brand-strong tabular-nums transition-[background-color,color,translate] hover:bg-brand hover:text-white dark:text-brand-soft dark:hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand active:translate-y-px"
        >
          <PhoneIcon className="size-4" aria-hidden="true" />
          112
        </a>
      </div>
      {/* Reading progress along the top edge, in ink: the red underline stays for the current chapter. */}
      <div aria-hidden="true" className="securite-progress absolute inset-x-0 top-0 h-0.5 bg-ink-3 dark:bg-snow-3" />
    </nav>
  );
}
