import React from 'react';
import type { Metadata } from 'next';
import {
  ShieldCheckIcon,
  WrenchScrewdriverIcon,
  CheckBadgeIcon,
  PhoneIcon,

} from '@heroicons/react/24/outline';
import { PelotonRoadDiagram, HalfWheelingDiagram } from './SafetyDiagrams';
import SecuriteInteractive from './SecuriteInteractive';
import { SheetHeader } from '../components/carte/SheetHeader';
import { buttonVariants } from '../components/ui/Button';
import { cn } from '../utils/cn';
import { SECTION_HEADLINE } from '../components/ui/sectionHeadline';

export const metadata: Metadata = {
  title: 'Sécurité en peloton et code 43bis | CC Saint-Martin Blanmont',
  description:
    'Règles de sécurité en peloton, code de la route belge (art. 43bis), gestuelle normalisée et protocoles d’urgence du Cyclo Club Saint-Martin Blanmont.',
};

/** Pre-departure checklists: icon, title and one line per check (bold lead + rest of the sentence). */
const CHECKLISTS = [
  {
    title: 'Atelier (avant le départ)',
    icon: WrenchScrewdriverIcon,
    items: [
      { strong: 'Pression des pneus 28–30 mm', text: ' : 4,5–5,5 bar (chambre) / 3,5–4,5 bar (tubeless).' },
      { strong: 'Freinage', text: ' : usure des patins/plaquettes et course ferme.' },
      { strong: 'Axes traversants', text: ' : serrage ferme vérifié au départ.' },
      { strong: 'Transmission', text: ' : chaîne lubrifiée, zéro saut sous l’effort.' },
    ],
  },
  {
    title: 'Sacoche (autonomie)',
    icon: CheckBadgeIcon,
    items: [
      { strong: '1 à 2 chambres à air', text: ' adaptées à la hauteur de vos jantes.' },
      { strong: 'Démonte-pneus', text: ' + mini-pompe ou 2 cartouches CO2.' },
      { strong: 'Multi-outil', text: ' avec dérive-chaîne et maillon rapide compatible.' },
      { strong: 'Mèches tubeless', text: ' pour montage sans chambre.' },
    ],
  },
  {
    title: 'Sur le cycliste',
    icon: ShieldCheckIcon,
    items: [
      { strong: 'Casque EN 1078', text: ' jugulaire verrouillée sans jeu.' },
      { strong: 'Éclairage rouge arrière', text: ' activé par temps sombre ou brume.' },
      { strong: 'GSM chargé à 100 %', text: ' avec fiche ICE à jour dans l’app.' },
      { strong: '2 bidons + ravitaillement', text: ' (1 bidon et 1 barre par heure).' },
    ],
  },
];

