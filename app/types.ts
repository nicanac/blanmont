import type { CyclingGroup } from './constants/cycling';
import type { KeyPoint } from '@/app/features/planner/lib/key-points';

/**
 * Represents an authenticated user in the auth context.
 */
export interface User {
  id: string;
  username: string;
  avatarUrl?: string;
  email?: string;
  name: string;
  phone?: string;
  role?: string[];
  /** Server-computed admin flag from the signed session (roles or ADMIN_EMAILS). */
  isAdmin?: boolean;
}

/**
 * Represents a club member.
 */
export interface Member {
  /** Unique identifier for the member (Notion Page ID). */
  id: string;
  /** Display name, "Prénom Nom": derived from firstName + lastName when those are set. */
  name: string;
  /** First name. Absent on members created before the name split (#362). */
  firstName?: string;
  /** Last name, the directory's default sort key. Absent on members created before the split. */
  lastName?: string;
  /** List of roles assigned to the member (e.g., 'President', 'Admin', 'Member'). */
  role: string[];
  /** Short biography or tagline. */
  bio: string;
  /** URL to the member's profile photo. */
  photoUrl: string;
  /** Vertical alignment / focal point position for the photo (e.g. 'center 20%', 'center center'). */
  photoPosition?: string;
  /** Email address of the member. */
  email?: string;
  /** Phone number of the member. */
  phone?: string;
  /** Strava athlete ID. */
  stravaId?: string;
  /** Firebase Auth UID. */
  authUid?: string;
  /**
   * Annual cotisation status, read for a season with `memberCotisationState` (app/lib/member-pass.ts),
   * never on its own: a payment expires with its season. The stored key keeps its 2026 name; `exempt` is shown as "Non affilié"
   * and `honorary` as "Membre d'Honneur".
   */
  cotisation2026Status?: 'paid' | 'pending' | 'exempt' | 'honorary';
  /** Date of the last cotisation payment: it decides the season the payment covers. */
  cotisation2026PaidAt?: string;
  /** FFBC Belgian cycling federation license number. */
  ffbcLicenseNumber?: string;
  /** Name of the emergency contact person (ICE). */
  iceContactName?: string;
  /** Phone number of the emergency contact person (ICE). */
  iceContactPhone?: string;
  /** Relationship of emergency contact (e.g. Épouse, Parent, Enfant, Ami). */
  iceRelationship?: string;
  /** Blood group, optional and entered by the member for emergencies (see app/lib/blood-group.ts). */
  bloodGroup?: string;
  /** Preferred or habitual speed group. */
  preferredGroup?: CyclingGroup;
  /** Times the member's NFC badges were revoked; part of the tag signature (docs/nfc-badges.md). */
  tagEpoch?: number;
  /** Last NFC badge written for the member, for the epoch it was written in. */
  badge?: { issuedAt: string; epoch: number };
}

/**
 * Represents a cycling route (Trace).
 */
export interface Trace {
  /** Unique identifier for the trace (Notion Page ID). */
  id: string;
  /** Name or title of the trace. */
  name: string;
  /** Total distance in kilometers. */
  distance: number;
  /** Total elevation gain in meters. Optional as it may be missing in old records. */
  elevation?: number;
  /** Surface type (e.g., 'Road', 'Gravel'). */
  surface: string;
  /** Subjective quality rating (1-5 stars) derived from Notion. */
  quality: number;
  /** Raw rating string from Notion (e.g., '⭐⭐⭐'). */
  rating?: string;
  /** URL to the Komoot route map. */
  mapUrl?: string;
  /** URL to the GPX file download. */
  gpxUrl?: string;
  /** URL to the main cover photo for the trace. */
  photoUrl?: string;
  /** URL to a Google Photos album associated with this trace. */
  photoAlbumUrl?: string;
  /** List of photo URLs scraped from the album for preview. */
  photoPreviews?: string[];
  /** Color code associated with the difficulty/rating. */
  ratingColor?: string;
  /** Name of the starting location. */
  start?: string;
  /** Name of the ending location. */
  end?: string;
  /** General cardinal direction of the route (e.g., North, South-West). */
  direction?: string;
  /** specific description or notes about the route. */
  description: string;
  /** Encoded polyline string for the route path. */
  polyline?: string;
  /** Canonical GPX download URL stored in Firebase Storage. */
  gpxStorageUrl?: string;
  /** Legacy/admin-uploaded raw GPX XML content (never sent in slim catalogue projection). */
  gpxContent?: string;
  /** Sampled elevation profile points: [distanceKm, elevationM]. */
  elevationProfile?: [number, number][];
  /** Stops of the route (water, food, coffee), placed in the route planner. */
  keyPoints?: KeyPoint[];
  /**
   * When the line was last edited in the route planner. From then on the stored line is the route:
   * the GPX file and the Garmin/Komoot course it came from describe the old one.
   */
  lineEditedAt?: string;
  /** Route departure coordinates [lat, lon] for map plotting. */
  startCoords?: [number, number];
  /** Geographic bounding box [[south, west], [north, east]]. */
  bounds?: [[number, number], [number, number]];
  /** Canonical surface type separated from road condition score. */
  surfaceType?: 'route' | 'gravel' | 'vtt' | 'mixte';
  /** Road condition rating on 1–7 scale. */
  roadCondition?: number;
  /** Aggregated community review count. */
  reviewCount?: number;
  /** Aggregated community average rating (1–5, 1 decimal). */
  averageRating?: number;
  /** Workflow status carried over from Notion ("Done", "To rate"). */
  status?: string;
  /** Day the club last rode it (YYYY-MM-DD), when known. */
  lastDone?: string;
  /** ISO timestamp of the catalogue entry. */
  createdAt?: string;
  /** ISO timestamp of the last trace update. */
  updatedAt?: string;
}

