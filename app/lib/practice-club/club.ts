/**
 * The invented club of « Le Brevet du comité »: a whole database, as the back office would find it on a normal day.
 * People, rides, routes and poll are those of the members' practice (app/lib/brevet/world.ts); the office around them is
 * built here. Everything is invented except the officer's own name and roles, and follows today's date.
 */
import { buildIssueBody } from '@/app/lib/feedback/github';
import type { FeedbackInput } from '@/app/lib/feedback/schema';
import { DEFAULT_GROUP_SETTINGS, type GroupSettings } from '@/app/constants/groups';
import { buildWorld, CAPTAIN, FRIEND, ME, type PracticePerson, type World } from '@/app/lib/brevet/world';
import type { MemoryRtdb } from '@/app/lib/firebase/memory-rtdb';
import { weekendPollTitle } from '@/app/lib/pollTitle';
import { addDaysIso, brusselsTodayIso } from '@/app/lib/poll-selection';
import type { EquipmentCampaign, EquipmentOrder, BankTransaction } from '@/app/types/equipment';
import type { AffiliationApplicant } from '@/app/types/affiliation';

export type Tree = Record<string, unknown>;

export interface Learner {
  id: string;
  name: string;
  role: string[];
  email: string | null;
}

/** The committee. The learner sits with them, with their own roles. */
export const PRESIDENT = 'brevet-claire';
export const TREASURER = 'brevet-marc';
export const SECRETARY = 'brevet-anne';
const COMMITTEE: PracticePerson[] = [
  { id: PRESIDENT, name: 'Claire Dumoulin', group: 'B', role: ['Président'] },
  { id: TREASURER, name: 'Marc Josse', group: 'BC', role: ['Trésorier'] },
  { id: SECRETARY, name: 'Anne Tilman', group: 'C', role: ['Secrétaire'] },
];

/** Belgian structured communication: ten digits and their check (97 when the rest is 0). */
export function ogm(n: number): string {
  const base = String(n).padStart(10, '0');
  return base + String(Number(BigInt(base) % BigInt(97)) || 97).padStart(2, '0');
}
export const ogmText = (ref: string): string => `+++${ref.slice(0, 3)}/${ref.slice(3, 7)}/${ref.slice(7)}+++`;

const at = (iso: string, time: string): string => `${iso}T${time}:00.000Z`;
const frenchDate = (iso: string): string => iso.split('-').reverse().join('/');
const mailOf = (name: string): string =>
  `${name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, '.')}@exemple.be`;
const byId = <T extends { id: string }>(list: readonly T[]): Record<string, T> => Object.fromEntries(list.map((x) => [x.id, x]));
/** The back office only links a route that has a web address. */
const gpxLink = (traceId: string): string => `https://exemple.be/parcours/${traceId}.gpx`;
/** The invented addresses of the club's own pictures. */
export const PICTURES = ['/images/home-hero.jpg', '/images/IMG_5777.JPG', '/images/IMG_7627.JPG', '/images/IMG_8019.JPG'];

export const CAMPAIGN = 'campaign_brevet_maillots';
export const PAST_CAMPAIGN = 'campaign_brevet_vestes';

const NO_EMERGENCY = 'brevet-arnaud';

function memberNodes(world: World, learner: Learner, year: number): Tree {
  const people = [...COMMITTEE, ...world.people, { id: learner.id, name: learner.name, group: 'B' as const, role: learner.role }];
  return Object.fromEntries(
    people.map((p, i) => {
      const status = i % 7 === 3 ? 'pending' : i % 11 === 5 ? 'exempt' : 'paid';
      return [
        p.id,
        {
          id: p.id,
          name: p.name,
          role: p.role,
          bio: '',
          photoUrl: '/images/default-avatar.svg',
          email: p.id === learner.id ? (learner.email ?? mailOf(p.name)) : mailOf(p.name),
          phone: `+32 470 ${String(10 + i).padStart(2, '0')} ${String((20 + i * 3) % 100).padStart(2, '0')} ${String(30 + i).padStart(2, '0')}`,
          preferredGroup: p.group,
          cotisation2026Status: status,
          ...(status === 'paid' ? { cotisation2026PaidAt: `${year}-0${1 + (i % 3)}-${String(3 + i).padStart(2, '0')}` } : {}),
          ffbcLicenseNumber: i % 4 === 2 ? '' : `FFBC-${year}-${4100 + i * 37}`,
          // One member forgot: the secretary asks for it.
          ...(p.id !== NO_EMERGENCY && {
            iceContactName: `Famille ${p.name.split(' ').at(-1)}`,
            iceContactPhone: `+32 495 ${String(40 + i).padStart(2, '0')} 11 ${String(60 + i).padStart(2, '0')}`,
            iceRelationship: 'Proche',
          }),
          createdAt: at(`${year - 2}-01-10`, '09:00'),
        },
      ];
    })
  );
}

