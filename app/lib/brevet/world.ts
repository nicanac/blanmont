/**
 * The invented club of « Le Brevet »: its members, its rides, its routes, its poll, its messages.
 *
 * Built in the browser from today's date, so that a practice always falls on a real week: there is a poll for next
 * weekend, a ride last weekend to review, a season behind. Same date in, same club out (no random number), which is what
 * the tests rely on. Every name here is invented; the only real thing is the first name of the person who practises.
 */
import { EQUIPMENT_DATA } from '@/app/data/equipment';
import type { CyclingGroup } from '@/app/constants/cycling';
import type { DirectMessage } from '@/app/lib/messages/model';
import { addDaysIso } from '@/app/lib/poll-selection';
import { offeredPollSlots } from '@/app/lib/poll-slots';
import { weekendPollTitle } from '@/app/lib/pollTitle';
import type { RideKudosVote } from '@/app/lib/ride-kudos';
import type { ShopCampaign } from '@/app/lib/shop/availability';
import { standingDeparture } from '@/app/lib/weekendSchedule';
import type { CalendarEvent, Feedback, PollResponse, PollSlot, Trace, WeekendPoll } from '@/app/types';
import type { Equipment } from '@/app/types/equipment';
import { LOOPS as loops, type LoopId } from './loops';

export interface PracticePerson {
  id: string;
  name: string;
  group: CyclingGroup;
  role: string[];
}

/** What « Mon profil » and the pass edit. */
export interface PracticeProfile {
  phone?: string;
  ffbcLicenseNumber?: string;
  iceContactName?: string;
  iceContactPhone?: string;
  iceRelationship?: string;
  bloodGroup?: string;
  preferredGroup?: CyclingGroup;
  photoUrl?: string;
  updatedAt?: string;
}

export interface PracticeOrder {
  id: string;
  reference: string;
  total: number;
  lines: { productId: string; size: string; quantity: number }[];
}

export interface World {
  /** Day the practice started (Brussels, YYYY-MM-DD). */
  today: string;
  /** Saturday of the weekend the poll is about. */
  saturday: string;
  /** Id of last weekend's ride, the one to vote and review for. */
  lastRideId: string;
  me: { id: string; name: string };
  profile: PracticeProfile;
  people: PracticePerson[];
  events: CalendarEvent[];
  traces: Trace[];
  poll: WeekendPoll;
  responses: PollResponse[];
  /** Ride id to the ids of the members checked in at the departure. */
  attendance: Record<string, string[]>;
  reviews: Feedback[];
  kudos: Record<string, RideKudosVote[]>;
  /** Questions passed with « Pas cette fois ». */
  skipped: string[];
  threads: Record<string, DirectMessage[]>;
  unread: Record<string, number>;
  equipment: Equipment[];
  campaign: ShopCampaign;
  orders: PracticeOrder[];
}

export const ME = 'brevet-vous';
/** The road captain who welcomes the newcomer: he writes, he scans the pass. */
export const CAPTAIN = 'brevet-hugo';
/** Somebody to write to. */
export const FRIEND = 'brevet-nadia';

const PEOPLE: PracticePerson[] = [
  { id: CAPTAIN, name: 'Hugo Delcourt', group: 'B', role: ['Capitaine de Route'] },
  { id: FRIEND, name: 'Nadia Benali', group: 'B', role: ['Member'] },
  { id: 'brevet-lucie', name: 'Lucie Marchal', group: 'A', role: ['Member'] },
  { id: 'brevet-thomas', name: 'Thomas Wauters', group: 'A', role: ['Member'] },
  { id: 'brevet-elise', name: 'Élise Fontaine', group: 'B', role: ['Member'] },
  { id: 'brevet-karim', name: 'Karim Haddad', group: 'A', role: ['Member'] },
  { id: 'brevet-sophie', name: 'Sophie Renard', group: 'BC', role: ['Member'] },
  { id: 'brevet-arnaud', name: 'Arnaud Piette', group: 'B', role: ['Member'] },
  { id: 'brevet-camille', name: 'Camille Lejeune', group: 'C', role: ['Member'] },
  { id: 'brevet-bram', name: 'Bram Verhoeven', group: 'A', role: ['Member'] },
  { id: 'brevet-ines', name: 'Inès Collard', group: 'BC', role: ['Member'] },
  { id: 'brevet-olivier', name: 'Olivier Stassart', group: 'C', role: ['Member'] },
  { id: 'brevet-manon', name: 'Manon Dubuisson', group: 'B', role: ['Member'] },
  { id: 'brevet-renaud', name: 'Renaud Gilson', group: 'BC', role: ['Member'] },
  { id: 'brevet-lea', name: 'Léa Warnier', group: 'C', role: ['Member'] },
];

