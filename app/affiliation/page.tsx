import React, { cache } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { SheetHeader } from '../components/carte/SheetHeader';
import { buttonVariants } from '../components/ui/Button';
import { SECTION_HEADLINE } from '../components/ui/sectionHeadline';
import { cn } from '../utils/cn';
import { getAffiliationConfig } from '../lib/firebase/affiliation';
import { formatEuros, toCents } from '../lib/affiliation/pricing';
import AffiliationForm from './AffiliationForm';

/** One read of the setup per request, shared by the metadata and the page. */
const loadConfig = cache(getAffiliationConfig);

export async function generateMetadata(): Promise<Metadata> {
  const config = await loadConfig();
  return {
    title: config.title,
    description: `Bulletin d’affiliation ${config.season} du Cyclo Club Saint-Martin de Blanmont : membre unique, famille ou sympathisant, assurance FFBC comprise.`,
  };
}

/** The setup changes from the back office: read it on every request. */
export const dynamic = 'force-dynamic';

export default async function AffiliationPage(): Promise<React.ReactElement> {
  const config = await loadConfig();
  const { tariffs, season } = config;
  const legend = [
    { term: 'Saison couverte', value: `1er janvier → 31 décembre ${season}` },
    ...(tariffs.single.enabled ? [{ term: 'Membre unique', value: formatEuros(toCents(tariffs.single.amount)), hint: 'assurance FFBC comprise' }] : []),
    ...(tariffs.family.enabled
      ? [
          {
            term: 'Famille',
            value: formatEuros(toCents(tariffs.family.amount)),
            hint: tariffs.family.perExtraMember ? `+ ${formatEuros(toCents(tariffs.family.perExtraMember))} par membre en plus` : undefined,
          },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen bg-paper text-ink dark:bg-night dark:text-snow">
      <SheetHeader
        sheet={`Affiliation ${season}`}
        focus={{ x: 48, y: 52 }}
        title={config.title}
        description={config.intro}
        legend={legend}
        actions={
          config.open ? (
            <a href="#bulletin" className={cn(buttonVariants({ size: 'lg' }), 'group gap-2.5')}>
              Remplir le bulletin
              <ArrowRightIcon className="size-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
            </a>
          ) : undefined
        }
      />

      <section
        id="bulletin"
        aria-labelledby="bulletin-title"
        className="scroll-mt-24 border-y border-line bg-white py-16 sm:py-20 dark:border-night-line dark:bg-night-2"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Open: the bulletin is a card like the /rejoindre trial form, its title (#bulletin-title) in the card head. */}
          {config.open ? (
            <AffiliationForm config={config} />
          ) : (
            <>
              <h2 id="bulletin-title" className={cn(SECTION_HEADLINE, 'max-w-[24ch]')}>
                Les affiliations {season} ne sont pas encore ouvertes
              </h2>
              <div className="mt-6 max-w-[60ch] space-y-4 text-base leading-relaxed text-ink-2 dark:text-snow-2">
                <p>
                  Le secrétariat ouvre le bulletin {season} dans les prochaines semaines. En attendant, vous pouvez rouler avec
                  nous lors des sorties d’essai gratuites.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Link href="/rejoindre" className={buttonVariants({ variant: 'outline' })}>
                    Réserver une sortie d’essai
                  </Link>
                  <Link href="/contact" className={buttonVariants({ variant: 'ghost' })}>
                    Écrire au secrétariat
                  </Link>
                </div>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
