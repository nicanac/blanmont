import { z } from 'zod';
import {
  GROUP_ALIAS_MAX_COUNT,
  GROUP_CODE_MAX_LENGTH,
  GROUP_LABEL_MAX_LENGTH,
  GROUP_MAX_COUNT,
} from '@/app/constants/groups';
import { CONTACT_STATUS_IDS, CONTACT_TOPIC_IDS } from '@/app/constants/contact';
import { isDepartureText } from '@/app/lib/weekendSchedule';
import { APP_WIDGET_IDS, type AppWidgetId } from '@/app/lib/app-dashboard';
import { KEY_POINT_KINDS, KEY_POINT_NAME_MAX, MAX_KEY_POINTS } from '@/app/features/planner/lib/key-points';
import {
  RIDE_KUDOS_MAX_REASONS,
  RIDE_KUDOS_NOTE_MAX,
  RIDE_KUDOS_REASON_IDS,
} from '@/app/lib/ride-kudos';

// === Common validators ===

const notionIdSchema = z.string().min(1, 'ID is required');

function isSafeHttpUrl(val: string): boolean {
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const urlSchema = z
  .string()
  .url('Must be a valid URL')
  .refine(isSafeHttpUrl, 'URL must use http or https protocol')
  .optional()
  .or(z.literal(''));

const dateSchema = z.string().regex(
  /^\d{4}-\d{2}-\d{2}$/,
  'Date must be in YYYY-MM-DD format'
);

const emailSchema = z.string().email('Must be a valid email address');

/** An RTDB record id coming from the client (no '/', '.', '#', '$', '[' or ']'). */
export const RecordIdSchema = z.string().regex(/^[\w-]{1,128}$/, 'Identifiant invalide');

// === Trace validation ===

/** Elevation along a trace: [km from the start, metres], as the route sheet draws it. */
const elevationProfileSchema = z
  .array(z.tuple([z.number().min(0).max(1000), z.number().min(-500).max(9000)]))
  .min(2)
  .max(600, 'Profil d’altitude trop long.');

/** Stops of a trace (water, food, coffee), placed in the route planner. */
export const KeyPointsSchema = z
  .array(
    z.object({
      id: z.string().regex(/^[\w/-]{1,80}$/, 'Point clé invalide.'),
      kind: z.enum(KEY_POINT_KINDS),
      name: z.string().trim().min(1, 'Donnez un nom à chaque point clé.').max(KEY_POINT_NAME_MAX, 'Nom de point clé trop long.'),
      lat: z.number().min(-90).max(90),
      lon: z.number().min(-180).max(180),
    })
  )
  .max(MAX_KEY_POINTS, `Pas plus de ${MAX_KEY_POINTS} points clés.`);

export const CreateTraceSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100, 'Name must be less than 100 characters'),
  distance: z.number().positive('Distance must be positive').max(1000, 'Distance must be less than 1000km'),
  elevation: z.number().nonnegative('Elevation cannot be negative').max(10000, 'Elevation must be less than 10000m').optional(),
  mapUrl: urlSchema,
  gpxUrl: urlSchema,
  description: z.string().max(2000, 'Description must be less than 2000 characters').optional(),
  direction: z
    .enum([
      'North',
      'South',
      'East',
      'West',
      'North-East',
      'North-West',
      'South-East',
      'South-West',
      'Nord',
      'Sud',
      'Est',
      'Ouest',
      'Nord-Est',
      'Nord-Ouest',
      'Sud-Est',
      'Sud-Ouest',
      '',
    ])
    .optional(),
  surface: z.enum(['Road', 'Gravel', 'Mixed', 'MTB', 'Path']).optional(),
  rating: z.enum(['⭐', '⭐⭐', '⭐⭐⭐', '⭐⭐⭐⭐', '⭐⭐⭐⭐⭐']).optional(),
  photos: z.array(urlSchema).max(10, 'Maximum 10 photos allowed').optional(),
  polyline: z.string().max(100000, 'Polyline too long').optional(),
  elevationProfile: elevationProfileSchema.optional(),
  keyPoints: KeyPointsSchema.optional(),
  start: z.string().max(100).optional(),
  end: z.string().max(100).optional(),
});

export type CreateTraceInput = z.infer<typeof CreateTraceSchema>;

export const UpdateTraceSchema = CreateTraceSchema.partial().extend({
  id: notionIdSchema,
});

export type UpdateTraceInput = z.infer<typeof UpdateTraceSchema>;

// === Saturday Ride validation ===