const applicant = (firstName: string, lastName: string, extra: Partial<AffiliationApplicant> = {}): Tree => ({
  civility: 'monsieur',
  firstName,
  lastName,
  email: mailOf(`${firstName} ${lastName}`),
  street: 'Rue de l’Exemple 12',
  postalCode: '1450',
  city: 'Chastre',
  province: 'Brabant wallon',
  birthDate: '1984-05-12',
  mobile: '+32 470 00 11 22',
  emergencyPhone: '+32 470 00 33 44',
  disciplines: ['route'],
  membershipType: 'member',
  ...extra,
});

/** Remarks sent from the site, as the board reads them back from their issue. */
function reportNodes(day: (n: number, time: string) => string): Tree {
  const report = (number: number, days: number, author: string, title: string, comment: string, extra: Partial<FeedbackInput>, closed = false): [string, Tree] => {
    const id = `REV-club${number}`;
    const input = {
      title,
      comment,
      category: 'ui',
      priority: 'important',
      ...extra,
      context: { url: 'https://exemple.be/calendrier', routePath: '/calendrier', viewport: { width: 390, height: 844, devicePixelRatio: 3 }, captureMode: 'none', userAgent: 'Mozilla/5.0', consoleErrors: [], ...extra.context },
    } as unknown as FeedbackInput;
    return [
      String(number),
      { number, title: `[${id}] ${title}`, body: buildIssueBody({ id, report: input, author }), state: closed ? 'closed' : 'open', state_reason: closed ? 'completed' : null, html_url: 'https://exemple.be/retours', created_at: day(-days, '18:20'), updated_at: day(-days, '18:20'), comments: 0, labels: ['visual-feedback', input.category] },
    ];
  };
  return Object.fromEntries([
    report(12, 1, 'Nadia', 'Le bouton du parcours est caché', 'Sur mon téléphone, le bouton pour télécharger le parcours passe sous le menu du bas.', {}),
    report(11, 3, 'Thomas', 'Heure de départ du dimanche', 'La page du calendrier affiche 9h00, mais nous partons à 8h30 en été.', { priority: 'suggestion' }),
    report(10, 9, 'Sophie', 'Photo de l’article trop sombre', 'La photo de couverture ne se voit pas en mode nuit.', {}, true),
  ]);
}

