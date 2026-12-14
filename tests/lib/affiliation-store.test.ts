import { beforeEach, describe, expect, it } from 'vitest';
import {
  convertAffiliationRequest,
  createAffiliationRequest,
  getAffiliationConfig,
  getAffiliationRequest,
  getAffiliationRequests,
  memberFromAffiliation,
  resetAffiliationMockStore,
  saveAffiliationConfig,
  setAffiliationRequestStatus,
} from '@/app/lib/firebase/affiliation';
import { defaultAffiliationConfig } from '@/app/lib/affiliation/config';
import type { ParsedAffiliationRequest } from '@/app/lib/affiliation/request-schema';

// No NEXT_PUBLIC_FIREBASE_API_KEY in tests: the store runs on its in-memory mock.

const bulletin = (patch: Partial<ParsedAffiliationRequest> = {}): ParsedAffiliationRequest => ({
  applicant: {
    firstName: 'Jean',
    lastName: 'Dupont',
    email: 'jean@example.be',
    mobile: '+32470123456',
    emergencyPhone: '+32470987654',
    ffbcNumber: '12345',
    membershipType: 'member',
    birthDate: '1980-01-01',
  },
  family: [
    { firstName: 'Léa', lastName: 'Dupont', email: 'jean@example.be' },
    { firstName: 'Tom', lastName: 'Dupont', email: 'tom@example.be' },
  ],
  jerseys: 1,
  answers: { taille: 'M', gone: 'x' },
  parentalConsent: false,
  ...patch,
});

describe('affiliation store (mock mode)', () => {
  beforeEach(() => resetAffiliationMockStore());

  it('serves the default setup until one is saved', async () => {
    expect((await getAffiliationConfig()).season).toBe(2027);
    const saved = await saveAffiliationConfig({ ...defaultAffiliationConfig(2027), open: false }, 'Marie');
    expect(saved.open).toBe(false);
    expect(saved.updatedBy).toBe('Marie');
    expect((await getAffiliationConfig()).open).toBe(false);
  });

  it('computes the estimate on the server and keeps only current questions', async () => {
    const config = { ...defaultAffiliationConfig(2027), questions: [{ id: 'taille', label: 'Taille', type: 'text' as const, required: false }] };
    const saved = await createAffiliationRequest(config, bulletin());
    expect(saved.status).toBe('new');
    expect(saved.quote.total).toBe(5000 + 2000 + 5800);
    expect(saved.answers).toEqual({ taille: 'M' });
    expect(saved.questionLabels).toEqual({ taille: 'Taille' });
    expect(await getAffiliationRequests()).toHaveLength(1);
  });

  it('maps people to member records: family shares the emergency phone, never the applicant’s e-mail', async () => {
    const saved = await createAffiliationRequest(defaultAffiliationConfig(2027), bulletin());
    const main = memberFromAffiliation(saved, 'p0')!;
    expect(main).toMatchObject({
      name: 'Jean Dupont',
      email: 'jean@example.be',
      phone: '+32470123456',
      iceContactPhone: '+32470987654',
      ffbcLicenseNumber: '12345',
      role: ['Membre'],
      cotisation2026Status: 'pending',
    });
    const lea = memberFromAffiliation(saved, 'p1')!;
    expect(lea.email).toBeUndefined();
    expect(lea.iceContactPhone).toBe('+32470987654');
    expect(memberFromAffiliation(saved, 'p9')).toBeNull();
  });

  it('converts chosen people, marks paid cotisations and finishes the request once everyone is in', async () => {
    const saved = await createAffiliationRequest(defaultAffiliationConfig(2027), bulletin());
    await setAffiliationRequestStatus(saved.id, 'paid');

    const first = await convertAffiliationRequest(saved.id, ['p0', 'p1']);
    expect(first.success).toBe(true);
    expect(first.people.map((p) => p.key)).toEqual(['p0', 'p1']);
    let stored = await getAffiliationRequest(saved.id);
    expect(stored?.status).toBe('paid');
    expect(Object.keys(stored?.convertedMembers ?? {})).toEqual(['p0', 'p1']);

    // Already converted people are not created twice.
    const again = await convertAffiliationRequest(saved.id, ['p0']);
    expect(again.success).toBe(false);

    const rest = await convertAffiliationRequest(saved.id, ['p2']);
    expect(rest.success).toBe(true);
    stored = await getAffiliationRequest(saved.id);
    expect(stored?.status).toBe('converted');
    expect(memberFromAffiliation(stored!, 'p2')?.cotisation2026Status).toBe('paid');
  });

  it('skips a person whose e-mail is already a member’s', async () => {
    const one = await createAffiliationRequest(defaultAffiliationConfig(2027), bulletin({ family: [] }));
    await convertAffiliationRequest(one.id, ['p0']);
    const twin = await createAffiliationRequest(defaultAffiliationConfig(2027), bulletin({ family: [] }));
    const res = await convertAffiliationRequest(twin.id, ['p0']);
    expect(res.success).toBe(false);
    expect(res.people[0].error).toMatch(/déjà/);
  });

  it('refuses to convert a rejected request', async () => {
    const saved = await createAffiliationRequest(defaultAffiliationConfig(2027), bulletin());
    await setAffiliationRequestStatus(saved.id, 'rejected');
    expect((await convertAffiliationRequest(saved.id, ['p0'])).success).toBe(false);
  });
});
