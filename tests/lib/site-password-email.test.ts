import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { sendMailFn } = vi.hoisted(() => ({ sendMailFn: vi.fn() }));
vi.mock('nodemailer', () => ({ default: { createTransport: () => ({ sendMail: sendMailFn }) } }));

import { SITE_URL } from '@/app/constants/site';
import { sendPasswordSetupEmail } from '@/app/lib/auth/password-email';
import { buildPasswordMessage, resetPasswordEmailLimit, sitePasswordLink } from '@/app/lib/auth/site-password-email';
import { loginUrlAfterPassword, redirectFromContinueUrl } from '@/app/lib/auth/safe-redirect';
import { _clearMockLogs, getActivityLogsSince } from '@/app/lib/logging/activityLogger';
import * as adminModule from '@/app/lib/firebase/admin';

const FIREBASE_LINK = 'https://demo.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=CODE-1&apiKey=k&lang=fr';
const LOGIN = `${SITE_URL}/login`;
const MEMBER = 'marie@club.be';

const firebaseOk = () => new Response('{}', { status: 200 });

describe('the password email sent by the site', () => {
  const generate = vi.fn();
  let fetchMock: ReturnType<typeof vi.fn>;
  let logged: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2027-01-02T10:00:00Z'), toFake: ['Date'] });
    resetPasswordEmailLimit();
    sendMailFn.mockReset().mockResolvedValue({});
    generate.mockReset().mockResolvedValue(FIREBASE_LINK);
    vi.spyOn(adminModule, 'getAdminAuth').mockReturnValue({ generatePasswordResetLink: generate } as never);
    logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    fetchMock = vi.fn(async () => firebaseOk());
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_API_KEY', 'web-key');
    vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', '');
    vi.stubEnv('SMTP_HOST', 'mail.example');
    vi.stubEnv('MAIL_FROM', 'Club <no-reply@example.org>');
    vi.stubEnv('MAIL_REPLY_TO', 'secretaire@example.org');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('opens /auth/action on the site, and Firebase sends nothing', async () => {
    expect(await sendPasswordSetupEmail(MEMBER, LOGIN)).toEqual({ sent: true, continueUrl: LOGIN });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(generate).toHaveBeenCalledWith(MEMBER);
    const mail = sendMailFn.mock.calls[0][0];
    const link = new URL(/https?:\/\/\S+/.exec(mail.text)![0]);
    expect(link.origin + link.pathname).toBe(`${SITE_URL}/auth/action`);
    expect(Object.fromEntries(link.searchParams)).toEqual({ mode: 'resetPassword', oobCode: 'CODE-1', continueUrl: LOGIN });
    expect(mail.text + mail.html).not.toContain('firebaseapp.com');
  });

  it('keeps the page the member wanted all the way to /auth/action', async () => {
    const link = new URL(sitePasswordLink(FIREBASE_LINK, `${SITE_URL}${loginUrlAfterPassword('/sondage')}`));
    expect(redirectFromContinueUrl(link.searchParams.get('continueUrl'))).toBe('/sondage');
  });

  it('goes to the member alone: the club mailbox never gets the link', async () => {
    await sendPasswordSetupEmail(MEMBER, LOGIN);

    expect(sendMailFn).toHaveBeenCalledTimes(1);
    const mail = sendMailFn.mock.calls[0][0];
    expect(mail.to).toEqual([MEMBER]);
    expect(mail).not.toHaveProperty('bcc');
    expect(mail).not.toHaveProperty('cc');
  });

  it('never sends the code to another host, whatever the request says it is', async () => {
    await sendPasswordSetupEmail(MEMBER, 'https://evil.example/login');

    const { text, html } = sendMailFn.mock.calls[0][0];
    expect(text).toContain(`${SITE_URL}/auth/action?`);
    expect(text + html).not.toContain('evil.example');
  });

  it('leaves the email to Firebase while the site has no mail server', async () => {
    vi.stubEnv('SMTP_HOST', '');
    expect(await sendPasswordSetupEmail(MEMBER, LOGIN)).toEqual({ sent: true, continueUrl: LOGIN });
    expect(generate).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to Firebase when the mail server or the code fails, and logs no link', async () => {
    sendMailFn.mockRejectedValueOnce(new Error('connect ECONNREFUSED'));
    expect(await sendPasswordSetupEmail(MEMBER, LOGIN)).toMatchObject({ sent: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // The failed send is not counted: the next one is tried at once.
    generate.mockRejectedValueOnce(Object.assign(new Error(`bad ${FIREBASE_LINK}`), { code: 'auth/internal-error' }));
    expect(await sendPasswordSetupEmail(MEMBER, LOGIN)).toMatchObject({ sent: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    generate.mockResolvedValueOnce('https://demo.firebaseapp.com/__/auth/action?mode=resetPassword');
    expect(await sendPasswordSetupEmail(MEMBER, LOGIN)).toMatchObject({ sent: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);

    const log = JSON.stringify(logged.mock.calls);
    expect(log).toContain('ECONNREFUSED');
    expect(log).toContain('auth/internal-error');
    expect(log).not.toContain('CODE-1');
  });

  it('writes in the journal who sent it in the end', async () => {
    _clearMockLogs();
    await sendPasswordSetupEmail(MEMBER, LOGIN);
    sendMailFn.mockRejectedValueOnce(new Error('daily quota'));
    await sendPasswordSetupEmail('paul@club.be', LOGIN);

    const lines = (await getActivityLogsSince(0)).filter((l) => l.action.startsWith('mail:'));
    expect(lines.map((l) => [l.action, l.user.userEmail])).toEqual([
      ['mail:sent', MEMBER],
      ['mail:failed', 'paul@club.be'],
      ['mail:sent_by_firebase', 'paul@club.be'],
    ]);
    expect(JSON.stringify(lines)).not.toContain('CODE-1');
  });

  it('sends one a minute and five an hour to the same address, without asking Firebase for more', async () => {
    const limited = { sent: false, reason: 'rate_limited', code: 'SITE_EMAIL_LIMIT' };
    const minute = (n: number) => vi.setSystemTime(new Date(Date.parse('2027-01-02T10:00:00Z') + n * 60_000));

    expect(await sendPasswordSetupEmail(MEMBER, LOGIN)).toMatchObject({ sent: true });
    expect(await sendPasswordSetupEmail(MEMBER, LOGIN)).toEqual(limited);
    expect(await sendPasswordSetupEmail('paul@club.be', LOGIN)).toMatchObject({ sent: true });

    for (const n of [1, 2, 3, 4]) {
      minute(n);
      expect(await sendPasswordSetupEmail(MEMBER, LOGIN)).toMatchObject({ sent: true });
    }
    minute(5);
    expect(await sendPasswordSetupEmail(MEMBER, LOGIN)).toEqual(limited);
    minute(60);
    expect(await sendPasswordSetupEmail(MEMBER, LOGIN)).toMatchObject({ sent: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('sitePasswordLink', () => {
  it('works without a page to come back to, and refuses a link without a code', () => {
    expect(sitePasswordLink(FIREBASE_LINK, null)).toBe(`${SITE_URL}/auth/action?mode=resetPassword&oobCode=CODE-1`);
    expect(() => sitePasswordLink('https://demo.firebaseapp.com/x', null)).toThrow(/without a code/);
  });
});

describe('buildPasswordMessage', () => {
  it('carries the link in the text, and escaped in the HTML', () => {
    const { subject, text, html } = buildPasswordMessage('https://site.example/auth/action?a=1&b="2"', 'a<b@exemple.be');
    expect(subject).toContain('mot de passe');
    expect(text).toContain('https://site.example/auth/action?a=1&b="2"');
    expect(html).toContain('href="https://site.example/auth/action?a=1&amp;b=&quot;2&quot;"');
    expect(text).toContain('Compte : a<b@exemple.be');
    expect(html).toContain('a&lt;b@exemple.be');
  });
});