/** How often each of them rides, in tenths: a peloton with its regulars. */
const REGULARITY = [9, 6, 8, 7, 7, 5, 8, 4, 6, 6, 5, 7, 3, 4, 5];

const ROUTES: { id: string; loop: LoopId; name: string; direction: string; end: string; description: string }[] = [
  {
    id: 'brevet-orne',
    loop: 'orne',
    name: 'Boucle de l’Orne',
    direction: 'Ouest',
    end: 'Blanmont',
    description: 'La boucle courte du club : Chastre, Gentinnes, Villers-la-Ville, puis retour par les plateaux.',
  },
  {
    id: 'brevet-hesbaye',
    loop: 'hesbaye',
    name: 'Tour de la Hesbaye',
    direction: 'Est',
    end: 'Blanmont',
    description: 'De longues lignes droites entre les champs, vers Perwez et Grand-Leez. Le vent y fait la loi.',
  },
  {
    id: 'brevet-dyle',
    loop: 'dyle',
    name: 'Les côtes de la Dyle',
    direction: 'Nord',
    end: 'Blanmont',
    description: 'Corbais, Mont-Saint-Guibert et les remontées de la vallée : court, jamais plat.',
  },
  {
    id: 'brevet-gembloux',
    loop: 'gembloux',
    name: 'Gembloux par les champs',
    direction: 'Sud',
    end: 'Blanmont',
    description: 'Sombreffe et Gembloux par les petites routes, avec un revêtement roulant de bout en bout.',
  },
  {
    id: 'brevet-walhain',
    loop: 'walhain',
    name: 'Walhain et le Nil',
    direction: 'Nord-Est',
    end: 'Blanmont',
    description: 'Une petite boucle de reprise, idéale en hiver ou pour une première sortie.',
  },
];

