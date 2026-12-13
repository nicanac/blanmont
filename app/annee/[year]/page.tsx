import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRightIcon, CalendarDaysIcon } from '@heroicons/react/24/outline';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import EmptyState from '@/app/components/ui/EmptyState';
import {
  getAllFeedback,
  getCalendarEvents,
  getLeaderboardEntries,
  getMembers,
  getTraces,
} from '@/app/lib/firebase';
import { getAllAttendance } from '@/app/lib/firebase/attendance';
import { getAllRides, getAllVotes } from '@/app/lib/firebase/saturday-ride';
import { buildYearReview, isReviewYear, withGpsCourses } from '@/app/lib/year-review';
import { garminRideTracks } from '@/app/lib/garmin-ride-tracks';
import YearReviewView from './YearReviewView';

/** The season changes at most once a weekend: rebuilt hourly, like the other club pages. */
export const revalidate = 3600;

type Props = { params: Promise<{ year: string }> };

const nf = new Intl.NumberFormat('fr-BE');

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { year } = await params;
  if (!isReviewYear(year)) return { title: 'Saison introuvable' };
  return {
    // Starts with the page's H1 (WCAG 2.4.2); the layout template appends the club name.
    title: `L’année ${year}`,
    description: `La saison ${year} du CC Saint-Martin Blanmont en une feuille : sorties, kilomètres à plusieurs, records, Carré Vert et parcours préférés, tracés comme un plan de lignes au départ de Blanmont.`,
    alternates: { canonical: `/annee/${year}` },
  };
}

/** A failed read leaves that part of the season empty instead of failing the page. */
const safe = <T,>(promise: Promise<T[]>): Promise<T[]> => promise.catch(() => []);

export default async function YearReviewPage({ params }: Props): Promise<React.ReactElement> {
  const { year } = await params;
  if (!isReviewYear(year)) notFound();

  const [entries, events, allAttendance, traces, members, saturdayRides, votes, feedback] = await Promise.all([
    safe(getLeaderboardEntries()),
    safe(getCalendarEvents()),
    safe(getAllAttendance()),
    safe(getTraces()),
    safe(getMembers()),
    safe(getAllRides()),
    safe(getAllVotes()),
    safe(getAllFeedback()),
  ]);

  const base = buildYearReview({
    year: Number(year),
    entries,
    events,
    allAttendance,
    traces,
    members,
    saturdayRides,
    votes,
    feedback,
  });
  // Rides with no catalog trace: the course of a member's own GPS ride that day, when there is one.
  const untraced = base.rides.filter((r) => !r.routeId).map((r) => ({ isoDate: r.isoDate, distance: r.distance }));
  const review = withGpsCourses(base, await garminRideTracks(Number(year), untraced));
  const { totals } = review;
  const hasRides = totals.rides > 0;

  return (
    <main className="min-h-screen bg-paper transition-colors duration-200 dark:bg-night">
      <SheetHeader
        sheet={`Année ${year}`}
        title={`L’année ${year}`}
        description="La saison du club en une feuille : chaque sortie pointée au Carré Vert, et chaque parcours roulé tracé comme une ligne au départ de Blanmont."
        legend={
          hasRides
            ? [
                { term: 'Sorties', value: nf.format(totals.rides) },
                { term: 'À plusieurs', value: `${nf.format(totals.pelotonKm)} km` },
                { term: 'Peloton moyen', value: `${nf.format(totals.avgPeloton)} coureurs` },
              ]
            : undefined
        }
        actions={
          <Link
            href={`/leaderboard?year=${year}`}
            className="group inline-flex min-h-[48px] items-center gap-2.5 rounded-md border border-ink px-6 font-narrow text-sm font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:bg-ink hover:text-white dark:border-snow-2 dark:text-snow dark:hover:bg-snow dark:hover:text-night"
          >
            Le Carré Vert {year}
            <ArrowRightIcon className="size-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
          </Link>
        }
      />
      {hasRides ? (
        <YearReviewView review={review} />
      ) : (
        <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
          <EmptyState
            icon={CalendarDaysIcon}
            headingLevel={2}
            title={`Aucune sortie pointée en ${year}`}
            description="La feuille s’imprime à partir des présences du Carré Vert. Elle se remplira dès les premières sorties de la saison."
            primaryAction={{ label: 'Voir le calendrier', href: '/calendrier' }}
          />
        </div>
      )}
    </main>
  );
}
