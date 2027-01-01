import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: vi.fn((read: (...args: unknown[]) => unknown) => async (...args: unknown[]) => ({ kept: await read(...args) })),
}));

// First: it prepares the request store of Next.
import { asRequest, inPractice, LEARNER, RUN } from './fixtures';
import * as adminModule from '@/app/lib/firebase/admin';
import { getAdminAccessMatrix } from '@/app/lib/auth/admin-access';
import { sendPasswordSetupEmail } from '@/app/lib/auth/password-email';
import { revokeMemberSessions } from '@/app/lib/auth/session-epoch';
import { uploadImageToCloudinary } from '@/app/lib/cloudinary';
import { mailConfigured, sendMail } from '@/app/lib/mail/send';
import { readSharedAlbum } from '@/app/lib/practice-club/album';
import { clubCache } from '@/app/lib/practice-club/cached';
import { practiceGithub } from '@/app/lib/practice-club/github';
import { closeClub } from '@/app/lib/practice-club/store';
import { PRACTICE_COOKIE, PRACTICE_TAB_HEADER } from '@/app/lib/practice-club/token';
import { passFor } from './fixtures';

/** Nothing of a practice leaves the invented club: no write, no e-mail, no push, no file, no account, no issue. */

const root = path.resolve(__dirname, '../..');
const noNetwork = vi.fn(async () => {
  throw new Error('network');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  closeClub(RUN);
});

describe('the database of a practice', () => {
  it('is the invented club, and the real one stays reachable only by name', async () => {
    await inPractice(async () => {
      const db = adminModule.getAdminDatabase();
      expect((await db.ref('members/brevet-arnaud/name').once('value')).val()).toBe('Arnaud Piette');
      expect(db.ref('members').toString()).toBe('memory://club/members');
      await db.ref('blog/new').set({ title: 'Essai' });
      expect((await adminModule.getAdminDatabase().ref('blog/new/title').get()).val()).toBe('Essai');
    });
  });

  it('never falls back on the real one when the invented club is gone', async () => {
    await inPractice(async () => {
      closeClub(RUN);
      expect(() => adminModule.getAdminDatabase()).toThrow(/terminé/);
      expect(() => adminModule.getAdminAuth()).toThrow(/terminé/);
    });
    asRequest({ [PRACTICE_TAB_HEADER]: RUN }, {}, () => expect(() => adminModule.getAdminDatabase()).toThrow(/terminé/));
    asRequest({ [PRACTICE_TAB_HEADER]: 'other' }, { [PRACTICE_COOKIE]: passFor() }, () => expect(() => adminModule.getAdminAuth()).toThrow(/terminé/));
  });

  it('goes past the cache of the site, both ways', async () => {
    const read = clubCache(async (id: string) => id, ['x'], {});
    expect(await read('a')).toEqual({ kept: 'a' });
    expect(await inPractice(() => read('a'))).toBe('a');
  });
});

describe('the accounts of a practice', () => {
  it('are kept in the invented club', async () => {
    await inPractice(async () => {
      const auth = adminModule.getAdminAuth();
      await expect(auth.getUserByEmail('nouveau@exemple.be')).rejects.toMatchObject({ code: 'auth/user-not-found' });
      const { uid } = await auth.createUser({ email: 'nouveau@exemple.be' });
      expect((await auth.getUserByEmail('Nouveau@exemple.be')).uid).toBe(uid);
      await auth.updateUser(uid, { email: 'autre@exemple.be', password: 'secret' });
      expect((await auth.getUser(uid)).email).toBe('autre@exemple.be');
      expect(JSON.stringify(adminModule.getAdminDatabase())).not.toContain('secret');
      await auth.deleteUser(uid);
      await expect(auth.getUser(uid)).rejects.toMatchObject({ code: 'auth/user-not-found' });
    });
  });

  it('answer nothing that the back office does not use', async () => {
    await inPractice(async () => {
      expect(() => adminModule.getAdminAuth().createCustomToken('x')).toThrow(/out of reach/);
    });
  });
});

