import type { Metadata } from 'next';
import { getCalendarEvents, getLeaderboardEntries } from '../lib/firebase';
import { withMemberTraceLinks } from '../lib/member-trace';
import { getAllAttendance } from '../lib/firebase/attendance';
import { getMembers } from '../lib/firebase/members';
import { carreVertStandings } from '../lib/carre-vert-attendance';
import { brusselsTodayIso } from '../lib/poll-selection';
import {
    calculateLeaderboardFromAttendance,
    getPossibleCarresCount,
    getAvailableYears,
    calculateHallOfFameLeaderboard,
} from '../lib/carreVert';
import { getSessionUser } from '../lib/auth/session';
import LeaderboardView from './LeaderboardView';
import { OG_IMAGE } from '@/app/constants/site';

export const dynamic = 'force-dynamic';

export async function generateMetadata(
    { searchParams }: { searchParams: Promise<{ year?: string; member?: string; group?: string }> }
): Promise<Metadata> {
    const params = await searchParams;
    const isHallOfFame = params.year === 'all' || params.year === 'hall-of-fame';

    if (isHallOfFame) {
        return {
            title: `Panthéon et palmarès, Le Carré Vert`,
            description: `Le panthéon et classement historique cumulé récompensant la régularité, l'engagement et la fidélité des membres du Cyclo Club Saint-Martin Blanmont au fil des saisons.`,
            openGraph: {
                images: [OG_IMAGE],
                title: `Panthéon et palmarès | Le Carré Vert - CC Saint-Martin Blanmont`,
                description: `Le panthéon et classement historique cumulé récompensant la fidélité des membres du peloton.`,
            },
        };
    }

    const currentYear = Number(brusselsTodayIso().slice(0, 4));
    const parsed = params.year ? parseInt(params.year, 10) : currentYear;
    const year = isNaN(parsed) ? currentYear : parsed;

    return {
        title: `Carré Vert ${year}, classement d'assiduité`,
        description: `Classement officiel d'assiduité du Carré Vert ${year} récompensant la régularité et l'engagement des cyclistes du Cyclo Club Saint-Martin Blanmont.`,
        openGraph: {
            images: [OG_IMAGE],
            title: `Le Carré Vert ${year} | Classement d'assiduité - CC Saint-Martin Blanmont`,
            description: `Classement officiel d'assiduité du Carré Vert ${year} récompensant la régularité des membres du peloton.`,
        },
    };
}

export default async function LeaderboardPage(
    { searchParams }: { searchParams: Promise<{ year?: string; member?: string; group?: string }> }
): Promise<React.ReactElement> {
    const params = await searchParams;
    const currentYear = Number(brusselsTodayIso().slice(0, 4));

    // Fetch from Firebase & session
    const [leaderboard, events, rawAttendance, members, sessionUser] = await Promise.all([
        getLeaderboardEntries(),
        getCalendarEvents(),
        getAllAttendance(),
        getMembers(),
        getSessionUser(),
    ]);
    // Every tick made on the website counts, whichever screen made it.
    const { entries: rawEntries, allAttendance } = carreVertStandings(leaderboard, rawAttendance, members);

    const isAuthenticated = Boolean(sessionUser);

    // Available years: discovered from the data, from the first baseline season up to the current one,
    // which has its tab from 1 January on; a season that has not started yet has none (#345).
    const availableYears = getAvailableYears(events, allAttendance, rawEntries, [2024, 2025, 2026, currentYear], currentYear);

    const isHallOfFame = params.year === 'all' || params.year === 'hall-of-fame';
    const parsed = params.year ? parseInt(params.year, 10) : currentYear;
    const selectedYear = !isHallOfFame && availableYears.includes(parsed) ? parsed : currentYear;

    // Only compute & serialize ranking rows for signed-in members; guests see the login gate.
    const entries = isAuthenticated
        ? calculateLeaderboardFromAttendance(rawEntries, events, allAttendance, selectedYear)
        : [];
    const totalPossibleRides = getPossibleCarresCount(events, selectedYear, { maxIsoDate: brusselsTodayIso() });

    // Calculate Hall of Fame cumulative fidelity rankings across all seasons
    const hallOfFame = isAuthenticated
        ? calculateHallOfFameLeaderboard(rawEntries, events, allAttendance, availableYears)
        : [];

    return (
        <LeaderboardView
            entries={entries}
            events={withMemberTraceLinks(events)}
            totalPossibleRides={totalPossibleRides}
            selectedYear={selectedYear}
            availableYears={availableYears}
            initialMemberId={params.member}
            initialGroup={params.group}
            isHallOfFame={isHallOfFame}
            hallOfFame={hallOfFame}
            isAuthenticated={isAuthenticated}
        />
    );
}

