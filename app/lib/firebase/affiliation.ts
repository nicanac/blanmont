import type { Member } from '../../types';
import type {
  AffiliationConfig,
  AffiliationRequest,
  AffiliationRequestStatus,
} from '../../types/affiliation';
import { isMockMode } from './client';
import { getAdminDatabase } from './admin';
import { AffiliationConfigSchema, resolveAffiliationConfig, type AffiliationConfigInput } from '../affiliation/config';
import { cleanAffiliationPayload, type ParsedAffiliationRequest } from '../affiliation/request-schema';
import { quoteAffiliation } from '../affiliation/pricing';
import { composeMemberName } from '../member-name';
import { isOwnerEmail } from '../auth/session-token';
import { checkIsAdmin } from '../../utils/auth';

/**
 * Yearly affiliation bulletin: the admin's setup (`settings/affiliation`) and the requests sent from
 * /affiliation (`affiliation-requests/{id}`). Server only, Admin SDK. Spec: docs/affiliation.md.
 */

const CONFIG_PATH = 'settings/affiliation';
const REQUESTS_PATH = 'affiliation-requests';

let mockConfig: Partial<AffiliationConfig> | null = null;
export const MOCK_AFFILIATION_REQUESTS: AffiliationRequest[] = [];
const mockMembers: Record<string, Member> = {};

/** Test hook: empties the in-memory store of mock mode. */
export function resetAffiliationMockStore(): void {
  mockConfig = null;
  MOCK_AFFILIATION_REQUESTS.length = 0;
  for (const key of Object.keys(mockMembers)) delete mockMembers[key];
}

// ─── Setup ──────────────────────────────────────────────────────────────────

/** The bulletin as set up, every default filled (the 2027 paper form while never saved). */
export async function getAffiliationConfig(): Promise<AffiliationConfig> {
  if (isMockMode) return resolveAffiliationConfig(mockConfig);
  try {
    const snapshot = await getAdminDatabase().ref(CONFIG_PATH).once('value');
    return resolveAffiliationConfig(snapshot.exists() ? (snapshot.val() as Partial<AffiliationConfig>) : null);
  } catch (error) {
    console.error('Failed to read the affiliation setup:', error);
    return resolveAffiliationConfig(null);
  }
}

/** Validates (throws ZodError) and replaces the whole setup. */
export async function saveAffiliationConfig(input: AffiliationConfigInput, updatedBy: string): Promise<AffiliationConfig> {
  const parsed = AffiliationConfigSchema.parse(input);
  const config: AffiliationConfig = cleanAffiliationPayload({
    ...parsed,
    updatedAt: new Date().toISOString(),
    updatedBy,
  });
  if (isMockMode) {
    mockConfig = config;
    return resolveAffiliationConfig(config);
  }
  await getAdminDatabase().ref(CONFIG_PATH).set(config);
  return resolveAffiliationConfig(config);
}

// ─── Requests ───────────────────────────────────────────────────────────────

function newRequestId(now: number = Date.now()): string {
  return `aff_${now}_${Math.random().toString(36).slice(2, 7)}`;
}

/** A request read from RTDB (lists dropped when empty, numbers kept): every field usable. */
function normalise(id: string, raw: Partial<AffiliationRequest>): AffiliationRequest {
  return {
    ...(raw as AffiliationRequest),
    id,
    family: Array.isArray(raw.family) ? raw.family : [],
    jerseys: Number(raw.jerseys ?? 0) || 0,
    quote: raw.quote ? { ...raw.quote, lines: Array.isArray(raw.quote.lines) ? raw.quote.lines : [] } : { tariff: 'single', lines: [], total: 0 },
  };
}

/**
 * Saves a validated bulletin. The estimate is computed here from the current setup (never taken
 * from the client), and only answers to the current questions are kept, with their labels.
 */