export const CreateRideSchema = z.object({
  date: dateSchema,
  traceIds: z.array(notionIdSchema).min(1, 'At least one trace is required').max(10, 'Maximum 10 traces allowed'),
});

export type CreateRideInput = z.infer<typeof CreateRideSchema>;

export const SubmitVoteSchema = z.object({
  rideId: notionIdSchema,
  memberId: notionIdSchema,
  traceId: notionIdSchema,
});

export type SubmitVoteInput = z.infer<typeof SubmitVoteSchema>;

// === Feedback validation ===

export const SubmitFeedbackSchema = z.object({
  traceId: notionIdSchema,
  memberId: notionIdSchema.optional(),
  rating: z.number().int().min(1, 'Rating must be at least 1').max(5, 'Rating must be at most 5'),
  comment: z.string().min(1, 'Comment is required').max(1000, 'Comment must be less than 1000 characters'),
  feedbackId: notionIdSchema.optional(),
  /** Optional quick answers, already filtered to known question and option ids. */
  answers: z.record(z.string(), z.string()).optional(),
});

export type SubmitFeedbackInput = z.infer<typeof SubmitFeedbackSchema>;

// === Member/Auth validation ===

export const LoginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});

export type LoginInput = z.infer<typeof LoginSchema>;

export const AccountActivationSchema = z.object({
  email: emailSchema,
});

/** A signed-in member changes their own password (profile). Same minimum as /auth/action and Firebase. */
export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Tapez votre mot de passe actuel.').max(128),
  newPassword: z
    .string()
    .min(6, 'Le nouveau mot de passe doit comporter au moins 6 caractères.')
    .max(128, 'Le nouveau mot de passe est trop long.'),
});

export type AccountActivationInput = z.infer<typeof AccountActivationSchema>;

export const UpdateMemberPhotoSchema = z.object({
  memberId: notionIdSchema,
  photoUrl: z
    .string()
    .min(1, 'Photo URL is required')
    .refine(
      (val) => /^\/(?!\/)/.test(val) || isSafeHttpUrl(val),
      'Photo URL must be a relative path or an http/https URL'
    ),
});

export type UpdateMemberPhotoInput = z.infer<typeof UpdateMemberPhotoSchema>;

/** Phone-app dashboard (app/lib/app-dashboard.ts): the member's blocks in order, at least one, no repeats. */
export const AppDashboardSchema = z.object({
  widgets: z
    .array(z.enum(APP_WIDGET_IDS as [AppWidgetId, ...AppWidgetId[]]))
    .min(1, 'Gardez au moins un bloc sur votre tableau.')
    .max(APP_WIDGET_IDS.length)
    .refine((ids) => new Set(ids).size === ids.length, 'Un bloc ne peut apparaître qu’une fois.'),
});

export type AppDashboardInput = z.infer<typeof AppDashboardSchema>;

// === Map Preview validation ===

export const UploadMapPreviewSchema = z.object({
  traceId: notionIdSchema,
  imageUrl: z.string().url('Must be a valid image URL'),
});

export type UploadMapPreviewInput = z.infer<typeof UploadMapPreviewSchema>;

export const GenerateMapPreviewSchema = z.object({
  traceId: notionIdSchema,
});

export type GenerateMapPreviewInput = z.infer<typeof GenerateMapPreviewSchema>;

// === Strava Import validation ===

export const FetchStravaActivitySchema = z.object({
  url: z.string().regex(
    /^https:\/\/www\.strava\.com\/activities\/\d+/,
    'Must be a valid Strava activity URL'
  ),
});

export type FetchStravaActivityInput = z.infer<typeof FetchStravaActivitySchema>;

export const ImportStravaTraceSchema = z.object({
  activity: z.object({
    id: z.union([z.string(), z.number()]),
    name: z.string(),
    distance: z.number(),
    total_elevation_gain: z.number().optional(),
    description: z.string().optional(),
    mapUrl: z.string().optional(),
    map: z.object({
      summary_polyline: z.string().optional(),
    }).optional(),
  }),
  overrides: z.object({
    name: z.string().optional(),
    direction: z.string().optional(),
    surface: z.string().optional(),
    rating: z.string().optional(),
  }).optional(),
});

export type ImportStravaTraceInput = z.infer<typeof ImportStravaTraceSchema>;

// === Garmin Import validation ===

export const FetchGarminActivitySchema = z.object({
  url: z.string().regex(
    /^https:\/\/connect\.garmin\.com\/modern\/activity\/\d+/,
    'Must be a valid Garmin activity URL'
  ),
});

export type FetchGarminActivityInput = z.infer<typeof FetchGarminActivitySchema>;

