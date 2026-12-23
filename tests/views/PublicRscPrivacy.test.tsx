import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import * as sessionModule from '@/app/lib/auth/session';
import * as firebaseModule from '@/app/lib/firebase';
import * as calendarModule from '@/app/lib/firebase/calendar';
import * as galleriesModule from '@/app/lib/firebase/galleries';
import * as saturdayRideSettingsModule from '@/app/lib/firebase/saturday-ride-settings';

const captured = vi.hoisted(() => ({
  sondageProps: null as Record<string, unknown> | null,
  saturdayProps: null as Record<string, unknown> | null,
  membersProps: null as Record<string, unknown> | null,
  galerieProps: null as Record<string, unknown> | null,
}));

vi.mock('@/app/features/sondage/components/WeekendPollView', () => ({
  default: (props: Record<string, unknown>) => {
    captured.sondageProps = props;
    return null;
  },
}));
vi.mock('@/app/features/saturday-ride/components/SaturdayRideView', () => ({
  default: (props: Record<string, unknown>) => {
    captured.saturdayProps = props;
    return null;
  },
}));
vi.mock('@/app/members/MembersView', () => ({
  DIRECTORY_SECTIONS: [
    { id: 'bureau', title: 'Bureau', legend: 'Bureau', ink: 'bg-brand' },
    { id: 'capitaines', title: 'Capitaines', legend: 'Capitaines', ink: 'bg-hydro' },
    { id: 'responsables', title: 'Responsables', legend: 'Responsables', ink: 'bg-vert' },
  ],
  default: (props: Record<string, unknown>) => {
    captured.membersProps = props;
    return null;
  },
}));
vi.mock('@/app/galerie/GalleryView', () => ({
  default: (props: Record<string, unknown>) => {
    captured.galerieProps = props;
    return null;
  },
}));

import SondagePage from '@/app/sondage/page';
import SaturdayRidePage from '@/app/saturday-ride/page';
import MembersPage from '@/app/members/page';
import GaleriePage from '@/app/galerie/page';

const SENSITIVE_MEMBER = {
  id: 'm-1',
  name: 'Jean Dupont',
  role: ['Président'],
  bio: 'Bio publique',
  photoUrl: 'https://res.cloudinary.com/demo/image/upload/v1/a.jpg',
  email: 'jean@secret.test',
  phone: '+32470123456',
  bloodGroup: 'O+',
  iceContactName: 'Marie',
  iceContactPhone: '+32470654321',
  ffbcLicenseNumber: 'FFBC-999',
  authUid: 'uid-secret',
  tagEpoch: 3,
} as any;

