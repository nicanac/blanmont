import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Arrival } from '@/app/components/brevet/Arrival';
import { HowToList } from '@/app/components/brevet/HowToList';
import { HubProgress } from '@/app/components/brevet/HubProgress';
import { HubScale, HubStart } from '@/app/components/brevet/HubStart';
import { Logbook } from '@/app/components/brevet/Logbook';
import { PelotonProgress } from '@/app/components/brevet/PelotonProgress';
import { RealSteps } from '@/app/components/brevet/RealSteps';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import { buttonVariants } from '@/app/components/ui/Button';
import { SECTION_HEADLINE } from '@/app/components/ui/sectionHeadline';
import { getSessionUser, isSessionAdmin } from '@/app/lib/auth/session';
import { HOWTOS } from '@/app/lib/brevet/howto';
import { CATALOGUE } from '@/app/lib/brevet/catalogue';
import { ROUTE } from '@/app/lib/brevet/course';
import { loadRealSteps } from '@/app/lib/brevet/real-steps-loader';
import { formatKm, formatMeters } from '@/app/utils/format';

/**
 * « Le Brevet »: the hub of the onboarding course (docs/brevet.md). Open to everybody; a member also sees what is
 * left to do on the real site, an administrator the progress of the others.
 */
export const metadata: Metadata = {
  title: 'Le Brevet, apprendre le site du club',
  description:
    'Onze contrôles autour de Blanmont pour maîtriser le site du club : sondage, calendrier, pass, parcours GPS, messages. On apprend en faisant, avec des données inventées.',
  alternates: { canonical: '/brevet' },
};

const MINUTES = CATALOGUE.reduce((sum, m) => sum + m.minutes, 0);

async function ForReal({ memberId }: { memberId: string }): Promise<React.ReactElement> {
  return <RealSteps steps={await loadRealSteps(memberId)} />;
}

export default async function BrevetPage(): Promise<React.ReactElement> {
  const session = await getSessionUser();
  return (
    <HubProgress>
      <SheetHeader
        title="Le Brevet"
        sheet="Le Brevet"
        focus={{ x: 49.4, y: 50.7 }}
        size="lg"
        description="La boucle qui fait de vous un membre à l’aise. À chaque village, un geste du club à faire vous-même. À l’arrivée, plus rien du site ne vous est étranger."
        legend={[
          { term: 'Parcours', value: `${formatKm(ROUTE.totalKm)} km`, hint: `${formatMeters(ROUTE.climb)} m D+, sur les vraies routes du club` },
          { term: 'Contrôles', value: `${CATALOGUE.length} villages`, hint: 'Un tampon à chacun, puis l’épreuve' },
          { term: 'Temps', value: `${MINUTES} minutes`, hint: 'En une fois, ou deux minutes par soir' },
        ]}
        actions={<HubStart />}
      >
        <HubScale />
      </SheetHeader>
      <div className="bg-paper pb-20 text-ink sm:pb-28 dark:bg-night dark:text-snow">
        <Logbook />
        <Arrival />
        <section id="pour-de-vrai" aria-labelledby="vrai-titre" className="mx-auto max-w-7xl scroll-mt-20 px-4 pt-16 sm:px-6 sm:pt-24 lg:px-8">
          {session ? (
            <Suspense
              fallback={
                <div className="h-[34rem]" aria-busy="true">
                  <h2 id="vrai-titre" className={SECTION_HEADLINE}>
                    Pour de vrai
                  </h2>
                </div>
              }
            >
              <ForReal memberId={session.id} />
            </Suspense>
          ) : (
            <>
              <h2 id="vrai-titre" className={SECTION_HEADLINE}>
                Pour de vrai
              </h2>
              <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-ink-2 dark:text-snow-2">
                Une fois connecté, cette page coche vos premiers pas sur le vrai site : contact d’urgence, premier sondage,
                premier pointage. Pas encore membre ? Trois sorties d’essai sont offertes.
              </p>
              <div className="action-row mt-6 flex flex-wrap gap-3">
                <Link href="/login?redirect=/brevet" className={buttonVariants({ variant: 'outline' })}>
                  Se connecter
                </Link>
                <Link href="/rejoindre" className={buttonVariants({ variant: 'outline' })}>
                  Rejoindre le club
                </Link>
              </div>
            </>
          )}
        </section>
        <HowToList
          entries={HOWTOS}
          onNone={
            <>
              Essayez-en un autre, ou{' '}
              <Link href="/contact" className="font-semibold text-brand-strong underline underline-offset-4 dark:text-brand-soft">
                posez la question au comité
              </Link>
              .
            </>
          }
        />
        {isSessionAdmin(session) && (
          <Suspense fallback={null}>
            <PelotonProgress />
          </Suspense>
        )}
      </div>
    </HubProgress>
  );
}