/** Komoot tour link (`/tour/<id>`, optional locale prefix such as `/fr-fr/`). */
export const FetchKomootTourSchema = z.object({
  url: z.string().regex(
    /^https:\/\/(www\.)?komoot\.(com|fr|de|nl|it|es|co\.uk)\/(?:[a-z]{2}-[a-z]{2}\/)?tour\/\d+/,
    'Must be a valid Komoot tour URL'
  ),
});

export type FetchKomootTourInput = z.infer<typeof FetchKomootTourSchema>;

/**
 * GPX file / Garmin import (`/admin/add-trace`): the trace the admin reviewed in the
 * preview form, written to Firebase `/traces` (#254). Messages are shown in the UI.
 */
export const ImportGpxTraceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Le nom du parcours est requis.')
    .max(100, 'Le nom du parcours doit faire moins de 100 caractères.'),
  /** km */
  distance: z
    .number()
    .positive('La distance doit être supérieure à 0 km.')
    .max(1000, 'La distance doit être inférieure à 1000 km.'),
  /** m */
  elevation: z
    .number()
    .nonnegative('Le dénivelé ne peut pas être négatif.')
    .max(10000, 'Le dénivelé doit être inférieur à 10 000 m.')
    .optional(),
  direction: CreateTraceSchema.shape.direction,
  surface: CreateTraceSchema.shape.surface,
  rating: CreateTraceSchema.shape.rating,
  description: z.string().max(2000, 'La description doit faire moins de 2000 caractères.').optional(),
  polyline: z.string().max(100000, 'Le tracé est trop long.').optional(),
  elevationProfile: elevationProfileSchema.optional(),
  keyPoints: KeyPointsSchema.optional(),
  mapUrl: z.string().url('Le lien du parcours est invalide.').optional().or(z.literal('')),
});

export type ImportGpxTraceInput = z.infer<typeof ImportGpxTraceSchema>;

/** A catalogue trace saved back from the route planner: its stops and, when it was edited, its line. */
export const SavePlannerTraceSchema = z.object({
  id: RecordIdSchema,
  keyPoints: KeyPointsSchema,
  line: ImportGpxTraceSchema.pick({ distance: true, elevation: true })
    .extend({
      polyline: z.string().min(4, 'Le tracé est vide.').max(100000, 'Le tracé est trop long.'),
      elevationProfile: elevationProfileSchema.nullable(),
    })
    .optional(),
});

export type SavePlannerTraceInput = z.infer<typeof SavePlannerTraceSchema>;

// === Admin API validation ===

const httpUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const u = new URL(val);
        return u.protocol === 'https:' || u.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'Must be a valid http(s) URL' }
  )
  .optional()
  .or(z.literal(''));

export const AddTraceApiSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  date: dateSchema,
  distance: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : v),
    z.coerce.number().positive().optional()
  ),
  elevation: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : v),
    z.coerce.number().nonnegative().optional()
  ),
  direction: z.string().optional(),
  start: z.string().optional(),
  end: z.string().optional(),
  komootLink: urlSchema,
  gpxLink: urlSchema,
  photoLink: urlSchema,
  roadQuality: z.string().optional(),
  surfaceType: z.enum(['route', 'gravel', 'vtt', 'mixte']).optional(),
  roadCondition: z.coerce.number().int().min(1).max(7).optional(),
  rating: z.string().optional(),
  status: z.enum(['To Do', 'To rate', 'In Progress', 'Done', 'Archive']).optional(),
  note: z.string().max(2000).optional(),
  polyline: z.string().max(100000).optional(),
  gpxContent: z.string().max(5 * 1024 * 1024).optional(),
});

export type AddTraceApiInput = z.infer<typeof AddTraceApiSchema>;

export const PatchTraceApiSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120).optional(),
  distance: z.coerce.number().nonnegative().max(1500).optional(),
  elevation: z.coerce.number().nonnegative().max(20000).optional(),
  direction: z.string().trim().max(50).optional(),
  surface: z.string().trim().max(80).optional(),
  surfaceType: z.enum(['route', 'gravel', 'vtt', 'mixte']).optional(),
  roadCondition: z.coerce.number().int().min(1).max(7).optional().nullable(),
  rating: z.enum(['', '⭐', '⭐⭐', '⭐⭐⭐', '⭐⭐⭐⭐', '⭐⭐⭐⭐⭐']).optional(),
  description: z.string().max(2000).optional(),
  mapUrl: httpUrlSchema,
  gpxUrl: httpUrlSchema,
  photoUrl: httpUrlSchema,
  start: z.string().trim().max(100).optional(),
  end: z.string().trim().max(100).optional(),
  lastDone: z.union([dateSchema, z.literal('')]).optional(),
  status: z.enum(['To Do', 'To rate', 'In Progress', 'Done', 'Archive']).optional(),
  polyline: z.string().max(100000).optional(),
  gpxContent: z.string().max(5 * 1024 * 1024).optional(),
});

