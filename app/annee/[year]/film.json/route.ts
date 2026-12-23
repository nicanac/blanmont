import { NextResponse } from 'next/server';
import { isReviewYear } from '@/app/lib/year-review';
import { toFilmData } from '@/app/lib/year-film';
import { loadYearReview } from '../load-review';

/** Rebuilt hourly, like the year page it feeds. */
export const revalidate = 3600;

/**
 * The film's data for a season: exactly what the public page /annee/[year] is given.
 * Read by `scripts/year-film-video.ts` to render the same film to MP4.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ year: string }> }): Promise<NextResponse> {
  const { year } = await params;
  if (!isReviewYear(year)) return NextResponse.json({ error: 'Saison introuvable' }, { status: 404 });
  return NextResponse.json(toFilmData(await loadYearReview(Number(year))));
}