export default function SecuritePage(): React.ReactElement {
  return (
    <main className="min-h-screen bg-paper dark:bg-night text-ink dark:text-snow transition-colors duration-200">
      <SheetHeader
        sheet="Charte de sécurité"
        focus={{ x: 44, y: 56 }}
        title="Sécurité en peloton"
        description="« On part ensemble, on rentre ensemble ». Règles de circulation belge (art. 43bis), gestuelle officielle du peloton et protocoles d’urgence du Cyclo Club Saint-Martin Blanmont."
        legend={[
          { term: 'Code de la route belge', value: 'Article 43bis', hint: 'Double file dès 15 · Capitaines C3' },
          { term: 'Groupes encadrés', value: '15 à 50 cyclistes' },
          { term: 'Urgence', value: '112', hint: 'Secours d’urgence & fiche ICE' },
        ]}
        actions={
          <a
            href="#urgence"
            className={cn(buttonVariants({ size: 'lg' }), 'gap-2.5')}
          >
            <PhoneIcon className="size-4" aria-hidden="true" />
            <span>Protocole d&apos;urgence (112)</span>
          </a>
        }
      />

      {/* ──── Sticky Jump Navigator Bar ──── */}
      <nav
        aria-label="Sommaire de la charte"
        className="sticky top-16 z-30 bg-paper dark:bg-night border-b border-line dark:border-night-line py-2.5 px-4 transition-colors"
      >
        <div className="max-w-7xl mx-auto flex items-center gap-2 overflow-x-auto scrollbar-none text-xs">
          <span className="text-ink-3 dark:text-snow-3 text-xs font-semibold uppercase tracking-wider shrink-0 mr-1">
            Aller à :
          </span>
          <a
            href="#art43bis"
            className="px-3 py-1.5 min-h-[44px] inline-flex items-center justify-center rounded-md bg-paper dark:bg-night-2 border border-line dark:border-night-line font-semibold text-ink dark:text-snow hover:border-ink dark:hover:border-snow-3 shrink-0 transition-colors"
          >
            Code, art. 43bis
          </a>
          <a
            href="#demi-roue"
            className="px-3 py-1.5 min-h-[44px] inline-flex items-center justify-center rounded-md bg-paper dark:bg-night-2 border border-line dark:border-night-line font-semibold text-ink dark:text-snow hover:border-ink dark:hover:border-snow-3 shrink-0 transition-colors"
          >
            Roue croisée
          </a>
          <a
            href="#signaux"
            className="px-3 py-1.5 min-h-[44px] inline-flex items-center justify-center rounded-md bg-paper dark:bg-night-2 border border-line dark:border-night-line font-semibold text-ink dark:text-snow hover:border-ink dark:hover:border-snow-3 shrink-0 transition-colors"
          >
            Signaux
          </a>
          <a
            href="#relais"
            className="px-3 py-1.5 min-h-[44px] inline-flex items-center justify-center rounded-md bg-paper dark:bg-night-2 border border-line dark:border-night-line font-semibold text-ink dark:text-snow hover:border-ink dark:hover:border-snow-3 shrink-0 transition-colors"
          >
            Relais
          </a>
          <a
            href="#urgence"
            className="px-3 py-1.5 min-h-[44px] inline-flex items-center justify-center rounded-md bg-paper dark:bg-night-2 border border-line dark:border-night-line font-semibold text-ink dark:text-snow hover:border-ink dark:hover:border-snow-3 shrink-0 transition-colors"
          >
            Urgence 112
          </a>
          <a
            href="#materiel"
            className="px-3 py-1.5 min-h-[44px] inline-flex items-center justify-center rounded-md bg-paper dark:bg-night-2 border border-line dark:border-night-line font-semibold text-ink dark:text-snow hover:border-ink dark:hover:border-snow-3 shrink-0 transition-colors"
          >
            Matériel
          </a>
        </div>
      </nav>

      {/* ──── Main Editorial Content ──── */}
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 space-y-16">
        {/* ──── Section 1 : Cadre Légal (Article 43bis) ──── */}
        <section id="art43bis" className="space-y-8 scroll-mt-28">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Col (7 cols): Linear Editorial Clauses (No Nested Cards) */}
            <div className="lg:col-span-7 space-y-6">
              <div className="space-y-2">
                <h2 className={SECTION_HEADLINE}>
                  L&apos;article 43bis du code belge
                </h2>
                <p className="text-xs sm:text-sm text-ink-3 dark:text-snow-3 leading-relaxed">
                  L&apos;Arrêté Royal du 1er décembre 1975 confère au groupe cycliste un statut spécifique qui
                  protège l&apos;allure collective tout en encadrant ses devoirs sur la chaussée.
                </p>
              </div>

              {/* Clean Typographic Clauses Divided by Hairlines */}
              <div className="divide-y divide-line dark:divide-night-line border-t border-b border-line dark:border-night-line">
                {/* Clause 1 */}
                <div className="py-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-ink dark:text-white">
                      Seuil de 15 coureurs et dispense de piste cyclable
                    </h3>
                    <span className="text-xs font-semibold text-ink-3 dark:text-snow-3">§1</span>
                  </div>
                  <p className="text-xs text-ink-3 dark:text-snow-3 leading-relaxed">
                    Dès <strong>15 participants</strong>, le peloton n&apos;est plus tenu d&apos;emprunter les pistes
                    cyclables inadaptées à un roulage à 28–34 km/h. Sous 15 coureurs, le groupe applique les règles
                    individuelles (piste obligatoire, file indienne si dépassement).
                  </p>
                </div>

                {/* Clause 2 */}
                <div className="py-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-ink dark:text-white">
                      Deux de front permanents sur la voie de droite
                    </h3>
                    <span className="text-xs font-semibold text-ink-3 dark:text-snow-3">§2</span>
                  </div>
                  <p className="text-xs text-ink-3 dark:text-snow-3 leading-relaxed">
                    Le peloton roule en <strong>double file permanente</strong>. Règle absolue : occuper strictement
                    la moitié droite de la chaussée et <strong>ne jamais franchir la ligne médiane</strong>.
                  </p>
                </div>

                {/* Clause 3 */}
                <div className="py-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-ink dark:text-white">
                      Capitaines de route assermentés et disque C3
                    </h3>
                    <span className="text-xs font-semibold text-ink-3 dark:text-snow-3">§3</span>
                  </div>
                  <p className="text-xs text-ink-3 dark:text-snow-3 leading-relaxed">
                    Deux capitaines de route minimum équipés du brassard tricolore encadrent le groupe.
                    Aux carrefours sans feux, ils déploient le <strong>disque C3</strong> pour neutraliser la priorité
                    et faire passer le peloton en un bloc compact.
                  </p>
                </div>
              </div>
            </div>

            {/* Right Col (5 cols): Clean Tactical Diagram */}
            <div className="lg:col-span-5">
              <PelotonRoadDiagram />
            </div>
          </div>
        </section>

        {/* ──── Section 2 : Règle Fondamentale de la Roue Croisée ──── */}
        <section id="demi-roue" className="scroll-mt-28">
          <HalfWheelingDiagram />
        </section>

        {/* ──── Section 3 : Interactive Console (Signaux, Paceline, Urgence) ──── */}
        <SecuriteInteractive />

        {/* ──── Section 4 : Checklist Vélo & Matériel Requis ──── */}
        <section id="materiel" className="space-y-6 pt-8 border-t border-line dark:border-night-line scroll-mt-28">
          <div className="max-w-2xl space-y-1">
            <h2 className={SECTION_HEADLINE}>
              Liste de contrôle du matériel au départ
            </h2>
            <p className="text-xs sm:text-sm text-ink-3 dark:text-snow-3">
              Une défaillance mécanique met en jeu la sécurité de tout le peloton. Les trois vérifications indispensables :
            </p>
          </div>

          {/* Three checklists as open columns under an ink rule, not three bordered cards (#349) */}
          <div className="grid grid-cols-1 gap-x-10 gap-y-8 pt-2 md:grid-cols-3">
            {CHECKLISTS.map((list) => (
              <div key={list.title} className="border-t-2 border-ink dark:border-snow-2">
                <h3 className="flex items-center gap-2.5 py-3 text-sm font-bold text-ink dark:text-white">
                  <list.icon className="h-4 w-4 shrink-0 text-ink dark:text-snow" />
                  {list.title}
                </h3>
                <ul role="list" className="divide-y divide-line text-xs text-ink-3 dark:divide-night-line dark:text-snow-3">
                  {list.items.map((item) => (
                    <li key={item.strong} className="py-2.5">
                      <strong className="text-ink-2 dark:text-snow-2">{item.strong}</strong>
                      {item.text}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
