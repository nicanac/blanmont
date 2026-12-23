'use server';

import { getSessionUser } from '../lib/auth/session';
import { isReviewYear } from '../lib/year-review';
import { loadYearReview } from '@/app/annee/[year]/load-review';

/**
 * Names of the Carré Vert podium of a season, by rank order. The year page is public and cached
 * for everyone, so its HTML carries no name: a signed-in member's browser asks for them here.
 * Null for a visitor or an unknown season.
 */
export async function getYearPodiumNamesAction(year: number): Promise<string[] | null> {
  if (!(await getSessionUser())) return null;
  if (!isReviewYear(String(year))) return null;
  const review = await loadYearReview(year);
  return review.podium.map((p) => p.name);
}
