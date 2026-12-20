import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/affiliation/route';
import * as store from '@/app/lib/firebase/affiliation';
import { defaultAffiliationConfig } from '@/app/lib/affiliation/config';

const post = (body: unknown, ip = '198.51.100.10'): Request =>
  new Request('http://localhost:3000/api/affiliation', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip },
  });

const validBody = {
  applicant: {
    firstName: 'Jean',
    lastName: 'Dupont',
    email: 'jean@example.be',
    street: 'Rue de la Station 12',
    postalCode: '1450',
    city: 'Chastre',
    birthDate: '1980-05-02',
    mobile: '+32 470 12 34 56',
    emergencyPhone: '+32 470 98 76 54',
    disciplines: ['route', 'vtt'],
    membershipType: 'member',
  },
  family: [],
  jerseys: 1,
  consent: true,
};

describe('POST /api/affiliation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    store.resetAffiliationMockStore();
  });

  it('refuses bulletins while the season is closed', async () => {
    vi.spyOn(store, 'getAffiliationConfig').mockResolvedValue({ ...defaultAffiliationConfig(2027), open: false });
    const res = await POST(post(validBody));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toContain('2027');
  });

  it('answers 400 with the first problem in French', async () => {
    const res = await POST(post({ ...validBody, consent: false }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/accepter/);
    expect((await POST(post('{not json'))).status).toBe(400);
  });

  it('saves a valid bulletin with the server’s estimate', async () => {
    const res = await POST(post({ ...validBody, quote: { total: 1 } }, '198.51.100.20'));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.quote.total).toBe(5000 + 5800);
    const [saved] = await store.getAffiliationRequests();
    expect(saved.applicant.disciplines).toEqual(['route', 'vtt']);
    expect(saved.season).toBe(2027);
  });

  it('rate-limits repeated submissions from the same IP and duplicate emails', async () => {
    const dupRes = await POST(post(validBody, '198.51.100.21'));
    expect(dupRes.status).toBe(429);

    for (let i = 0; i < 5; i += 1) {
      await POST(post('{not json', '198.51.100.99'));
    }
    const blocked = await POST(post(validBody, '198.51.100.99'));
    expect(blocked.status).toBe(429);
  });
});