function officeNodes(world: World, year: number, now: Date, groups: GroupSettings['groups'], learnerId: string): Tree {
  const { today } = world;
  const day = (n: number, time: string): string => at(addDaysIso(today, n), time);
  const everybody = [...COMMITTEE, ...world.people];
  const named = (id: string): PracticePerson => everybody.find((p) => p.id === id) as PracticePerson;

  // Shop: three articles in the open campaign, one already handed over.
  const shop = byId(world.equipment.map((e) => ({ ...e, createdAt: at(`${year}-02-01`, '09:00') })));
  const [jersey, sleeves, shorts] = world.equipment.slice(0, 3);
  const jacket = world.equipment.find((e) => e.category === 'Veste') ?? world.equipment[3];
  const campaigns: EquipmentCampaign[] = [
    {
      id: CAMPAIGN,
      title: 'Commande de saison',
      equipmentIds: [jersey.id, sleeves.id, shorts.id],
      closesAt: day(16, '19:00'),
      status: 'open',
      extraStock: { [jersey.id]: { M: 2, L: 2 } },
      createdAt: day(-12, '09:00'),
    },
    {
      id: PAST_CAMPAIGN,
      title: `Vestes d’hiver ${year}`,
      equipmentIds: [jacket.id],
      closesAt: day(-40, '19:00'),
      closedAt: day(-40, '19:05'),
      status: 'received',
      supplierOrderedAt: day(-38, '10:00'),
      receivedAt: day(-6, '16:00'),
      createdAt: day(-70, '09:00'),
    },
  ];
  let counter = 1_000_130;
  const order = (id: string, who: string, items: [typeof jersey, string, number?][], extra: Partial<EquipmentOrder>): EquipmentOrder => {
    counter += 1;
    const lines = items.map(([e, size, quantity = 1]) => ({ equipmentId: e.id, equipmentName: e.name, size, quantity, unitPrice: e.price ?? 0 }));
    return {
      id,
      memberId: who,
      memberName: named(who).name,
      memberEmail: mailOf(named(who).name),
      memberPhone: '+32 470 12 34 56',
      items: lines,
      totalPrice: lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0),
      paymentReference: ogm(counter),
      createdAt: day(-8, '20:10'),
      status: 'pending',
      ...extra,
    };
  };
  const campaign = { source: 'campaign' as const, campaignId: CAMPAIGN };
  const orders = [
    order('order_1', FRIEND, [[jersey, 'S'], [shorts, 'S']], { ...campaign, status: 'paid', paidAt: addDaysIso(today, -5), bankTransactionId: 'virement-1' }),
    order('order_2', 'brevet-thomas', [[jersey, 'L']], campaign),
    order('order_3', 'brevet-elise', [[sleeves, 'M']], campaign),
    order('order_4', 'brevet-karim', [[jersey, 'M'], [sleeves, 'M']], { ...campaign, status: 'paid', paidAt: addDaysIso(today, -3) }),
    order('order_5', 'brevet-sophie', [[jacket, 'S']], { source: 'campaign', campaignId: PAST_CAMPAIGN, status: 'paid', paidAt: addDaysIso(today, -50), createdAt: day(-60, '19:20') }),
    order('order_6', 'brevet-arnaud', [[jersey, 'XL']], { source: 'stock' }),
    order('order_7', 'brevet-manon', [[jacket, 'M']], { source: 'stock', status: 'delivered', paidAt: addDaysIso(today, -20), deliveredAt: day(-14, '13:10') }),
  ];
  const [paid, , mistaken] = orders;
  const credit = (id: string, days: number, cents: number, name: string, communication: string, extra: Partial<BankTransaction>): BankTransaction => ({
    id,
    importedAt: day(-3, '08:00'),
    valueDate: addDaysIso(today, days),
    amountCents: cents,
    counterpartyName: name,
    counterpartyIbanLast4: String(1200 + Math.abs(days) * 311).slice(-4),
    communication,
    status: 'unmatched',
    ...extra,
  });
  const bank = [
    credit('virement-1', -5, paid.totalPrice * 100, 'NADIA BENALI', ogmText(paid.paymentReference ?? ''), { reference: paid.paymentReference, status: 'matched', orderId: paid.id }),
    credit('virement-2', -4, 7000, 'ELISE FONTAINE', ogmText(mistaken.paymentReference ?? ''), { reference: mistaken.paymentReference, reason: 'amount-mismatch' }),
    credit('virement-3', -4, orders[1].totalPrice * 100, 'T. WAUTERS', 'Maillot Thomas taille L', { reason: 'no-reference' }),
    credit('virement-4', -6, 4500, 'G. MARTIN', `Cotisation ${year + 1}`, { status: 'ignored', reason: 'no-reference' }),
  ];

  const trials = [
    { id: 'essai-1', name: 'Antoine Lemaire', phone: '+32 478 11 22 33', preferredGroup: 'B', bikeType: 'Route', experienceLevel: 'Intermédiaire', firstRideDate: world.saturday, message: 'Je roule seul depuis deux ans, environ 3 000 km par an. J’aimerais découvrir le club.', status: 'pending', createdAt: day(-1, '20:14') },
    { id: 'essai-2', name: 'Romain Lacroix', phone: '+32 475 77 88 99', preferredGroup: 'A', bikeType: 'Route', experienceLevel: 'Confirmé', status: 'ride_1', mentorCaptainId: CAPTAIN, mentorCaptainName: named(CAPTAIN).name, contactedAt: day(-12, '18:00'), adminNotes: 'Bon niveau, à revoir avec le GR1.', createdAt: day(-15, '08:40') },
    { id: 'essai-3', name: 'Elsa Moreau', phone: '+32 476 12 98 34', preferredGroup: 'BC', bikeType: 'Gravel', experienceLevel: 'Intermédiaire', status: 'contacted', mentorCaptainId: CAPTAIN, mentorCaptainName: named(CAPTAIN).name, contactedAt: day(-4, '19:30'), createdAt: day(-6, '12:00') },
  ].map((t) => ({ ...t, email: mailOf(t.name) }));

  const season = Number(today.slice(5, 7)) >= 10 ? year + 1 : year;
  const bulletin = (id: string, who: Tree, status: string, days: number, euros: number, family: Tree[] = []): Tree & { id: string } => ({
    id,
    season,
    status,
    applicant: who,
    family,
    jerseys: 0,
    quote: {
      tariff: family.length > 0 ? 'family' : 'single',
      lines: [{ label: family.length > 0 ? 'Famille' : 'Membre unique', amount: euros * 100 }],
      total: euros * 100,
    },
    parentalConsent: false,
    createdAt: day(-days, '19:45'),
  });

  const ym = now.toISOString().slice(0, 7);
  const journal = (
    [
      ['auth', 'auth:login_success', 'Connexion réussie : Marc Josse', 'info', TREASURER, 0.4],
      ['participation', 'participation:weekend_poll_answered', 'Réponse au sondage du week-end : Nadia Benali', 'info', FRIEND, 0.9],
      ['navigation', 'traces:gpx_download', 'Téléchargement GPX : Boucle de l’Orne', 'info', null, 1.6],
      ['admin', 'admin:attendance_marked', 'Présence pointée : Thomas Wauters', 'info', CAPTAIN, 2.3],
      ['security', 'security:unauthorized_admin_api', 'Accès refusé à une page de l’administration', 'security', null, 3.4],
      ['auth', 'auth:login_failure', 'Échec de connexion : identifiants invalides', 'warn', null, 4.1],
      ['participation', 'participation:event_review_submitted', 'Avis sur la sortie : Sophie Renard', 'info', 'brevet-sophie', 6.2],
      ['navigation', 'calendar:subscribe_click', 'Abonnement au calendrier', 'info', null, 9.5],
    ] as const
  ).map(([category, action, title, severity, who, hours], i) => {
    const ms = Math.max(now.getTime() - hours * 3_600_000, Date.parse(`${ym}-01T00:05:00Z`) + i * 60_000);
    const person = who ? named(who) : null;
    return {
      id: `log_${ms}_${i}`,
      timestamp: new Date(ms).toISOString(),
      timestampMs: ms,
      yearMonth: ym,
      category,
      action,
      title,
      severity,
      user: person
        ? { isAuthenticated: true, userId: person.id, userName: person.name, userEmail: mailOf(person.name), role: person.role }
        : { isAuthenticated: false, visitorId: `anon_${1000 + i * 13}` },
      context: { path: ['/calendrier', '/sondage', '/traces', '/admin'][i % 4], referrer: '', userAgent: 'Mozilla/5.0', deviceType: i % 3 === 0 ? 'mobile' : 'desktop', ip: `81.244.${10 + i}.xxx` },
      review: { status: 'unreviewed' },
    };
  });

  return {
    equipment: shop,
    'equipment-campaigns': byId(campaigns),
    'equipment-orders': byId(orders),
    'bank-transactions': byId(bank),
    counters: { 'payment-reference': counter },
    'trial-requests': byId(trials),
    'contact-requests': byId([
      { id: 'contact-1', fullName: 'Claire Vermeulen', email: 'claire.vermeulen@exemple.be', phone: '+32 472 18 45 90', topic: 'adhesion', subject: 'Rejoindre le club en cours de saison', message: 'Bonjour, je souhaite rejoindre le club ce mois-ci. Comment se passe l’affiliation pour la saison en cours ?', status: 'new', createdAt: day(-1, '17:20') },
      { id: 'contact-2', fullName: 'Olivier Peeters', email: 'olivier.peeters@exemple.be', topic: 'equipement', subject: 'Cuissard en taille L', message: 'Bonjour, reste-t-il des cuissards en taille L ou faut-il attendre la prochaine commande ?', status: 'read', adminNotes: 'Demander au trésorier.', createdAt: day(-4, '11:05') },
      { id: 'contact-3', fullName: 'Sarah Janssens', email: 'sarah.janssens@exemple.be', topic: 'sortie', subject: 'Allure du samedi', message: 'Bonjour, à quelle allure roule le GR3 en hiver ?', status: 'replied', repliedAt: day(-6, '09:00'), repliedBy: 'Anne Tilman', createdAt: day(-8, '20:00') },
    ]),
    'affiliation-requests': byId([
      bulletin('bulletin-1', applicant('Antoine', 'Lemaire'), 'new', 1, 50),
      bulletin('bulletin-2', applicant('Camille', 'Noël', { civility: 'madame' }), 'new', 2, 75, [{ firstName: 'Lou', lastName: 'Noël', birthDate: '2013-02-01', disciplines: ['vtt'] }]),
      bulletin('bulletin-3', applicant('Nadia', 'Benali', { civility: 'madame' }), 'paid', 9, 50),
    ]),
    blog: byId([
      { id: 'article-1', title: 'Assemblée générale : le bilan de la saison', slug: 'assemblee-generale-le-bilan-de-la-saison', excerpt: 'Kilomètres, Carré Vert et projets : ce qu’il faut retenir de l’assemblée du club.', content: '<h2>Une belle saison</h2><p>Merci à tous pour votre présence.</p>', coverImage: PICTURES[0], author: 'Claire Dumoulin', category: 'Vie du club', publishedAt: day(-6, '18:00'), isPublished: true },
      { id: 'article-2', title: 'Rouler en hiver : les conseils des capitaines', slug: 'rouler-en-hiver', excerpt: 'Éclairage, vêtements, distances : les rappels des capitaines de route.', content: '<p>Éclairage avant et arrière obligatoires dès la tombée du jour.</p>', coverImage: PICTURES[1], author: 'Hugo Delcourt', category: 'Sécurité', publishedAt: day(-20, '18:00'), isPublished: true },
      { id: 'article-3', title: 'La commande de saison est ouverte', slug: 'commande-de-saison', excerpt: 'Tailles et paiement : mode d’emploi.', content: '<p>Commandez dans la boutique, payez avec la communication indiquée.</p>', coverImage: PICTURES[2], author: 'Marc Josse', category: 'Équipement', publishedAt: day(-11, '18:00'), isPublished: false },
    ]),
    galleries: byId(
      [
        ['Sortie de rentrée', 'Sorties', true, true],
        ['Week-end dans les Ardennes', 'Ardennes & Stages', true, false],
        ['Souper du club', 'Événements', false, false],
      ].map(([title, category, featured, isPublic], i) => ({
        id: `album-${i + 1}`,
        title,
        description: 'Les photos de la journée, partagées par les membres.',
        year,
        category,
        coverUrl: PICTURES[(i + 1) % 4],
        externalAlbumUrl: 'https://photos.app.goo.gl/exemple',
        photoCount: 12 + i * 7,
        featured,
        isPublic,
        createdAt: day(-10 - i * 18, '10:00'),
        images: [PICTURES[i % 4], PICTURES[(i + 1) % 4], PICTURES[(i + 2) % 4]],
      })) as { id: string }[]
    ),
    'hero-settings': {
      badge: 'Peloton CC Saint-Martin · Blanmont',
      slides: [
        { id: 'slide_1', url: PICTURES[0], alt: 'Le peloton au départ de Blanmont', position: 'center 30%' },
        { id: 'slide_2', url: PICTURES[3], alt: 'Sortie du samedi', position: 'center center' },
      ],
      cards: [
        { id: 'card-1', icon: 'pin', label: 'Rassemblement', value: 'Place de Blanmont', detail: '' },
        { id: 'card-2', icon: 'calendar', label: 'Samedi', value: '13h00', detail: '· Route' },
        { id: 'card-3', icon: 'calendar', label: 'Dimanche', value: '9h00', detail: '· Route & VTT' },
        { id: 'card-4', icon: 'group', label: 'Allures', value: 'GR1 à GR4 & VTT', detail: '' },
      ],
      updatedAt: day(-30, '09:00'),
    },
    'group-settings': {
      groups,
      updatedAt: day(-20, '10:00'),
    },
    settings: {
      payment: { beneficiary: 'Club d’entraînement', iban: 'BE68539007547034', bic: 'GKCCBEBB', updatedAt: day(-26, '09:00') },
      affiliation: { season, open: true, payment: { beneficiary: 'Club d’entraînement', iban: 'BE68539007547034', note: '' }, updatedAt: day(-26, '09:00') },
    },
    'push-subscriptions': Object.fromEntries(
      [learnerId, ...everybody.slice(0, 13).map((p) => p.id)].map((id, i) => [
        id,
        { [`appareil-${i}`]: { endpoint: `https://exemple.be/appareil/${i}`, keys: { p256dh: 'x', auth: 'x' }, topics: i % 5 === 4 ? ['message'] : ['message', 'sondage', 'trace', 'calendrier', 'avis'], createdAt: day(-40, '09:00'), updatedAt: day(-40, '09:00') } },
      ])
    ),
    'push-notifications': byId([
      { id: 'envoi-1', topic: 'sondage', title: 'Le sondage du week-end est ouvert', body: 'Choisissez votre groupe avant vendredi 18h.', url: '/sondage', status: 'sent', kind: 'auto', at: day(-2, '07:00'), recipients: 11, sent: 11, failed: 0, removed: 0, actor: 'Automatique' },
    ]),
    'activity-logs': { [ym]: byId(journal) },
    'visual-feedback-settings': { enabled: true, audience: 'members', updatedAt: day(-30, '09:00') },
    'practice-issues': reportNodes(day),
  };
}

