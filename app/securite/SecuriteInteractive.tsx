'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { buttonVariants } from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import { cn } from '../utils/cn';
import { SECTION_HEADLINE } from '../components/ui/sectionHeadline';
import {
  SignalPotholeIcon,
  SignalDeviationIcon,
  SignalStopIcon,
  SignalVehicleIcon,
  SignalIntersectionIcon,
  SignalRelayIcon,
  SignalSingleFileIcon,
} from './SignalIcons';
import { ArrowRightIcon } from '@heroicons/react/24/outline';

interface SignalItem {
  id: string;
  category: 'sol' | 'trafic' | 'groupe';
  title: string;
  voice: string;
  gesture: string;
  action: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SIGNALS_DATA: SignalItem[] = [
  {
    id: 'trou',
    category: 'sol',
    title: 'Nid-de-poule et gravillons',
    voice: '« TROU ! » ou « GRAVIER ! »',
    gesture: 'Pointer l’index vers le sol du côté du danger.',
    action: 'Relayer le cri et le geste jusqu’en queue.',
    icon: SignalPotholeIcon,
  },
  {
    id: 'obstacle-lateral',
    category: 'sol',
    title: 'Obstacle latéral ou véhicule à l’arrêt',
    voice: '« À GAUCHE ! » ou « À DROITE ! »',
    gesture: 'Main dans le dos ondulant vers la direction d’évitement.',
    action: 'Décaler la ligne en souplesse sans freiner.',
    icon: SignalDeviationIcon,
  },
  {
    id: 'ralentissement',
    category: 'groupe',
    title: 'Ralentissement et arrêt',
    voice: '« ÇA RALENTIT ! » ou « ARRÊT ! »',
    gesture: 'Bras droit levé verticalement, paume ouverte.',
    action: 'Freinage progressif à deux mains pour amortir l’accordéon.',
    icon: SignalStopIcon,
  },
  {
    id: 'vehicule-face',
    category: 'trafic',
    title: 'Véhicule en face (route étroite)',
    voice: '« VOITURE EN FACE ! »',
    gesture: 'Aucun geste : deux mains fermes sur les cocottes.',
    action: 'Resserrer la double file à droite sans mordre le bas-côté.',
    icon: SignalVehicleIcon,
  },
  {
    id: 'vehicule-arriere',
    category: 'trafic',
    title: 'Véhicule en approche arrière',
    voice: '« VOITURE DERRIÈRE ! »',
    gesture: 'Cri lancé depuis la queue de peloton.',
    action: 'Faire remonter l’alerte jusqu’en tête.',
    icon: SignalVehicleIcon,
  },
  {
    id: 'file-indienne',
    category: 'groupe',
    title: 'Passage en simple file',
    voice: '« EN FILE ! »',
    gesture: 'Index levé au-dessus du casque.',
    action: 'Le coureur de gauche s’intercale derrière son binôme.',
    icon: SignalSingleFileIcon,
  },
  {
    id: 'carrefour',
    category: 'trafic',
    title: 'Carrefour et cédez le passage',
    voice: '« LIBRE ! » ou « STOP ! »',
    gesture: 'Bras tendu vers l’avant (libre) ou main levée haute (stop).',
    action: 'Ne crier « Libre » que si la vue est dégagée à 100 %.',
    icon: SignalIntersectionIcon,
  },
  {
    id: 'relais',
    category: 'groupe',
    title: 'Fin de relais en tête',
    voice: '« ON TOURNE ! »',
    gesture: 'Coup de coude franc du côté du dégagement.',
    action: 'S’écarter sans couper l’effort, laisser monter la ligne active.',
    icon: SignalRelayIcon,
  },
];

const PACELINE_STEPS = [
  {
    step: 1,
    title: 'Allure constante en tête',
    summary: 'Conserver la vitesse du peloton. Ne jamais accélérer en prenant le vent sous peine de casser le groupe.',
  },
  {
    step: 2,
    title: 'Signal par coup de coude',
    summary: 'Après 30 à 60 secondes en tête, signaler sa fin de passage d’un coup de coude franc du côté de sortie.',
  },
  {
    step: 3,
    title: 'Glisse latérale dans le vent',
    summary: 'Se décaler de 50 cm à 1 m et laisser glisser le peloton en continuant de pédaler avec souplesse.',
  },
  {
    step: 4,
    title: 'Raccrochage en dernière roue',
    summary: 'Sur l’annonce « Dernière roue ! » du serre-file, relancer avec anticipation pour reprendre l’aspiration.',
  },
];

const EMERGENCY_STEPS = [
  {
    step: '01',
    label: 'Protéger',
    instruction: 'Placer deux cyclistes à 50 mètres en amont et en aval pour ralentir le trafic et bloquer le sur-accident.',
  },
  {
    step: '02',
    label: 'Casque intouchable',
    instruction: 'Ne jamais retirer le casque d’un coureur au sol. Protéger l’axe tête-cou-tronc.',
  },
  {
    step: '03',
    label: 'Alerte 112',
    instruction: 'Relever les coordonnées GPS (compteur/smartphone) et la commune avant de joindre le 112.',
  },
  {
    step: '04',
    label: 'Fiche ICE',
    instruction: 'Ouvrir l’app CC Blanmont pour joindre immédiatement le contact d’urgence enregistré par le membre.',
  },
];

export default function SecuriteInteractive(): React.ReactElement {
  const [activeCategory, setActiveCategory] = useState<'all' | 'sol' | 'trafic' | 'groupe'>('all');

  const filteredSignals = SIGNALS_DATA.filter((s) =>
    activeCategory === 'all' ? true : s.category === activeCategory
  );

  return (
    <div className="space-y-16">
      {/* ──── Section : Lexique Scannable des Signaux ──── */}
      <section id="signaux" className="space-y-6 scroll-mt-28">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-4 pb-4 border-b border-line dark:border-night-line">
          <div className="space-y-1">
            <h2 className={SECTION_HEADLINE}>
              Signaux vocaux et gestuels
            </h2>
            <p className="text-xs sm:text-sm text-ink-3 dark:text-snow-3">
              Tout signal visuel est doublé immédiatement par une annonce vocale forte.
            </p>
          </div>

          {/* Category Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none text-xs">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={`px-3 py-1.5 min-h-[44px] inline-flex items-center justify-center rounded-md font-semibold transition-colors shrink-0 ${
                activeCategory === 'all'
                  ? 'bg-ink text-white dark:bg-white dark:text-ink'
                  : 'bg-white dark:bg-night-2 border border-line dark:border-night-line text-ink-3 dark:text-snow-3 hover:border-line-strong'
              }`}
            >
              Tous ({SIGNALS_DATA.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveCategory('sol')}
              className={`px-3 py-1.5 min-h-[44px] inline-flex items-center justify-center rounded-md font-semibold transition-colors shrink-0 ${
                activeCategory === 'sol'
                  ? 'bg-ink text-white dark:bg-snow dark:text-night'
                  : 'bg-white dark:bg-night-2 border border-line dark:border-night-line text-ink-3 dark:text-snow-3 hover:border-line-strong'
              }`}
            >
              Chaussée
            </button>
            <button
              type="button"
              onClick={() => setActiveCategory('trafic')}
              className={`px-3 py-1.5 min-h-[44px] inline-flex items-center justify-center rounded-md font-semibold transition-colors shrink-0 ${
                activeCategory === 'trafic'
                  ? 'bg-ink text-white dark:bg-snow dark:text-night'
                  : 'bg-white dark:bg-night-2 border border-line dark:border-night-line text-ink-3 dark:text-snow-3 hover:border-line-strong'
              }`}
            >
              Trafic
            </button>
            <button
              type="button"
              onClick={() => setActiveCategory('groupe')}
              className={`px-3 py-1.5 min-h-[44px] inline-flex items-center justify-center rounded-md font-semibold transition-colors shrink-0 ${
                activeCategory === 'groupe'
                  ? 'bg-ink text-white dark:bg-snow dark:text-night'
                  : 'bg-white dark:bg-night-2 border border-line dark:border-night-line text-ink-3 dark:text-snow-3 hover:border-line-strong'
              }`}
            >
              Peloton
            </button>
          </div>
        </div>

        {/* Signals as a legend: one hairline row per signal, columns line up (#349). */}
        <div>
          <div
            aria-hidden="true"
            className="hidden border-b border-ink py-2.5 font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 lg:grid lg:grid-cols-[minmax(0,15rem)_11rem_minmax(0,1fr)_minmax(0,1fr)] lg:gap-6 dark:border-snow-3 dark:text-snow-3"
          >
            <span>Signal</span>
            <span>Annonce</span>
            <span>Geste</span>
            <span>Réaction</span>
          </div>
          <ul role="list" className="border-t-2 border-ink lg:border-t-0 dark:border-snow-2">
            {filteredSignals.map((item) => {
              const Icon = item.icon;
              return (
                <li
                  key={item.id}
                  className="grid gap-x-6 gap-y-1.5 border-b border-line py-4 lg:grid-cols-[minmax(0,15rem)_11rem_minmax(0,1fr)_minmax(0,1fr)] dark:border-night-line"
                >
                  <h3 className="flex items-center gap-3 text-sm font-bold leading-tight text-ink dark:text-snow">
                    <Icon className="size-5 shrink-0 text-ink dark:text-snow" />
                    {item.title}
                  </h3>
                  <p className="font-narrow text-sm font-bold text-ink-2 dark:text-snow-2">
                    {item.voice}
                  </p>
                  <p className="text-xs leading-normal text-ink-3 dark:text-snow-3">
                    {item.gesture}
                  </p>
                  <p className="text-xs font-medium leading-normal text-ink dark:text-snow">
                    {item.action}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ──── Section : Déroulé Linéaire du Relais (Paceline) ──── */}
      <section id="relais" className="space-y-6 scroll-mt-28">
        <div className="space-y-1 max-w-2xl">
          <h2 className={SECTION_HEADLINE}>
            Rotation du relais en 4 temps
          </h2>
          <p className="text-xs sm:text-sm text-ink-3 dark:text-snow-3">
            La double file permet d&apos;économiser jusqu&apos;à 35 % d&apos;énergie. Les passages s&apos;enchaînent avec une vitesse strictement régulière.
          </p>
        </div>

        {/* The four beats as one numbered list, read top to bottom (#349). */}
        <ol className="max-w-3xl border-t-2 border-ink dark:border-snow-2">
          {PACELINE_STEPS.map((step) => (
            <li
              key={step.step}
              className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4 border-b border-line py-4 dark:border-night-line"
            >
              <span className="font-wide text-2xl font-extrabold tabular-nums leading-none text-ink dark:text-snow">
                {step.step}
              </span>
              <div>
                <h3 className="text-sm font-bold leading-snug text-ink dark:text-snow">
                  {step.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-3 dark:text-snow-3">
                  {step.summary}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* ──── Section : Protocole Chute & Urgence 112 ──── */}
      <section id="urgence" className="space-y-6 scroll-mt-28">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-4 border-b border-line dark:border-night-line">
          <div className="space-y-1">
            <h2 className={SECTION_HEADLINE}>
              Protocole en cas de chute
            </h2>
            <p className="text-xs sm:text-sm text-ink-3 dark:text-snow-3">
              Les 4 priorités réflexes en cas de sinistre sur la chaussée.
            </p>
          </div>

          <Badge variant="outline">Appel d&apos;urgence : 112</Badge>
        </div>

        {/* 4 emergency steps as a numbered list: each title appears once (#349). */}
        <ol className="max-w-3xl border-t-2 border-ink dark:border-snow-2">
          {EMERGENCY_STEPS.map((item) => (
            <li
              key={item.step}
              className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4 border-b border-line py-4 dark:border-night-line"
            >
              <span className="font-wide text-2xl font-extrabold tabular-nums leading-none text-ink dark:text-snow">
                {item.step}
              </span>
              <div>
                <h3 className="text-sm font-bold text-ink dark:text-snow">{item.label}</h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-3 dark:text-snow-3">
                  {item.instruction}
                </p>
              </div>
            </li>
          ))}
        </ol>

        {/* ICE Action Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-lg bg-white dark:bg-night-2 border border-line dark:border-night-line shadow-xs">
          <span className="text-xs text-ink-3 dark:text-snow-3">
            Vos coordonnées d&apos;urgence ICE doivent être tenues à jour sur votre profil membre.
          </span>
          <Link
            href="/profile"
            className={cn(buttonVariants({ variant: 'outline' }), 'shrink-0')}
          >
            <span>Vérifier ma fiche ICE</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>
    </div>
  );
}
