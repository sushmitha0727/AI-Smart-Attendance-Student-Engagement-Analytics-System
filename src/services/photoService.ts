import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  db,
  isFirestoreQuotaError,
  isFirestoreQuotaCircuitOpen,
  markFirestoreQuotaExceeded,
} from '../firebase/config';

const LOCAL_PHOTO_PREFIX = 'SMART_ATTENDANCE_V3_photo_';

export interface StudentPhotoData {
  dataUrl: string;
  updatedAt: string;
  consentGiven: boolean;
}

/**
 * Compresses an image file:
 * - Rejects non-image files
 * - Resizes using a canvas to max 320px on the longest side
 * - Exports as JPEG with quality 0.8
 * - If result is over 150 KB, lowers quality in steps until under 150 KB
 */
export async function compressPhoto(file: File | Blob): Promise<string> {
  if (!file) {
    throw new Error('No file provided for compression.');
  }

  // Check file type
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('Selected file is not an image. Please select a valid JPEG or PNG photo.');
  }

  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      try {
        URL.revokeObjectURL(objectUrl);
        const maxDim = 320;
        let width = img.width;
        let height = img.height;

        if (width <= 0 || height <= 0) {
          reject(new Error('Invalid image dimensions.'));
          return;
        }

        // Maintain aspect ratio, max 320px on the longest side
        if (width > height) {
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
        } else {
          if (height > maxDim) {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Unable to create canvas 2D rendering context.'));
          return;
        }

        // Fill background with white in case of transparent PNGs
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const MAX_BYTES = 150 * 1024; // 150 KB

        // Helper to estimate byte size from base64 data URL
        const getByteLength = (url: string) => {
          const base64 = url.split(',')[1] || '';
          return Math.round((base64.length * 3) / 4);
        };

        let quality = 0.8;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);

        // Lower quality in steps of 0.1 until result is under 150 KB
        while (getByteLength(dataUrl) > MAX_BYTES && quality > 0.15) {
          quality = Number((quality - 0.1).toFixed(2));
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        resolve(dataUrl);
      } catch (err) {
        reject(err);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to load image for compression.'));
    };

    img.src = objectUrl;
  });
}

// In-memory cache for loaded student photos during the active session
const memoryPhotoCache = new Map<string, StudentPhotoData>();

/**
 * Checks whether an ID belongs to a faculty or admin account, which cannot have student photos.
 */
export function isNonStudentId(uid?: string | null): boolean {
  if (!uid || typeof uid !== 'string') return true;
  const clean = uid.trim().toLowerCase();
  return (
    clean.startsWith('fac') ||
    clean.startsWith('admin') ||
    clean.startsWith('user-admin') ||
    clean.startsWith('user_admin')
  );
}

/**
 * Saves a compressed student photo to Firestore at users/{uid} (and students/{uid})
 * and records hasRegisteredPhoto: true and registeredAt.
 */
export async function saveStudentPhoto(
  uid: string,
  dataUrl: string,
  consentGiven = true
): Promise<void> {
  if (!uid) {
    throw new Error('User ID is required to save student photo.');
  }
  if (!dataUrl || !dataUrl.startsWith('data:image/')) {
    throw new Error('Invalid image data URL provided.');
  }

  // Reject saving student photo for faculty or admin accounts
  if (isNonStudentId(uid)) {
    return;
  }

  const updatedAt = new Date().toISOString();

  // Cache in memory and localStorage for immediate UI display & offline/quota resilience
  memoryPhotoCache.set(uid, {
    dataUrl,
    updatedAt,
    consentGiven,
  });
  try {
    localStorage.setItem(LOCAL_PHOTO_PREFIX + uid, dataUrl);
  } catch {
    // ignore storage quota error
  }

  if (isFirestoreQuotaCircuitOpen()) {
    return;
  }

  try {
    // 1. Save to users/{uid}
    const userDocRef = doc(db, 'users', uid);
    await setDoc(
      userDocRef,
      {
        hasRegisteredPhoto: true,
        registeredAt: updatedAt,
        registeredFacePhotoDataUrl: dataUrl,
        faceConsentGiven: consentGiven,
      },
      { merge: true }
    );

    // 2. Also update students/{uid} if exists
    const studentDocRef = doc(db, 'students', uid);
    await setDoc(
      studentDocRef,
      {
        hasRegisteredPhoto: true,
        registeredAt: updatedAt,
        registeredFacePhotoDataUrl: dataUrl,
        faceConsentGiven: consentGiven,
      },
      { merge: true }
    ).catch(() => {});
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      markFirestoreQuotaExceeded();
      return;
    }
    console.error(`Failed to save student photo in Firestore for student ${uid}:`, error);
    throw error;
  }
}

/**
 * Reads the student photo from memory/local cache or Firestore document users/{uid} or students/{uid}.
 * Returns the dataUrl string or null if not found.
 */
export async function getStudentPhoto(uid: string): Promise<string | null> {
  if (!uid || typeof uid !== 'string') return null;

  // Faculty and Admin accounts do not have student face photos
  if (isNonStudentId(uid)) {
    return null;
  }

  // Check in-memory session cache first
  if (memoryPhotoCache.has(uid)) {
    return memoryPhotoCache.get(uid)?.dataUrl || null;
  }

  // Check localStorage fallback cache
  try {
    const cachedLocal = localStorage.getItem(LOCAL_PHOTO_PREFIX + uid);
    if (cachedLocal) {
      memoryPhotoCache.set(uid, {
        dataUrl: cachedLocal,
        updatedAt: new Date().toISOString(),
        consentGiven: true,
      });
      return cachedLocal;
    }
  } catch {
    // ignore storage access issues
  }

  if (isFirestoreQuotaCircuitOpen()) {
    return null;
  }

  try {
    // 1. Check users/{uid}
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      const data = userSnap.data();
      const url = data?.registeredFacePhotoDataUrl || data?.avatarUrl || null;
      if (url) {
        memoryPhotoCache.set(uid, {
          dataUrl: url,
          updatedAt: data?.registeredAt || new Date().toISOString(),
          consentGiven: Boolean(data?.faceConsentGiven),
        });
        return url;
      }
    }

    // 2. Check students/{uid}
    const studentSnap = await getDoc(doc(db, 'students', uid));
    if (studentSnap.exists()) {
      const data = studentSnap.data();
      const url = data?.registeredFacePhotoDataUrl || null;
      if (url) {
        memoryPhotoCache.set(uid, {
          dataUrl: url,
          updatedAt: data?.registeredAt || new Date().toISOString(),
          consentGiven: Boolean(data?.faceConsentGiven),
        });
        return url;
      }
    }

    return null;
  } catch (error: any) {
    if (isFirestoreQuotaError(error)) {
      markFirestoreQuotaExceeded();
      return null;
    }
    console.warn(`[photoService] Notice: Could not fetch student photo for student ${uid}:`, error);
    return null;
  }
}


