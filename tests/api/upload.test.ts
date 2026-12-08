import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/upload/route';
import * as sessionModule from '@/app/lib/auth/session';
import * as adminAccessModule from '@/app/lib/auth/admin-access';
import { v2 as cloudinary } from 'cloudinary';

vi.mock('cloudinary', () => ({
  v2: {
    config: vi.fn(),
    uploader: {
      upload: vi.fn(),
    },
  },
}));

describe('Upload API Endpoint (/api/upload)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns 401 when request has no active session user', async () => {
    vi.spyOn(sessionModule, 'getSessionUserFromRequest').mockResolvedValue(null);

    const req = new NextRequest('http://localhost:3000/api/upload', {
      method: 'POST',
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
    const data = await res.json();
    expect(data.error).toMatch(/Non authentifié/);
  });

  it('returns 403 for a regular member without section rights', async () => {
    vi.spyOn(sessionModule, 'getSessionUserFromRequest').mockResolvedValue({
      id: 'mem-2',
      name: 'Membre',
      email: 'mem@example.com',
      role: ['Membre'],
      isAdmin: false,
      iat: 0,
      exp: 9999999999,
    });
    vi.spyOn(adminAccessModule, 'canAccessSection').mockResolvedValue(false);

    const formData = new FormData();
    formData.set('file', new File(['image-bytes'], 'sample.jpg', { type: 'image/jpeg' }));
    formData.set('path', 'blog/sample.jpg');

    const res = await POST(
      new NextRequest('http://localhost:3000/api/upload', { method: 'POST', body: formData })
    );
    expect(res.status).toBe(403);
  });

  it('rejects path traversal, disallowed folders, SVG MIME, and oversized files', async () => {
    vi.spyOn(sessionModule, 'getSessionUserFromRequest').mockResolvedValue({
      id: 'mem-1',
      isAdmin: true,
    } as any);
    vi.spyOn(adminAccessModule, 'canAccessSection').mockResolvedValue(true);

    const makeReq = (file: File, path: string) => {
      const formData = new FormData();
      formData.set('file', file);
      formData.set('path', path);
      return new NextRequest('http://localhost:3000/api/upload', { method: 'POST', body: formData });
    };

    const validImg = new File(['image-bytes'], 'sample.jpg', { type: 'image/jpeg' });
    expect((await POST(makeReq(validImg, 'blog/../secret.jpg'))).status).toBe(400);
    expect((await POST(makeReq(validImg, 'other/sample.jpg'))).status).toBe(400);

    const svgFile = new File(['<svg/>'], 'evil.svg', { type: 'image/svg+xml' });
    expect((await POST(makeReq(svgFile, 'blog/evil.svg'))).status).toBe(400);

    const hugeFile = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'huge.jpg', {
      type: 'image/jpeg',
    });
    expect((await POST(makeReq(hugeFile, 'blog/huge.jpg'))).status).toBe(400);
  });

  it('returns 400 when file or path is missing from formData', async () => {
    vi.spyOn(sessionModule, 'getSessionUserFromRequest').mockResolvedValue({
      id: 'mem-1',
      isAdmin: true,
    } as any);

    const formData = new FormData();
    formData.set('path', 'blog/sample.jpg'); // missing file

    const req = new NextRequest('http://localhost:3000/api/upload', {
      method: 'POST',
      body: formData,
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBe('Missing file or path');
  });

  it('returns 500 when Cloudinary is not configured', async () => {
    const origEnv = { ...process.env };
    delete process.env.CLOUDINARY_CLOUD_NAME;

    try {
      vi.spyOn(sessionModule, 'getSessionUserFromRequest').mockResolvedValue({
        id: 'mem-1',
        isAdmin: true,
      } as any);

      const formData = new FormData();
      const fakeFile = new File(['image-bytes'], 'photo.jpg', { type: 'image/jpeg' });
      formData.set('file', fakeFile);
      formData.set('path', 'blog/sample.jpg');

      const req = new NextRequest('http://localhost:3000/api/upload', {
        method: 'POST',
        body: formData,
      });

      const res = await POST(req);
      expect(res.status).toBe(500);
      const data = await res.json();
      expect(data.error).toBe('Cloudinary not configured');
    } finally {
      process.env = origEnv;
    }
  });

  it('uploads file to Cloudinary for a delegated officer with the matching section', async () => {
    const origEnv = { ...process.env };
    process.env.CLOUDINARY_CLOUD_NAME = 'test-cloud';
    process.env.CLOUDINARY_API_KEY = 'test-key';
    process.env.CLOUDINARY_API_SECRET = 'test-secret';

    try {
      vi.spyOn(sessionModule, 'getSessionUserFromRequest').mockResolvedValue({
        id: 'mem-sec',
        role: ['Secrétaire'],
        isAdmin: false,
      } as any);
      vi.spyOn(adminAccessModule, 'canAccessSection').mockResolvedValue(true);

      vi.mocked(cloudinary.uploader.upload).mockResolvedValue({
        secure_url: 'https://res.cloudinary.com/test-cloud/image/upload/sample.jpg',
        public_id: 'sample',
      } as any);

      const formData = new FormData();
      const fakeFile = new File(['image-bytes'], 'sample.jpg', { type: 'image/jpeg' });
      formData.set('file', fakeFile);
      formData.set('path', 'blog/sample.jpg');

      const req = new NextRequest('http://localhost:3000/api/upload', {
        method: 'POST',
        body: formData,
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
      expect(adminAccessModule.canAccessSection).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'mem-sec' }),
        'blog'
      );

      const data = await res.json();
      expect(data.url).toBe('https://res.cloudinary.com/test-cloud/image/upload/sample.jpg');
      expect(data.publicId).toBe('sample');
      expect(cloudinary.uploader.upload).toHaveBeenCalledWith(
        expect.stringContaining('data:image/jpeg;base64,'),
        expect.objectContaining({
          folder: 'blog',
          public_id: 'sample',
          resource_type: 'image',
        })
      );
    } finally {
      process.env = origEnv;
    }
  });
});
