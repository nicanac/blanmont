import { TITLE_TEMPLATE } from '@/app/lib/page-title';
import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import './globals.css';
import { Archivo } from 'next/font/google';
import { AuthProvider } from './context/AuthContext';
import ViewAsBanner from './components/layout/ViewAsBanner';
import { ThemeProvider } from './context/ThemeContext';
import { GroupLabelsProvider } from './context/GroupLabelsContext';
import { getCachedGroupSettings } from './lib/firebase/group-settings';
import { groupSummaryText } from './lib/groupSummary';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import ConditionalFooter from './components/layout/ConditionalFooter';
import ActivityTracker from './components/analytics/ActivityTracker';
import ErrorReporter from './components/analytics/ErrorReporter';
import CookieConsentCartouche from './components/consent/CookieConsentCartouche';
import { Toaster } from 'sonner';
import PracticeCoach from './components/brevet/comite/PracticeCoach';
import FeedbackGate from './components/feedback/FeedbackGate';
import PwaRegistrar from './components/pwa/PwaRegistrar';
import StaleActionGuard from './components/pwa/StaleActionGuard';
import SmoothScroll from './components/layout/SmoothScroll';
import { pwaMetadata, pwaViewport } from './lib/pwa/config';
import { OG_IMAGE, SITE_URL } from './constants/site';
import SheetTransition from './components/layout/SheetTransition';

import LocalClubJsonLd from './components/seo/LocalClubJsonLd';

const archivo = Archivo({
  subsets: ['latin'],
  axes: ['wdth'],
  style: ['normal', 'italic'],
  variable: '--font-archivo',
  display: 'swap',
});

/*
 * Impeccable direction contract. Kept as a source comment, never rendered into the page.
 * THESIS: The club's hub printed as a topographic sheet of its own territory (real relief, rivers and roads around the Place de la Féchère), refusing the cycling-club default of a full-bleed peloton photo, stat cards and a news grid.
 * OWN-WORLD: White map paper, black Archivo lettering whose width carries hierarchy, the map's spot inks (route red #e03e3e, relief bistre, hydro blue, woodland green, amber), neat-line frames, graduated scale strips, legend swatches, 2-6px sheet corners.
 * STORY: A member reads Saturday's departure and the wind over the real terrain, then answers the weekend poll; a newcomer sees where the club rides and books a free trial ride.
 * FIRST VIEWPORT: Full-bleed territory sheet with wind streaming from the forecast bearing; cartouche at left with the date and departure time as display, meeting place, weather and wind legend, groups as road classes, red "Je roule ce week-end" action.
 * FORM: Carte IGN, candidate 6 of 7; seed e34bd4a0.
 * FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
 */

/** Metadata with the group names the admins configured (GR1, GR2…), cached by tag. */
export async function generateMetadata(): Promise<Metadata> {
  const groups = groupSummaryText(await getCachedGroupSettings());
  return {
    metadataBase: new URL(SITE_URL),
    title: {
      default: 'Cyclo Club Saint-Martin Blanmont · route, gravel et VTT',
      template: TITLE_TEMPLATE,
    },
    description: `Club cyclo à Blanmont (Chastre, Brabant wallon) : route, gravel et VTT. Sorties encadrées le week-end par groupe de niveau (${groups}).`,
    // './' resolves against each page's own path, so every page gets its own canonical URL
    // unless it sets one itself.
    alternates: { canonical: './' },
    keywords: [
      'club cycliste brabant wallon',
      'cyclo club blanmont',
      'cyclisme chastre',
      'groupe velo ottignies',
      'sortie cyclo brabant wallon',
      'club velo gembloux',
      'cyclo saint-martin blanmont',
      'ffbc velo brabant wallon',
    ],
    authors: [{ name: 'CC Saint-Martin Blanmont' }],
    creator: 'CC Saint-Martin Blanmont',
    openGraph: {
      type: 'website',
      locale: 'fr_BE',
      url: SITE_URL,
      siteName: 'CC Saint-Martin Blanmont',
      title: 'Cyclo Club Saint-Martin Blanmont | Cyclisme en Brabant Wallon',
      description:
        'Club cycliste sur route, gravel et VTT à Blanmont (Chastre). Sorties encadrées le week-end en groupes de niveau. 3 sorties d’essai gratuites.',
      images: [OG_IMAGE],
    },
    twitter: { card: 'summary_large_image', images: [OG_IMAGE.url] },
    other: {
      'geo.region': 'BE-WBR',
      'geo.placename': 'Blanmont, Chastre',
      'geo.position': '50.62302;4.64223',
      ICBM: '50.62302, 4.64223',
    },
    // PWA proof of concept (docs/pwa.md): iOS home-screen title; nothing when the flag is off.
    ...pwaMetadata(),
  };
}

// PWA proof of concept (docs/pwa.md): status-bar colour of the installed app; {} when the flag is off.
export const viewport: Viewport = pwaViewport();

const themeInitScript = `
  (function() {
    try {
      var stored = localStorage.getItem('cc_blanmont_theme');
      var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      var isDark = stored === 'dark' || (stored === 'system' && prefersDark);
      // Default to light if no preference set, unless stored as dark
      if (isDark) {
        document.documentElement.classList.add('dark');
        document.documentElement.classList.remove('light');
        document.documentElement.setAttribute('data-theme', 'dark');
        document.documentElement.style.colorScheme = 'dark';
      } else {
        document.documentElement.classList.remove('dark');
        document.documentElement.classList.add('light');
        document.documentElement.setAttribute('data-theme', 'light');
        document.documentElement.style.colorScheme = 'light';
      }
    } catch (e) {}
  })();
`;

/**
 * Root Layout component that wraps the entire application.
 * Provides the HTML structure, global styles, navigation bar, and footer.
 *
 * @param children - The page content to render.
 */
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Admin-configured group names (cached by tag, refreshed when an admin saves them).
  const groupSettings = await getCachedGroupSettings();

  return (
    <html lang="fr" className={archivo.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <LocalClubJsonLd groups={groupSummaryText(groupSettings)} />
      </head>
      <body
        className={`h-full bg-paper dark:bg-night text-ink dark:text-snow transition-colors duration-200 ${archivo.variable} font-sans`}
      >
        <ThemeProvider>
          <AuthProvider>
            <GroupLabelsProvider initialSettings={groupSettings}>
              <Suspense fallback={null}>
                <ActivityTracker />
              </Suspense>
              {/* The skip link inside Navbar is the first tab stop of every page. */}
              <Navbar />

              {/* At least one full screen high, so the footer never paints in the first viewport
                  and jumps away when the page's streamed content arrives (CLS). */}
              <main id="contenu" className="min-h-svh flex-grow">
                <SheetTransition>{children}</SheetTransition>
              </main>

              <ConditionalFooter>
                <Footer />
              </ConditionalFooter>

              {/* After the page in the DOM: a fixed bar, read and tabbed to after the content. */}
              <Suspense fallback={null}>
                <CookieConsentCartouche />
              </Suspense>

              <ViewAsBanner />

              <Toaster
                position="top-right"
                // Under the header of the site and of the administration (4rem), never over it.
                offset={{ top: 76, right: 16 }}
                mobileOffset={{ top: 72, left: 16, right: 16 }}
                richColors
                closeButton
                toastOptions={{ className: 'font-sans' }}
              />
              <ErrorReporter />
              <FeedbackGate />
              <PracticeCoach />
              <PwaRegistrar />
              <StaleActionGuard />
              <SmoothScroll />
            </GroupLabelsProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
