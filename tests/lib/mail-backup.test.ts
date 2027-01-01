import net from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mailConfigured, readBackupSmtpConfig, sendMail, type MailMessage } from '@/app/lib/mail/send';
import { _clearMockLogs, getActivityLogsSince } from '@/app/lib/logging/activityLogger';
import type { ActivityLog } from '@/app/types/logging';

/** A mail server on this computer, spoken to by the real nodemailer: what it accepted, and how it refuses. */
interface FakeServer {
  port: number;
  received: { to: string[]; body: string }[];
  close: () => Promise<void>;
}
type Behaviour = { refuseData?: string; refuseRcpt?: (address: string) => boolean; hangUpAfterData?: boolean };

const open: FakeServer[] = [];

async function startServer({ refuseData, refuseRcpt, hangUpAfterData }: Behaviour = {}): Promise<FakeServer> {
  const received: FakeServer['received'] = [];
  const server = net.createServer((socket) => {
    let to: string[] = [];
    let data: string | null = null;
    let buffer = '';
    socket.on('error', () => {});
    socket.write('220 test\r\n');
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      for (let end = buffer.indexOf('\r\n'); end >= 0; end = buffer.indexOf('\r\n')) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (data !== null) {
          if (line !== '.') {
            data += `${line}\n`;
            continue;
          }
          received.push({ to, body: data });
          data = null;
          if (hangUpAfterData) return void socket.destroy();
          socket.write('250 queued\r\n');
        } else if (/^EHLO|^HELO|^MAIL/i.test(line)) socket.write('250 ok\r\n');
        else if (/^RCPT/i.test(line)) {
          const address = /<(.+)>/.exec(line)![1];
          if (refuseRcpt?.(address)) socket.write('550 no such user\r\n');
          else {
            to = [...to, address];
            socket.write('250 ok\r\n');
          }
        } else if (/^DATA/i.test(line)) {
          if (refuseData) socket.write(`${refuseData}\r\n`);
          else {
            data = '';
            socket.write('354 go\r\n');
          }
        } else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n');
        else socket.write('250 ok\r\n');
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const fake = {
    port: (server.address() as net.AddressInfo).port,
    received,
    close: () => new Promise<void>((resolve) => void server.close(() => resolve())),
  };
  open.push(fake);
  return fake;
}

const useMain = (port: number): void => {
  vi.stubEnv('SMTP_HOST', '127.0.0.1');
  vi.stubEnv('SMTP_PORT', String(port));
};
const useBackup = (port: number): void => {
  vi.stubEnv('SMTP_BACKUP_HOST', '127.0.0.1');
  vi.stubEnv('SMTP_BACKUP_PORT', String(port));
};

const QUOTA = '451 You have exceeded your daily email sending quota';
const password: MailMessage = { to: ['ana@club.be'], subject: 'S', text: 'LIEN', html: '<p>LIEN</p>', personal: true, kind: 'password', ref: 'ana@club.be' };
const ride: MailMessage = { to: ['ana@club.be', 'bob@club.be', 'cid@club.be'], subject: 'S', text: 'LISTE', html: '<p>LISTE</p>', kind: 'ride-end', ref: 'evt' };

const mailLines = async (): Promise<ActivityLog[]> =>
  (await getActivityLogsSince(0)).filter((log) => log.action.startsWith('mail:'));

beforeEach(() => {
  _clearMockLogs();
  for (const prefix of ['SMTP', 'SMTP_BACKUP']) {
    for (const key of ['HOST', 'PORT', 'SECURE', 'USER', 'PASS']) vi.stubEnv(`${prefix}_${key}`, '');
  }
  vi.stubEnv('MAIL_FROM', 'Club <no-reply@example.org>');
  vi.stubEnv('MAIL_REPLY_TO', 'secretaire@example.org');
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(open.splice(0).map((server) => server.close()));
});

describe('the second mail service', () => {
  it('stays out while the first one works', async () => {
    const [main, backup] = [await startServer(), await startServer()];
    useMain(main.port);
    useBackup(backup.port);

    expect(await sendMail(ride)).toEqual({ sent: true, recipients: 3 });
    expect(main.received).toHaveLength(1);
    expect(backup.received).toHaveLength(0);
    // Three members and the copy to the club: what the service counts.
    expect(await mailLines()).toEqual([
      expect.objectContaining({ action: 'mail:sent', severity: 'info', metadata: { kind: 'ride-end', ref: 'evt', recipients: 3, counted: 4 } }),
    ]);
  });

  it('sends the same message when the first one is over its daily limit', async () => {
    const [main, backup] = [await startServer({ refuseData: QUOTA }), await startServer()];
    useMain(main.port);
    useBackup(backup.port);

    expect(await sendMail(password)).toEqual({ sent: true, recipients: 1, backup: true });
    expect(backup.received).toHaveLength(1);
    expect(backup.received[0].to).toEqual(['ana@club.be']); // no copy of a password link to the club
    expect(backup.received[0].body).toContain('LIEN');
    expect(backup.received[0].body).toContain('From: Club <no-reply@example.org>');

    const [line] = await mailLines();
    expect(line).toMatchObject({ action: 'mail:sent_by_backup', severity: 'warn', metadata: { recipients: 1, counted: 0 } });
    expect(String(line.metadata?.error)).toContain('exceeded your daily email sending quota');
    expect(JSON.stringify(line)).not.toContain('LIEN');
  });

  it('takes over when the first one does not answer, or hangs up after the message', async () => {
    const gone = await startServer();
    await gone.close();
    open.splice(open.indexOf(gone), 1);
    const backup = await startServer();
    useMain(gone.port);
    useBackup(backup.port);
    expect(await sendMail(ride)).toEqual({ sent: true, recipients: 3, backup: true });

    useMain((await startServer({ hangUpAfterData: true })).port);
    expect(await sendMail(ride)).toEqual({ sent: true, recipients: 3, backup: true });
    expect(backup.received).toHaveLength(2);
  });

  it('gets only the addresses the first one turned down', async () => {
    const main = await startServer({ refuseRcpt: (address) => address === 'bob@club.be' });
    const backup = await startServer();
    useMain(main.port);
    useBackup(backup.port);

    expect(await sendMail(ride)).toEqual({ sent: true, recipients: 3, backup: true });
    expect(backup.received[0].to).toContain('bob@club.be');
    expect(backup.received[0].to).not.toContain('ana@club.be');
  });

  it('names the addresses nobody accepted', async () => {
    const noBob = { refuseRcpt: (address: string) => address === 'bob@club.be' };
    useMain((await startServer(noBob)).port);
    expect(await sendMail(ride)).toEqual({ sent: true, recipients: 2, missed: ['bob@club.be'] });
    expect((await mailLines())[0]).toMatchObject({ action: 'mail:sent', severity: 'warn', metadata: { missed: ['bob@club.be'], counted: 3 } });
  });

  it('does not count a message that only the club mailbox would get as sent', async () => {
    useMain((await startServer({ refuseRcpt: (address) => address.endsWith('@club.be') })).port);
    expect(await sendMail(ride)).toMatchObject({ sent: false, reason: 'failed' });
  });

  it('says that the message is lost when both refuse, and why', async () => {
    useMain((await startServer({ refuseData: QUOTA })).port);
    useBackup((await startServer({ refuseData: '550 blocked' })).port);

    const result = await sendMail(ride);
    expect(result).toMatchObject({ sent: false, reason: 'failed' });
    expect(JSON.stringify(result)).toMatch(/daily email sending quota.*blocked/);
    expect(await mailLines()).toEqual([
      expect.objectContaining({ action: 'mail:failed', severity: 'error', metadata: expect.objectContaining({ recipients: 0, counted: 0, missed: ride.to }) }),
    ]);
  });
});

describe('readBackupSmtpConfig', () => {
  const env = (values: Record<string, string>) => values as unknown as NodeJS.ProcessEnv;

  it('has its own server and login, and the sender of the first', () => {
    expect(
      readBackupSmtpConfig(
        env({ SMTP_HOST: 'a', MAIL_FROM: 'c@example.org', SMTP_BACKUP_HOST: 'b', SMTP_BACKUP_PORT: '465', SMTP_BACKUP_SECURE: 'true', SMTP_BACKUP_USER: 'u', SMTP_BACKUP_PASS: 'p' })
      )
    ).toEqual({ host: 'b', port: 465, secure: true, auth: { user: 'u', pass: 'p' }, from: 'c@example.org' });
  });

  it('does nothing without the first service, and nothing when it is not set', () => {
    const alone = env({ MAIL_FROM: 'c@example.org', SMTP_BACKUP_HOST: 'b' });
    expect(readBackupSmtpConfig(alone)).toBeNull();
    expect(mailConfigured(alone)).toBe(false);
    expect(readBackupSmtpConfig(env({ SMTP_HOST: 'a', MAIL_FROM: 'c@example.org' }))).toBeNull();
  });
});
