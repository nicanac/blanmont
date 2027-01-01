import { describe, it, expect, vi, beforeEach } from 'vitest';

const { createTransport, sendMailFn } = vi.hoisted(() => {
  const sendMailFn = vi.fn();
  return { sendMailFn, createTransport: vi.fn(() => ({ sendMail: sendMailFn })) };
});
vi.mock('nodemailer', () => ({ default: { createTransport } }));

import { mailConfigured, readSmtpConfig, sendMail } from '@/app/lib/mail/send';

/** Only the variables the test is about. */
const env = (values: Record<string, string>): NodeJS.ProcessEnv => values as unknown as NodeJS.ProcessEnv;

const ENV_KEYS = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM', 'MAIL_REPLY_TO'];

beforeEach(() => {
  vi.clearAllMocks();
  ENV_KEYS.forEach((key) => vi.stubEnv(key, ''));
});

describe('readSmtpConfig', () => {
  it('is null until the host and the sender are set', () => {
    expect(readSmtpConfig(env({}))).toBeNull();
    expect(readSmtpConfig(env({ SMTP_HOST: 'mail.example' }))).toBeNull();
    expect(readSmtpConfig(env({ MAIL_FROM: 'Club <no-reply@example.org>' }))).toBeNull();
    expect(mailConfigured(env({}))).toBe(false);
  });

  it('defaults to STARTTLS on port 587 with no login', () => {
    expect(readSmtpConfig(env({ SMTP_HOST: 'mail.example', MAIL_FROM: 'a@example.org' }))).toEqual({
      host: 'mail.example',
      port: 587,
      secure: false,
      from: 'a@example.org',
    });
  });

  it('reads the port, TLS, login and reply-to; a login needs both the user and the password', () => {
    expect(
      readSmtpConfig(env({
        SMTP_HOST: ' mail.example ',
        SMTP_PORT: '465',
        SMTP_SECURE: 'TRUE',
        SMTP_USER: 'robot',
        SMTP_PASS: 'secret',
        MAIL_FROM: 'a@example.org',
        MAIL_REPLY_TO: 'comite@example.org',
      }))
    ).toEqual({
      host: 'mail.example',
      port: 465,
      secure: true,
      auth: { user: 'robot', pass: 'secret' },
      from: 'a@example.org',
      replyTo: 'comite@example.org',
    });
    expect(
      readSmtpConfig(env({ SMTP_HOST: 'h', MAIL_FROM: 'a@example.org', SMTP_USER: 'robot' }))?.auth
    ).toBeUndefined();
  });

  it('falls back to 587 on a port that is not a port', () => {
    expect(readSmtpConfig(env({ SMTP_HOST: 'h', MAIL_FROM: 'a@example.org', SMTP_PORT: 'abc' }))?.port).toBe(587);
    expect(readSmtpConfig(env({ SMTP_HOST: 'h', MAIL_FROM: 'a@example.org', SMTP_PORT: '70000' }))?.port).toBe(587);
  });
});

describe('sendMail', () => {
  const message = { to: ['a@club.be', ' a@club.be ', 'b@club.be'] as string[], subject: 'S', text: 'T', html: '<p>T</p>', kind: 'ride-end', ref: 'evt' } as const;

  it('does not send while mail is not configured', async () => {
    expect(await sendMail(message)).toEqual({ sent: false, reason: 'not-configured' });
    expect(createTransport).not.toHaveBeenCalled();
  });

  it('sends one message with the recipients in Bcc, each once', async () => {
    vi.stubEnv('SMTP_HOST', 'mail.example');
    vi.stubEnv('MAIL_FROM', 'Club <no-reply@example.org>');
    sendMailFn.mockResolvedValue({});

    expect(await sendMail(message)).toEqual({ sent: true, recipients: 2 });
    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ host: 'mail.example', port: 587, secure: false }));
    expect(sendMailFn).toHaveBeenCalledTimes(1);
    expect(sendMailFn).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'Club <no-reply@example.org>',
        to: 'Club <no-reply@example.org>',
        bcc: ['a@club.be', 'b@club.be'],
        subject: 'S',
        text: 'T',
        html: '<p>T</p>',
      })
    );
  });

  it('puts the reply-to address in To when there is one: a no-reply sender has no mailbox and would bounce', async () => {
    vi.stubEnv('SMTP_HOST', 'mail.example');
    vi.stubEnv('MAIL_FROM', 'Club <no-reply@example.org>');
    vi.stubEnv('MAIL_REPLY_TO', 'secretaire@example.org');
    sendMailFn.mockResolvedValue({});

    expect(await sendMail(message)).toEqual({ sent: true, recipients: 2 });
    expect(sendMailFn).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'Club <no-reply@example.org>',
        to: 'secretaire@example.org',
        replyTo: 'secretaire@example.org',
        bcc: ['a@club.be', 'b@club.be'],
      })
    );
  });

  it('addresses a personal message to its one recipient, with no copy to the club', async () => {
    vi.stubEnv('SMTP_HOST', 'mail.example');
    vi.stubEnv('MAIL_FROM', 'Club <no-reply@example.org>');
    vi.stubEnv('MAIL_REPLY_TO', 'secretaire@example.org');
    sendMailFn.mockResolvedValue({});

    expect(await sendMail({ ...message, to: ['a@club.be'], personal: true })).toEqual({ sent: true, recipients: 1 });
    expect(sendMailFn.mock.calls[0][0]).toMatchObject({ to: ['a@club.be'], replyTo: 'secretaire@example.org' });
    expect(sendMailFn.mock.calls[0][0]).not.toHaveProperty('bcc');

    sendMailFn.mockClear();
    expect(await sendMail({ ...message, personal: true })).toMatchObject({ sent: false, reason: 'failed' });
    expect(sendMailFn).not.toHaveBeenCalled();
  });

  it('refuses an empty recipient list', async () => {
    vi.stubEnv('SMTP_HOST', 'mail.example');
    vi.stubEnv('MAIL_FROM', 'no-reply@example.org');
    expect(await sendMail({ ...message, to: [' ', ''] })).toEqual({ sent: false, reason: 'no-recipient' });
    expect(sendMailFn).not.toHaveBeenCalled();
  });

  it('answers a failure instead of throwing', async () => {
    vi.stubEnv('SMTP_HOST', 'mail.example');
    vi.stubEnv('MAIL_FROM', 'no-reply@example.org');
    sendMailFn.mockRejectedValue(new Error('connect ECONNREFUSED'));
    expect(await sendMail(message)).toEqual({ sent: false, reason: 'failed', error: 'connect ECONNREFUSED' });
  });
});
