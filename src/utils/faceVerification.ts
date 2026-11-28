import * as faceapi from '@vladmandic/face-api';
import { storage, db } from '../firebase/config';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { doc, setDoc, collection, addDoc } from 'firebase/firestore';
import { compressPhoto, saveStudentPhoto } from '../services/photoService';
import {
  ExtractedFaceFeatures,
  Point2D,
  computeFacePoseMetrics,
  extractFaceGeometryFeatures,
} from './faceFeatureMatcher';

let modelsLoaded = false;
let loadingPromise: Promise<void> | null = null;

/**
 * Loads @vladmandic/face-api models from jsDelivr CDN (ssdMobilenetv1, tinyFaceDetector, faceLandmark68Net, faceRecognitionNet)
 */
export async function loadFaceApiModels(): Promise<void> {
  if (modelsLoaded) return;
  if (loadingPromise) return loadingPromise;

  const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/';

  loadingPromise = (async () => {
    try {
      await Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      ]);
      modelsLoaded = true;
    } catch (err: any) {
      console.error('Failed to load face-api models:', err);
      loadingPromise = null;
      throw new Error(
        'Failed to load face verification models. Please check your network connection or HTTPS status.'
      );
    }
  })();

  return loadingPromise;
}

/**
 * Validates photo quality for registration: exactly one face, size, frontal, brightness.
 * Instructions: plain, evenly lit, front-facing photo with full face visible, no sunglasses, mask, heavy filter or strong shadow.
 */
function toCompactCanvas(
  input: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  maxDim = 640
): HTMLCanvasElement {
  const srcW = (input as HTMLVideoElement).videoWidth || (input as HTMLImageElement).naturalWidth || input.width || 640;
  const srcH = (input as HTMLVideoElement).videoHeight || (input as HTMLImageElement).naturalHeight || input.height || 480;
  let w = srcW;
  let h = srcH;
  if (w > maxDim || h > maxDim) {
    if (w > h) {
      h = Math.max(1, Math.round((h * maxDim) / w));
      w = maxDim;
    } else {
      w = Math.max(1, Math.round((w * maxDim) / h));
      h = maxDim;
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    ctx.drawImage(input, 0, 0, w, h);
  }
  return canvas;
}

/**
 * Produces a horizontally mirrored copy of a canvas (handles front-camera mirror orientation).
 */
function mirrorCanvasHorizontally(source: HTMLCanvasElement): HTMLCanvasElement {
  const mirrored = document.createElement('canvas');
  mirrored.width = source.width;
  mirrored.height = source.height;
  const ctx = mirrored.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    ctx.translate(mirrored.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(source, 0, 0);
  }
  return mirrored;
}

/**
 * Applies gentle percentile luminance/contrast normalization so dim or backlit images
 * produce cleaner 68-point landmarks and 128-D descriptors without washing out highlights.
 */
function createContrastNormalizedCanvas(
  source: HTMLCanvasElement
): { canvas: HTMLCanvasElement; needsNormalization: boolean } {
  const out = document.createElement('canvas');
  out.width = source.width;
  out.height = source.height;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { canvas: source, needsNormalization: false };

  ctx.drawImage(source, 0, 0);
  const imageData = ctx.getImageData(0, 0, out.width, out.height);
  const data = imageData.data;

  // Build 256-bin luminance histogram
  const hist = new Uint32Array(256);
  const pixelCount = out.width * out.height;
  let lumSum = 0;
  for (let i = 0; i < data.length; i += 4) {
    const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    hist[lum]++;
    lumSum += lum;
  }

  const lowTarget = Math.floor(pixelCount * 0.02);
  const highTarget = Math.floor(pixelCount * 0.98);
  let acc = 0;
  let pLow = 0;
  let pHigh = 255;
  for (let b = 0; b < 256; b++) {
    acc += hist[b];
    if (acc >= lowTarget) {
      pLow = b;
      break;
    }
  }
  acc = 0;
  for (let b = 0; b < 256; b++) {
    acc += hist[b];
    if (acc >= highTarget) {
      pHigh = b;
      break;
    }
  }

  const meanLum = lumSum / Math.max(1, pixelCount);
  const dynamicRange = pHigh - pLow;
  const needsNormalization = dynamicRange < 150 || meanLum < 85 || meanLum > 190;

  if (dynamicRange < 15) {
    return { canvas: source, needsNormalization: false };
  }

  const gain = Math.min(2.2, 235 / Math.max(1, dynamicRange));
  const targetMean = 128;
  const gamma = meanLum < 95 ? 0.82 : meanLum > 180 ? 1.18 : 1.0;

  // Precompute LUT for speed
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) {
    const stretched = Math.max(0, Math.min(255, (v - pLow) * gain + 10));
    const gammaCorrected = 255 * Math.pow(stretched / 255, gamma);
    // Blend 70% normalized + 30% original to avoid harsh artifacts
    lut[v] = Math.round(gammaCorrected * 0.7 + v * 0.3 + (targetMean - meanLum) * 0.08);
  }

  for (let i = 0; i < data.length; i += 4) {
    data[i] = lut[data[i]];
    data[i + 1] = lut[data[i + 1]];
    data[i + 2] = lut[data[i + 2]];
  }
  ctx.putImageData(imageData, 0, 0);

  return { canvas: out, needsNormalization };
}

