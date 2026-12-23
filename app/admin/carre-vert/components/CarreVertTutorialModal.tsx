'use client';

import GroupList from '@/app/components/shared/GroupList';
import React from 'react';
import {
  TrophyIcon,
  CheckBadgeIcon,
  DevicePhoneMobileIcon,
  UserGroupIcon,
  PencilSquareIcon,
  ShieldCheckIcon,
  LightBulbIcon,
  CalendarDaysIcon,
} from '@heroicons/react/24/outline';
import AdminTutorialModal from '@/app/admin/components/AdminTutorialModal';

interface CarreVertTutorialModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStartTour: () => void;
}

export default function CarreVertTutorialModal({
  isOpen,
  onClose,
  onStartTour,
}: CarreVertTutorialModalProps): React.ReactElement | null {
  const tabs = [
    {
      id: 'principles',
      label: '1. Règles & Challenge',
      badge: 'Débutant',
      icon: CheckBadgeIcon,
      content: (
        <div className="space-y-4">
          <div className="rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night-2 p-4 text-xs sm:text-sm text-ink dark:text-snow leading-relaxed">
            Le <strong>Carré Vert</strong> est le trophée d&apos;assiduité historique du CC Saint-Martin Blanmont. Il récompense la régularité et la fidélité des cyclistes aux sorties officielles du calendrier tout au long de la saison.
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-md border border-vert/30 bg-vert/5 space-y-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-vert text-white font-extrabold text-xs">
                  1
                </span>
                <h4 className="font-bold text-vert dark:text-vert-strong text-xs uppercase tracking-wider font-narrow">
                  1 Point par Sortie
                </h4>
              </div>
              <p className="text-ink-3 dark:text-snow-3 text-xs leading-relaxed">
                Chaque participation validée à une sortie officielle programmée au calendrier rapporte <strong>1 point d&apos;assiduité</strong> (le fameux « Carré Vert »), avec un maximum de 1 point par weekend.
              </p>
            </div>

            <div className="p-3.5 rounded-md border border-hydro/30 bg-hydro/5 space-y-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-hydro text-white font-extrabold text-xs">
                  G
                </span>
                <h4 className="font-bold text-hydro text-xs uppercase tracking-wider font-narrow">
                  Classement en Ligne
                </h4>
              </div>
              <p className="text-ink-3 dark:text-snow-3 text-xs leading-relaxed">
                Le classement public (<span className="text-brand font-narrow tabular-nums text-xs">/leaderboard</span>) affiche les cyclistes par rang global, avec des filtres par groupe de niveau (<GroupList />).
              </p>
            </div>
          </div>

          <div className="rounded-md border border-ambre/30 bg-ambre/5 p-4 flex items-start gap-3">
            <LightBulbIcon className="h-5 w-5 text-ambre shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="font-bold text-ink dark:text-white text-xs">Règle de fin de saison :</span>
              <p className="text-xs text-ink-3 dark:text-snow-3">
                En fin d&apos;année, les lauréats du Carré Vert sont mis à l&apos;honneur lors de l&apos;Assemblée Générale du club avec remise de récompenses officielles et attribution du maillot d&apos;assiduité.
              </p>
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'website_ticks',
      label: '2. Pointer les présences',
      badge: 'Confirmé',
      icon: PencilSquareIcon,
      content: (
        <div className="space-y-4">
          <div className="rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night-2 p-4 text-xs sm:text-sm text-ink dark:text-snow leading-relaxed">
            <strong>Seuls les pointages faits sur le site comptent.</strong> Le tableur Google Sheets du club n&apos;est plus relu : une présence qui n&apos;est pas pointée ici ne rapporte pas de Carré Vert.
          </div>

          <div className="space-y-3">
            <div className="p-3.5 rounded-md border border-line dark:border-night-line bg-paper dark:bg-night space-y-1">
              <div className="flex items-center gap-2">
                <DevicePhoneMobileIcon className="h-4 w-4 text-vert" aria-hidden="true" />
                <span className="font-bold text-ink dark:text-white text-xs uppercase tracking-wider font-narrow">
                  Au départ : Pointage Express
                </span>
              </div>
              <p className="text-ink-3 dark:text-snow-3 text-xs leading-relaxed">
                Le jour de la sortie, les membres qui ont répondu présent au sondage sont déjà cochés. Décochez les absents et ajoutez les autres depuis votre téléphone.
              </p>
            </div>

            <div className="p-3.5 rounded-md border border-line dark:border-night-line bg-paper dark:bg-night space-y-1">
              <div className="flex items-center gap-2">
                <PencilSquareIcon className="h-4 w-4 text-hydro" aria-hidden="true" />
                <span className="font-bold text-ink dark:text-white text-xs uppercase tracking-wider font-narrow">
                  Après coup : cette page
                </span>
              </div>
              <p className="text-ink-3 dark:text-snow-3 text-xs leading-relaxed">
                Un oubli ou une erreur ? Choisissez la sortie dans la liste, puis cochez ou décochez les membres. La correction est définitive, rien ne l&apos;efface pendant la nuit.
              </p>
            </div>

            <div className="p-3.5 rounded-md border border-line dark:border-night-line bg-paper dark:bg-night space-y-1">
              <div className="flex items-center gap-2">
                <ShieldCheckIcon className="h-4 w-4 text-ambre" />
                <span className="font-bold text-ink dark:text-white text-xs uppercase tracking-wider font-narrow">
                  Un seul classement
                </span>
              </div>
              <p className="text-ink-3 dark:text-snow-3 text-xs leading-relaxed">
                Un membre pointé sur les deux écrans ne compte qu&apos;une fois. Le classement, l&apos;accueil et les statistiques se calculent directement à partir des pointages.
              </p>
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'seasons_hall_of_fame',
      label: '3. Multi-Saisons & Hall of Fame',
      badge: 'Avancé',
      icon: TrophyIcon,
      content: (
        <div className="space-y-4">
          <div className="rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night-2 p-4 text-xs sm:text-sm text-ink dark:text-snow leading-relaxed">
            Le système gère l&apos;<strong>historique complet du club</strong> avec sélecteur de saison et Panthéon des légendes de Blanmont.
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-md border border-line dark:border-night-line bg-paper dark:bg-night space-y-1.5">
              <div className="flex items-center gap-2">
                <CalendarDaysIcon className="h-4 w-4 text-brand" />
                <h4 className="font-bold text-ink dark:text-white text-xs uppercase tracking-wider font-narrow">
                  Archives 2025, 2026 &amp; Saisons Futures
                </h4>
              </div>
              <p className="text-ink-3 dark:text-snow-3 text-xs leading-relaxed">
                Le sélecteur de saison sur la page publique permet de consulter le palmarès figé des années précédentes tout en suivant le classement actif de la saison en cours.
              </p>
            </div>

            <div className="p-3.5 rounded-md border border-line dark:border-night-line bg-paper dark:bg-night space-y-1.5">
              <div className="flex items-center gap-2">
                <TrophyIcon className="h-4 w-4 text-ambre" />
                <h4 className="font-bold text-ink dark:text-white text-xs uppercase tracking-wider font-narrow">
                  Hall of Fame (Panthéon)
                </h4>
              </div>
              <p className="text-ink-3 dark:text-snow-3 text-xs leading-relaxed">
                Le Hall of Fame cumule l&apos;ensemble des points acquis par chaque coureur depuis sa première adhésion au club, immortalisant l&apos;engagement des vétérans.
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night-2 space-y-1.5">
            <div className="flex items-center gap-2">
              <UserGroupIcon className="h-4 w-4 text-vert" />
              <h4 className="font-bold text-ink dark:text-white text-xs uppercase tracking-wider font-narrow">
                Pointage Direct sur le Web
              </h4>
            </div>
            <p className="text-ink-3 dark:text-snow-3 text-xs leading-relaxed">
              Pointez les cyclistes directement depuis le panneau latéral de cette page ou via le <strong>Pointage Express</strong> sur smartphone au départ.
            </p>
          </div>
        </div>
      ),
    },
  ];

  return (
    <AdminTutorialModal
      isOpen={isOpen}
      onClose={onClose}
      onStartTour={() => {
        onClose();
        onStartTour();
      }}
      title="Guide du Carré Vert"
      badge="Challenge Club"
      subtitle="Maîtrisez le challenge d'assiduité du club, le pointage des présences et l'historique multi-saisons."
      icon={TrophyIcon}
      iconColorClass="bg-vert/10 text-vert border-vert/30"
      tabs={tabs}
      tourButtonLabel="Lancer la visite interactive"
    />
  );
}
