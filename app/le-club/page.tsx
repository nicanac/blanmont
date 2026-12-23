import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRightIcon, EnvelopeIcon } from '@heroicons/react/24/outline';
import { SheetHeader } from '../components/carte/SheetHeader';
import { RoadSwatch } from '../components/carte/RoadSwatch';
import { MeetingPointMap } from '../components/carte/MeetingPointMap';
import { DEPARTURE_POINT } from '../components/carte/territory';
import { PaceLadder } from './PaceLadder';
import { PACE_GROUPS, type CyclingGroup } from '../constants/cycling';
import { getCachedGroupSettings } from '../lib/firebase/group-settings';
import { groupLabel } from '../lib/groupLabels';
import { getMembers } from '../lib/firebase';
import { groupCaptains } from '../features/members/lib/directory';
import { groupSummaryText } from '../lib/groupSummary';
import { weekendSchedule, weekendTimes } from '../lib/weekendSchedule';
import { TRIAL_RIDES_WORD } from '../constants/trial-rides';
import { cn } from '../utils/cn';

/** Static page, so the season behind the printed times is refreshed hourly (summer ↔ winter time). */
export const revalidate = 3600;

/** Club-specific detail of each group; paces, road classes and BC copy come from PACE_GROUPS. */
const GROUP_EXTRAS: Record<
  CyclingGroup,
  { character: string; description?: string; tag: string }
> = {
  A: {
    character: 'Sportif et rythmé',
    description:
      'Groupe dynamique et sportif. Allure soutenue, sorties rythmées et participation fréquente aux randos et classiques extérieures. Traces GPS envoyées à l’avance via le groupe WhatsApp.',
    tag: 'Traces GPS',
  },
  B: {
    character: 'Cœur du peloton',
    description:
      'Le cœur du peloton de Blanmont. Circuits équilibrés et variés évitant les grands axes, départs vent de face pour un retour fluide et groupé. Esprit d’équipe garanti.',
    tag: 'Circuits variés',
  },
  BC: {
    character: 'Allure intermédiaire',
    tag: 'Progression régulière',
  },
  C: {
    character: 'Rando et progression',
    description:
      'Allure modérée idéale pour progresser, reprendre le vélo ou rouler sans pression de chrono. Tout le monde s’attend, avec l’objectif de franchir le cap des 100 km en cours de saison.',
    tag: 'Accessible à tous',
  },
  VTT: {
    character: 'Chemins et forêt',
    description:
      'Exploration des chemins de terre, sous-bois et bosses de la région. Regroupement systématique au sommet des côtes et entraide technique sur les passages délicats.',
    tag: 'Chemins et nature',
  },
  Gravel: {
    character: 'Chemins et routes',
    tag: 'Chemins empierrés',
  },
};

const PLATES = [
  { src: '/images/home-hero.jpg', alt: 'Peloton sur la route' },
  { src: '/images/IMG_8019.JPG', alt: 'Sortie VTT' },
  { src: '/images/IMG_5777.JPG', alt: 'Groupe de cyclistes' },
  { src: '/images/6efc2d5e-2326-446d-98d8-47889f881454.jpg', alt: 'Ambiance club' },
];

export const metadata: Metadata = {
  // Starts with the page's H1 (WCAG 2.4.2); the layout template appends the club name.
  title: 'L’esprit du peloton',
  description:
    'Le CC Saint-Martin Blanmont : un club cyclo convivial, des groupes de niveau, le respect des allures et l’entraide sur les routes du Brabant wallon.',
};

