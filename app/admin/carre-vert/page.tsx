import { getCalendarEvents, getLeaderboardEntries } from '@/app/lib/firebase';
import { getAllAttendance } from '@/app/lib/firebase/attendance';
import { getMembers } from '@/app/lib/firebase/members';
import { attendanceByLeaderboardEntry, carreVertPeople, type CarreVertAttendee } from '@/app/lib/carre-vert-attendance';
import CarreVertView from './components/CarreVertView';
import CarreVertHeader from './components/CarreVertHeader';

export const metadata = { title: 'Carré Vert · Admin' };

export const dynamic = 'force-dynamic';

export default async function CarreVertPage(): Promise<React.ReactElement> {
  const [events, leaderboardEntries, allAttendance, roster] = await Promise.all([
    getCalendarEvents(),
    getLeaderboardEntries(),
    getAllAttendance(),
    getMembers().catch((error) => {
      console.error('Members not loaded for the Carré Vert page:', error);
      return [];
    }),
  ]);

  // The ranking's riders, plus the club members who are not in it yet: a new member can be ticked too.
  const people = carreVertPeople(leaderboardEntries, roster);

  // eventId -> { leaderboard entry id -> rider }. Pointage Express and the poll pre-check store
  // `/members` ids, this page the ids it lists: both land on the rider listed here.
  const attendanceMap: Record<string, Record<string, CarreVertAttendee>> = {};
  allAttendance.forEach((att) => {
    attendanceMap[att.eventId] = attendanceByLeaderboardEntry(att.members, leaderboardEntries, roster);
  });

  // Sort events by date descending (most recent first)
  const sortedEvents = [...events].sort((a, b) => b.isoDate.localeCompare(a.isoDate));

  return (
    <div className="space-y-6">
      {/* Header with Tutorial & Legend */}
      <CarreVertHeader
        eventCount={sortedEvents.length}
        memberCount={people.length}
      />

      <CarreVertView
        events={sortedEvents}
        members={people}
        attendanceMap={attendanceMap}
      />
    </div>
  );
}
