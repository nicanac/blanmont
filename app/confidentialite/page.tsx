import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import SheetHeader, { SheetLegendRow } from '@/app/components/carte/SheetHeader';
import { SECTION_HEADLINE } from '@/app/components/ui/sectionHeadline';
import Badge from '@/app/components/ui/Badge';
import OpenCookiePreferencesButton from '@/app/components/consent/OpenCookiePreferencesButton';
import {
  ShieldCheckIcon,
  CircleStackIcon,
  ClockIcon,
  UserGroupIcon,
} from '@heroicons/react/24/outline';

export const metadata: Metadata = {
  title: 'Confidentialité et cookies',
  description:
    'Protection des données personnelles, conformité RGPD, gestion des cookies et anonymisation télémétrique au Cyclo Club Saint-Martin Blanmont.',
};

const legendFacts: SheetLegendRow[] = [
  { term: 'Cadre légal', value: 'RGPD / GDPR', hint: 'Règlement UE 2016/679' },
  { term: 'Rétention de la télémétrie', value: '90 jours', hint: 'Purge automatique' },
  { term: 'Validité du consentement', value: '6 mois', hint: '180 jours max' },
  { term: 'Cession commerciale', value: '0 %', hint: 'Aucune revente' },
];

interface DataRow {
  data: string;
  who: string;
  purpose: React.ReactNode;
  retention: string;
  basis: string;
  /** Collected only with the visitor's consent (amber badge). */
  consent: boolean;
}

/**
 * The data table (section 2). Retention is given only where the club states it (consent
 * 6 months, telemetry 90 days, visitor id 30 days); member data states only the right to erasure.
 * « Collecte » repeats what the page says (telemetry only with consent, profile data in the
 * member space); it is not a legal-basis statement, which is the club's to write.
 */
const DATA_ROWS: DataRow[] = [
  {
    data: 'Adresse IP',
    who: 'Visiteurs publics (consultation et GPX)',
    purpose: (
      <>
        <strong>Masquage IP strict :</strong> L&apos;adresse IP de connexion est immédiatement tronquée et
        anonymisée dès l&apos;ingestion (ex. <code className="font-mono text-legend">192.168.xxx.xxx</code>). Aucune
        adresse IP complète n&apos;est persistée.
      </>
    ),
    retention: 'Jamais conservée en entier',
    basis: 'Avec votre accord',
    consent: true,
  },
  {
    data: 'Identifiant de session éphémère',
    who: 'Visiteurs publics (consultation et GPX)',
    purpose: (
      <>
        Généré aléatoirement uniquement avec votre consentement (
        <code className="font-mono text-legend">anon_...</code>), permettant de mesurer le succès d&apos;un parcours ou
        les téléchargements GPX. <strong>Conditionné au consentement :</strong> Aucune mesure d&apos;audience ne
        s&apos;exécute sans votre accord préalable.
      </>
    ),
    retention: 'Témoin 30 jours, télémétrie 90 jours',
    basis: 'Avec votre accord',
    consent: true,
  },
  {
    data: 'Erreurs techniques',
    who: 'Tous les visiteurs, seulement quand quelque chose ne marche pas',
    purpose: (
      <>
        Le message d&apos;erreur, la page et le type d&apos;appareil, pour réparer le site. Sans identifiant de visite :
        le nom n&apos;y figure que pour un membre connecté. L&apos;adresse IP est tronquée.
      </>
    ),
    retention: 'Journal du site, 90 jours',
    basis: 'Fonctionnement du site',
    consent: false,
  },
  {
    data: 'Identification du profil',
    who: 'Membres authentifiés (espace membre)',
    purpose: 'Nom, prénom, adresse e-mail et photo de profil servant à la gestion des pelotons et du classement Carré Vert.',
    retention: 'Effacement sur demande (section 4)',
    basis: 'Espace membre',
    consent: false,
  },
  {
    data: 'Vie du club',
    who: 'Membres authentifiés (espace membre)',
    purpose: 'Votes pour les départs du samedi, réponses aux sondages et avis de sorties cyclistes.',
    retention: 'Effacement sur demande (section 4)',
    basis: 'Espace membre',
    consent: false,
  },
  {
    data: 'Le Brevet',
    who: 'Membres authentifiés (espace membre)',
    purpose: 'Contrôles passés, résultat de l’épreuve et questions à revoir. Visibles par vous et par les administrateurs du site. Sans compte, ils restent dans votre navigateur.',
    retention: 'Effacement sur demande (section 4)',
    basis: 'Espace membre',
    consent: false,
  },
  {
    data: 'Sécurité du compte',
    who: 'Membres authentifiés (espace membre)',
    purpose: 'Mots de passe hashés avec des algorithmes modernes irréversibles et cookies de session sécurisés (HTTP-Only).',
    retention: 'Témoin de session 14 jours',
    basis: 'Espace membre',
    consent: false,
  },
];

