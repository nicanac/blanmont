import { initializeApp, getApps, cert, App } from 'firebase-admin/app';
import { getDatabase, Database } from 'firebase-admin/database';
import { getAuth, Auth } from 'firebase-admin/auth';
import { getStorage, Storage } from 'firebase-admin/storage';
import { installAuthGuard, installReferenceGuard } from '../auth/simulation-guard';
import { practiceAuth, practiceDatabase } from '../practice-club/services';

/**
 * A server without a usable service account must not boot an Admin SDK app anyway. In production the SDK
 * would fall back on whatever Google application-default identity the host happens to have (or hang
 * retrying the metadata server): the site looks healthy while every read fails or runs as the wrong
 * principal. Production therefore fails closed. `next build`, the emulator, dev and tests keep the
 * credential-less app, and so does a deployment with no database configured at all (it runs on its
 * built-in sample data and never reaches the SDK; the SDK itself refuses a database URL it cannot find).
 */
function credentialLessAppAllowed(): boolean {
  if (process.env.NODE_ENV !== 'production') return true;
  if (process.env.NEXT_PHASE === 'phase-production-build') return true;
  if (process.env.FIREBASE_DATABASE_EMULATOR_HOST) return true;
  return !process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL;
}

// Firebase Admin configuration
export const getAdminApp = (): App => {
  const existingApps = getApps();

  if (existingApps.length > 0) {
    return existingApps[0];
  }

  // Check for service account credentials (plain JSON or base64-encoded for multiline vault pushes)
  const serviceAccount =
    process.env.FIREBASE_SERVICE_ACCOUNT_KEY ||
    (process.env.FIREBASE_SERVICE_ACCOUNT_KEY_B64
      ? Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT_KEY_B64, 'base64').toString('utf8')
      : undefined);

  if (serviceAccount) {
    try {
      console.log('Initializing Firebase Admin with Service Account...');
      const parsedServiceAccount = JSON.parse(serviceAccount);
      
      // Fix for newline characters in private key being interpreted literally
      if (parsedServiceAccount.private_key) {
        parsedServiceAccount.private_key = parsedServiceAccount.private_key.replace(/\\n/g, '\n');
      }

      return initializeApp({
        credential: cert(parsedServiceAccount),
        databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
        storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
      });
    } catch (error) {
      // Only the error's name: a JSON.parse message quotes the start of the key it choked on.
      console.error('Failed to read the Firebase service account key:', error instanceof Error ? error.name : 'unknown error');
    }
  } else {
    console.warn('FIREBASE_SERVICE_ACCOUNT_KEY not found in environment variables.');
  }

  if (!credentialLessAppAllowed()) {
    throw new Error(
      'Firebase Admin credentials are missing or unreadable (FIREBASE_SERVICE_ACCOUNT_KEY or FIREBASE_SERVICE_ACCOUNT_KEY_B64): refusing to start without them in production.'
    );
  }

  // Fallback: Initialize without credentials (for local development with emulator)
  console.warn('Initializing Firebase Admin WITHOUT credentials (fallback).');
  return initializeApp({
    databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  });
};

let adminApp: App;
let adminDatabase: Database;
let adminAuth: Auth;
let adminStorage: Storage;

function hasAdminCredentials(): boolean {
  return !!(
    process.env.FIREBASE_SERVICE_ACCOUNT_KEY ||
    process.env.FIREBASE_SERVICE_ACCOUNT_KEY_B64 ||
    process.env.FIREBASE_DATABASE_EMULATOR_HOST
  );
}

/**
 * During `next build` without server credentials (e.g. a local Docker build where only
 * NEXT_PUBLIC_FIREBASE_* build args are set), initializing Firebase Admin without credentials
 * triggers an infinite Google OAuth2 ADC retry loop. Return an empty read-only stub instead so
 * the build completes cleanly and runtime ISR loads real data on first request.
 */
function createBuildNoopDatabase(): Database {
  const emptySnapshot = {
    exists: () => false,
    val: () => null,
    forEach: () => false,
    numChildren: () => 0,
  };
  const refProxy: Record<string, unknown> = {
    once: async () => emptySnapshot,
    get: async () => emptySnapshot,
  };
  for (const chain of [
    'child',
    'orderByChild',
    'orderByKey',
    'orderByValue',
    'equalTo',
    'startAt',
    'endAt',
    'limitToFirst',
    'limitToLast',
  ]) {
    refProxy[chain] = () => refProxy;
  }
  return { ref: () => refProxy } as unknown as Database;
}

/**
 * The club's database. During a back-office practice (docs/brevet.md) this is the invented club of the officer, held in
 * memory: the pages, actions and APIs run unchanged, and the real one is out of reach.
 */
export function getAdminDatabase(): Database {
  return practiceDatabase() ?? getRealAdminDatabase();
}

/** The real database, practice or not. Only for what decides who may enter: access matrix, revoked sessions, « Le Brevet ». */
export function getRealAdminDatabase(): Database {
  if (process.env.NEXT_PHASE === 'phase-production-build' && !hasAdminCredentials()) {
    return createBuildNoopDatabase();
  }
  if (!adminApp) {
    adminApp = getAdminApp();
  }
  if (!adminDatabase) {
    adminDatabase = getDatabase(adminApp);
    // « Voir en tant que… »: every RTDB write of a simulated request is refused (dry-run), see simulation-guard.ts.
    installReferenceGuard(Object.getPrototypeOf(adminDatabase.ref()));
  }
  return adminDatabase;
}

export function getAdminAuth(): Auth {
  const practice = practiceAuth();
  if (practice) return practice;
  if (!adminApp) {
    adminApp = getAdminApp();
  }
  if (!adminAuth) {
    adminAuth = getAuth(adminApp);
    installAuthGuard(adminAuth);
  }
  return adminAuth;
}

export function getAdminStorage(): Storage {
  if (!adminApp) {
    adminApp = getAdminApp();
  }
  if (!adminStorage) {
    adminStorage = getStorage(adminApp);
  }
  return adminStorage;
}

// Helper to check if admin is properly configured
// A public database URL alone is not enough: without a service account (or the emulator) the Admin SDK
// would silently run credential-less and every cron would fail at the first write.
export const isAdminConfigured = (): boolean => hasAdminCredentials();
