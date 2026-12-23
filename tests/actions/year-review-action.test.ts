import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getYearPodiumNamesAction } from '@/app/actions/year-review';
import { getSessionUser } from '@/app/lib/auth/session';
import { loadYearReview } from '@/app/annee/[year]/load-review';
import { GET } from '@/app/annee/[year]/film.json/route';
import { buildYearReview } from '@/app/lib/year-review';
import { seasonFixture } from '../lib/year-review-fixture';

vi.mock('@/app/lib/auth/session', () => ({ getSessionUser: vi.fn() }));
vi.mock('@/app/annee/[year]/load-review', () => ({ loadYearReview: vi.fn() }));

const review = buildYearReview(seasonFixture(2026));

describe('the names of a season’s podium', () => {
  beforeEach(() => {
    vi.mocked(getSessionUser).mockReset();
    vi.mocked(loadYearReview).mockReset().mockResolvedValue(review);
  });

  it('are refused to a visitor, before anything is read', async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    expect(await getYearPodiumNamesAction(2026)).toBeNull();
    expect(loadYearReview).not.toHaveBeenCalled();
  });

  it('go to a signed-in member', async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: 'm1' } as never);
    expect(await getYearPodiumNamesAction(2026)).toEqual(review.podium.map((p) => p.name));
    expect(await getYearPodiumNamesAction(1900)).toBeNull();
  });

  it('are not in the public film data', async () => {
    const res = await GET(new Request('http://localhost/annee/2026/film.json'), { params: Promise.resolve({ year: '2026' }) });
    const body = await res.text();
    for (const p of review.podium) expect(body).not.toContain(p.name);
  });
});
