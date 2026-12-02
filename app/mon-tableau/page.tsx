import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdjustmentsHorizontalIcon, ArrowRightEndOnRectangleIcon } from '@heroicons/react/24/outline';
import { SheetHeader } from '../components/carte/SheetHeader';
import { buttonVariants } from '../components/ui/Button';
import HomeCover from '../components/home/HomeCover';
import WeekendBoard from '../components/home/WeekendBoard';
import SeasonTimetable from '../components/home/SeasonTimetable';
import CarreVertBand from '../components/home/CarreVertBand';
import PhotoPlates from '../components/home/PhotoPlates';
import HomeBlogSection from '../components/shared/HomeBlogSection';
import AppOnlyGuard from '../components/app-dashboard/AppOnlyGuard';
import PassCard from '../components/app-dashboard/PassCard';
import TracesBand from '../components/app-dashboard/TracesBand';
import { getSessionUser } from '../lib/auth/session';
import { loginUrlFor } from '../lib/auth/safe-redirect';
import { getMemberAppDashboard } from '../lib/firebase/members';
import { guestAppDashboard, type AppWidgetId } from '../lib/app-dashboard';
import { loadAppDashboardSections, type AppDashboardSections } from '../lib/home-sections';
import { isPwaEnabled } from '../lib/pwa/config';

/**
 * « Mon tableau »: the page the installed phone app opens on (manifest start_url, docs/pwa.md).
 * Each member picks its blocks and their order in /profile; guests get the default blocks minus
 * the members-only ones. Opened in a browser tab, AppOnlyGuard sends the visitor to the home page.
 */

export const metadata: Metadata = {
  title: 'Mon tableau',
  robots: { index: false, follow: false },
};

/** The section of one block; null when its data is missing (no upcoming ride, no post…). */
function Block({ id, sections }: { id: AppWidgetId; sections: AppDashboardSections }): React.ReactNode {
  switch (id) {
    case 'depart':
      return sections.depart ? <HomeCover {...sections.depart} titleAs="h2" /> : null;
    case 'sondage':
      return sections.sondage ? <WeekendBoard {...sections.sondage} /> : null;
    case 'calendrier':
      return sections.calendrier ? <SeasonTimetable {...sections.calendrier} /> : null;
    case 'traces':
      return sections.traces ? <TracesBand {...sections.traces} /> : null;
    case 'carre-vert':
      return sections['carre-vert'] ? <CarreVertBand {...sections['carre-vert']} /> : null;
    case 'pass':
      return sections.pass ? <PassCard {...sections.pass} /> : null;
    case 'actualites':
      return sections.actualites ? <HomeBlogSection {...sections.actualites} /> : null;
    case 'photos':
      return sections.photos ? <PhotoPlates {...sections.photos} /> : null;
  }
}

export default async function MonTableauPage(): Promise<React.ReactElement> {
  // No PWA, no app: the page does not exist.
  if (!isPwaEnabled()) redirect('/');

  const session = await getSessionUser();
  const widgets = session ? await getMemberAppDashboard(session.id) : guestAppDashboard();
  const sections = await loadAppDashboardSections(widgets, session);

  return (
    <div className="bg-paper text-ink transition-colors duration-200 dark:bg-night dark:text-snow">
      <AppOnlyGuard />
      <SheetHeader
        sheet="Mon tableau"
        title="Mon tableau"
        description={
          session
            ? 'Vos blocs, dans votre ordre. Choisissez-les et rangez-les dans votre profil.'
            : 'Le prochain départ, le sondage et le calendrier du club. Connectez-vous pour composer votre propre tableau.'
        }
        actions={
          session ? (
            <Link href="/profile#mon-tableau" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              <AdjustmentsHorizontalIcon className="size-4" aria-hidden="true" />
              Personnaliser
            </Link>
          ) : (
            <Link href={loginUrlFor('/mon-tableau')} className={buttonVariants({ size: 'sm' })}>
              <ArrowRightEndOnRectangleIcon className="size-4" aria-hidden="true" />
              Se connecter
            </Link>
          )
        }
      />
      {widgets.map((id) => (
        <Block key={id} id={id} sections={sections} />
      ))}
    </div>
  );
}
