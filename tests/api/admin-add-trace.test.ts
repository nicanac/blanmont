import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const verifySectionRequest = vi.fn();
const createTraceWithGPX = vi.fn();
const resolveShortTraceLink = vi.fn();

vi.mock('@/app/lib/auth/admin-access', () => ({
  verifySectionRequest: (...args: unknown[]) => verifySectionRequest(...args),
}));

vi.mock('@/app/lib/firebase/traces', () => ({
  createTraceWithGPX: (...args: unknown[]) => createTraceWithGPX(...args),
}));

vi.mock('@/app/lib/trace-link-probe', () => ({
  resolveShortTraceLink: (...args: unknown[]) => resolveShortTraceLink(...args),
}));

import { POST } from '@/app/api/admin/add-trace/route';

const post = (body: unknown): NextRequest =>
  new NextRequest('http://localhost:3000/api/admin/add-trace', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });

describe('POST /api/admin/add-trace', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    verifySectionRequest.mockResolvedValue({ authorized: true, session: { id: 'admin-1' } });
    createTraceWithGPX.mockResolvedValue({ success: true, id: 'trace_new' });
  });

  it('forwards 401/403 from verifySectionRequest', async () => {
    verifySectionRequest.mockResolvedValueOnce({
      authorized: false,
      response: NextResponse.json({ error: 'Non authentifié.' }, { status: 401 }),
    });
    const res = await POST(post({ name: 'Test' }));
    expect(res.status).toBe(401);
    expect(createTraceWithGPX).not.toHaveBeenCalled();

    verifySectionRequest.mockResolvedValueOnce({
      authorized: false,
      response: NextResponse.json({ error: 'Accès refusé.' }, { status: 403 }),
    });
    expect((await POST(post({ name: 'Test' }))).status).toBe(403);
  });

  it('returns 400 on invalid payload', async () => {
    const res = await POST(post({ name: '' }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Validation failed');
    expect(createTraceWithGPX).not.toHaveBeenCalled();
  });

  it('creates a valid trace and returns its id', async () => {
    const res = await POST(
      post({
        name: 'Boucle de la Dyle',
        date: '2026-12-20',
        distance: 65,
        elevation: 420,
        status: 'To Do',
      }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, id: 'trace_new' });
    expect(createTraceWithGPX).toHaveBeenCalledTimes(1);
  });

  it('returns 500 when persistence fails', async () => {
    createTraceWithGPX.mockResolvedValueOnce({ success: false, error: 'db down' });
    const res = await POST(
      post({ name: 'Boucle de la Dyle', date: '2026-12-20', distance: 65, elevation: 420 }),
    );
    expect(res.status).toBe(500);
  });
});