export async function createAffiliationRequest(
  config: AffiliationConfig,
  data: ParsedAffiliationRequest
): Promise<AffiliationRequest> {
  const answers: Record<string, string | boolean> = {};
  const questionLabels: Record<string, string> = {};
  for (const q of config.questions) {
    const value = data.answers[q.id];
    if (value === undefined || value === '') continue;
    answers[q.id] = q.type === 'checkbox' ? value === true : String(value);
    questionLabels[q.id] = q.label;
  }
  const record: AffiliationRequest = cleanAffiliationPayload({
    id: newRequestId(),
    season: config.season,
    status: 'new' as const,
    applicant: data.applicant,
    family: data.family,
    jerseys: data.jerseys,
    ...(Object.keys(answers).length ? { answers, questionLabels } : {}),
    quote: quoteAffiliation(config, data),
    parentalConsent: data.parentalConsent,
    ...(data.message ? { message: data.message } : {}),
    createdAt: new Date().toISOString(),
  });
  if (isMockMode) {
    MOCK_AFFILIATION_REQUESTS.unshift(record);
    return record;
  }
  await getAdminDatabase().ref(`${REQUESTS_PATH}/${record.id}`).set(record);
  return record;
}

export async function getAffiliationRequests(): Promise<AffiliationRequest[]> {
  if (isMockMode) return [...MOCK_AFFILIATION_REQUESTS].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  try {
    const snapshot = await getAdminDatabase().ref(REQUESTS_PATH).once('value');
    const stored = (snapshot.val() ?? {}) as Record<string, Partial<AffiliationRequest>>;
    return Object.entries(stored)
      .map(([id, raw]) => normalise(id, raw))
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  } catch (error) {
    console.error('Failed to read affiliation requests:', error);
    return [];
  }
}

export async function getAffiliationRequest(id: string): Promise<AffiliationRequest | null> {
  if (isMockMode) {
    const found = MOCK_AFFILIATION_REQUESTS.find((r) => r.id === id);
    return found ? structuredClone(found) : null;
  }
  const snapshot = await getAdminDatabase().ref(`${REQUESTS_PATH}/${id}`).once('value');
  return snapshot.exists() ? normalise(id, snapshot.val() as Partial<AffiliationRequest>) : null;
}

export type AffiliationRequestPatch = Partial<
  Pick<AffiliationRequest, 'status' | 'adminNotes' | 'confirmedTotal' | 'paidAt' | 'convertedAt' | 'convertedMembers'>
>;

export async function updateAffiliationRequest(id: string, patch: AffiliationRequestPatch): Promise<boolean> {
  // RTDB update(): null removes a key, undefined is refused.
  const payload: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  for (const [key, value] of Object.entries(patch)) payload[key] = value === undefined ? null : value;
  if (isMockMode) {
    const req = MOCK_AFFILIATION_REQUESTS.find((r) => r.id === id);
    if (!req) return false;
    for (const [key, value] of Object.entries(payload)) {
      if (value === null) delete (req as unknown as Record<string, unknown>)[key];
      else (req as unknown as Record<string, unknown>)[key] = value;
    }
    return true;
  }
  const ref = getAdminDatabase().ref(`${REQUESTS_PATH}/${id}`);
  if (!(await ref.once('value')).exists()) return false;
  await ref.update(payload);
  return true;
}

/** Status change with its dates: « Payée » stamps paidAt, going back before it clears it. */
export async function setAffiliationRequestStatus(id: string, status: AffiliationRequestStatus): Promise<boolean> {
  const patch: AffiliationRequestPatch = { status };
  if (status === 'paid') patch.paidAt = new Date().toISOString();
  if (status === 'new' || status === 'confirmed' || status === 'rejected') patch.paidAt = undefined;
  return updateAffiliationRequest(id, patch);
}

export async function deleteAffiliationRequest(id: string): Promise<boolean> {
  if (isMockMode) {
    const index = MOCK_AFFILIATION_REQUESTS.findIndex((r) => r.id === id);
    if (index < 0) return false;
    MOCK_AFFILIATION_REQUESTS.splice(index, 1);
    return true;
  }
  await getAdminDatabase().ref(`${REQUESTS_PATH}/${id}`).remove();
  return true;
}

// ─── Conversion into members ────────────────────────────────────────────────

export interface ConvertedPerson {
  /** `p0` applicant, `p1`… family. */
  key: string;
  name: string;
  memberId?: string;
  error?: string;
}

