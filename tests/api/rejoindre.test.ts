import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { POST } from '@/app/api/rejoindre/route';
import * as trialRequestsDb from '@/app/lib/firebase/trial-requests';

describe('POST /api/rejoindre', () => {
  afterEach(() => {
    vi.useRealTimers();
  });
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.useFakeTimers({ now: new Date('2026-04-20T10:00:00Z'), toFake: ['Date'] });
  });

  it('rejects incomplete payload with 400 and validation errors', async () => {
    const invalidBody = {
      name: 'A', // min 2 chars
      email: 'not-an-email',
      // missing phone, preferredGroup, bikeType, experienceLevel
    };

    const request = new Request('http://localhost:3000/api/rejoindre', {
      method: 'POST',
      body: JSON.stringify(invalidBody),
      headers: { 'Content-Type': 'application/json' },
    });

    const response = await POST(request);
    expect(response.status).toBe(400);

    const json = await response.json();
    expect(json.error).toBe('Données invalides');
    expect(json.details).toBeDefined();
  });

  it.each([
    ['1984-06-01', 400],
    ['2026-04-19', 400],
    ['01/05/2026', 400],
    ['2026-04-20', 200],
    ['', 200],
  ])('first ride on « %s »: %i', async (firstRideDate, status) => {
    vi.spyOn(trialRequestsDb, 'createTrialRequest').mockResolvedValue({ id: 't' } as any);
    const response = await POST(
      new Request('http://localhost:3000/api/rejoindre', {
        method: 'POST',
        body: JSON.stringify({
          firstName: 'Pierre',
          lastName: 'Dupont',
          email: 'pierre.dupont@example.com',
          phone: '+32475123456',
          preferredGroup: 'B',
          bikeType: 'Route',
          experienceLevel: 'Confirmé',
          firstRideDate,
        }),
      })
    );
    expect(response.status).toBe(status);
  });

  it('saves valid trial request and returns 200 with confirmation message', async () => {
    const validBody = {
      name: 'Pierre Dupont',
      email: 'pierre.dupont@example.com',
      phone: '+32475123456',
      preferredGroup: 'B',
      bikeType: 'Route',
      experienceLevel: 'Confirmé',
      firstRideDate: '2026-05-02',
      message: 'Hâte de rouler avec le peloton !',
    };

    const mockSaved = { id: 'trial-1', ...validBody, createdAt: '2026-04-01T10:00:00Z' };
    vi.spyOn(trialRequestsDb, 'createTrialRequest').mockResolvedValue(mockSaved as any);

    const request = new Request('http://localhost:3000/api/rejoindre', {
      method: 'POST',
      body: JSON.stringify(validBody),
      headers: { 'Content-Type': 'application/json' },
    });

    const response = await POST(request);
    expect(response.status).toBe(200);

    const json = await response.json();
    expect(json.success).toBe(true);
    expect(json.message).toMatch(/enregistrée avec succès/i);
    expect(json.request.id).toBe('trial-1');
  });

  describe('Nom / Prénom', () => {
    const rest = {
      email: 'pierre.dupont@example.com',
      phone: '+32475123456',
      preferredGroup: 'B',
      bikeType: 'Route',
      experienceLevel: 'Confirmé',
    };
    const post = (body: unknown) =>
      POST(
        new Request('http://localhost:3000/api/rejoindre', {
          method: 'POST',
          body: JSON.stringify(body),
          headers: { 'Content-Type': 'application/json' },
        })
      );

    it('stores the first and last name the form sends, and the display name "Prénom Nom"', async () => {
      const create = vi
        .spyOn(trialRequestsDb, 'createTrialRequest')
        .mockResolvedValue({ id: 'trial-3' } as any);

      const response = await post({ ...rest, firstName: '  Jean ', lastName: 'Van Den Broeck' });

      expect(response.status).toBe(200);
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ firstName: 'Jean', lastName: 'Van Den Broeck', name: 'Jean Van Den Broeck' })
      );
    });

    it('refuses a request without a first name or without a last name', async () => {
      const create = vi.spyOn(trialRequestsDb, 'createTrialRequest');

      const noLast = await post({ ...rest, firstName: 'Jean', lastName: '  ' });
      const noFirst = await post({ ...rest, lastName: 'Dupont' });

      expect(noLast.status).toBe(400);
      expect((await noLast.json()).details.fieldErrors.lastName).toBeDefined();
      expect(noFirst.status).toBe(400);
      expect(create).not.toHaveBeenCalled();
    });

    it('still reads a client that only sends `name` (page open before the split)', async () => {
      const create = vi
        .spyOn(trialRequestsDb, 'createTrialRequest')
        .mockResolvedValue({ id: 'trial-4' } as any);

      const response = await post({ ...rest, name: 'Pierre Dupont' });

      expect(response.status).toBe(200);
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ firstName: 'Pierre', lastName: 'Dupont', name: 'Pierre Dupont' })
      );
    });

    it('refuses a one-word `name`: the last name is missing', async () => {
      vi.spyOn(trialRequestsDb, 'createTrialRequest');
      expect((await post({ ...rest, name: 'Pierre' })).status).toBe(400);
    });
  });

  it.each([
    ['BC', 200],
    ['Gravel', 200],
    ['D', 400],
  ])('accepts the GR3 code BC and the Gravel group, rejects unknown groups (%s → %i)', async (group, status) => {
    vi.spyOn(trialRequestsDb, 'createTrialRequest').mockResolvedValue({ id: 'trial-2' } as any);
    const request = new Request('http://localhost:3000/api/rejoindre', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Anne Martin',
        email: 'anne.martin@example.com',
        phone: '+32475123457',
        preferredGroup: group,
        bikeType: 'Route',
        experienceLevel: 'Intermédiaire',
        firstRideDate: '2026-05-02',
      }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect((await POST(request)).status).toBe(status);
  });

  it('handles server errors gracefully with 500 response', async () => {
    const validBody = {
      name: 'Pierre Dupont',
      email: 'pierre.dupont@example.com',
      phone: '+32475123456',
      preferredGroup: 'B',
      bikeType: 'Route',
      experienceLevel: 'Confirmé',
    };

    vi.spyOn(trialRequestsDb, 'createTrialRequest').mockRejectedValue(new Error('DB Connection Lost'));

    const request = new Request('http://localhost:3000/api/rejoindre', {
      method: 'POST',
      body: JSON.stringify(validBody),
      headers: { 'Content-Type': 'application/json' },
    });

    const response = await POST(request);
    expect(response.status).toBe(500);
    const json = await response.json();
    expect(json.error).toMatch(/erreur est survenue/i);
  });
});