/**
 * Slim projection of a Trace sent in the /traces RSC payload:
 * omits heavy fields (`gpxContent`, `photoPreviews`, `elevationProfile`, replaced by a
 * 32-point `elevationSpark`) and
 * keeps a decimated preview polyline only when no cover photo is present.
 */
export type TraceCatalogueItem = Omit<
  Trace,
  'gpxContent' | 'photoPreviews' | 'elevationProfile'
> & {
  hasGpx: boolean;
  /** 32 evenly spaced elevations (m) resampled from `elevationProfile`, for the card sparkline. */
  elevationSpark?: number[];
};

/**
 * Represents user feedback on a specific trace.
 */
export interface Feedback {
  /** Unique identifier for the feedback entry. */
  id: string;
  /** ID of the trace being reviewed. */
  traceId: string;
  /** Text comment provided by the user. */
  comment: string;
  /** Numerical rating (1-5). */
  rating: number;
  /** Name of the member who left the feedback (optional). */
  memberName?: string;
  /** Avatar URL of the member who left the feedback (optional). */
  memberPhotoUrl?: string;
  /** ISO timestamp of when the feedback was created. */
  createdAt?: string;
  /** ISO timestamp of when the feedback was last updated. */
  updatedAt?: string;
  /** ID of the member who left the feedback (optional). */
  memberId?: string;
  /** Optional quick answers (`{ questionId: optionId }`, see trace-review-questions.ts). */
  answers?: Record<string, string>;
}

/**
 * Represents a weekly Saturday Ride event.
 */
export interface SaturdayRide {
  /** Unique identifier for the ride event. */
  id: string;
  /** Date of the ride in YYYY-MM-DD format. */
  date: string;
  /** List of Trace IDs proposed for this ride. */
  candidateTraceIds: string[];
  /** ID of the final selected trace (if decided). */
  selectedTraceId?: string;
  /** Current status of the voting process. */
  status: 'Draft' | 'Voting' | 'Closed';
}

/**
 * Represents a member's vote for a Saturday Ride.
 */
export interface Vote {
  /** Unique identifier for the vote record. */
  id: string;
  /** ID of the Saturday Ride event. */
  rideId: string;
  /** ID of the member who voted. */
  memberId: string;
  /** ID of the trace the member voted for. */
  traceId: string;
}

/**
 * Represents an event in the club calendar.
 */
export interface CalendarEvent {
  id: string;
  isoDate: string; // YYYY-MM-DD
  location: string;
  distances: string;
  departure: string;
  address: string;
  remarks: string;
  alternative: string;
  group: string;
  gpxUrl?: string; // Link to Garmin, Strava, Komoot or direct GPX file
  /** Catalog trace the ride follows (#255); its link is copied into `gpxUrl` when it is set. */
  traceId?: string;
  /**
   * Who rides the main trace (`gpxUrl`) when the ride has several: a group or a distance
   * ("GR1", "Grand parcours · 110 km"). Read the traces with `rideTraces()` (app/lib/ride-traces).
   */
  traceLabel?: string;
  /** The ride's other traces, one per group or distance (FFBC rides). `gpxUrl` stays the first. */
  extraTraces?: RideTrace[];
}

