import React from 'react';
import type { YearVideoFile } from '@/app/lib/year-video';
import { frenchDay } from '@/app/lib/year-review';

/**
 * The season's video, first thing under the page header. It never starts by itself: it has sound
 * and weighs several megabytes. What it shows is told in text in the season's detail below.
 */
export default function YearVideo({ year, video }: { year: number; video: YearVideoFile }): React.ReactElement {
  return (
    <section id="film" aria-label={`Le film de la saison ${year}`} className="scroll-mt-20 sm:px-6 sm:pt-10">
      <figure className="mx-auto max-w-6xl">
        <video
          src={video.src}
          poster={video.poster}
          width={video.width}
          height={video.height}
          controls
          playsInline
          preload="metadata"
          aria-label={`Film de la saison ${year}, ${video.seconds} secondes`}
          aria-describedby="film-note"
          className="aspect-video h-auto w-full border-y border-line bg-night object-cover sm:rounded-lg sm:border dark:border-night-line"
        >
          <a href={video.src}>Télécharger le film de la saison {year}</a>
        </video>
        <figcaption id="film-note" className="px-4 pt-3 text-sm tabular-nums text-ink-3 sm:px-0 dark:text-snow-3">
          {video.seconds} secondes, avec le son et sans paroles. Chiffres arrêtés au {frenchDay(video.figuresAsOf)} {year}, détaillés
          ci-dessous.
        </figcaption>
      </figure>
    </section>
  );
}