describe('what would leave the site', () => {
  it('e-mails count as sent and go nowhere', async () => {
    vi.stubGlobal('fetch', noNetwork);
    await inPractice(async () => {
      expect(mailConfigured()).toBe(true);
      expect(await sendMail({ to: ['a@exemple.be', 'a@exemple.be', 'b@exemple.be'], subject: 's', text: 't' } as never)).toEqual({ sent: true, recipients: 2 });
      expect(await sendPasswordSetupEmail('a@exemple.be')).toMatchObject({ sent: true });
    });
    expect(noNetwork).not.toHaveBeenCalled();
  });

  it('pictures, albums and sessions are left alone', async () => {
    vi.stubGlobal('fetch', noNetwork);
    const real = vi.spyOn(adminModule, 'getRealAdminDatabase');
    await inPractice(async () => {
      expect((await uploadImageToCloudinary('data:image/png;base64,AAAA' as never, 'x' as never)).public_id).toBe('practice');
      expect((await readSharedAlbum('https://photos.app.goo.gl/x')).images.length).toBeGreaterThan(2);
      await revokeMemberSessions('brevet-arnaud');
    });
    expect(real).not.toHaveBeenCalled();
    expect(noNetwork).not.toHaveBeenCalled();
  });

  it('remarks are read and answered in the invented club', async () => {
    expect(await practiceGithub('/repos/x/y/issues/10')).toBeNull();
    await inPractice(async () => {
      const list = (await practiceGithub('/repos/x/y/issues?state=all')) as { data: { number: number }[] };
      expect(list.data.map((i) => i.number)).toEqual([12, 11, 10]);
      expect((await practiceGithub('/repos/x/y/issues/99'))?.status).toBe(404);
      await practiceGithub('/repos/x/y/issues/12/comments', { method: 'POST', body: JSON.stringify({ body: 'Corrigé.' }) });
      await practiceGithub('/repos/x/y/issues/12', { method: 'PATCH', body: JSON.stringify({ state: 'closed', state_reason: 'completed' }) });
      expect((await practiceGithub('/repos/x/y/issues/12'))?.data).toMatchObject({ state: 'closed', state_reason: 'completed' });
      const thread = (await practiceGithub('/repos/x/y/issues/12/comments'))?.data as { body: string }[];
      expect(thread.at(-1)?.body).toBe('Corrigé.');
    });
  });

  it('the rights table that is edited is the invented one', async () => {
    const matrix = await inPractice(getAdminAccessMatrix);
    expect(Object.keys(matrix.roles)).toContain('Trésorier');
    expect(LEARNER.role).toEqual(['Secrétaire']);
  });
});

describe('every door of the server', () => {
  /** What can send something out of the site, and why a practice cannot use it to do harm. */
  const DOORS: Record<string, string> = {
    'app/lib/auth/password-email.ts': 'asks isPractising',
    'app/lib/feedback/github.ts': 'asks practiceGithub',
    'app/lib/mail/send.ts': 'asks isPractising',
    'app/lib/push/send.ts': 'asks isPractising',
    'app/lib/cloudinary.ts': 'asks isPractising',
    'app/lib/googlePhotos.ts': 'read only; the back office calls readSharedAlbum',
    'app/lib/garmin-ride-tracks.ts': 'read only',
    'app/lib/safe-fetch.ts': 'read only',
    'app/lib/strava.ts': 'read only',
    'app/lib/trace-enrichment.ts': 'read only',
    'app/lib/trace-link-prefill.ts': 'read only',
    'app/lib/trace-link-probe.ts': 'read only',
    'app/lib/trace-map-image.ts': 'asks assertNotSimulating',
    'app/lib/trace-route.ts': 'read only',
    'app/lib/weather.ts': 'read only',
    // In the browser: they carry the practice header, or belong to the course itself.
    'app/lib/comite/practice.ts': 'the course itself',
    'app/lib/logging/report-error.ts': 'the journal of the practice club; nothing from « Le Brevet »',
    'app/lib/practice-club/tab.ts': 'puts the practice header on every request',
    'app/admin/traces/planificateur/components/useStopCandidates.ts': 'read only',
    'app/lib/firebase/traces.ts': 'asks assertNotSimulating',
    'app/lib/firebase/admin.ts': 'only opens the services',
    'app/api/cron/backup-db/route.ts': 'nobody practises there',
    'app/api/admin/parse-gpx/route.ts': 'read only',
  };
  const files = (dir: string): string[] =>
    fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${dir}/${e.name}`] : []));
  const SENDS = /(?<![.\w])fetch\(|from 'nodemailer'|from 'web-push'|from 'cloudinary'|from 'node:https?'|getAdminStorage\(|getStorage\(/;
  const SERVER = ['app/lib', 'app/api', 'app/actions', 'app/admin', 'app/features'];

  it('is known: a new one must say here what it does during a practice', () => {
    const unknown = SERVER.flatMap(files).filter((f) => {
      const code = fs.readFileSync(path.join(root, f), 'utf8');
      if (/^(?:\s|\/\*[\s\S]*?\*\/|\/\/.*\n)*['"]use client['"]/.test(code)) return false;
      return SENDS.test(code.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')) && !(f in DOORS);
    });
    expect(unknown).toEqual([]);
  });

  it('that can do something asks whether it is a practice', () => {
    for (const [file, why] of Object.entries(DOORS)) {
      const asks = /^asks (\w+)$/.exec(why)?.[1];
      if (asks) expect(fs.readFileSync(path.join(root, file), 'utf8'), file).toContain(`${asks}(`);
    }
  });

  it('no admin code reads an album or the real database past the practice', () => {
    for (const f of [...files('app/api/admin'), ...files('app/admin')]) {
      const code = fs.readFileSync(path.join(root, f), 'utf8');
      expect(code, f).not.toMatch(/resolveGooglePhotosAlbum\(|getRealAdminDatabase/);
    }
  });
});