/** One trace of a calendar ride: what a group or a distance rides. */
export interface RideTrace {
  /** "GR1", "Petit parcours · 60 km"; empty when the ride has a single trace. */
  label?: string;
  /** Garmin, Strava, Komoot or GPX file link (on public pages: the member link `/api/trace/…`). */
  gpxUrl: string;
  /** Catalog trace this one follows (#255). */
  traceId?: string;
}

/**
 * Ride evaluation metric types for post-event debrief
 */
export type RideEffortLevel = 'tranquille' | 'modere' | 'soutenu' | 'intense' | 'epique';
export type RidePaceLevel = 'trop-lent' | 'parfait' | 'trop-rapide' | 'irregulier';
export type RoadCondition = 'impeccable' | 'bonne' | 'degradee' | 'piegeuse';
export type RideWeatherFeedback = 'soleil' | 'vent' | 'pluvieux' | 'froid' | 'ideal';

export interface EventReview {
  /** Unique ID of the review (typically memberId) */
  id: string;
  /** Calendar event ID */
  eventId: string;
  /** Member ID */
  memberId: string;
  /** Member display name */
  memberName: string;
  /** Member avatar photo URL */
  memberPhotoUrl?: string;
  /** Member cycling group (e.g. Groupe A, Groupe B) */
  memberGroup?: string;
  /** Star rating (1-5) */
  rating: number;
  /** Written member feedback / debrief */
  comment: string;
  /** Perceived physical effort */
  effort?: RideEffortLevel;
  /** Pacing and peloton rhythm */
  pace?: RidePaceLevel;
  /** Road surface quality and hazards */
  roadCondition?: RoadCondition;
  /** Real weather experienced */
  weatherEncountered?: RideWeatherFeedback;
  /** Optional link to Strava or Garmin activity */
  stravaActivityUrl?: string;
  /** ISO creation timestamp */
  createdAt: string;
  /** ISO update timestamp */
  updatedAt?: string;
}

/**
 * Represents a raw Page object from the Notion API.
 * This helps strict typing when mapping properties.
 */
export interface NotionProperty {
  id: string;
  type: string;
  rich_text?: { plain_text: string; text?: { content: string } }[];
  title?: { plain_text: string }[];
  multi_select?: { name: string; color?: string }[];
  select?: { name: string; color?: string };
  number?: number;
  url?: string;
  files?: { file?: { url: string }; external?: { url: string } }[];
  email?: string;
  phone_number?: string;
  relation?: { id: string }[];
  date?: { start: string; end?: string | null; time_zone?: string | null };
  checkbox?: boolean;
  status?: { name: string; color?: string };
  people?: { id: string; name?: string; avatar_url?: string }[];
  formula?: {
    type?: string;
    string?: string | null;
    number?: number | null;
    boolean?: boolean | null;
    date?: { start: string } | null;
  };
  created_time?: string;
  last_edited_time?: string;
  [key: string]: unknown; // Fallback for other property types
}

export interface NotionPage {
  id: string;
  created_time: string;
  last_edited_time: string;
  properties: Record<string, NotionProperty>;
  url: string;
}

/**
 * Represents a blog post.
 */
export interface BlogPost {
  /** Unique identifier for the blog post. */
  id: string;
  /** Title of the blog post. */
  title: string;
  /** Short excerpt or summary (max ~160 chars). */
  excerpt: string;
  /** Full content of the blog post (Markdown or HTML). */
  content: string;
  /** URL to the cover image. */
  coverImage: string;
  /** Author name. */
  author: string;
  /** URL to the author's avatar. */
  authorAvatar?: string;
  /** ISO timestamp of publication date. */
  publishedAt: string;
  /** Category/tag of the post (e.g., 'Events', 'Tips', 'Gear'). */
  category: string;
  /** Slug for URL-friendly identification. */
  slug: string;
  /** Whether the post is published (visible). */
  isPublished: boolean;
}

/** Legacy single-day answer, read only for responses saved before slots (2026-11). */
export type PollDayChoice = 'samedi' | 'dimanche' | 'les-deux' | 'absent';
/** Weekend ride slots; an answer with no slot is an absence. */
export type PollSlot = 'samedi-matin' | 'samedi-apres-midi' | 'dimanche-matin';
/** GR2 objective of the day: the GR1 route ('plus') or a shorter one ('moins'). */
export type PollGroupVariant = 'plus' | 'moins';
export type CyclingGroupChoice = `Groupe ${CyclingGroup}` | 'Autre';

