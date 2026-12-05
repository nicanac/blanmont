import { NextResponse } from 'next/server';
import {
    getCalendarEvents,
    createCalendarEvent,
    getLeaderboardEntries,
    createLeaderboardEntry,
    updateLeaderboardEntry,
    setEventAttendance,
    getAllAttendance,
    LeaderboardEntry,
} from '@/app/lib/firebase';
import type { CalendarEvent } from '@/app/types';
import { calculateMemberCarres } from '@/app/lib/carreVert';
import { keptPollAttendance, sameDates } from '@/app/lib/attendance-sync-keep';
import { verifyCronRequest } from '@/app/lib/auth/cron';
import { getLeaderboardSheetCsvUrl, LEADERBOARD_SHEET_MISSING_ERROR } from '@/app/lib/leaderboard-sheet';

export const dynamic = 'force-dynamic'; // Ensure no caching for this route

export async function GET(request?: Request) {
    const denied = verifyCronRequest(request);
    if (denied) return denied;

    try {
        const currentYear = new Date().getFullYear();
        let targetYear = currentYear;
        if (request && request.url) {
            try {
                const url = new URL(request.url);
                const yearParam = url.searchParams.get('year');
                if (yearParam) {
                    const parsed = parseInt(yearParam, 10);
                    if (!isNaN(parsed) && parsed >= 2020 && parsed <= 2100) {
                        targetYear = parsed;
                    }
                }
            } catch {
                // Ignore URL parse error and fall back to currentYear
            }
        }

        const GOOGLE_SHEET_CSV_URL = getLeaderboardSheetCsvUrl();
        if (!GOOGLE_SHEET_CSV_URL) {
            return NextResponse.json({ error: LEADERBOARD_SHEET_MISSING_ERROR }, { status: 500 });
        }
        
        const response = await fetch(GOOGLE_SHEET_CSV_URL);
        if (!response.ok) {
            return NextResponse.json({ error: 'Failed to fetch CSV from Google Sheets' }, { status: 500 });
        }
        
        const fileContent = await response.text();
        const lines = fileContent.split(/\r?\n/).filter((l) => l.trim().length > 0);

        if (lines.length < 2) {
            return NextResponse.json({ error: 'CSV file is empty or invalid' }, { status: 400 });
        }

        // Parse Header
        const header = lines[0].split(',');
        // Expected: groupe(s),prénom,Nom,∑,01/01,03/01,04/01...
        // Date columns start at index 4
        const dateColumns: { index: number; dateStr: string; isoDate: string }[] = [];

        for (let i = 4; i < header.length; i++) {
            const dateStr = header[i].trim();
            if (dateStr && dateStr.match(/^\d{2}\/\d{2}$/)) {
                const [day, month] = dateStr.split('/');
                const isoDate = `${targetYear}-${month}-${day}`;
                dateColumns.push({ index: i, dateStr: `${dateStr}/${targetYear}`, isoDate });
            }
        }

        console.log(`Found ${dateColumns.length} date columns for ${targetYear}.`);

        // 1. Fetch Existing Data
        const [existingEvents, existingLeaderboard, existingAttendance] = await Promise.all([
            getCalendarEvents(),
            getLeaderboardEntries(),
            getAllAttendance(),
        ]);

        // Map Events by ISO Date
        const eventMapByDate: Record<string, CalendarEvent> = {};
        existingEvents.forEach((evt) => {
            if (evt.isoDate) eventMapByDate[evt.isoDate] = evt;
        });

        // Map Leaderboard Entries by Name (Normalize: First Last)
        const memberMapByName: Record<string, LeaderboardEntry> = {};
        existingLeaderboard.forEach((entry) => {
            memberMapByName[entry.name.toLowerCase().trim()] = entry;
        });

        // 2. Clear Target Year Data
        // - Identify all events in target year
        const eventsTargetYear = existingEvents.filter(e => e.isoDate.startsWith(`${targetYear}-`));
        console.log(`Clearing attendance for ${eventsTargetYear.length} existing ${targetYear} events.`);

        // The riders the weekend poll pre-checked stay ticked (and keep their Carré Vert): they are in
        // the app only, so the sheet cannot give them back. Only an admin unticking a rider removes him.
        const kept = keptPollAttendance(existingEvents, existingAttendance, targetYear);

        for (const evt of eventsTargetYear) {
            await setEventAttendance(evt.id, evt.isoDate, kept.membersByEvent[evt.id] ?? {}); // Clear attendance
        }

        // - Update Leaderboard: remove target year dates and recalculate rides
        console.log(`Cleaning up leaderboard ${targetYear} stats...`);
        for (const entry of existingLeaderboard) {
            const originalDates = entry.dates || [];
            const newDates = originalDates.filter(d => !d.endsWith(`/${targetYear}`));
            newDates.push(...(kept.datesByMember.get(entry.id) ?? []));

            if (!sameDates(originalDates, newDates)) {
                const updatedCarres = calculateMemberCarres(newDates).carres;
                await updateLeaderboardEntry(entry.id, {
                    dates: newDates,
                    rides: updatedCarres
                });
                // Update local map reference to reflect changes
                memberMapByName[entry.name.toLowerCase().trim()] = {
                    ...entry,
                    dates: newDates,
                    rides: updatedCarres
                };
            }
        }

        // 3. Process CSV Rows
        const attendanceUpdates: Record<string, { members: Record<string, { memberId: string; name: string; group: string; markedAt: string }>, isoDate: string }> = {}; // eventId -> { members, isoDate }
        const memberUpdates: Record<string, Partial<LeaderboardEntry>> = {}; // memberId -> updates

        // Helper to get or create event
        const getOrCreateEventId = async (isoDate: string): Promise<string> => {
            if (eventMapByDate[isoDate]) {
                return eventMapByDate[isoDate].id;
            }
            // Create new event
            console.log(`Creating new event for ${isoDate}`);
            const newEventData = {
                isoDate,
                location: 'Sortie Club',
                distances: '', // Default
                departure: '09:00', // Default
                address: '',
                remarks: 'Imported from CSV',
                alternative: '',
                group: 'All', // Default
            };
            const result = await createCalendarEvent(newEventData);
            if (result.success && result.id) {
                eventMapByDate[isoDate] = { id: result.id, ...newEventData } as CalendarEvent;
                return result.id;
            }
            throw new Error(`Failed to create event for ${isoDate}`);
        };

        // Helper to get or create member
        const getOrCreateMember = async (firstName: string, lastName: string, group: string): Promise<LeaderboardEntry> => {
            const fullName = `${firstName} ${lastName}`.trim();
            const normalizedName = fullName.toLowerCase();

            if (memberMapByName[normalizedName]) {
                return memberMapByName[normalizedName];
            }

            // Create new member
            console.log(`Creating new member: ${fullName}`);
            const newMemberData = {
                name: fullName,
                group: group || 'A', // Default to A if missing
                rides: 0,
                dates: [] as string[],
            };

            const result = await createLeaderboardEntry(newMemberData);
            if (result.success && result.id) {
                const newEntry = { id: result.id, ...newMemberData } as LeaderboardEntry;
                memberMapByName[normalizedName] = newEntry;
                return newEntry;
            }
            throw new Error(`Failed to create member ${fullName}`);
        };

        for (let i = 1; i < lines.length; i++) {
            const row = lines[i].split(',');
            if (row.length < 5) continue; // Skip invalid rows

            const group = row[0].trim();
            const firstName = row[1].trim();
            const lastName = row[2].trim();

            if (!firstName || !lastName) continue;

            const member = await getOrCreateMember(firstName, lastName, group);
            const memberId = member.id;

            const rideDates = [...(member.dates || [])];

            // Iterate Date Columns
            for (const col of dateColumns) {
                const val = row[col.index]?.trim();
                // A non-empty value (e.g. '1', '2', '3') indicates participation
                if (val && val !== '0' && val !== '-' && val !== '') {
                    // Member attended this event
                    const eventId = await getOrCreateEventId(col.isoDate);

                    // Infer group from cell value if numeric (1=A, 2=B, 3=C) or fallback to member group
                    const attendanceGroup = val === '1' ? 'A' : val === '2' ? 'B' : val === '3' ? 'C' : group;

                    // Prepare Attendance Update
                    if (!attendanceUpdates[eventId]) {
                        attendanceUpdates[eventId] = {
                            isoDate: col.isoDate,
                            members: {}
                        };
                    }

                    attendanceUpdates[eventId].members[memberId] = {
                        memberId: memberId,
                        name: member.name,
                        group: attendanceGroup,
                        markedAt: new Date().toISOString()
                    };

                    // Record date in member's dates list
                    if (!rideDates.includes(col.dateStr)) {
                        rideDates.push(col.dateStr);
                    }
                }
            }

            // Recalculate Carré Vert count based on all attended dates
            const totalCarres = calculateMemberCarres(rideDates).carres;

            // Store member updates if changed
            if (totalCarres !== member.rides || rideDates.length !== (member.dates?.length || 0)) {
                memberUpdates[memberId] = {
                    rides: totalCarres,
                    dates: rideDates
                };
            }
        }

        // 4. Apply Updates
        console.log(`Applying attendance updates for ${Object.keys(attendanceUpdates).length} events...`);
        for (const [eventId, data] of Object.entries(attendanceUpdates)) {
            // We use setEventAttendance to overwrite/set the members list for this event: the sheet's
            // riders, plus the pre-checked ones the sheet does not list (the sheet wins on a group).
            await setEventAttendance(eventId, data.isoDate, { ...kept.membersByEvent[eventId], ...data.members });
        }

        console.log(`Applying leaderboard updates for ${Object.keys(memberUpdates).length} members...`);
        for (const [memberId, updates] of Object.entries(memberUpdates)) {
            await updateLeaderboardEntry(memberId, updates);
        }

        return NextResponse.json({
            success: true,
            message: 'Firebase leaderboard sync complete',
            stats: {
                eventsProcessed: Object.keys(attendanceUpdates).length,
                membersUpdated: Object.keys(memberUpdates).length
            }
        });

    } catch (error) {
        console.error('Leaderboard sync failed:', error);
        return NextResponse.json({ error: String(error) }, { status: 500 });
    }
}

export async function POST(request?: Request) {
    return GET(request);
}