/** The member record of one person of the bulletin. Family members share the applicant's emergency phone. */
export function memberFromAffiliation(request: AffiliationRequest, key: string): Omit<Member, 'id'> | null {
  const index = Number(key.slice(1));
  const { applicant } = request;
  const paid = request.status === 'paid' || Boolean(request.paidAt);
  const cotisation: Partial<Member> = paid
    ? { cotisation2026Status: 'paid', cotisation2026PaidAt: request.paidAt ?? new Date().toISOString() }
    : { cotisation2026Status: 'pending' };
  if (index === 0) {
    return cleanAffiliationPayload({
      name: composeMemberName(applicant.firstName, applicant.lastName),
      firstName: applicant.firstName,
      lastName: applicant.lastName,
      email: applicant.email,
      phone: applicant.mobile || applicant.phone,
      iceContactPhone: applicant.emergencyPhone,
      ffbcLicenseNumber: applicant.ffbcNumber,
      role: ['Membre'],
      bio: '',
      photoUrl: '',
      ...cotisation,
    });
  }
  const member = request.family[index - 1];
  if (!member) return null;
  return cleanAffiliationPayload({
    name: composeMemberName(member.firstName, member.lastName),
    firstName: member.firstName,
    lastName: member.lastName,
    email: member.email && member.email !== applicant.email ? member.email : undefined,
    iceContactPhone: applicant.emergencyPhone,
    role: ['Membre'],
    bio: '',
    photoUrl: '',
    ...cotisation,
  });
}

/** Why an e-mail cannot go on a new member (admin or owner address, already used), or null. */
function emailError(email: string | undefined, taken: Set<string>, id: string, name: string): string | null {
  const target = (email ?? '').trim().toLowerCase();
  if (!target) return null;
  if (isOwnerEmail(target) || checkIsAdmin({ id, name, username: target, email: target, role: ['Membre'] })) {
    return 'Cette adresse e-mail est réservée à un compte administrateur.';
  }
  if (taken.has(target)) return 'Un membre possède déjà cette adresse e-mail.';
  return null;
}

/**
 * Creates a member for each chosen person not converted yet (`p0` applicant, `p1`… family). A person
 * whose e-mail is already a member's is skipped with its reason; the others are created. The
 * request becomes « converted » once every person has a member.
 */
export async function convertAffiliationRequest(
  id: string,
  keys: readonly string[]
): Promise<{ success: boolean; people: ConvertedPerson[]; error?: string }> {
  const request = await getAffiliationRequest(id);
  if (!request) return { success: false, people: [], error: 'Demande d’affiliation introuvable' };
  if (request.status === 'rejected') return { success: false, people: [], error: 'Demande refusée : changez son statut avant de créer les membres.' };

  const allKeys = ['p0', ...request.family.map((_, i) => `p${i + 1}`)];
  const already = request.convertedMembers ?? {};
  const wanted = allKeys.filter((k) => keys.includes(k) && !already[k]);
  if (wanted.length === 0) return { success: false, people: [], error: 'Aucune personne à créer.' };

  const db = isMockMode ? null : getAdminDatabase();
  const stored: Record<string, Record<string, unknown>> = isMockMode
    ? (mockMembers as unknown as Record<string, Record<string, unknown>>)
    : (((await db!.ref('members').once('value')).val() ?? {}) as Record<string, Record<string, unknown>>);
  const taken = new Set(
    Object.values(stored)
      .map((m) => String(m?.email ?? '').trim().toLowerCase())
      .filter(Boolean)
  );

  const people: ConvertedPerson[] = [];
  const created: Record<string, string> = {};
  const now = Date.now();
  for (const [i, key] of wanted.entries()) {
    const data = memberFromAffiliation(request, key);
    if (!data) continue;
    const memberId = `member_${now}_${i}${Math.random().toString(36).slice(2, 6)}`;
    const reason = emailError(data.email, taken, memberId, data.name);
    if (reason) {
      people.push({ key, name: data.name, error: reason });
      continue;
    }
    const record = { ...data, createdAt: new Date().toISOString() };
    if (isMockMode) mockMembers[memberId] = { id: memberId, ...record };
    else await db!.ref(`members/${memberId}`).set(record);
    if (data.email) taken.add(data.email.toLowerCase());
    created[key] = memberId;
    people.push({ key, name: data.name, memberId });
  }

  if (Object.keys(created).length > 0) {
    const convertedMembers = { ...already, ...created };
    const complete = allKeys.every((k) => convertedMembers[k]);
    await updateAffiliationRequest(id, {
      convertedMembers,
      ...(complete ? { status: 'converted' as const, convertedAt: new Date().toISOString() } : {}),
    });
  }
  return { success: Object.keys(created).length > 0, people };
}