describe('Public RSC routes strip member PII and private gallery links', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    captured.sondageProps = null;
    captured.saturdayProps = null;
    captured.membersProps = null;
    captured.galerieProps = null;
  });

  it('strips full member records on /sondage, /saturday-ride and /members', async () => {
    vi.spyOn(sessionModule, 'getSessionUser').mockResolvedValue(null);
    vi.spyOn(saturdayRideSettingsModule, 'getSaturdayRideSettings').mockResolvedValue({
      enabled: true,
      updatedAt: '',
    });
    vi.spyOn(firebaseModule, 'getMembers').mockResolvedValue([SENSITIVE_MEMBER]);
    vi.spyOn(firebaseModule, 'getActiveWeekendPoll').mockResolvedValue(null);
    vi.spyOn(calendarModule, 'getCalendarEvents').mockResolvedValue([]);
    vi.spyOn(firebaseModule, 'getTraces').mockResolvedValue([]);
    vi.spyOn(firebaseModule, 'getActiveRides').mockResolvedValue([]);

    renderToStaticMarkup(await SondagePage());
    expect(captured.sondageProps?.members).toEqual([]);

    renderToStaticMarkup(await SaturdayRidePage());
    expect(captured.saturdayProps).not.toBeNull();
    expect(captured.saturdayProps?.members).toBeUndefined();
    const satSerialized = JSON.stringify(captured.saturdayProps);
    expect(satSerialized).not.toContain('jean@secret.test');
    expect(satSerialized).not.toContain('O+');
    expect(satSerialized).not.toContain('uid-secret');

    renderToStaticMarkup(await MembersPage());
    const dirSerialized = JSON.stringify(captured.membersProps?.directory);
    expect(dirSerialized).toContain('Jean Dupont');
    expect(dirSerialized).not.toContain('jean@secret.test');
    expect(dirSerialized).not.toContain('+32470123456');
    expect(dirSerialized).not.toContain('bloodGroup');
    expect(dirSerialized).not.toContain('iceContactName');
    expect(dirSerialized).not.toContain('FFBC-999');
    expect(dirSerialized).not.toContain('uid-secret');
  });

  it('strips externalAlbumUrl and images from private albums when guest visits /galerie', async () => {
    vi.spyOn(sessionModule, 'getSessionUser').mockResolvedValue(null);
    vi.spyOn(galleriesModule, 'getPhotoAlbums').mockResolvedValue([
      {
        id: 'alb-priv',
        title: 'Sortie privée',
        description: '',
        category: 'Sorties',
        createdAt: '2026-05-01',
        year: 2026,
        coverUrl: 'https://lh3.googleusercontent.com/pw/cover',
        externalAlbumUrl: 'https://photos.app.goo.gl/SECRET_CAPABILITY_URL',
        images: ['https://lh3.googleusercontent.com/pw/photo1'],
        isPublic: false,
        photoCount: 1,
      },
      {
        id: 'alb-pub',
        title: 'Sortie publique',
        description: '',
        category: 'Sorties',
        createdAt: '2026-05-01',
        year: 2026,
        coverUrl: 'https://lh3.googleusercontent.com/pw/pubcover',
        externalAlbumUrl: 'https://photos.app.goo.gl/PUBLIC_URL',
        images: ['https://lh3.googleusercontent.com/pw/pub1'],
        isPublic: true,
        photoCount: 1,
      },
    ]);

    renderToStaticMarkup(await GaleriePage({ searchParams: Promise.resolve({}) }));
    const albums = captured.galerieProps?.initialAlbums as Array<{
      id: string;
      externalAlbumUrl: string;
      images?: string[];
    }>;
    const priv = albums.find((a) => a.id === 'alb-priv');
    const pub = albums.find((a) => a.id === 'alb-pub');
    expect(priv?.externalAlbumUrl).toBe('');
    expect(priv?.images).toEqual([]);
    expect(pub?.externalAlbumUrl).toBe('https://photos.app.goo.gl/PUBLIC_URL');
    expect(pub?.images).toEqual(['https://lh3.googleusercontent.com/pw/pub1']);
  });

  it('strips voter memberId and memberOnlyGpxUrl on /saturday-ride for guests', async () => {
    vi.spyOn(sessionModule, 'getSessionUser').mockResolvedValue(null);
    vi.spyOn(saturdayRideSettingsModule, 'getSaturdayRideSettings').mockResolvedValue({
      enabled: true,
      updatedAt: '',
    });
    vi.spyOn(firebaseModule, 'getActiveRides').mockResolvedValue([]);
    vi.spyOn(firebaseModule, 'getTraces').mockResolvedValue([]);
    vi.spyOn(calendarModule, 'getCalendarEvents').mockResolvedValue([
      {
        id: 'ev-1',
        date: '02/05/2099',
        isoDate: '2099-05-02',
        location: 'Blanmont',
        group: 'GR1',
        gpxUrl: 'https://connect.garmin.com/modern/course/12345',
        traceLabel: 'Parcours principal 95 km',
        alternative: 'Parcours alternatif 75 km',
      } as any,
    ]);
    vi.spyOn(firebaseModule, 'getVotes').mockResolvedValue([
      {
        id: 'v-1',
        rideId: 'event_ride_ev-1',
        memberId: 'member-secret-id',
        traceId: 'event_trace_ev-1_0',
      },
    ]);

    renderToStaticMarkup(await SaturdayRidePage());
    expect(captured.saturdayProps).not.toBeNull();
    expect(captured.saturdayProps?.members).toBeUndefined();
    expect(captured.saturdayProps?.activeRides).toHaveLength(1);
    expect(captured.saturdayProps?.votes).toEqual([
      {
        id: 'v-1',
        rideId: 'event_ride_ev-1',
        memberId: '',
        traceId: 'event_trace_ev-1_0',
      },
    ]);

    const serialized = JSON.stringify(captured.saturdayProps);
    expect(serialized).not.toContain('member-secret-id');
    expect(serialized).not.toContain('memberOnlyGpxUrl');
    expect(serialized).not.toContain('/api/trace/');
    expect(serialized).not.toContain('connect.garmin.com');
  });
});
