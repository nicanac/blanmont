/**
 * A synthetic club season for the year-in-review tests and local previews: loop courses around
 * Blanmont (petal shapes, not real roads), Saturday rides from March to October, and attendance
 * drawn from a fixed member list. Deterministic (seeded), no real member data.
 */
import polyline from '@mapbox/polyline';
import type { CalendarEvent, Feedback, Member, Trace } from '@/app/types';
import type { LeaderboardEntry } from '@/app/lib/firebase/leaderboard';
import type { EventAttendance } from '@/app/lib/firebase/attendance';

const CENTER = { lat: 50.62302, lon: 4.64223 };
const KM_PER_DEG_LAT = 110.574;
const KM_PER_DEG_LON = 111.32 * Math.cos((CENTER.lat * Math.PI) / 180);

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A loop leaving Blanmont toward `heading` (radians, 0 = north), reaching `reachKm` out. */
export function loopCourse(heading: number, reachKm: number, wobble: number, points = 240): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < points; i++) {
    const s = i / (points - 1);
    const r = reachKm * Math.pow(Math.sin(Math.PI * s), 0.7) * (1 + 0.12 * Math.sin(2 * Math.PI * 5 * s + wobble));
    const a = heading + (s - 0.5) * 1.5 + 0.12 * Math.sin(2 * Math.PI * 3 * s + wobble);
    const xKm = r * Math.sin(a);
    const yKm = r * Math.cos(a);
    out.push([+(CENTER.lat + yKm / KM_PER_DEG_LAT).toFixed(5), +(CENTER.lon + xKm / KM_PER_DEG_LON).toFixed(5)]);
  }
  return out;
}

function lengthKm(points: [number, number][]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const dy = (points[i][0] - points[i - 1][0]) * KM_PER_DEG_LAT;
    const dx = (points[i][1] - points[i - 1][1]) * KM_PER_DEG_LON;
    total += Math.hypot(dx, dy);
  }
  return total;
}

const COURSES = [
  'Boucle de la Dyle',
  'Les côtes de Mont-Saint-Guibert',
  'Vers Jodoigne',
  'Le tour du lac de Louvain-la-Neuve',
  'Bois de Buis et retour',
  'Les pavés de Chastre',
  'Hesbaye venteuse',
  'La Thyle',
  'Grand tour de Gembloux',
  'Ottignies par les crêtes',
  'Perwez et les éoliennes',
  'Le circuit des fermes',
];

const NAMES = [
  'Lucien M.', 'Laurent D.', 'Dany P.', 'Philippe R.', 'René V.', 'Joël B.', 'Joël C.', 'Michel S.',
  'Nicolas B.', 'Pascal H.', 'Jean L.', 'Marc T.', 'Anne F.', 'Sophie G.', 'Thierry W.', 'Didier K.',
  'Benoît A.', 'Olivier N.', 'Christian E.', 'Patrick O.', 'Luc Z.', 'Isabelle Q.', 'Bernard Y.', 'Alain U.',
  'Vincent I.', 'Frédéric J.', 'Martine X.', 'Eric Ç.', 'Serge Ë.', 'Paul Ô.',
];
const GROUPS = ['A', 'B', 'B', 'C', 'C', 'VTT'];

export interface SeasonFixture {
  year: number;
  entries: LeaderboardEntry[];
  events: CalendarEvent[];
  allAttendance: EventAttendance[];
  traces: Trace[];
  members: Member[];
  saturdayRides: [];
  votes: [];
  feedback: Feedback[];
}

export function seasonFixture(year = 2026, seed = 7): SeasonFixture {
  const random = rng(seed);
  const traces: Trace[] = COURSES.map((name, i) => {
    const heading = (i / COURSES.length) * Math.PI * 2 + random() * 0.4;
    const points = loopCourse(heading, 7 + random() * 9, random() * 6);
    const distance = Math.round(lengthKm(points));
    return {
      id: `trace_${i + 1}`,
      name,
      distance,
      elevation: Math.round(distance * (6 + random() * 6)),
      description: '',
      polyline: polyline.encode(points),
    } as Trace;
  });

  const members: Member[] = NAMES.map((name, i) => ({ id: `member_${i + 1}`, name }) as Member);
  // Some members ride far more often than others.
  const keen = NAMES.map((_, i) => 0.85 - (i / NAMES.length) * 0.7);

  const events: CalendarEvent[] = [];
  const allAttendance: EventAttendance[] = [];
  const dates = new Map<string, string[]>();
  for (let day = new Date(Date.UTC(year, 2, 7)); day.getUTCMonth() <= 9; day.setUTCDate(day.getUTCDate() + 7)) {
    const iso = day.toISOString().slice(0, 10);
    const trace = traces[Math.floor(random() * traces.length * 0.999)];
    const id = `event_${iso}`;
    events.push({
      id,
      isoDate: iso,
      location: `Blanmont · ${trace.name}`,
      distances: `${trace.distance}`,
      departure: '08:30',
      address: 'Place de la Féchère',
      remarks: '',
      alternative: '',
      group: '',
      traceId: trace.id,
    });
    const summer = day.getUTCMonth() >= 4 && day.getUTCMonth() <= 7 ? 0.12 : 0;
    const riders: EventAttendance['members'] = {};
    members.forEach((m, i) => {
      if (random() < keen[i] * 0.75 + summer) {
        riders[m.id] = { memberId: m.id, name: m.name, group: GROUPS[i % GROUPS.length], markedAt: `${iso}T09:00:00Z` };
        dates.set(m.id, [...(dates.get(m.id) ?? []), iso]);
      }
    });
    allAttendance.push({ eventId: id, isoDate: iso, members: riders });
  }

  const entries: LeaderboardEntry[] = members.map((m, i) => ({
    id: m.id,
    name: m.name,
    group: GROUPS[i % GROUPS.length],
    rides: dates.get(m.id)?.length ?? 0,
    dates: dates.get(m.id) ?? [],
  }));

  const feedback: Feedback[] = traces.slice(0, 6).flatMap((t, i) =>
    Array.from({ length: 2 + (i % 3) }, (_, k) => ({
      id: `fb_${i}_${k}`,
      traceId: t.id,
      comment: '',
      rating: 3 + ((i + k) % 3),
      createdAt: `${year}-06-${String(10 + k).padStart(2, '0')}T10:00:00Z`,
    }))
  );

  return { year, entries, events, allAttendance, traces, members, saturdayRides: [], votes: [], feedback };
}
