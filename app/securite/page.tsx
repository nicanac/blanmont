import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowDownIcon, ArrowRightIcon, PhoneIcon } from '@heroicons/react/24/outline';
import { SheetHeader } from '../components/carte/SheetHeader';
import ChapterNav from './ChapterNav';
import GroupSizeSimulator from './GroupSizeSimulator';
import HalfWheelExplainer from './HalfWheelExplainer';
import SignalLexicon from './SignalLexicon';
import PacelineLoop from './PacelineLoop';
import LocateMe from './LocateMe';
import RideChecklist from './RideChecklist';
import { SECTION_HEADLINE } from '@/app/components/ui/sectionHeadline';
import { cn } from '@/app/utils/cn';
import { CHAPTERS, CRASH_STEPS } from './data';

export const metadata: Metadata = {
  title: 'Sécurité en peloton et article 43bis',
  description:
    'La charte de sécurité du Cyclo Club Saint-Martin Blanmont : article 43bis du code de la route belge, roue croisée, annonces du peloton, relais, protocole de chute et contrôle avant le départ.',
};

const CODE_URL = 'https://www.codedelaroute.be/fr/reglementation/1975120109~hra8v386pu';

function Chapter({
  id,
  title,
  lede,
  tone = 'paper',
  children,
}: {
  id: (typeof CHAPTERS)[number]['id'];
  title: string;
  lede: React.ReactNode;
  tone?: 'paper' | 'recessed';
  children: React.ReactNode;
}): React.ReactElement {
  const number = CHAPTERS.findIndex((c) => c.id === id) + 1;
  return (
    <section
      id={id}
      tabIndex={-1}
      aria-labelledby={`${id}-title`}
      className={
        tone === 'recessed'
          ? 'scroll-mt-28 border-y border-line bg-paper-2 outline-none dark:border-night-line dark:bg-night-2/40'
          : 'scroll-mt-28 outline-none'
      }
    >
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        <header className="reveal mb-10 grid gap-4 lg:grid-cols-12 lg:gap-8">
          <p className="font-wide text-5xl font-extrabold leading-none tabular-nums text-brand lg:col-span-1" aria-hidden="true">
            {String(number).padStart(2, '0')}
          </p>
          <div className="lg:col-span-7">
            <h2 id={`${id}-title`} className={SECTION_HEADLINE}>
              {title}
            </h2>
            <p className="mt-4 max-w-[62ch] text-base leading-relaxed text-ink-2 dark:text-snow-2 sm:text-lg">{lede}</p>
          </div>
        </header>
        {children}
      </div>
    </section>
  );
}

const CODE_POINTS = [
  {
    term: 'Piste cyclable',
    text: 'De 15 à 150 participants, le groupe n’est pas tenu d’emprunter la piste cyclable.',
  },
  {
    term: 'Deux de front',
    text: 'Permis sur la chaussée si le groupe reste groupé, sur la bande de droite uniquement. Sans bandes marquées, jamais plus de la moitié de la chaussée.',
  },
  {
    term: 'Capitaines de route',
    text: '21 ans minimum, brassard aux couleurs nationales porté au bras gauche. Aux carrefours sans feux, ils peuvent arrêter la circulation avec le disque C3.',
  },
];

