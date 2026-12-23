import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowDownIcon, ArrowRightIcon, CalendarDaysIcon } from '@heroicons/react/24/outline';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import EmptyState from '@/app/components/ui/EmptyState';
import { isReviewYear, withoutPodiumNames } from '@/app/lib/year-review';
import { toFilmData } from '@/app/lib/year-film';
import { yearVideo } from '@/app/lib/year-video';
import { loadYearReview } from './load-review';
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
    description: `La saison ${year} du CC Saint-Martin Blanmont en une feuille : sorties, kilomètres à plusieurs, records, Carré Vert et parcours préférés.`,
    alternates: { canonical: `/annee/${year}` },
  };
}

export default async function YearReviewPage({ params }: Props): Promise<React.ReactElement> {
  const { year } = await params;
  if (!isReviewYear(year)) notFound();

  // Public and cached for everyone: the podium's names are asked by the member's browser afterwards.
  const review = withoutPodiumNames(await loadYearReview(Number(year)));
  const { totals } = review;
  const hasRides = totals.rides > 0;
  const video = hasRides ? yearVideo(review.year) : null;

  return (
    <div className="min-h-screen bg-paper transition-colors duration-200 dark:bg-night">
      <SheetHeader
        sheet={`Année ${year}`}
        title={`L’année ${year}`}
        description={
          !hasRides
            ? 'La saison du club en chiffres : les sorties, les mois, les records et le Carré Vert.'
            : video
            ? `La saison du club en un film de ${video.seconds} secondes, au rythme du cœur. Dessous, le détail : les mois, les records et le Carré Vert.`
            : 'La saison du club en un film : faites défiler, la boucle rouge part de Blanmont le 1er janvier et y revient le 31 décembre, avec un arrêt par mois.'
        }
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
          <>
            {video && (
              <a
                href="#film"
                className="inline-flex min-h-[48px] items-center gap-2.5 rounded-md bg-brand px-6 font-narrow text-sm font-bold uppercase tracking-[0.08em] text-white shadow-[inset_0_-2px_0_rgb(0_0_0/0.18)] transition-colors hover:bg-brand-strong"
              >
                Voir le film
                <ArrowDownIcon className="size-4" aria-hidden="true" />
              </a>
            )}
            <Link
              href={`/leaderboard?year=${year}`}
              className="group inline-flex min-h-[48px] items-center gap-2.5 rounded-md border border-ink px-6 font-narrow text-sm font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:bg-ink hover:text-white dark:border-snow-2 dark:text-snow dark:hover:bg-snow dark:hover:text-night"
            >
              Le Carré Vert {year}
              <ArrowRightIcon className="size-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          </>
        }
      />
      {hasRides ? (
        <YearReviewView review={review} film={toFilmData(review)} video={video} />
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
    </div>
  );
}
