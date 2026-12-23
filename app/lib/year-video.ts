/** A season told as a finished video, served from `public/films/`. */
export interface YearVideoFile {
  src: string;
  poster: string;
  width: number;
  height: number;
  seconds: number;
  /** Day its figures were read from the season: a video does not follow later changes. */
  figuresAsOf: string;
}

/**
 * Seasons that have a video. A replaced video takes a new file name, so no browser keeps the old
 * one. How it is made: docs/year-film.md.
 */
const YEAR_VIDEOS: Readonly<Record<number, YearVideoFile>> = {
  2026: {
    src: '/films/annee-2026-v1.mp4',
    poster: '/films/annee-2026-v1.jpg',
    width: 1920,
    height: 1080,
    seconds: 52,
    figuresAsOf: '2026-12-23',
  },
};

export function yearVideo(year: number): YearVideoFile | null {
  return YEAR_VIDEOS[year] ?? null;
}