export async function validateRegistrationPhoto(input: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement): Promise<{ valid: boolean; message?: string }> {
  await loadFaceApiModels();

  const compactCanvas = toCompactCanvas(input, 640);

  // Prefer high-accuracy SSD MobileNet v1 for registration photo validation
  let allDetections = await faceapi
    .detectAllFaces(compactCanvas, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.45 }))
    .withFaceLandmarks();

  if (allDetections.length === 0) {
    allDetections = await faceapi
      .detectAllFaces(compactCanvas, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.35 }))
      .withFaceLandmarks();
  }

  if (allDetections.length === 0) {
    return { valid: false, message: 'No face detected. Please ensure a plain, evenly lit, front-facing photo with your full face visible.' };
  }

  if (allDetections.length > 1) {
    return { valid: false, message: 'More than one face detected. Please ensure only your face is in the frame.' };
  }

  const faceBox = allDetections[0].detection.box;
  const minImageSide = Math.min(compactCanvas.width, compactCanvas.height);
  if (Math.min(faceBox.width, faceBox.height) < minImageSide * 0.12) {
    return { valid: false, message: 'Face appears too small or far away. Please upload a closer, clear front-facing portrait.' };
  }

  return { valid: true };
}

/**
 * Resizes an image to max 640px JPEG blob with quality ~0.8
 */
export async function resizeImageToJpeg(file: File | Blob): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 640;
      let width = img.width;
      let height = img.height;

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
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not get canvas context'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        blob => {
          if (blob) resolve(blob);
          else reject(new Error('Canvas to Blob failed'));
        },
        'image/jpeg',
        0.8
      );
    };
    img.onerror = err => reject(err);
    img.src = url;
  });
}

/**
 * Saves image using Firestore photoService instead of Cloud Storage
 */
export async function uploadImageResumable(
  storagePath: string,
  blob: Blob,
  onStatusOrProgress?: (status: any) => void
): Promise<string> {
  const parts = storagePath.split('/');
  const uid = parts[1] || parts[0];
  console.log(`[Photo Upload] Step 3: Firestore photo save started for uid: ${uid}`);

  if (onStatusOrProgress) onStatusOrProgress('Compressing...');
  try {
    const dataUrl = await compressPhoto(blob);
    if (onStatusOrProgress) onStatusOrProgress('Saving...');
    await saveStudentPhoto(uid, dataUrl, true);
    if (onStatusOrProgress) onStatusOrProgress('Saved');
    console.log(`[Photo Upload] Step 3: Photo saved to Firestore for uid ${uid}`);
    return dataUrl;
  } catch (error: any) {
    console.error('[Photo Upload] Step 3 Photo save error:', error);
    throw error;
  }
}

/**
 * Validates registration photo with a 20-second timeout and step logging
 */