/** The sticky index: one entry per numbered section. */
const SECTIONS = [
  { id: 'responsable', label: '1. Responsable et engagements' },
  { id: 'donnees', label: '2. Données et finalités' },
  { id: 'cookies', label: '3. Témoins de connexion' },
  { id: 'droits', label: '4. Vos droits' },
] as const;

export default function ConfidentialitePage(): React.JSX.Element {
  return (
    <div className="min-h-screen bg-paper pb-20 dark:bg-night">
      {/* IGN Sheet Header */}
      <SheetHeader
        sheet="RGPD · Blanmont"
        title="Politique de confidentialité"
        description="Engagements de protection de la vie privée, gestion des traceurs et des cookies, droits des membres : ce que le club collecte, pourquoi et pour combien de temps."
        legend={legendFacts}
        tone="paper"
        actions={<OpenCookiePreferencesButton />}
      />

      {/* Main Content Sections */}
      <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10 lg:px-8">
        {/* Sticky index: a row of anchors on phones, a column that stays in view on wide screens */}
        <nav aria-label="Sommaire" className="mb-8 lg:mb-0">
          <ol className="flex gap-2 overflow-x-auto pb-1 lg:sticky lg:top-24 lg:flex-col lg:gap-0 lg:overflow-visible lg:border-l lg:border-line lg:pb-0 dark:lg:border-night-line">
            {SECTIONS.map((section) => (
              <li key={section.id} className="shrink-0">
                <a
                  href={`#${section.id}`}
                  className="flex min-h-[44px] items-center whitespace-nowrap rounded-sm border border-line px-3 font-narrow text-xs font-bold uppercase tracking-[0.06em] text-ink-2 transition-colors hover:border-brand hover:text-brand lg:-ml-px lg:rounded-none lg:border-0 lg:border-l-2 lg:border-transparent lg:px-4 dark:border-night-line dark:text-snow-2 dark:hover:text-brand-soft lg:dark:border-transparent"
                >
                  {section.label}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="space-y-12">
          {/* Section 1: Introduction */}
          <section id="responsable" aria-labelledby="responsable-titre" className="scroll-mt-24 border border-line bg-paper-2 p-6 dark:border-night-line dark:bg-night-2 sm:rounded-sm">
            <div className="flex items-center gap-3 border-b border-line pb-3 dark:border-night-line">
              <ShieldCheckIcon className="shrink-0 size-6 text-brand dark:text-brand-soft" />
              <h2 id="responsable-titre" className={SECTION_HEADLINE}>
                1. Responsable de traitement et engagements
              </h2>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-ink-2 dark:text-snow-2">
              Le <strong>Cyclo Club Saint-Martin Blanmont</strong> (association sportive cycliste
              fondée en 1978 à Blanmont, Brabant wallon, Belgique) accorde la plus haute importance à
              la protection des données de ses membres et des visiteurs de son site officiel.
              Cette politique expose en toute transparence la manière dont nous traitons vos
              informations lorsque vous naviguez sur notre plateforme ou adhérez à nos sorties.
            </p>
          </section>

          {/* Section 2: Data categories */}
          <section id="donnees" aria-labelledby="donnees-titre" className="scroll-mt-24 border border-line bg-white p-6 dark:border-night-line dark:bg-night-2/70 sm:rounded-sm">
            <div className="flex items-center gap-3 border-b border-line pb-3 dark:border-night-line">
              <CircleStackIcon className="shrink-0 size-6 text-hydro" />
              <h2 id="donnees-titre" className={SECTION_HEADLINE}>
                2. Données collectées et finalités
              </h2>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-ink-2 dark:text-snow-2">
              Une ligne par donnée : qui est concerné, pourquoi elle est traitée, combien de temps
              elle est gardée et à quelle condition elle est collectée.
            </p>

            <div className="mt-6 overflow-x-auto table-stack">
              <table className="w-full border-collapse border border-line text-left font-sans text-xs dark:border-night-line">
                <caption className="sr-only">Données collectées, finalités, conservation et condition de collecte</caption>
                <thead>
                  <tr className="border-b border-line bg-paper font-narrow uppercase tracking-wider text-ink dark:border-night-line dark:bg-night dark:text-snow">
                    <th scope="col" className="p-3">Donnée</th>
                    <th scope="col" className="p-3">Personnes</th>
                    <th scope="col" className="p-3">Finalité et garanties</th>
                    <th scope="col" className="p-3">Conservation</th>
                    <th scope="col" className="p-3">Collecte</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line align-top dark:divide-night-line">
                  {DATA_ROWS.map((row) => (
                    <tr key={row.data} className="bg-white/70 dark:bg-night-2/40">
                      <th scope="row" className="p-3 font-narrow font-bold text-ink dark:text-snow">
                        {row.data}
                      </th>
                      <td data-label="Personnes" className="p-3 text-ink-2 dark:text-snow-2">
                        {row.who}
                      </td>
                      <td data-label="Finalité et garanties" className="p-3 leading-relaxed text-ink-2 dark:text-snow-2">
                        {row.purpose}
                      </td>
                      <td data-label="Conservation" className="p-3 tabular-nums text-ink-3 dark:text-snow-3">
                        {row.retention}
                      </td>
                      <td data-label="Collecte" className="p-3">
                        <Badge variant={row.consent ? 'warning' : 'neutral'} size="sm" className="whitespace-nowrap">
                          {row.basis}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Section 3: Cookies Table */}
          <section id="cookies" aria-labelledby="cookies-titre" className="scroll-mt-24 border border-line bg-paper-2 p-6 dark:border-night-line dark:bg-night-2 sm:rounded-sm">
            <div className="flex items-center gap-3 border-b border-line pb-3 dark:border-night-line">
              <ClockIcon className="shrink-0 size-6 text-ambre" />
              <h2 id="cookies-titre" className={SECTION_HEADLINE}>
                3. Tableau des témoins de connexion (cookies)
              </h2>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-ink-2 dark:text-snow-2">
              Nous n&apos;utilisons aucun cookie de ciblage publicitaire ni aucun traceur provenant
              de régies commerciales. Le tableau ci-dessous répertorie les témoins susceptibles d&apos;être
              déposés sur votre terminal :
            </p>

            <div className="mt-6 overflow-x-auto table-stack">
              <table className="w-full border-collapse border border-line text-left font-sans text-xs dark:border-night-line">
                <thead>
                  <tr className="bg-paper border-b border-line font-narrow uppercase tracking-wider text-ink dark:bg-night dark:border-night-line dark:text-snow">
                    <th className="p-3">Nom du témoin</th>
                    <th className="p-3">Catégorie</th>
                    <th className="p-3">Finalité</th>
                    <th className="p-3">Durée de conservation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line dark:divide-night-line">
                  <tr className="bg-white/70 dark:bg-night-2/40">
                    <td className="p-3 font-narrow tabular-nums font-bold text-ink dark:text-snow">
                      ccb_cookie_consent
                    </td>
                    <td data-label="Catégorie" className="p-3">
                      <Badge variant="success" size="sm" className="whitespace-nowrap">
                        Essentiel
                      </Badge>
                    </td>
                    <td data-label="Finalité" className="p-3 text-ink-2 dark:text-snow-2">
                      Mémorise vos préférences de consentement aux cookies.
                    </td>
                    <td data-label="Durée de conservation" className="p-3 tabular-nums text-ink-3 dark:text-snow-3">6 mois</td>
                  </tr>
                  <tr className="bg-white/70 dark:bg-night-2/40">
                    <td className="p-3 font-narrow tabular-nums font-bold text-ink dark:text-snow">
                      ccb_session / session
                    </td>
                    <td data-label="Catégorie" className="p-3">
                      <Badge variant="success" size="sm" className="whitespace-nowrap">
                        Essentiel
                      </Badge>
                    </td>
                    <td data-label="Finalité" className="p-3 text-ink-2 dark:text-snow-2">
                      Permet l&apos;authentification et la persistance de session membre.
                    </td>
                    <td data-label="Durée de conservation" className="p-3 text-ink-3 dark:text-snow-3">Session (14 jours)</td>
                  </tr>
                  <tr className="bg-white/70 dark:bg-night-2/40">
                    <td className="p-3 font-narrow tabular-nums font-bold text-ink dark:text-snow">
                      ccb_visitor_id
                    </td>
                    <td data-label="Catégorie" className="p-3">
                      <Badge variant="warning" size="sm" className="whitespace-nowrap">
                        Analytique (optionnel)
                      </Badge>
                    </td>
                    <td data-label="Finalité" className="p-3 text-ink-2 dark:text-snow-2">
                      Mesure anonymisée de l&apos;audience des parcours et téléchargements GPX. Bloqué
                      et purgé immédiatement en cas de refus.
                    </td>
                    <td data-label="Durée de conservation" className="p-3 tabular-nums text-ink-3 dark:text-snow-3">30 jours</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* Section 4: Rights & Action */}
          <section id="droits" aria-labelledby="droits-titre" className="scroll-mt-24 border border-line bg-white p-6 dark:border-night-line dark:bg-night-2/70 sm:rounded-sm">
            <div className="flex items-center gap-3 border-b border-line pb-3 dark:border-night-line">
              <UserGroupIcon className="shrink-0 size-6 text-vert" />
              <h2 id="droits-titre" className={SECTION_HEADLINE}>
                4. Vos droits et gestion de vos préférences
              </h2>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-ink-2 dark:text-snow-2">
              Conformément au règlement général sur la protection des données (RGPD), vous disposez
              des droits d&apos;accès, de rectification, de limitation et d&apos;effacement de vos données
              personnelles. Pour toute demande relative à vos données, vous pouvez contacter le
              comité du club via le{' '}
              <Link
                href="/contact"
                className="font-semibold text-ink underline decoration-brand decoration-1 underline-offset-2 hover:decoration-2 dark:text-snow"
              >
                formulaire de contact
              </Link>
              .
            </p>

            <div className="mt-6 flex flex-col items-start gap-4 border border-line bg-paper p-5 dark:border-night-line dark:bg-night sm:flex-row sm:items-center sm:justify-between sm:rounded-sm">
              <div className="space-y-1">
                <p className="font-narrow text-xs font-bold uppercase tracking-wider text-ink dark:text-snow">
                  Préférences actuelles des traceurs
                </p>
                <p className="text-xs text-ink-3 dark:text-snow-3">
                  Vous pouvez révoquer ou accorder votre consentement analytique à tout instant.
                </p>
              </div>

              <OpenCookiePreferencesButton />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