export type PatchTraceApiInput = z.infer<typeof PatchTraceApiSchema>;

export const ParseGpxApiSchema = z.object({
  url: z.string().url('Must be a valid URL'),
});

export type ParseGpxApiInput = z.infer<typeof ParseGpxApiSchema>;

export const FetchMetadataApiSchema = z.object({
  url: z.string().url('Must be a valid URL'),
});

export type FetchMetadataApiInput = z.infer<typeof FetchMetadataApiSchema>;

// === File upload validation ===

export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

export const validateImageFile = (file: File) => {
  const schema = z.object({
    size: z.number().max(MAX_FILE_SIZE, 'File size must be less than 5MB'),
    type: z.string().refine(
      (val) => ACCEPTED_IMAGE_TYPES.includes(val),
      { message: 'Only JPEG, PNG, and WebP images are allowed' }
    ),
  });

  return schema.safeParse({ size: file.size, type: file.type });
};

// === Calendar Event Review Validation ===

export const SubmitEventReviewSchema = z.object({
  eventId: z.string().min(1, 'L’identifiant de la sortie est requis'),
  rating: z.number().int().min(1, 'La note doit être comprise entre 1 et 5').max(5, 'La note doit être comprise entre 1 et 5'),
  comment: z.string().min(1, 'Veuillez écrire un commentaire ou votre ressenti').max(2000, 'Le commentaire ne peut pas dépasser 2000 caractères'),
  effort: z.enum(['tranquille', 'modere', 'soutenu', 'intense', 'epique']).optional(),
  pace: z.enum(['trop-lent', 'parfait', 'trop-rapide', 'irregulier']).optional(),
  roadCondition: z.enum(['impeccable', 'bonne', 'degradee', 'piegeuse']).optional(),
  weatherEncountered: z.enum(['soleil', 'vent', 'pluvieux', 'froid', 'ideal']).optional(),
  stravaActivityUrl: urlSchema,
});

export type SubmitEventReviewInput = z.infer<typeof SubmitEventReviewSchema>;

// === « Coureur du jour » vote (app/lib/ride-kudos) ===

export const SubmitRideKudosSchema = z.object({
  eventId: z.string().trim().min(1, 'L’identifiant de la sortie est requis').max(80),
  nomineeId: z.string().trim().min(1, 'Choisissez le coureur du jour').max(120),
  reasons: z
    .array(z.enum(RIDE_KUDOS_REASON_IDS))
    .max(RIDE_KUDOS_MAX_REASONS, `${RIDE_KUDOS_MAX_REASONS} raisons au plus`)
    .default([]),
  note: z
    .string()
    .trim()
    .max(RIDE_KUDOS_NOTE_MAX, `Le petit mot ne peut pas dépasser ${RIDE_KUDOS_NOTE_MAX} caractères`)
    .optional(),
});

export type SubmitRideKudosInput = z.input<typeof SubmitRideKudosSchema>;

// === Group Naming Settings Validation ===

export const GroupSettingsSchema = z
  .object({
    groups: z
      .array(
        z.object({
          code: z
            .string()
            .trim()
            .min(1, 'Le code du groupe est requis')
            .max(GROUP_CODE_MAX_LENGTH, `Le code ne peut pas dépasser ${GROUP_CODE_MAX_LENGTH} caractères`),
          label: z
            .string()
            .trim()
            .min(1, 'Le nom affiché est requis')
            .max(GROUP_LABEL_MAX_LENGTH, `Le nom ne peut pas dépasser ${GROUP_LABEL_MAX_LENGTH} caractères`),
          aliases: z
            .array(
              z
                .string()
                .trim()
                .min(1, 'Un code fusionné ne peut pas être vide')
                .max(GROUP_CODE_MAX_LENGTH, `Le code ne peut pas dépasser ${GROUP_CODE_MAX_LENGTH} caractères`)
            )
            .max(GROUP_ALIAS_MAX_COUNT, `${GROUP_ALIAS_MAX_COUNT} codes fusionnés maximum par groupe`)
            .optional(),
        })
      )
      .min(1, 'Au moins un groupe est requis')
      .max(GROUP_MAX_COUNT, `${GROUP_MAX_COUNT} groupes maximum`),
  })
  .superRefine((value, ctx) => {
    const seenCodes = new Set<string>();
    const seenLabels = new Set<string>();
    value.groups.forEach((g, index) => {
      const code = g.code.toUpperCase();
      const label = g.label.toUpperCase();
      if (seenCodes.has(code)) {
        ctx.addIssue({ code: 'custom', path: ['groups', index, 'code'], message: `Le code « ${g.code} » est en double` });
      }
      seenCodes.add(code);
      (g.aliases ?? []).forEach((alias, aliasIndex) => {
        const key = alias.toUpperCase();
        if (seenCodes.has(key)) {
          ctx.addIssue({
            code: 'custom',
            path: ['groups', index, 'aliases', aliasIndex],
            message: `Le code « ${alias} » est rattaché à plusieurs groupes`,
          });
        }
        seenCodes.add(key);
      });
      if (seenLabels.has(label)) {
        ctx.addIssue({ code: 'custom', path: ['groups', index, 'label'], message: `Le nom « ${g.label} » est déjà utilisé` });
      }
      seenLabels.add(label);
    });
  });