export async function validateRegistrationPhotoWithTimeout(
  input: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement
): Promise<{ valid: boolean; message?: string }> {
  console.log('[Photo Upload] Step 2: Face validation started at', new Date().toISOString());
  const startTime = Date.now();
  const timeoutPromise = new Promise<{ valid: boolean; message: string }>((_, reject) =>
    setTimeout(() => reject(new Error('Face validation timed out after 20 seconds.')), 20000)
  );
  try {
    const res = await Promise.race([validateRegistrationPhoto(input), timeoutPromise]);
    console.log(`[Photo Upload] Step 2: Face validation completed in ${Date.now() - startTime}ms`);
    return res;
  } catch (err: any) {
    console.error('[Photo Upload] Step 2 Face validation error/timeout:', err);
    throw err;
  }
}

function detectionToExtractedFeatures(
  detection: faceapi.WithFaceDescriptor<
    faceapi.WithFaceLandmarks<{ detection: faceapi.FaceDetection }, faceapi.FaceLandmarks68>
  >,
  variantLabel: ExtractedFaceFeatures['variantLabel'] = 'live'
): ExtractedFaceFeatures {
  const landmarks68: Point2D[] = detection.landmarks.positions.map(p => ({ x: p.x, y: p.y }));
  const detectionScore = detection.detection.score;
  const box = detection.detection.box;

  return {
    descriptor: new Float32Array(detection.descriptor),
    landmarks68,
    geometry: extractFaceGeometryFeatures(landmarks68),
    pose: computeFacePoseMetrics(landmarks68, detectionScore),
    detectionScore,
    box: { x: box.x, y: box.y, width: box.width, height: box.height },
    variantLabel,
  };
}

/**
 * Extracts high-accuracy 128-D face embedding, 68-point facial geometry, and pose quality.
 * Uses SSD MobileNet v1 first for tighter face localization and landmark alignment.
 */
export async function extractFaceFeatures(
  input: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  options?: {
    preferSsdMobileNet?: boolean;
    maxDim?: number;
    variantLabel?: ExtractedFaceFeatures['variantLabel'];
    normalizeLightingFallback?: boolean;
  }
): Promise<ExtractedFaceFeatures | null> {
  await loadFaceApiModels();
  const preferSsd = options?.preferSsdMobileNet ?? true;
  const variantLabel = options?.variantLabel ?? 'live';
  const compact = toCompactCanvas(input, options?.maxDim ?? 640);

  const runSsd = (canvas: HTMLCanvasElement) =>
    faceapi
      .detectSingleFace(canvas, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.45 }))
      .withFaceLandmarks()
      .withFaceDescriptor();

  const runTiny = (canvas: HTMLCanvasElement) =>
    faceapi
      .detectSingleFace(canvas, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.35 }))
      .withFaceLandmarks()
      .withFaceDescriptor();

  let detection = preferSsd ? await runSsd(compact) : await runTiny(compact);
  if (!detection) {
    detection = preferSsd ? await runTiny(compact) : await runSsd(compact);
  }

  if (!detection && options?.normalizeLightingFallback !== false) {
    const normalized = createContrastNormalizedCanvas(compact);
    detection = await runSsd(normalized.canvas);
    if (!detection) {
      detection = await runTiny(normalized.canvas);
    }
  }

  return detection ? detectionToExtractedFeatures(detection, variantLabel) : null;
}

/**
 * Extracts multi-view registered face feature variants (canonical, horizontally mirrored for front-camera
 * alignment, and contrast-normalized for lighting robustness) from the student's enrolled reference photo.
 */
