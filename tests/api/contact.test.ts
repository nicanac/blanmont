import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST, resetContactRateLimit } from '@/app/api/contact/route';
import * as contactDb from '@/app/lib/firebase/contact-requests';
import { revalidatePath } from 'next/cache';

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

const VALID_PAYLOAD = {
  fullName: 'Claire Vermeulen',
  email: 'Claire.Vermeulen@example.be',
  phone: '+32 472 18 45 90',
  topic: 'adhesion',
  subject: 'Inscription en cours de saison',
  message: 'Bonjour, je souhaite obtenir des renseignements pour rejoindre le groupe B.',
};

function makeRequest(body: unknown, ip = '192.0.2.10'): Request {
  return new Request('http://localhost/api/contact', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-forwarded-for': ip,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('POST /api/contact', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetContactRateLimit();
  });

  it('saves valid submissions, revalidates admin pages, and returns 201', async () => {
    const createSpy = vi.spyOn(contactDb, 'createContactRequest').mockResolvedValue({
      id: 'contact_123',
      fullName: VALID_PAYLOAD.fullName,
      email: 'claire.vermeulen@example.be',
      phone: VALID_PAYLOAD.phone,
      topic: 'adhesion',
      subject: VALID_PAYLOAD.subject,
      message: VALID_PAYLOAD.message,
      status: 'new',
      createdAt: '2026-12-01T10:00:00.000Z',
    });

    const res = await POST(makeRequest(VALID_PAYLOAD));
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.success).toBe(true);
    expect(json.id).toBe('contact_123');
    expect(createSpy).toHaveBeenCalledWith({
      fullName: 'Claire Vermeulen',
      email: 'claire.vermeulen@example.be',
      phone: '+32 472 18 45 90',
      topic: 'adhesion',
      subject: 'Inscription en cours de saison',
      message: VALID_PAYLOAD.message,
    });
    expect(revalidatePath).toHaveBeenCalledWith('/admin/contacts');
    expect(revalidatePath).toHaveBeenCalledWith('/admin');
  });

  it('returns 400 on malformed JSON', async () => {
    const createSpy = vi.spyOn(contactDb, 'createContactRequest');
    const res = await POST(makeRequest('{invalid-json'));
    expect(res.status).toBe(400);
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('returns 400 with fieldErrors when required fields are invalid', async () => {
    const createSpy = vi.spyOn(contactDb, 'createContactRequest');
    const res = await POST(
      makeRequest({
        fullName: 'A',
        email: 'not-an-email',
        topic: 'general',
        subject: 'Hi',
        message: 'Court',
      })
    );
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.fieldErrors).toHaveProperty('fullName');
    expect(json.fieldErrors).toHaveProperty('email');
    expect(json.fieldErrors).toHaveProperty('subject');
    expect(json.fieldErrors).toHaveProperty('message');
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('accepts honeypot submissions silently without storing anything', async () => {
    const createSpy = vi.spyOn(contactDb, 'createContactRequest');
    const res = await POST(makeRequest({ ...VALID_PAYLOAD, website: 'https://spam.example' }));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('rate limits after 5 submissions from the same IP with 429', async () => {
    vi.spyOn(contactDb, 'createContactRequest').mockResolvedValue({
      id: 'contact_x',
      fullName: VALID_PAYLOAD.fullName,
      email: 'claire.vermeulen@example.be',
      topic: 'adhesion',
      subject: VALID_PAYLOAD.subject,
      message: VALID_PAYLOAD.message,
      status: 'new',
      createdAt: '2026-12-01T10:00:00.000Z',
    });

    for (let i = 0; i < 5; i++) {
      const okRes = await POST(makeRequest(VALID_PAYLOAD, '203.0.113.42'));
      expect(okRes.status).toBe(201);
    }

    const limitedRes = await POST(makeRequest(VALID_PAYLOAD, '203.0.113.42'));
    expect(limitedRes.status).toBe(429);
  });
});
