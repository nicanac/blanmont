/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import PointageExpressClient from '@/app/admin/pointage-express/PointageExpressClient';
import type { CalendarEvent, Member } from '@/app/types';
import { toast } from 'sonner';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('sonner', () => ({
  toast: {
    loading: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

describe('PointageExpressClient QR Code Scan Integration', () => {
  const mockEvents: CalendarEvent[] = [
    {
      address: '',
      remarks: '',
      alternative: '',
      group: '',
      id: 'event-2026-05-16',
      isoDate: '2026-05-16',
      location: 'Blanmont',
      departure: '8h30',
      distances: '80 km',
    },
  ];

  const mockMembers: Member[] = [
    {
      id: 'mem-101',
      name: 'Nicolas Bruyère',
      role: ['Membre'],
      bio: '',
      photoUrl: '',
      preferredGroup: 'A',
    },
    {
      id: 'mem-102',
      name: 'Laurent VTT',
      role: ['Membre'],
      bio: '',
      photoUrl: '',
      preferredGroup: 'VTT',
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true }),
    });

    // Reset URL search
    delete (window as any).location;
    (window as any).location = new URL('https://blanmont.be/admin/pointage-express');
  });

  it('automatically checks in member when URL contains memberId from QR code scan', async () => {
    window.location.search = '?memberId=mem-101';

    render(
      <PointageExpressClient
        initialEvents={mockEvents}
        members={mockMembers}
        initialAttendanceMap={{}}
      />
    );

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/admin/attendance',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            eventId: 'event-2026-05-16',
            isoDate: '2026-05-16',
            memberId: 'mem-101',
            name: 'Nicolas Bruyère',
            group: 'A',
            action: 'add',
          }),
        })
      );
      expect(toast.success).toHaveBeenCalledWith(
        expect.stringContaining('Pointage QR validé : Nicolas Bruyère'),
        expect.anything()
      );
    });
    // One toast per tick (the confirmation used to be shown twice)
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it('sends the tag signature of a signed link, so the server can check it', async () => {
    const sig = 'AbCdEfGhIjKlMnOpQrStUv';
    window.location.search = `?memberId=mem-101&sig=${sig}`;

    render(
      <PointageExpressClient
        initialEvents={mockEvents}
        members={mockMembers}
        initialAttendanceMap={{}}
      />
    );

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/admin/attendance',
        expect.objectContaining({
          body: JSON.stringify({
            eventId: 'event-2026-05-16',
            isoDate: '2026-05-16',
            memberId: 'mem-101',
            name: 'Nicolas Bruyère',
            group: 'A',
            action: 'add',
            source: 'tag',
            tagSig: sig,
          }),
        })
      );
    });
  });

  it('tells the captain when the server refuses the tag signature, and ticks nobody', async () => {
    window.location.search = '?memberId=mem-101&sig=AbCdEfGhIjKlMnOpQrStUv';
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ code: 'tag-invalid' }),
    });

    render(
      <PointageExpressClient
        initialEvents={mockEvents}
        members={mockMembers}
        initialAttendanceMap={{}}
      />
    );

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('signature invalide'));
    });
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('informs that member is already present if scanned twice', async () => {
    window.location.search = '?memberId=mem-101';

    render(
      <PointageExpressClient
        initialEvents={mockEvents}
        members={mockMembers}
        initialAttendanceMap={{
          'event-2026-05-16': {
            'mem-101': {
              name: 'Nicolas Bruyère',
              group: 'A',
              markedAt: new Date().toISOString(),
            },
          },
        }}
      />
    );

    await waitFor(() => {
      expect(toast.info).toHaveBeenCalledWith(
        expect.stringContaining('Nicolas Bruyère est déjà pointé(e) présent(e).')
      );
    });

    // fetch shouldn't be called to re-add
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