const nth = (seed: number): number => {
  // A small fixed mixer: the same ride always gets the same riders.
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

const weekday = (iso: string): number => new Date(`${iso}T12:00:00Z`).getUTCDay();
const at = (iso: string, time: string): string => new Date(`${iso}T${time}:00Z`).toISOString();

function buildTraces(today: string): Trace[] {
  return ROUTES.map((r, i): Trace => {
    const loop = loops[r.loop];
    const step = loop.km / (loop.profile.length - 1);
    return {
      id: r.id,
      name: r.name,
      distance: loop.km,
      elevation: loop.climb,
      surface: 'Route',
      surfaceType: 'route',
      quality: 4,
      start: 'Blanmont',
      end: r.end,
      direction: r.direction,
      description: r.description,
      polyline: loop.polyline,
      elevationProfile: loop.profile.map((alt, k): [number, number] => [Math.round(k * step * 100) / 100, alt]),
      startCoords: [50.62302, 4.64223],
      gpxUrl: `/api/traces/${r.id}/gpx`,
      gpxStorageUrl: `/api/traces/${r.id}/gpx`,
      reviewCount: i === 0 ? 2 : 1,
      averageRating: [4.5, 4, 5, 4, 3][i],
      lastDone: addDaysIso(today, -7 * (i + 1)),
    };
  });
}

const rideId = (iso: string): string => `brevet-sortie-${iso}`;

function ride(iso: string, routeIndex: number): CalendarEvent {
  const route = ROUTES[routeIndex % ROUTES.length];
  return {
    id: rideId(iso),
    isoDate: iso,
    location: 'Blanmont',
    distances: String(Math.round(loops[route.loop].km)),
    departure: standingDeparture(iso),
    address: 'Place de la Féchère, 1450 Chastre',
    remarks: weekday(iso) === 6 ? 'Rassemblement un quart d’heure avant le départ. Casque obligatoire, éclairage conseillé.' : '',
    alternative: '',
    group: 'Tous les groupes',
    gpxUrl: `/api/trace/${rideId(iso)}`,
    traceId: route.id,
  };
}

/** Next Saturday, never today: the poll is always about a weekend to come. */
export function pollSaturday(today: string): string {
  const days = (6 - weekday(today) + 7) % 7 || 7;
  return addDaysIso(today, days);
}

const answer = (
  poll: string,
  person: PracticePerson,
  slots: PollSlot[],
  updatedAt: string,
  comment?: string
): PollResponse => ({
  id: person.id,
  pollId: poll,
  memberId: person.id,
  memberName: person.name,
  slots,
  groupChoice: `Groupe ${person.group}` as PollResponse['groupChoice'],
  ...(person.group === 'B' ? { groupVariant: person.id === CAPTAIN ? ('moins' as const) : ('plus' as const) } : {}),
  ...(comment ? { comment } : {}),
  updatedAt,
});

/** `weeks`: how far the calendar goes behind and ahead of the weekend of the poll. */
export function buildWorld(today: string, name: string | null, weeks: { behind: number; ahead: number } = { behind: 20, ahead: 8 }): World {
  const saturday = pollSaturday(today);
  const lastSaturday = addDaysIso(saturday, today === addDaysIso(saturday, -7) ? -14 : -7);
  const traces = buildTraces(today);

  const events: CalendarEvent[] = [];
  const attendance: Record<string, string[]> = {};
  for (let week = -weeks.behind; week <= weeks.ahead; week += 1) {
    const sat = addDaysIso(saturday, week * 7);
    for (const [k, iso] of [sat, addDaysIso(sat, 1)].entries()) {
      if (iso === today) continue;
      const event = ride(iso, week === 0 ? k + 1 : Math.abs(week * 2 + k));
      events.push(event);
      if (iso > today) continue;
      attendance[event.id] = PEOPLE.filter((_, i) => nth((week + 40) * 31 + k * 7 + i * 3) * 10 < REGULARITY[i] - k * 3).map((p) => p.id);
    }
  }
  const lastRideId = rideId(lastSaturday);
  // The newcomer rode twice, last weekend included, with the two people they will hear from.
  for (const id of [lastRideId, rideId(addDaysIso(lastSaturday, -14))]) {
    attendance[id] = [...new Set([...(attendance[id] ?? []), CAPTAIN, FRIEND, 'brevet-sophie', 'brevet-olivier', ME])];
  }

  const me = { id: ME, name: name?.trim() || 'Vous' };
  const pollId = `brevet-sondage-${saturday}`;
  const monday = at(addDaysIso(saturday, -5) < today ? addDaysIso(saturday, -5) : today, '07:00');
  const [first, last] = [offeredPollSlots(saturday)[0].id, 'dimanche-matin' as const];
  const by = (id: string): PracticePerson => PEOPLE.find((p) => p.id === id) as PracticePerson;
  const responses: PollResponse[] = [
    answer(pollId, by(CAPTAIN), [first, last], monday, 'J’ouvre la route samedi, rythme tranquille.'),
    answer(pollId, by('brevet-lucie'), [first], monday),
    answer(pollId, by('brevet-thomas'), [last], monday),
    answer(pollId, by('brevet-elise'), [first], monday, 'Je cherche un covoiturage depuis Gembloux.'),
    answer(pollId, by('brevet-sophie'), [first, last], monday),
    answer(pollId, by('brevet-camille'), [first], monday),
    answer(pollId, by('brevet-olivier'), [last], monday),
    answer(pollId, by('brevet-manon'), [], monday),
  ];

  const reviews: Feedback[] = [
    { traceId: 'brevet-orne', person: 'brevet-sophie', rating: 5, comment: 'Peu de voitures et un beau passage à Villers-la-Ville.' },
    { traceId: 'brevet-orne', person: 'brevet-arnaud', rating: 4, comment: 'Belle boucle. Attention aux gravillons après Gentinnes.' },
    { traceId: 'brevet-hesbaye', person: 'brevet-karim', rating: 4, comment: 'Roulant, mais prenez les relais : le vent ne pardonne pas.' },
    { traceId: 'brevet-dyle', person: 'brevet-lucie', rating: 5, comment: 'Les montées s’enchaînent bien, à refaire au printemps.' },
    { traceId: 'brevet-gembloux', person: 'brevet-olivier', rating: 4, comment: 'Revêtement impeccable, un point d’eau à Gembloux.' },
    { traceId: 'brevet-walhain', person: 'brevet-lea', rating: 3, comment: 'Parfait pour reprendre, un peu court en été.' },
  ].map((r, i) => ({
    id: `brevet-avis-${i + 1}`,
    traceId: r.traceId,
    memberId: r.person,
    memberName: by(r.person).name,
    rating: r.rating,
    comment: r.comment,
    createdAt: at(addDaysIso(today, -9 - i * 6), '18:20'),
  }));

  const vote = (voter: string, nominee: string, reasons: RideKudosVote['reasons'], note?: string): RideKudosVote => ({
    voterId: voter,
    nomineeId: nominee,
    nomineeName: by(nominee).name,
    reasons,
    ...(note ? { note } : {}),
    createdAt: at(addDaysIso(lastSaturday, 1), '09:00'),
  });

  const yesterday = addDaysIso(today, -1);
  const threads: World['threads'] = {
    [CAPTAIN]: [
      {
        id: 'm-1',
        senderId: CAPTAIN,
        text: 'Bienvenue au club ! Je suis Hugo, capitaine de route.\nTu te joins à nous samedi ?',
        createdAt: at(yesterday, '18:05'),
      },
    ],
    'brevet-sophie': [
      { id: 'm-2', senderId: 'brevet-sophie', text: 'Merci pour le relais dans la côte de Gentinnes.', createdAt: at(addDaysIso(today, -6), '16:40') },
      { id: 'm-3', senderId: ME, text: 'Avec plaisir, à samedi prochain.', createdAt: at(addDaysIso(today, -6), '17:02') },
    ],
  };

  const equipment = EQUIPMENT_DATA.filter((e) => e.isAvailable).map((e, i) => ({
    ...e,
    // Three sizes on the shelf for the first articles: enough to show « en stock » beside the group order.
    stock: i < 4 ? { ...e.stock, S: 2, M: 3, L: 1 } : e.stock,
  }));

  return {
    today,
    saturday,
    lastRideId,
    me,
    profile: { preferredGroup: 'B', phone: '', updatedAt: at(today, '06:00') },
    people: PEOPLE,
    events: events.sort((a, b) => a.isoDate.localeCompare(b.isoDate)),
    traces,
    poll: {
      id: pollId,
      title: weekendPollTitle(saturday),
      weekendIsoDate: saturday,
      status: 'active',
      createdAt: monday,
    },
    responses,
    attendance,
    reviews,
    kudos: {
      [lastRideId]: [
        vote('brevet-olivier', FRIEND, ['entraide', 'ambiance'], 'Restée avec moi pendant ma crevaison.'),
        vote('brevet-sophie', FRIEND, ['equipier']),
        vote(CAPTAIN, 'brevet-sophie', ['allure']),
      ],
    },
    skipped: [],
    threads,
    unread: { [CAPTAIN]: 1 },
    equipment,
    campaign: {
      id: 'brevet-commande',
      title: 'Commande de saison',
      opensAt: at(addDaysIso(today, -6), '08:00'),
      closesAt: at(addDaysIso(today, 15), '20:00'),
      equipmentIds: equipment.map((e) => e.id),
    },
    orders: [],
  };
}

export const personOf = (world: World, id: string): PracticePerson | undefined =>
  id === world.me.id ? { id, name: world.me.name, group: world.profile.preferredGroup ?? 'B', role: ['Member'] } : world.people.find((p) => p.id === id);

/** Everybody, the learner included: the « /members » of the practice. */
export const everybody = (world: World): PracticePerson[] => [
  ...world.people,
  { id: world.me.id, name: world.me.name, group: world.profile.preferredGroup ?? 'B', role: ['Member'] },
];

/** The learner's own answer to the poll. */
export const myAnswer = (world: World): PollResponse | undefined => world.responses.find((r) => r.memberId === world.me.id);

export const eventOf = (world: World, id: string): CalendarEvent | undefined => world.events.find((e) => e.id === id);
export const nextRideId = (world: World): string => rideId(world.saturday);
/** A departure this very day, for the control where the captain scans the pass. */
export function withDepartureToday(world: World): World {
  const id = rideId(world.today);
  if (world.events.some((e) => e.id === id)) return world;
  const event = { ...ride(world.today, 0), remarks: 'Sortie d’accueil des nouveaux membres.' };
  return {
    ...world,
    events: [...world.events, event].sort((a, b) => a.isoDate.localeCompare(b.isoDate)),
    attendance: { ...world.attendance, [id]: [CAPTAIN] },
  };
}
export const todayRideId = (world: World): string => rideId(world.today);
