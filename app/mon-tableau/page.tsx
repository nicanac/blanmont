import React from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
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
import { getMemberAppDashboard } from '../lib/firebase/members';
import { guestAppDashboard, type AppWidgetId } from '../lib/app-dashboard';
import { loadAppDashboardSections, type AppDashboardSections } from '../lib/home-sections';
import { isPwaEnabled } from '../lib/pwa/config';

/**
 * « Mon tableau »: the page the installed phone app opens on (manifest start_url, docs/pwa.md).
 * Each member picks its blocks and their order in /profile (header tool icon, CustomizeDashboardLink);
 * guests get the default blocks minus the members-only ones. Opened in a browser tab, AppOnlyGuard
 * sends the visitor to the home page.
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
      {/* No visible header: the blocks lead, and the header's tool icon opens the settings. The h1 stays for screen readers. */}
      <h1 className="sr-only">Mon tableau</h1>
      {widgets.map((id) => (
        <Block key={id} id={id} sections={sections} />
      ))}
    </div>
  );
}