export async function extractRegisteredFaceFeatureVariants(
  input: HTMLImageElement | HTMLCanvasElement
): Promise<ExtractedFaceFeatures[]> {
  await loadFaceApiModels();
  const compact = toCompactCanvas(input, 640);
  const variants: ExtractedFaceFeatures[] = [];

  const canonical = await extractFaceFeatures(compact, {
    preferSsdMobileNet: true,
    maxDim: 640,
    variantLabel: 'canonical',
  });
  if (canonical) {
    variants.push(canonical);
  }

  const mirroredCanvas = mirrorCanvasHorizontally(compact);
  const mirrored = await extractFaceFeatures(mirroredCanvas, {
    preferSsdMobileNet: true,
    maxDim: 640,
    variantLabel: 'mirrored',
    normalizeLightingFallback: false,
  });
  if (mirrored) {
    variants.push(mirrored);
  }

  const { canvas: normalizedCanvas, needsNormalization } = createContrastNormalizedCanvas(compact);
  if (needsNormalization || variants.length === 0) {
    const normalized = await extractFaceFeatures(normalizedCanvas, {
      preferSsdMobileNet: true,
      maxDim: 640,
      variantLabel: 'normalized',
      normalizeLightingFallback: false,
    });
    if (normalized) {
      variants.push(normalized);
    }
  }

  return variants;
}

/**
 * Computes 128-d face descriptor from image/video element using high-accuracy SSD MobileNet v1 first.
 */
export async function computeFaceDescriptor(
  input: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  useSsdMobileNet = true
): Promise<Float32Array | null> {
  const features = await extractFaceFeatures(input, {
    preferSsdMobileNet: useSsdMobileNet,
    maxDim: 640,
  });
  return features ? features.descriptor : null;
}

/**
 * Calculates Eye Aspect Ratio (EAR) for blink detection
 */
export function calculateEAR(eyePoints: faceapi.Point[]): number {
  if (!eyePoints || eyePoints.length < 6) return 0.3;
  const v1 = Math.hypot(eyePoints[1].x - eyePoints[5].x, eyePoints[1].y - eyePoints[5].y);
  const v2 = Math.hypot(eyePoints[2].x - eyePoints[4].x, eyePoints[2].y - eyePoints[4].y);
  const h = Math.hypot(eyePoints[0].x - eyePoints[3].x, eyePoints[0].y - eyePoints[3].y);
  return (v1 + v2) / (2.0 * (h || 1));
}

/**
 * Computes head turn metric from nose and jaw landmarks
 */
export function calculateHeadTurn(landmarks: faceapi.FaceLandmarks68): 'left' | 'right' | 'center' {
  const nose = landmarks.getNose();
  const jaw = landmarks.getJawOutline();
  const noseTip = nose[3];
  const leftJaw = jaw[0];
  const rightJaw = jaw[16];

  const leftDist = Math.abs(noseTip.x - leftJaw.x);
  const rightDist = Math.abs(noseTip.x - rightJaw.x);
  const ratio = leftDist / (rightDist || 1);

  if (ratio > 1.20) return 'left';
  if (ratio < 0.83) return 'right';
  return 'center';
}

/**
 * Computes head nod metric from vertical nose position relative to eyes and chin
 */
export function calculateNod(landmarks: faceapi.FaceLandmarks68): boolean {
  const nose = landmarks.getNose();
  const jaw = landmarks.getJawOutline();
  const leftEye = landmarks.getLeftEye();
  const rightEye = landmarks.getRightEye();
  const eyeCenterY = (leftEye[0].y + rightEye[3].y) / 2;
  const noseTipY = nose[3].y;
  const chinY = jaw[8].y;
  const faceHeight = chinY - eyeCenterY;
  const noseRelativePos = (noseTipY - eyeCenterY) / (faceHeight || 1);
  return noseRelativePos < 0.42 || noseRelativePos > 0.48;
}

/**
 * Calculates Mouth Aspect Ratio (MAR) for open mouth detection
 */
export function calculateMAR(mouthPoints: faceapi.Point[]): number {
  if (!mouthPoints || mouthPoints.length < 20) return 0.2;
  const v1 = Math.hypot(mouthPoints[2].x - mouthPoints[10].x, mouthPoints[2].y - mouthPoints[10].y);
  const v2 = Math.hypot(mouthPoints[4].x - mouthPoints[8].x, mouthPoints[4].y - mouthPoints[8].y);
  const h = Math.hypot(mouthPoints[0].x - mouthPoints[6].x, mouthPoints[0].y - mouthPoints[6].y);
  return (v1 + v2) / (2.0 * (h || 1));
}
