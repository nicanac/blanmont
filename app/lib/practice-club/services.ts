/** What stands in for Firebase during a back-office practice: the invented club's database and its login accounts. */
import type { Auth, UserRecord } from 'firebase-admin/auth';
import type { Database } from 'firebase-admin/database';
import type { MemoryRtdb } from '@/app/lib/firebase/memory-rtdb';
import { currentPass, PracticeOverError } from './mode';
import { clubOf } from './store';

/** The club of this request, null outside a practice. Throws when the server restarted since the practice began. */
export function practiceClub(): MemoryRtdb | null {
  const pass = currentPass();
  if (!pass) return null;
  const club = clubOf(pass.run);
  if (!club) throw new PracticeOverError();
  return club;
}

export const practiceDatabase = (): Database | null => practiceClub() as unknown as Database | null;

interface Account {
  uid: string;
  email?: string;
  emailVerified: boolean;
  createdAt: string;
}
/** Login accounts of the invented club. No page reads them: they only answer the account functions. */
const ACCOUNTS = 'practice-accounts';

const record = (a: Account): UserRecord =>
  ({ ...a, disabled: false, providerData: [{ providerId: 'password' }], metadata: { creationTime: a.createdAt, lastSignInTime: '' } }) as unknown as UserRecord;
const notFound = (): Error => Object.assign(new Error('There is no user record corresponding to the provided identifier.'), { code: 'auth/user-not-found' });

/** The part of Firebase Admin Auth that the back office calls; anything else is out of reach and says so. */
export function practiceAuth(): Auth | null {
  const club = practiceClub();
  if (!club) return null;
  const all = (): Account[] => Object.values((club.read(ACCOUNTS) ?? {}) as Record<string, Account>);
  const find = (test: (a: Account) => boolean): Account => {
    const found = all().find(test);
    if (!found) throw notFound();
    return found;
  };
  const save = async (account: Account): Promise<UserRecord> => {
    await club.ref(`${ACCOUNTS}/${account.uid}`).set(account);
    return record(account);
  };
  const auth = {
    getUser: async (uid: string) => record(find((a) => a.uid === uid)),
    getUserByEmail: async (email: string) => record(find((a) => a.email?.toLowerCase() === email.toLowerCase())),
    createUser: async (fields: { email?: string; emailVerified?: boolean }) =>
      save({ uid: `compte-${all().length + 1}`, email: fields.email, emailVerified: fields.emailVerified === true, createdAt: new Date().toISOString() }),
    updateUser: async (uid: string, fields: { email?: string; emailVerified?: boolean }) => {
      const before = find((a) => a.uid === uid);
      return save({ ...before, email: fields.email ?? before.email, emailVerified: fields.emailVerified ?? before.emailVerified });
    },
    deleteUser: async (uid: string) => club.ref(`${ACCOUNTS}/${uid}`).remove(),
    revokeRefreshTokens: async () => undefined,
  };
  return new Proxy(auth, {
    get: (target, name) => {
      if (name in target) return target[name as keyof typeof target];
      if (typeof name === 'symbol' || name === 'then') return undefined;
      throw new Error(`Account function out of reach during a practice: ${name}`);
    },
  }) as unknown as Auth;
}
