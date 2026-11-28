import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getAuth, Auth } from 'firebase/auth';
import { getFirestore, Firestore, doc, getDocFromServer } from 'firebase/firestore';
import { getStorage, FirebaseStorage } from 'firebase/storage';
import firebaseConfigData from '../../firebase-applet-config.json';

export const firebaseConfig = firebaseConfigData;

// Initialize Firebase App
export const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Initialize Firebase Auth
export const auth: Auth = getAuth(app);

// Initialize Cloud Firestore with custom database ID if specified
const dbId = firebaseConfig.firestoreDatabaseId;
export const db: Firestore = dbId && dbId !== '(default)'
  ? getFirestore(app, dbId)
  : getFirestore(app);

// Initialize Firebase Storage
export const storage: FirebaseStorage = getStorage(app);
console.log('Firebase Storage Bucket:', firebaseConfig.storageBucket || (storage as any).bucket || 'default');

const QUOTA_CIRCUIT_STORAGE_KEY = 'SMART_ATTENDANCE_FIRESTORE_QUOTA_UNTIL';
const QUOTA_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes
let memoryQuotaUntil = 0;

/**
 * Detects whether a Firebase/Firestore error is caused by daily quota exhaustion.
 */
export function isFirestoreQuotaError(error: unknown): boolean {
  if (!error) return false;
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String((error as any).code).toLowerCase()
    : '';
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
      ? String((error as any).message)
      : String(error);
  return (
    code === 'resource-exhausted' ||
    /quota\s*limit\s*exceeded|quota\s*exceeded|resource[\s_-]*exhausted|daily\s*read\s*units/i.test(message)
  );
}

export function markFirestoreQuotaExceeded(): void {
  const until = Date.now() + QUOTA_COOLDOWN_MS;
  memoryQuotaUntil = until;
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(QUOTA_CIRCUIT_STORAGE_KEY, String(until));
    }
  } catch {
    // ignore storage access issues
  }
}

export function resetFirestoreQuotaCircuit(): void {
  memoryQuotaUntil = 0;
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(QUOTA_CIRCUIT_STORAGE_KEY);
    }
  } catch {
    // ignore storage access issues
  }
}

export function isFirestoreQuotaCircuitOpen(): boolean {
  const now = Date.now();
  if (memoryQuotaUntil > now) return true;
  try {
    if (typeof sessionStorage !== 'undefined') {
      const stored = Number(sessionStorage.getItem(QUOTA_CIRCUIT_STORAGE_KEY) || '0');
      if (stored > now) {
        memoryQuotaUntil = stored;
        return true;
      }
    }
  } catch {
    // ignore storage access issues
  }
  return false;
}

/**
 * Validates connection to Cloud Firestore server
 */
export async function testFirestoreConnection(options?: {
  force?: boolean;
}): Promise<{ connected: boolean; quotaExceeded?: boolean; latencyMs: number; error?: string }> {
  if (options?.force) {
    resetFirestoreQuotaCircuit();
  } else if (isFirestoreQuotaCircuitOpen()) {
    return {
      connected: false,
      quotaExceeded: true,
      latencyMs: 0,
      error: 'Cloud Firestore daily free-tier quota reached. Running with local persistence.',
    };
  }

  const startTime = Date.now();
  try {
    // Attempt to read from connection test doc directly from server
    await getDocFromServer(doc(db, '_connection_test_', 'ping'));
    return {
      connected: true,
      latencyMs: Date.now() - startTime,
    };
  } catch (error: any) {
    const latencyMs = Date.now() - startTime;
    if (isFirestoreQuotaError(error)) {
      markFirestoreQuotaExceeded();
      return {
        connected: false,
        quotaExceeded: true,
        latencyMs,
        error: 'Cloud Firestore daily free-tier quota reached. Running with local persistence.',
      };
    }
    // If doc doesn't exist or permission-denied on test doc, it means we reached the Firestore server!
    if (
      error?.code === 'not-found' ||
      error?.code === 'permission-denied' ||
      (error?.message && !error.message.includes('the client is offline'))
    ) {
      return {
        connected: true,
        latencyMs,
      };
    }
    return {
      connected: false,
      latencyMs,
      error: error?.message || 'Client is offline or unable to connect to Firestore server',
    };
  }
}