export default function SecuritePage(): React.ReactElement {
  return (
    <main className="min-h-screen bg-paper text-ink dark:bg-night dark:text-snow">
      <SheetHeader
        sheet="Charte de sécurité"
        focus={{ x: 44, y: 56 }}
        title="Sécurité en peloton"
        description="On part ensemble, on rentre ensemble. Ce que dit le code de la route belge, les gestes qui évitent la chute, les annonces du peloton et quoi faire si quelqu’un tombe."
        legend={[
          { term: 'Code de la route belge', value: 'Article 43bis', hint: 'Groupes de 15 à 150 cyclistes' },
          { term: 'Capitaines de route', value: '21 ans minimum', hint: 'Brassard et disque C3' },
          { term: 'Urgence', value: '112', hint: 'Protéger, alerter, secourir' },
        ]}
        actions={
          <a
            href="#chute"
            className="inline-flex min-h-12 items-center gap-2.5 rounded-md bg-ink px-6 font-narrow text-sm font-bold uppercase tracking-[0.08em] text-white transition-[background-color,translate] hover:bg-ink-2 active:translate-y-px dark:bg-snow dark:text-night dark:hover:bg-snow-2"
          >
            <ArrowDownIcon className="size-4" aria-hidden="true" />
            <span>En cas de chute</span>
          </a>
        }
      />

      <ChapterNav />

      <Chapter
        id="code"
        title="Ce que dit le code"
        lede="L’article 43bis donne au groupe de 15 cyclistes ou plus un statut à part sur la route. Faites glisser la taille du groupe : le plan se réorganise avec les règles qui s’appliquent."
      >
        <GroupSizeSimulator />
        <dl className="mt-10 grid gap-x-8 gap-y-6 border-t border-ink pt-6 dark:border-snow-3 md:grid-cols-3">
          {CODE_POINTS.map((point) => (
            <div key={point.term} className="reveal">
              <dt className="font-semiwide text-base font-bold text-ink dark:text-snow">{point.term}</dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-ink-2 dark:text-snow-2">{point.text}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-sm text-ink-3 dark:text-snow-3">
          Source :{' '}
          <a href={CODE_URL} className="font-semibold text-ink underline decoration-1 underline-offset-4 hover:text-brand-strong dark:text-snow dark:hover:text-brand-soft">
            arrêté royal du 1er décembre 1975, article 43bis
          </a>
          . Ce code fédéral est remplacé par les codes régionaux à partir du 1er juin 2027.
        </p>
      </Chapter>

      <Chapter
        id="roue"
        tone="recessed"
        title="La roue croisée"
        lede="La première cause de chute en peloton tient en quelques centimètres. Faites défiler : le plan suit le récit, étape par étape."
      >
        <HalfWheelExplainer />
      </Chapter>

      <Chapter
        id="signaux"
        title="Les annonces du peloton"
        lede="Chaque geste est doublé d’une annonce à voix haute, relayée de la tête à la queue. Huit annonces à connaître, puis un test pour vérifier."
      >
        <SignalLexicon />
      </Chapter>

      <Chapter
        id="relais"
        tone="recessed"
        title="Le relais en quatre temps"
        lede="Le coureur de tête prend le vent pour les autres, puis cède sa place sans casser l’allure. L’animation tourne seule ; touchez un temps pour l’arrêter dessus."
      >
        <PacelineLoop />
      </Chapter>

      {/* The crash protocol prints on the night sheet in both themes: it must stand out. */}
      <section
        id="chute"
        tabIndex={-1}
        aria-labelledby="chute-title"
        className="scroll-mt-28 bg-ink text-snow outline-none dark:bg-night-3"
      >
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <header className="mb-10 grid gap-6 lg:grid-cols-12 lg:gap-8">
            <p className="font-wide text-5xl font-extrabold leading-none tabular-nums text-brand-soft lg:col-span-1" aria-hidden="true">
              {String(CHAPTERS.findIndex((c) => c.id === 'chute') + 1).padStart(2, '0')}
            </p>
            <div className="lg:col-span-6">
              <h2 id="chute-title" className={cn(SECTION_HEADLINE, 'text-snow')}>
                En cas de chute
              </h2>
              <p className="mt-4 max-w-[58ch] text-base leading-relaxed text-snow-2 sm:text-lg">
                Quatre réflexes, dans cet ordre. Le plus calme du groupe prend la main et répartit les rôles.
              </p>
            </div>
            <div className="flex flex-col gap-3 lg:col-span-5 lg:items-end">
              <a
                href="tel:112"
                className="inline-flex min-h-16 w-full items-center justify-center gap-3 rounded-md bg-brand px-8 font-wide text-2xl font-extrabold tracking-[0.04em] text-white tabular-nums shadow-[inset_0_-3px_0_rgb(0_0_0/0.22)] transition-[background-color,translate] hover:bg-brand-strong active:translate-y-px sm:w-auto"
              >
                <PhoneIcon className="size-6" aria-hidden="true" />
                Appeler le 112
              </a>
              <p className="text-sm text-snow-3">Gratuit, depuis un fixe ou un mobile, partout en Europe.</p>
            </div>
          </header>

          <ol className="grid gap-px border border-night-line-strong bg-night-line-strong sm:grid-cols-2 lg:grid-cols-4">
            {CRASH_STEPS.map((step, i) => (
              <li key={step.label} className="reveal bg-ink p-6 dark:bg-night-3">
                <p className="font-wide text-6xl font-extrabold leading-none tabular-nums text-brand-soft">{i + 1}</p>
                <h3 className="mt-4 font-semiwide text-lg font-bold">{step.label}</h3>
                <p className="mt-2 text-sm leading-relaxed text-snow-2">{step.instruction}</p>
              </li>
            ))}
          </ol>

          <div className="mt-10 grid gap-8 border-t border-night-line-strong pt-8 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-6">
              <h3 className="font-semiwide text-lg font-bold">Où êtes-vous ?</h3>
              <p className="max-w-[52ch] text-sm leading-relaxed text-snow-2">
                Le 112 vous demandera l’endroit exact. Votre téléphone peut afficher la position à lire à l’opérateur, avec
                le nom de la commune et de la route.
              </p>
              <LocateMe />
            </div>
            <div className="space-y-3 lg:col-span-5 lg:col-start-8">
              <h3 className="font-semiwide text-lg font-bold">Votre fiche ICE</h3>
              <p className="max-w-[52ch] text-sm leading-relaxed text-snow-2">
                Si c’est vous qui tombez, le groupe doit savoir qui prévenir. Tenez votre contact d’urgence à jour sur votre
                profil membre.
              </p>
              <Link
                href="/profile"
                className="group inline-flex min-h-11 items-center gap-2 font-narrow text-sm font-bold uppercase tracking-[0.08em] text-snow underline decoration-snow-3 underline-offset-[6px] transition-colors hover:decoration-brand-soft"
              >
                Vérifier ma fiche ICE
                <ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Chapter
        id="depart"
        title="Avant le départ"
        lede="Une casse mécanique arrête tout le groupe, parfois au mauvais endroit. Douze points à cocher avant de quitter la maison ; la liste se remet à zéro chaque jour."
      >
        <RideChecklist />
      </Chapter>
    </main>
  );
}