/** The whole database of the invented club, on the day of `now`. */
export function buildClub({ now, learner, groups = DEFAULT_GROUP_SETTINGS.groups }: { now: Date; learner: Learner; /** The names the club really gives its groups. */ groups?: GroupSettings['groups'] }): Tree {
  const today = brusselsTodayIso(now);
  const year = Number(today.slice(0, 4));
  const world = buildWorld(today, learner.name, { behind: 56, ahead: 10 });
  const who = (id: string): string => (id === ME ? learner.id : id);
  const people = [...COMMITTEE, ...world.people, { id: learner.id, name: learner.name, group: 'B' as const, role: learner.role }];
  const person = (id: string): PracticePerson => people.find((p) => p.id === who(id)) as PracticePerson;

  const attendance = Object.fromEntries(
    world.events
      .filter((e) => world.attendance[e.id])
      .map((e) => [
        e.id,
        {
          eventId: e.id,
          isoDate: e.isoDate,
          updatedAt: at(e.isoDate, '13:05'),
          members: Object.fromEntries(
            world.attendance[e.id].map((id) => {
              const p = person(id);
              return [p.id, { memberId: p.id, name: p.name, group: p.group, markedAt: at(e.isoDate, '12:52') }];
            })
          ),
        },
      ])
  );
  const leaderboard = Object.fromEntries(
    people.map((p) => {
      const dates = world.events.filter((e) => e.isoDate.startsWith(String(year)) && world.attendance[e.id]?.some((id) => who(id) === p.id)).map((e) => frenchDate(e.isoDate));
      return [p.id, { id: p.id, name: p.name, group: p.group, rides: dates.length, totalRides: dates.length, dates, createdAt: at(`${year}-01-02`, '08:00') }];
    })
  );
  const lastSaturday = addDaysIso(world.saturday, -7);
  const lastPoll = `brevet-sondage-${lastSaturday}`;

  return {
    members: memberNodes(world, learner, year),
    'calendar-events': byId(world.events.map((e) => ({ ...e, gpxUrl: gpxLink(e.traceId ?? ''), createdAt: at(addDaysIso(today, -60), '09:00') }))),
    attendance,
    leaderboard,
    traces: byId(world.traces.map((t) => ({ ...t, gpxUrl: gpxLink(t.id), gpxStorageUrl: null, surface: 'Road', rating: '⭐⭐⭐⭐', createdAt: at(`${year - 1}-03-01`, '09:00') }))),
    feedback: byId(world.reviews),
    'ride-kudos': Object.fromEntries(Object.entries(world.kudos).map(([id, votes]) => [id, Object.fromEntries(votes.map((v) => [v.voterId, v]))])),
    'weekend-polls': byId([
      { ...world.poll, description: 'Indiquez vos disponibilités et votre groupe pour les sorties du week-end.' },
      { ...world.poll, id: lastPoll, title: weekendPollTitle(lastSaturday), weekendIsoDate: lastSaturday, status: 'closed', createdAt: at(addDaysIso(lastSaturday, -5), '07:00'), closedAt: at(addDaysIso(lastSaturday, -1), '18:00') },
    ]),
    'weekend-poll-responses': {
      [world.poll.id]: byId(world.responses),
      [lastPoll]: byId(world.responses.slice(0, 6).map((r) => ({ ...r, pollId: lastPoll, updatedAt: at(addDaysIso(lastSaturday, -4), '19:00') }))),
    },
    ...officeNodes(world, year, now, groups, learner.id),
  };
}

/** Drawings of the routes: heavy, and of no use to the coach. */
const HEAVY = ['polyline', 'elevationProfile', 'gpxContent'];
/** What the coach may look at: the club without what is heavy or belongs to the server alone. */
export function publicTree(club: MemoryRtdb): Tree {
  const tree = { ...(club.read('') as Tree | null) };
  delete tree['practice-accounts'];
  delete tree['push-subscriptions'];
  const traces = (tree.traces ?? {}) as Record<string, Tree>;
  tree.traces = Object.fromEntries(
    Object.entries(traces).map(([id, t]) => [id, Object.fromEntries(Object.entries(t).filter(([key]) => !HEAVY.includes(key)))])
  );
  return tree;
}