export type GroupSettingsInput = z.infer<typeof GroupSettingsSchema>;

/** French reason to refuse a ride's day or departure time typed in the admin, or null when both are fine. */
export function rideDayError(ride: { isoDate?: unknown; departure?: unknown }): string | null {
  if (ride.isoDate !== undefined && !z.iso.date().safeParse(ride.isoDate).success) {
    return 'Indiquez la date de la sortie.';
  }
  const departure = typeof ride.departure === 'string' ? ride.departure.trim() : '';
  if (departure && !isDepartureText(departure)) {
    return 'Heure de départ invalide : écrivez-la comme « 8h30 » ou « 13h00 ».';
  }
  return null;
}

// === Contact Request validation ===

export const CreateContactRequestSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Veuillez indiquer votre nom complet (2 caractères minimum).')
    .max(120, 'Le nom ne peut pas dépasser 120 caractères.'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Veuillez saisir une adresse e-mail valide (ex. prenom@domaine.be).')
    .max(160, 'L’adresse e-mail est trop longue.'),
  phone: z
    .string()
    .trim()
    .max(40, 'Numéro de téléphone trop long.')
    .optional()
    .or(z.literal('')),
  topic: z.enum(CONTACT_TOPIC_IDS, { message: 'Veuillez choisir un sujet.' }),
  subject: z
    .string()
    .trim()
    .min(3, 'Veuillez préciser un objet (3 caractères minimum).')
    .max(140, 'L’objet ne peut pas dépasser 140 caractères.'),
  message: z
    .string()
    .trim()
    .min(10, 'Veuillez écrire un message d’au moins 10 caractères.')
    .max(2000, 'Le message ne peut pas dépasser 2 000 caractères.'),
  website: z.string().max(200).optional(),
});

export type CreateContactRequestInput = z.infer<typeof CreateContactRequestSchema>;

export const UpdateContactRequestSchema = z.object({
  status: z.enum(CONTACT_STATUS_IDS).optional(),
  adminNotes: z
    .string()
    .trim()
    .max(2000, 'Les notes ne peuvent pas dépasser 2 000 caractères.')
    .optional(),
});

export type UpdateContactRequestInput = z.infer<typeof UpdateContactRequestSchema>;

// === Utility function for safe parsing with error formatting ===

export type ValidationResult<T> = 
  | { success: true; data: T }
  | { success: false; errors: Array<{ field: string; message: string }> };

export function safeValidate<T>(
  schema: z.ZodSchema<T>,
  data: unknown
): ValidationResult<T> {
  const result = schema.safeParse(data);
  
  if (result.success) {
    return { success: true, data: result.data };
  }
  
  const errors = result.error.issues.map(err => ({
    field: err.path.join('.') || 'root',
    message: err.message,
  }));
  
  return { success: false, errors };
}

/**
 * Parses and validates FormData with a given schema
 */
export function validateFormData<T>(
  formData: FormData,
  schema: z.ZodSchema<T>
): ValidationResult<T> {
  const data: Record<string, unknown> = {};
  
  formData.forEach((value, key) => {
    if (key.endsWith('[]')) {
      const arrayKey = key.slice(0, -2);
      if (!data[arrayKey]) {
        data[arrayKey] = [];
      }
      (data[arrayKey] as FormDataEntryValue[]).push(value);
    } else {
      data[key] = value;
    }
  });
  
  return safeValidate(schema, data);
}

export * from './validation/logging';