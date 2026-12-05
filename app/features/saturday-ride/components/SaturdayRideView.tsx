'use client';

import { useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import Link from 'next/link';
import { Member, SaturdayRide, Trace, Vote } from '../../../types';
import { submitVoteAction } from '../../../actions';
import { CheckCircleIcon, ArrowDownTrayIcon, ArrowRightIcon } from '@heroicons/react/20/solid';
import TraceCard from '../../traces/components/TraceCard';
import { cn } from '../../../utils/cn';
import { SheetHeader } from '../../../components/carte/SheetHeader';
import EmptyState from '../../../components/ui/EmptyState';
import { loginUrlFor } from '../../../lib/auth/safe-redirect';
import { LockClosedIcon, MapIcon } from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import GroupList from '../../../components/shared/GroupList';
import CandidateComparison from './CandidateComparison';
import CandidateShareBar from './CandidateShareBar';
import { candidateShares } from '../lib/vote-compare';

interface Props {
    traces: Trace[];
    members: Member[];
    activeRides: SaturdayRide[];
    votes: Vote[];
}


export default function SaturdayRideView({ traces, members, activeRides, votes }: Props) {
    const { user, isAuthenticated } = useAuth();
    const [votingRideIds, setVotingRideIds] = useState<string[]>([]);
    const [optimisticVotes, setOptimisticVotes] = useState<Record<string, { traceId: string, memberId: string }>>({});

    const currentUser = user ? members.find(m => m.id === user.id) : null;
    const isAdmin = currentUser?.role.includes('President') || currentUser?.role.includes('Admin');

    const handleVote = async (rideId: string, traceId: string) => {
        if (!currentUser || votingRideIds.includes(rideId)) return;

        const previousOptimistic = optimisticVotes[rideId];
        setOptimisticVotes(prev => ({
            ...prev,
            [rideId]: { traceId, memberId: currentUser.id }
        }));
        setVotingRideIds(prev => [...prev, rideId]);

        try {
            await submitVoteAction(rideId, currentUser.id, traceId);
            toast.success('Votre vote a été enregistré.');
        } catch (e) {
            console.error(e);
            if (previousOptimistic) {
                setOptimisticVotes(prev => ({ ...prev, [rideId]: previousOptimistic }));
            } else {
                setOptimisticVotes(prev => {
                    const newState = { ...prev };
                    delete newState[rideId];
                    return newState;
                });
            }
            toast.error('Impossible de soumettre le vote. Veuillez réessayer.');
        } finally {
            setVotingRideIds(prev => prev.filter(id => id !== rideId));
        }
    };

    return (
        <div className="transition-colors duration-200">
            <SheetHeader
                sheet="Sortie du samedi"
                focus={{ x: 50, y: 50 }}
                title="La sortie du samedi"
                description="Votez pour le parcours de la prochaine sortie club et consultez les propositions en direct."
                legend={[
                    { term: 'Rendez-vous', value: 'Place de la Féchère' },
                    { term: 'Groupes', value: <GroupList /> },
                    { term: 'Vote peloton', value: activeRides.length > 0 ? 'En cours' : 'Clôturé' },
                ]}
            />
            <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">

                {!isAuthenticated && (
                    <EmptyState
                        icon={LockClosedIcon}
                        title="Connexion requise"
                        headingLevel={2}
                        description="Connectez-vous pour voter le parcours de samedi."
                        primaryAction={{ label: 'Se connecter pour voter', href: loginUrlFor('/saturday-ride') }}
                    />
                )}

                {currentUser && (
                    <>
                        {activeRides.length === 0 ? (
                            <EmptyState
                                icon={MapIcon}
                                title="Aucune session de vote active"
                                headingLevel={2}
                                description={`Il n’y a actuellement aucune sortie ouverte au vote.${isAdmin ? '' : ' Revenez plus tard.'}`}
                            />
                        ) : (
                            <div className="space-y-8">
                                {activeRides.map(ride => {
                                    const rideVotes = votes.filter(v => v.rideId === ride.id);
                                    let currentMemberVote = rideVotes.find(v => v.memberId === currentUser.id);

                                    const optVote = optimisticVotes[ride.id];
                                    if (optVote && optVote.memberId === currentUser.id) {
                                        currentMemberVote = {
                                            id: 'optimistic',
                                            rideId: ride.id,
                                            memberId: currentUser.id,
                                            traceId: optVote.traceId
                                        };
                                    }

                                    const voteCounts = rideVotes.reduce((acc, vote) => {
                                        if (optVote && vote.memberId === currentUser.id) return acc;
                                        acc[vote.traceId] = (acc[vote.traceId] || 0) + 1;
                                        return acc;
                                    }, {} as Record<string, number>);

                                    if (optVote) {
                                        voteCounts[optVote.traceId] = (voteCounts[optVote.traceId] || 0) + 1;
                                    }

                                    const isVoting = votingRideIds.includes(ride.id);
                                    const candidates = ride.candidateTraceIds
                                        .map(id => traces.find(t => t.id === id))
                                        .filter((t): t is Trace => Boolean(t));
                                    const { total: totalVotes, shares } = candidateShares(
                                        candidates.map(t => t.id),
                                        voteCounts
                                    );

                                    return (
                                        <div key={ride.id}>
                                            <div className="mb-4 flex items-center gap-4">
                                                <h2 className="text-xl font-bold text-ink dark:text-snow">Vote pour le Samedi {ride.date}</h2>
                                                <span className="inline-flex items-center rounded-md bg-vert-tint px-2 py-1 text-xs font-medium text-vert-strong ring-1 ring-inset ring-vert/20 dark:bg-vert-strong/40 dark:text-vert-vif dark:ring-vert/40">
                                                    {ride.status}
                                                </span>
                                            </div>

                                            <CandidateComparison
                                                rideLabel={`Samedi ${ride.date}`}
                                                traces={candidates}
                                                shares={shares}
                                                total={totalVotes}
                                            />

                                            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                                                {ride.candidateTraceIds.map(traceId => {
                                                    const trace = traces.find(t => t.id === traceId);
                                                    if (!trace) return null;

                                                    const isVoted = currentMemberVote?.traceId === traceId;
                                                    const voteCount = voteCounts[traceId] || 0;
                                                    const share = shares.find(sh => sh.traceId === traceId);

                                                    return (

                                                        <div key={traceId}>
                                                            <TraceCard
                                                                trace={trace}
                                                                className={cn(
                                                                    isVoted ? 'ring-2 ring-brand' : 'hover:shadow-lg',
                                                                    isVoting && !isVoted ? 'opacity-50' : ''
                                                                )}
                                                                footer={
                                                                    <div className="relative z-10 border-t border-line bg-paper-2 dark:border-night-line dark:bg-night-3 px-4 py-4 sm:px-6 flex flex-col gap-2">
                                                                        <div className="flex rounded-md shadow-xs">
                                                                            <Link
                                                                                href={`/traces/${trace.id}`}
                                                                                target="_blank"
                                                                                className="relative -mr-px inline-flex w-0 flex-1 items-center justify-center gap-x-2 rounded-l-md border border-line bg-white dark:border-night-line dark:bg-night-2 px-3 py-2 min-h-[44px] text-sm font-semibold text-ink dark:text-snow hover:bg-paper-2 dark:hover:bg-night-3 transition-colors duration-150 focus:z-10 focus:outline-hidden focus:ring-1 focus:ring-inset focus:ring-brand cursor-pointer"
                                                                            >
                                                                                Détails <ArrowRightIcon className="h-4 w-4" />
                                                                            </Link>
                                                                            {trace.gpxUrl && (
                                                                                <a
                                                                                    href={trace.gpxUrl}
                                                                                    target="_blank"
                                                                                    rel="noopener noreferrer"
                                                                                    className="relative -ml-px inline-flex w-0 flex-1 items-center justify-center gap-x-2 rounded-r-md border border-line bg-white dark:border-night-line dark:bg-night-2 px-3 py-2 min-h-[44px] text-sm font-semibold text-ink dark:text-snow hover:bg-paper-2 dark:hover:bg-night-3 transition-colors duration-150 focus:z-10 focus:outline-hidden focus:ring-1 focus:ring-inset focus:ring-brand cursor-pointer"
                                                                                >
                                                                                    GPX <ArrowDownTrayIcon className="h-4 w-4" />
                                                                                </a>
                                                                            )}
                                                                        </div>
                                                                        {share && (
                                                                            <CandidateShareBar
                                                                                name={trace.name}
                                                                                votes={share.votes}
                                                                                total={totalVotes}
                                                                                percent={share.percent}
                                                                                ink={share.ink}
                                                                            />
                                                                        )}
                                                                        <button
                                                                            onClick={() => handleVote(ride.id, traceId)}
                                                                            disabled={isVoting || isVoted}
                                                                            className={cn(
                                                                                isVoted
                                                                                    ? 'bg-vert-tint text-vert-strong dark:bg-night-line dark:text-vert-vif'
                                                                                    : 'bg-brand text-white hover:bg-brand-strong transition-colors duration-150',
                                                                                'inline-flex w-full items-center justify-center rounded-md px-3 py-2.5 min-h-[44px] text-sm font-semibold shadow-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed cursor-pointer'
                                                                            )}
                                                                        >
                                                                            {isVoted ? (
                                                                                // The vote is stamped on the sheet; still for reduced motion.
                                                                                <span className="stamp-in inline-flex items-center gap-1.5 motion-reduce:animate-none">
                                                                                    <CheckCircleIcon className="h-4 w-4" aria-hidden="true" /> Voté
                                                                                </span>
                                                                            ) : (
                                                                                'Voter'
                                                                            )}
                                                                        </button>
                                                                    </div>
                                                                }
                                                                imageOverlay={
                                                                    <>
                                                                        {isVoted && (
                                                                            <div className="absolute top-2 left-2">
                                                                                <span className="inline-flex items-center gap-1 rounded-full bg-brand px-2 py-1 text-xs font-medium text-white shadow-sm ring-1 ring-inset ring-brand/10">
                                                                                    <CheckCircleIcon className="h-3 w-3" /> Votre Vote
                                                                                </span>
                                                                            </div>
                                                                        )}
                                                                        {voteCount > 0 && (
                                                                            <div className="absolute bottom-2 left-2">
                                                                                <span className="inline-flex items-center gap-1 rounded-full bg-ink px-2 py-1 text-xs font-medium text-white">
                                                                                    {voteCount} vote{voteCount !== 1 ? 's' : ''}
                                                                                </span>
                                                                            </div>
                                                                        )}
                                                                    </>
                                                                }
                                                            />
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )
                        }
                    </>
                )}
            </div>
        </div>
    );
}