export interface PollCustomQuestion {
  id: string;
  title: string;
  options: string[];
  allowMultiple?: boolean;
}

export interface WeekendPoll {
  id: string;
  title: string;
  weekendIsoDate: string; // Target Saturday (e.g., '2026-09-05')
  description?: string;
  status: 'draft' | 'active' | 'closed';
  createdAt: string;
  closedAt?: string;
  customQuestions?: PollCustomQuestion[];
}

export interface PollResponse {
  id: string;
  pollId: string;
  memberId: string;
  memberName: string;
  memberPhotoUrl?: string;
  /** Ticked slots; missing or empty means absent (RTDB drops empty arrays). */
  slots?: PollSlot[];
  /** Legacy answers only: use responseSlots() from app/lib/poll-slots to read days. */
  dayChoice?: PollDayChoice;
  groupChoice?: CyclingGroupChoice;
  groupVariant?: PollGroupVariant;
  customAnswers?: Record<string, string | string[]>;
  comment?: string;
  updatedAt: string;
}

export type HeroIconType = 'pin' | 'calendar' | 'group' | 'clock' | 'trophy' | 'sparkles';

export interface HeroSlide {
  id: string;
  url: string;
  alt?: string;
  position?: string;
}

export interface HeroTelemetryCard {
  id: string;
  icon: HeroIconType;
  label: string;
  value: string;
  detail?: string;
}

export interface HeroSettings {
  badge: string;
  slides: HeroSlide[];
  cards: HeroTelemetryCard[];
  updatedAt?: string;
}

export type TrialRideStatus =
  | 'pending'
  | 'contacted'
  | 'ride_1'
  | 'ride_2'
  | 'ride_3'
  | 'completed'
  | 'converted'
  | 'archived';

export interface TrialRideRequest {
  id: string;
  /** Display name, "Prénom Nom". Requests made before the Nom/Prénom split only have this. */
  name: string;
  /** First name, asked separately by the form (#362 follow-up). Derived from `name` when absent. */
  firstName?: string;
  /** Last name, asked separately by the form. Derived from `name` when absent. */
  lastName?: string;
  email: string;
  phone: string;
  preferredGroup: CyclingGroup;
  bikeType: 'Route' | 'VTT' | 'Gravel' | 'VAE';
  experienceLevel: 'Débutant' | 'Intermédiaire' | 'Confirmé' | 'Compétiteur';
  firstRideDate?: string;
  message?: string;
  status: TrialRideStatus;
  adminNotes?: string;
  mentorCaptainId?: string;
  mentorCaptainName?: string;
  contactedAt?: string;
  convertedMemberId?: string;
  createdAt: string;
  updatedAt?: string;
}

export type ContactRequestStatus = 'new' | 'read' | 'replied' | 'archived';

export type ContactRequestTopic =
  | 'general'
  | 'adhesion'
  | 'sortie'
  | 'equipement'
  | 'partenariat';

export interface ContactRequest {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  topic: ContactRequestTopic;
  subject: string;
  message: string;
  status: ContactRequestStatus;
  adminNotes?: string;
  repliedAt?: string;
  repliedBy?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface PhotoAlbum {
  id: string;
  title: string;
  description: string;
  year: number;
  category: 'Sorties' | 'Ardennes & Stages' | 'Événements' | 'Équipements';
  coverUrl: string;
  externalAlbumUrl?: string;
  photoCount: number;
  featured?: boolean;
  isPublic?: boolean;
  createdAt: string;
  images?: string[];
  /** Calendar ride the album was taken on: its route sheets show the album (app/lib/trace-links). */
  eventId?: string;
  /** Catalogue trace the album belongs to, for an album with no calendar ride. */
  traceId?: string;
  /** Day its first photo was taken (YYYY-MM-DD), read from the Google Photos album. */
  takenFrom?: string;
  /** Day its last photo was taken (YYYY-MM-DD). */
  takenTo?: string;
  /** When the Google Photos album was last read for those days (ISO), found or not. */
  takenCheckedAt?: string;
  /** The entries of `images` that are videos (same addresses): the viewer plays them instead of showing a still. */
  videos?: string[];
  /** When the Google Photos album was last read for its videos (ISO), found or not. */
  videosCheckedAt?: string;
}

export * from './types/logging';

