import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRightIcon, ArrowUpRightIcon, MapPinIcon } from '@heroicons/react/24/outline';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import { DEPARTURE_POINT } from '@/app/components/carte/territory';
import { weekendSchedule, weekendTimes } from '@/app/lib/weekendSchedule';
import ContactForm from './ContactForm';

export const metadata: Metadata = {
  title: 'Contacter le club | CC Saint-Martin Blanmont',
  description:
    'Écrivez au comité du Cyclo Club Saint-Martin Blanmont pour toute question sur les sorties, l’adhésion ou les équipements.',
};

/** Static page, refreshed hourly so seasonal Saturday/Sunday departure times stay accurate. */
export const revalidate = 3600;

export default function ContactPage(): React.ReactElement {
  const { saturdayDeparture, sundayDeparture } = weekendTimes(weekendSchedule(new Date()));

  return (
    <main className="min-h-screen bg-paper text-ink transition-colors duration-200 dark:bg-night dark:text-snow">
      <SheetHeader
        sheet="Contact"
        focus={{ x: 50, y: 50 }}
        title="Contacter le club"
        description="Une question sur nos sorties, les groupes d’allure, l’adhésion ou les tenues du club ? Écrivez directement au comité."
        legend={[
          {
            term: 'Rendez-vous',
            value: 'Place de Blanmont',
            hint: `${DEPARTURE_POINT.name}, ${DEPARTURE_POINT.postcode} ${DEPARTURE_POINT.commune}`,
          },
          {
            term: 'Départs',
            value: `Samedi ${saturdayDeparture} · Dimanche ${sundayDeparture}`,
          },
          {
            term: 'Essai libre',
            value: '3 sorties gratuites',
          },
        ]}
        actions={
          <Link
            href="/rejoindre"
            className="group inline-flex min-h-[48px] items-center gap-2 rounded-md border border-ink px-5 font-narrow text-sm font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:bg-ink hover:text-white dark:border-snow-2 dark:text-snow dark:hover:bg-snow dark:hover:text-night"
          >
            Réserver une sortie d&apos;essai
            <ArrowRightIcon
              className="size-4 transition-transform duration-300 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Link>
        }
      />

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-8">
            <ContactForm />
          </div>

          <aside className="space-y-6 lg:col-span-4">
            <div className="corner-ticks border border-line bg-white p-6 dark:border-night-line dark:bg-night-2">
              <p className="font-narrow text-[11px] font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
                Point de rendez-vous
              </p>
              <h2 className="mt-2 font-semiwide text-lg font-extrabold uppercase leading-tight text-ink dark:text-snow">
                {DEPARTURE_POINT.clubName}
              </h2>
              <p className="mt-2 flex items-start gap-2 text-sm leading-relaxed text-ink-2 dark:text-snow-2">
                <MapPinIcon className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                <span>
                  {DEPARTURE_POINT.name}, {DEPARTURE_POINT.postcode} {DEPARTURE_POINT.commune}
                </span>
              </p>
              <p className="mt-2 font-narrow text-xs tabular-nums text-ink-3 dark:text-snow-3">
                {DEPARTURE_POINT.coordinates}
              </p>
              <dl className="mt-4 space-y-2 border-t border-line pt-4 text-sm dark:border-night-line">
                <div className="flex items-center justify-between">
                  <dt className="text-ink-3 dark:text-snow-3">Samedi</dt>
                  <dd className="font-semibold tabular-nums text-ink dark:text-snow">
                    {saturdayDeparture}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-ink-3 dark:text-snow-3">Dimanche</dt>
                  <dd className="font-semibold tabular-nums text-ink dark:text-snow">
                    {sundayDeparture}
                  </dd>
                </div>
              </dl>
              <a
                href={DEPARTURE_POINT.osmUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-brand-strong underline-offset-[0.3em] hover:underline dark:text-brand-soft"
              >
                Voir sur la carte
                <ArrowUpRightIcon className="size-3.5" aria-hidden="true" />
              </a>
            </div>

            <div className="border border-ink bg-paper-2 p-6 dark:border-night-line-strong dark:bg-night-3">
              <p className="font-narrow text-[11px] font-bold uppercase tracking-[0.12em] text-brand-strong dark:text-brand-soft">
                Sortie d&apos;essai
              </p>
              <h2 className="mt-2 font-semiwide text-lg font-extrabold uppercase leading-tight text-ink dark:text-snow">
                Tester une sortie avec un capitaine
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-2 dark:text-snow-2">
                Vous souhaitez rouler avec nous ce samedi ? Réservez directement une des trois
                sorties d&apos;essai gratuites pour être accueilli par un capitaine de route.
              </p>
              <Link
                href="/rejoindre"
                className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-brand px-5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white transition-colors hover:bg-brand-strong"
              >
                Réserver une sortie d&apos;essai
                <ArrowRightIcon className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </aside>
        </div>
      </section>
    </main>
  );
}
