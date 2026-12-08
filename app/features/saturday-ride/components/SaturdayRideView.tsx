'use client';

import React from 'react';
import Link from 'next/link';
import { LockClosedIcon, MapIcon } from '@heroicons/react/24/outline';
import { useAuth } from '@/app/context/AuthContext';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import Badge from '@/app/components/ui/Badge';
import { buttonVariants } from '@/app/components/ui/Button';
import EmptyState from '@/app/components/ui/EmptyState';
import GroupList from '@/app/components/shared/GroupList';
import { loginUrlFor } from '@/app/lib/auth/safe-redirect';
import { weekendSchedule, weekendTimes } from '@/app/lib/weekendSchedule';
import { pluralize } from '@/app/utils/format';
import type { Member, SaturdayRide, Trace, Vote } from '@/app/types';
import type { SaturdayRideCandidateMeta } from '../lib/derived-ride';
import SaturdayRideSession from './SaturdayRideSession';

interface Props {
  traces: Trace[];
  members?: Pick<Member, 'id' | 'name' | 'role'>[];
  activeRides: SaturdayRide[];
  votes: Vote[];
  enabled?: boolean;
  candidateMeta?: Record<string, SaturdayRideCandidateMeta>;
}

/**
 * Dedicated `/saturday-ride` topographic sheet:
 * opens with the Carte IGN cartouche and shows the active vote session(s),
 * or an explicit empty/disabled/sign-in state.
 */
export default function SaturdayRideView({
  traces,
  activeRides,
  votes,
  enabled = true,
  candidateMeta,
}: Props): React.ReactElement {
  const { isAuthenticated } = useAuth();
  const { saturdayDeparture } = weekendTimes(weekendSchedule(new Date()));
  const totalVotes = votes.length;

  const statusBadge = !enabled
    ? { label: 'Désactivé', variant: 'paper' as const }
    : activeRides.length > 0
      ? { label: 'Vote ouvert', variant: 'success' as const }
      : { label: 'Clôturé', variant: 'paper' as const };

  return (
    <div className="transition-colors duration-200">
      <SheetHeader
        sheet="Sortie du samedi"
        focus={{ x: 50, y: 50 }}
        title="La sortie du samedi"
        titleBadge={<Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>}
        description="Comparez le parcours prévu et son alternative, puis votez pour la prochaine sortie du club."
        legend={[
          { term: 'Rendez-vous', value: 'Place de la Féchère', hint: `Départ ${saturdayDeparture}` },
          { term: 'Groupes', value: <GroupList /> },
          {
            term: 'Vote peloton',
            value: !enabled ? 'Désactivé' : activeRides.length > 0 ? 'En cours' : 'Clôturé',
            hint: enabled && activeRides.length > 0 ? pluralize(totalVotes, 'vote') : undefined,
          },
        ]}
        actions={
          enabled && activeRides.length > 0 && !isAuthenticated ? (
            <Link
              href={loginUrlFor('/saturday-ride')}
              className={buttonVariants({ variant: 'default' })}
            >
              Se connecter pour voter
            </Link>
          ) : undefined
        }
      />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        {!enabled ? (
          <EmptyState
            icon={MapIcon}
            title="Vote de parcours désactivé"
            headingLevel={2}
            description="Le vote du parcours du samedi est actuellement désactivé dans les paramètres du club."
            primaryAction={{ label: 'Voir le sondage du week-end', href: '/sondage' }}
            secondaryAction={{ label: 'Consulter le calendrier', href: '/calendrier' }}
          />
        ) : activeRides.length === 0 ? (
          !isAuthenticated ? (
            <EmptyState
              icon={LockClosedIcon}
              title="Connexion requise"
              headingLevel={2}
              description="Connectez-vous pour voter le parcours de samedi."
              primaryAction={{
                label: 'Se connecter pour voter',
                href: loginUrlFor('/saturday-ride'),
              }}
            />
          ) : (
            <EmptyState
              icon={MapIcon}
              title="Aucune session de vote active"
              headingLevel={2}
              description="Il n’y a actuellement aucune sortie ouverte au vote. Dès qu’une trace et une alternative sont associées à la prochaine sortie du samedi, le vote s’ouvre automatiquement."
              primaryAction={{ label: 'Voir le sondage du week-end', href: '/sondage' }}
              secondaryAction={{ label: 'Parcourir les traces GPS', href: '/traces' }}
            />
          )
        ) : (
          <div className="space-y-12">
            {activeRides.map((ride) => (
              <SaturdayRideSession
                key={ride.id}
                ride={ride}
                traces={traces}
                votes={votes}
                candidateMeta={candidateMeta}
                returnPath="/saturday-ride"
                headingLevel={2}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