export default async function LeClubPage(): Promise<React.ReactElement> {
  const [settings, members] = await Promise.all([
    getCachedGroupSettings(),
    // Without the members the page only loses the captains' names.
    getMembers().catch(() => []),
  ]);
  const { saturdayDeparture, sundayDeparture } = weekendTimes(weekendSchedule(new Date()));
  return (
    <div className="min-h-screen bg-paper transition-colors duration-200 dark:bg-night">
      <SheetHeader
        sheet="Le club"
        focus={{ x: 47, y: 48 }}
        title="L’esprit du peloton"
        description="« On part ensemble, on rentre ensemble ». Un club cyclo convivial fondé sur le plaisir de rouler en groupe, le respect des allures et l’entraide sur les routes du Brabant wallon."
        legend={[
          { term: 'Allures', value: groupSummaryText(settings) },
          { term: 'Rendez-vous', value: 'Place de Blanmont', hint: `Samedi ${saturdayDeparture} · Dimanche ${sundayDeparture}` },
          { term: 'Essai libre', value: 'Sans engagement' },
        ]}
        actions={
          <Link
            href="/rejoindre"
            className="group inline-flex min-h-[48px] items-center gap-2.5 rounded-md bg-brand px-6 font-narrow text-sm font-bold uppercase tracking-[0.08em] text-white shadow-[inset_0_-2px_0_rgb(0_0_0/0.18)] transition-colors hover:bg-brand-strong"
          >
            Réserver une sortie d&apos;essai
            <ArrowRightIcon
              className="size-4 transition-transform duration-300 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Link>
        }
      />

      <section
        aria-labelledby="legende-title"
        className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8"
      >
        <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
          <h2
            id="legende-title"
            className="text-balance font-wide text-[clamp(1.9rem,3.8vw,3.25rem)] font-extrabold uppercase leading-[0.95] text-ink lg:col-span-7 dark:text-snow"
          >
            Trouvez le peloton qui correspond à votre rythme
          </h2>
          <p className="max-w-[46ch] text-base leading-relaxed text-ink-2 lg:col-span-5 dark:text-snow-2">
            Chaque groupe est encadré par des capitaines de route expérimentés qui veillent à la
            sécurité, à l&apos;allure et à la bonne humeur générale.
          </p>
        </div>

        {/* All paces on one axis before the detail of each group: where they sit, where they overlap. */}
        <PaceLadder
          groups={PACE_GROUPS}
          label={(id) => groupLabel(id, settings)}
          className="mt-10"
        />

        <ol className="mt-12 border-t-2 border-ink dark:border-snow-2">
          {PACE_GROUPS.map((g) => {
            const extra = GROUP_EXTRAS[g.id];
            const label = groupLabel(g.id, settings);
            const captains = groupCaptains(members, g.id, settings).join(', ');
            const paceLabel = g.speed.includes('km/h') ? 'Allure' : 'Terrain';
            return (
            <li
              key={g.id}
              className="grid gap-x-8 gap-y-4 border-b border-line py-8 md:grid-cols-[10rem_minmax(0,1fr)] lg:grid-cols-[10rem_minmax(0,1.1fr)_minmax(0,1fr)_13rem] dark:border-night-line"
            >
              <div className="flex items-center gap-4 md:block">
                <span
                  className={cn(
                    'font-wide font-extrabold leading-none text-ink dark:text-snow',
                    // The column is 10rem wide: a name longer than « GR1 » takes a smaller size.
                    label.length > 4 ? 'text-[1.75rem]' : 'text-5xl'
                  )}
                >
                  {label}
                </span>
                <RoadSwatch group={g.id} className="w-16 md:mt-4 md:w-20" />
              </div>
              <div>
                <h3 className="font-semiwide text-xl font-extrabold uppercase leading-tight text-ink dark:text-snow">
                  Le groupe {label}
                </h3>
                <p className="mt-1 font-narrow text-xs font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
                  {extra.character} ·{' '}
                  <span className="italic normal-case tracking-normal">{g.roadClass}</span>
                </p>
                <p className="mt-4 font-narrow text-3xl font-extrabold tabular-nums leading-none text-ink dark:text-snow">
                  <span className="sr-only">{paceLabel} : </span>
                  {g.speed}
                </p>
              </div>
              <p className="max-w-[52ch] text-sm leading-relaxed text-ink-2 md:col-start-2 lg:col-start-auto dark:text-snow-2">
                {extra.description ?? g.description}
              </p>
              <dl className="grid grid-cols-2 gap-4 text-sm md:col-start-2 lg:col-start-auto lg:block lg:space-y-3">
                {captains && (
                  <div>
                    <dt className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
                      {captains.includes(', ') ? 'Capitaines' : 'Capitaine'}
                    </dt>
                    <dd className="font-semibold text-ink dark:text-snow">{captains}</dd>
                  </div>
                )}
                <div>
                  <dt className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
                    Profil
                  </dt>
                  <dd className="font-semibold text-ink dark:text-snow">{extra.tag}</dd>
                </div>
              </dl>
            </li>
            );
          })}
        </ol>
      </section>

      <section
        aria-labelledby="rendez-vous-title"
        className="mx-auto grid max-w-7xl gap-8 px-4 pb-16 sm:px-6 sm:pb-20 lg:grid-cols-12 lg:items-center lg:px-8"
      >
        <div className="lg:col-span-5">
          <h2
            id="rendez-vous-title"
            className="font-wide text-[clamp(1.6rem,3vw,2.5rem)] font-extrabold uppercase leading-none text-ink dark:text-snow"
          >
            Le rendez-vous
          </h2>
          <p className="mt-4 max-w-[46ch] text-base leading-relaxed text-ink-2 dark:text-snow-2">
            Tous les départs se font {DEPARTURE_POINT.clubName}, la {DEPARTURE_POINT.name.replace(/^Place/, 'place')} sur la
            carte ({DEPARTURE_POINT.postcode} {DEPARTURE_POINT.commune}). Arrivez 15 minutes avant le départ pour
            former les groupes.
          </p>
          <dl className="mt-6 grid max-w-xs grid-cols-2 gap-4 border-t border-line pt-4 text-sm dark:border-night-line">
            <div>
              <dt className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
                Samedi
              </dt>
              <dd className="font-semibold tabular-nums text-ink dark:text-snow">{saturdayDeparture}</dd>
            </div>
            <div>
              <dt className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
                Dimanche
              </dt>
              <dd className="font-semibold tabular-nums text-ink dark:text-snow">{sundayDeparture}</dd>
            </div>
          </dl>
        </div>
        <MeetingPointMap className="lg:col-span-7" frameClassName="h-64 sm:h-80" />
      </section>

      <section
        aria-labelledby="images-title"
        className="border-y border-line bg-white py-16 sm:py-20 dark:border-night-line dark:bg-night-2"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2
              id="images-title"
              className="font-wide text-[clamp(1.6rem,3vw,2.5rem)] font-extrabold uppercase leading-none text-ink dark:text-snow"
            >
              La vie du club en images
            </h2>
            <Link
              href="/galerie"
              className="inline-flex min-h-[44px] items-center gap-2 font-narrow text-sm font-bold uppercase tracking-[0.08em] text-ink underline decoration-ink/30 underline-offset-[0.3em] hover:decoration-brand dark:text-snow dark:decoration-snow/30"
            >
              Toute la galerie
              <ArrowRightIcon className="size-4" aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-12">
            {PLATES.map((plate, i) => (
              <figure
                key={plate.src}
                className={
                  i === 0
                    ? 'lg:col-span-6 lg:row-span-2'
                    : i === 1
                      ? 'lg:col-span-6'
                      : 'lg:col-span-3'
                }
              >
                <div
                  className={`relative overflow-hidden border border-ink bg-paper-2 dark:border-night-line-strong dark:bg-night-3 ${
                    i === 0
                      ? 'aspect-[4/3] lg:aspect-auto lg:h-full lg:min-h-[28rem]'
                      : 'aspect-[4/3]'
                  }`}
                >
                  <Image
                    src={plate.src}
                    alt={plate.alt}
                    fill
                    sizes="(max-width: 1024px) 100vw, 50vw"
                    className="object-cover"
                  />
                </div>
                <figcaption className="mt-2 font-narrow text-xs font-semibold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
                  Planche {i + 1} · <span className="normal-case tracking-normal">{plate.alt}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        {/* Text gets the wide column; the three actions stack in a fixed rail beside it (#452). */}
        <div
          data-testid="club-cta"
          className="neatline grid gap-8 bg-white p-8 sm:p-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-center lg:gap-12 dark:bg-night-2"
        >
          <div className="max-w-2xl">
            <h2 className="font-wide text-[clamp(1.7rem,3.2vw,2.6rem)] font-extrabold uppercase leading-[0.95] text-ink dark:text-snow">
              Prêt à rouler avec nous&nbsp;?
            </h2>
            <p className="mt-3 text-base leading-relaxed text-ink-2 dark:text-snow-2">
              Venez nous rejoindre un samedi ou un dimanche sur la Place de Blanmont. Vous
              pouvez tester {TRIAL_RIDES_WORD} sorties librement avant toute décision d&apos;adhésion.
            </p>
          </div>

          <div data-testid="club-cta-actions" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            <Link
              href="/rejoindre"
              className="group inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-md bg-brand px-6 text-center sm:col-span-2 lg:col-span-1 font-narrow text-sm font-bold uppercase tracking-[0.08em] text-white shadow-[inset_0_-2px_0_rgb(0_0_0/0.18)] transition-colors hover:bg-brand-strong"
            >
              Réserver une sortie d&apos;essai
              <ArrowRightIcon
                className="size-4 transition-transform duration-300 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
            <Link
              href="/contact"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-md border border-ink px-6 font-narrow text-sm font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:bg-ink hover:text-white dark:border-snow-2 dark:text-snow dark:hover:bg-snow dark:hover:text-night"
            >
              <EnvelopeIcon className="size-4" aria-hidden="true" />
              <span>Contacter le club</span>
            </Link>
            <Link
              href="/calendrier"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-md border border-ink px-6 font-narrow text-sm font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:bg-ink hover:text-white dark:border-snow-2 dark:text-snow dark:hover:bg-snow dark:hover:text-night"
            >
              <span>Voir le calendrier</span>
              <ArrowRightIcon className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
