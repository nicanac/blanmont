import { initializeApp, getApps, cert, App } from 'firebase-admin/app';
import { getDatabase, Database } from 'firebase-admin/database';
import { getAuth, Auth } from 'firebase-admin/auth';
import { getStorage, Storage } from 'firebase-admin/storage';
import { installAuthGuard, installReferenceGuard } from '../auth/simulation-guard';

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
      console.error('Failed to parse FIREBASE_SERVICE_ACCOUNT_KEY:', error);
    }
  } else {
    console.warn('FIREBASE_SERVICE_ACCOUNT_KEY not found in environment variables.');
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

export function getAdminDatabase(): Database {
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
export const isAdminConfigured = (): boolean => {
  return (
    !!process.env.FIREBASE_SERVICE_ACCOUNT_KEY ||
    !!process.env.FIREBASE_SERVICE_ACCOUNT_KEY_B64 ||
    !!process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL
  );
};
