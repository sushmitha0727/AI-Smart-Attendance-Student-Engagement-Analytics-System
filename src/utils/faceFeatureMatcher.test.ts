import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Point2D,
  ExtractedFaceFeatures,
  l2NormalizeDescriptor,
  computeEuclideanDistance,
  computeCosineSimilarity,
  averageDescriptors,
  computeFacePoseMetrics,
  extractFaceGeometryFeatures,
  compareFaceGeometry,
  evaluateBiometricFaceMatch,
} from './faceFeatureMatcher';

/**
 * Generates a realistic synthetic 68-point frontal facial landmark set.
 */
function buildSyntheticLandmarks68(overrides?: {
  scale?: number;
  offsetX?: number;
  offsetY?: number;
  rotateDeg?: number;
  yawShiftX?: number;
  eyeWidthScale?: number;
  noseLengthScale?: number;
  mouthWidthScale?: number;
  jawWidthScale?: number;
}): Point2D[] {
  const scale = overrides?.scale ?? 1;
  const offsetX = overrides?.offsetX ?? 100;
  const offsetY = overrides?.offsetY ?? 100;
  const rotateRad = ((overrides?.rotateDeg ?? 0) * Math.PI) / 180;
  const yawShiftX = overrides?.yawShiftX ?? 0;
  const eyeWidthScale = overrides?.eyeWidthScale ?? 1;
  const noseLengthScale = overrides?.noseLengthScale ?? 1;
  const mouthWidthScale = overrides?.mouthWidthScale ?? 1;
  const jawWidthScale = overrides?.jawWidthScale ?? 1;

  const pts: Point2D[] = Array.from({ length: 68 }, () => ({ x: 0, y: 0 }));

  // Jawline 0..16
  const jawCoords: Array<[number, number]> = [
    [-50, -5], [-49, 10], [-46, 24], [-41, 36], [-34, 47], [-25, 56], [-15, 62], [-7, 66],
    [0, 68],
    [7, 66], [15, 62], [25, 56], [34, 47], [41, 36], [46, 24], [49, 10], [50, -5],
  ];
  jawCoords.forEach(([x, y], idx) => {
    pts[idx] = { x: x * jawWidthScale, y };
  });

  // Eyebrows 17..26
  for (let i = 0; i < 5; i++) {
    pts[17 + i] = { x: -34 + i * 5.5, y: -22 - (i === 2 ? 3 : 0) };
    pts[22 + i] = { x: 12 + i * 5.5, y: -22 - (i === 2 ? 3 : 0) };
  }

  // Nose 27..35
  pts[27] = { x: yawShiftX, y: -12 };
  pts[28] = { x: yawShiftX, y: -2 * noseLengthScale };
  pts[29] = { x: yawShiftX, y: 8 * noseLengthScale };
  pts[30] = { x: yawShiftX, y: 17 * noseLengthScale };
  pts[31] = { x: -9 + yawShiftX, y: 20 * noseLengthScale };
  pts[32] = { x: -4 + yawShiftX, y: 22 * noseLengthScale };
  pts[33] = { x: yawShiftX, y: 23 * noseLengthScale };
  pts[34] = { x: 4 + yawShiftX, y: 22 * noseLengthScale };
  pts[35] = { x: 9 + yawShiftX, y: 20 * noseLengthScale };

  // Left eye 36..41 centered at (-22, -8)
  const ew = 8 * eyeWidthScale;
  pts[36] = { x: -22 - ew, y: -8 };
  pts[37] = { x: -22 - ew * 0.4, y: -11 };
  pts[38] = { x: -22 + ew * 0.4, y: -11 };
  pts[39] = { x: -22 + ew, y: -8 };
  pts[40] = { x: -22 + ew * 0.4, y: -5 };
  pts[41] = { x: -22 - ew * 0.4, y: -5 };

  // Right eye 42..47 centered at (22, -8)
  pts[42] = { x: 22 - ew, y: -8 };
  pts[43] = { x: 22 - ew * 0.4, y: -11 };
  pts[44] = { x: 22 + ew * 0.4, y: -11 };
  pts[45] = { x: 22 + ew, y: -8 };
  pts[46] = { x: 22 + ew * 0.4, y: -5 };
  pts[47] = { x: 22 - ew * 0.4, y: -5 };

  // Mouth 48..67
  const mw = 18 * mouthWidthScale;
  pts[48] = { x: -mw, y: 40 };
  pts[49] = { x: -mw * 0.6, y: 37 };
  pts[50] = { x: -mw * 0.25, y: 36 };
  pts[51] = { x: 0, y: 37 };
  pts[52] = { x: mw * 0.25, y: 36 };
  pts[53] = { x: mw * 0.6, y: 37 };
  pts[54] = { x: mw, y: 40 };
  pts[55] = { x: mw * 0.6, y: 44 };
  pts[56] = { x: mw * 0.25, y: 46 };
  pts[57] = { x: 0, y: 46 };
  pts[58] = { x: -mw * 0.25, y: 46 };
  pts[59] = { x: -mw * 0.6, y: 44 };
  for (let i = 60; i < 68; i++) {
    pts[i] = { x: 0, y: 41 };
  }

  const cosR = Math.cos(rotateRad);
  const sinR = Math.sin(rotateRad);
  return pts.map(p => ({
    x: (p.x * cosR - p.y * sinR) * scale + offsetX,
    y: (p.x * sinR + p.y * cosR) * scale + offsetY,
  }));
}

/**
 * Generates a deterministic unit-ish 128-D descriptor and perturbs it to achieve a target Euclidean distance.
 */
function makeBaseDescriptor(seed = 1): Float32Array {
  const arr = new Float32Array(128);
  for (let i = 0; i < 128; i++) {
    arr[i] = Math.sin((i + 1) * seed * 1.37) + 0.5 * Math.cos((i + 3) * seed * 0.73);
  }
  return l2NormalizeDescriptor(arr);
}

function makeDescriptorAtDistance(base: Float32Array, targetDistance: number, salt = 17): Float32Array {
  const noise = new Float32Array(128);
  for (let i = 0; i < 128; i++) {
    noise[i] = Math.cos((i + 5) * salt * 2.13) - Math.sin((i + 2) * salt * 0.91);
  }
  // Orthogonalize noise against base so we hit exact target distance cleanly
  let dot = 0;
  for (let i = 0; i < 128; i++) dot += noise[i] * base[i];
  for (let i = 0; i < 128; i++) noise[i] -= dot * base[i];
  const unitNoise = l2NormalizeDescriptor(noise);

  // On unit hypersphere: ||base - (cos*base + sin*unitNoise)|| = 2 * sin(theta/2) = targetDistance
  const clampedD = Math.min(1.99, Math.max(0, targetDistance));
  const cosTheta = 1 - (clampedD * clampedD) / 2;
  const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
  const out = new Float32Array(128);
  for (let i = 0; i < 128; i++) {
    out[i] = cosTheta * base[i] + sinTheta * unitNoise[i];
  }
  return out;
}

function makeExtractedFeatures(
  descriptor: Float32Array,
  landmarks68: Point2D[],
  detectionScore = 0.92,
  variantLabel: ExtractedFaceFeatures['variantLabel'] = 'live'
): ExtractedFaceFeatures {
  return {
    descriptor,
    landmarks68,
    geometry: extractFaceGeometryFeatures(landmarks68),
    pose: computeFacePoseMetrics(landmarks68, detectionScore),
    detectionScore,
    box: { x: 40, y: 40, width: 140, height: 160 },
    variantLabel,
  };
}

test('68-point facial landmark geometry is invariant to scale, translation, and head roll', () => {
  const canonical = buildSyntheticLandmarks68();
  const transformed = buildSyntheticLandmarks68({
    scale: 2.4,
    offsetX: 380,
    offsetY: 215,
    rotateDeg: 11,
  });

  const geoA = extractFaceGeometryFeatures(canonical);
  const geoB = extractFaceGeometryFeatures(transformed);
  const result = compareFaceGeometry(geoA, geoB);

  assert.ok(result.similarity >= 0.99, `Expected near-1.0 geometry similarity, got ${result.similarity}`);
  assert.equal(result.regionScores.eyes, 100);
  assert.equal(result.regionScores.nose, 100);
  assert.equal(result.regionScores.jawline, 100);
});

test('computeFacePoseMetrics distinguishes frontal faces from turned or tilted faces', () => {
  const frontal = computeFacePoseMetrics(buildSyntheticLandmarks68(), 0.92);
  assert.equal(frontal.isFrontal, true);
  assert.ok(frontal.qualityScore >= 0.85);

  const turned = computeFacePoseMetrics(buildSyntheticLandmarks68({ yawShiftX: 20 }), 0.92);
  assert.equal(turned.isFrontal, false);

  const tilted = computeFacePoseMetrics(buildSyntheticLandmarks68({ rotateDeg: 28 }), 0.92);
  assert.equal(tilted.isFrontal, false);
});

test('evaluateBiometricFaceMatch accepts same student with high confidence across multi-frame webcam capture', () => {
  const regDesc = makeBaseDescriptor(3);
  const regLandmarks = buildSyntheticLandmarks68();
  const regFeatures = makeExtractedFeatures(regDesc, regLandmarks, 0.95, 'canonical');

  const liveFrames = [
    makeExtractedFeatures(
      makeDescriptorAtDistance(regDesc, 0.41, 11),
      buildSyntheticLandmarks68({ scale: 1.3, rotateDeg: 3, mouthWidthScale: 1.04 }),
      0.91
    ),
    makeExtractedFeatures(
      makeDescriptorAtDistance(regDesc, 0.38, 19),
      buildSyntheticLandmarks68({ scale: 1.28, rotateDeg: -2, noseLengthScale: 0.98 }),
      0.93
    ),
    makeExtractedFeatures(
      makeDescriptorAtDistance(regDesc, 0.43, 29),
      buildSyntheticLandmarks68({ scale: 1.32, rotateDeg: 1 }),
      0.90
    ),
  ];

  const result = evaluateBiometricFaceMatch([regFeatures], liveFrames);
  assert.equal(result.isMatch, true);
  assert.ok(result.confidencePercent >= 85, `Expected >= 85% confidence, got ${result.confidencePercent}`);
  assert.ok(result.centroidDistance < 0.40, `Multi-frame centroid should reduce noise, got ${result.centroidDistance}`);
  assert.equal(result.frontalFramesUsed, 3);
  assert.equal(result.featureChecks.every(c => c.passed), true);
});

test('evaluateBiometricFaceMatch strictly rejects a different person (impostor at d=0.63 that old 0.72 threshold wrongly accepted)', () => {
  const regDesc = makeBaseDescriptor(5);
  const regFeatures = makeExtractedFeatures(regDesc, buildSyntheticLandmarks68(), 0.94, 'canonical');

  // Impostor has their own distinct identity embedding at d=0.64 from registered student,
  // with slight natural webcam jitter across frames
  const impostorIdentity = makeDescriptorAtDistance(regDesc, 0.64, 7);
  const impostorFrames = [
    makeExtractedFeatures(
      makeDescriptorAtDistance(impostorIdentity, 0.06, 13),
      buildSyntheticLandmarks68({ eyeWidthScale: 1.22, noseLengthScale: 0.82, jawWidthScale: 1.18 }),
      0.91
    ),
    makeExtractedFeatures(
      makeDescriptorAtDistance(impostorIdentity, 0.07, 17),
      buildSyntheticLandmarks68({ eyeWidthScale: 1.21, noseLengthScale: 0.83, jawWidthScale: 1.17 }),
      0.90
    ),
  ];

  const result = evaluateBiometricFaceMatch([regFeatures], impostorFrames);
  assert.equal(result.isMatch, false);
  assert.ok(result.centroidDistance > 0.54, `Expected centroidDistance > 0.54, got ${result.centroidDistance}`);
  assert.equal(result.featureChecks[0].passed, false);
});

test('evaluateBiometricFaceMatch rejects borderline embedding when 68-point facial geometry does not match', () => {
  const regDesc = makeBaseDescriptor(9);
  const regFeatures = makeExtractedFeatures(regDesc, buildSyntheticLandmarks68(), 0.95, 'canonical');

  const mismatchedGeometryFrames = [
    makeExtractedFeatures(
      makeDescriptorAtDistance(regDesc, 0.51, 31),
      buildSyntheticLandmarks68({
        eyeWidthScale: 0.55,
        noseLengthScale: 1.55,
        mouthWidthScale: 1.65,
        jawWidthScale: 0.68,
      }),
      0.92
    ),
  ];

  const result = evaluateBiometricFaceMatch([regFeatures], mismatchedGeometryFrames);
  assert.equal(result.isMatch, false);
  assert.equal(result.featureChecks[2].passed, false);
  assert.ok(result.reason.includes('Facial structure proportions'));
});

test('evaluateBiometricFaceMatch filters out non-frontal frames when clean frontal frames exist', () => {
  const regDesc = makeBaseDescriptor(12);
  const regFeatures = makeExtractedFeatures(regDesc, buildSyntheticLandmarks68(), 0.95, 'canonical');

  const liveFrames = [
    // Bad mid-turn frame (turned left, noisy distance 0.68)
    makeExtractedFeatures(
      makeDescriptorAtDistance(regDesc, 0.68, 41),
      buildSyntheticLandmarks68({ yawShiftX: 22 }),
      0.84
    ),
    // Two clean frontal frames
    makeExtractedFeatures(
      makeDescriptorAtDistance(regDesc, 0.42, 43),
      buildSyntheticLandmarks68({ rotateDeg: 2 }),
      0.93
    ),
    makeExtractedFeatures(
      makeDescriptorAtDistance(regDesc, 0.44, 47),
      buildSyntheticLandmarks68({ rotateDeg: -1 }),
      0.92
    ),
  ];

  const result = evaluateBiometricFaceMatch([regFeatures], liveFrames);
  assert.equal(result.isMatch, true);
  assert.equal(result.framesEvaluated, 3);
  assert.equal(result.frontalFramesUsed, 2);
  assert.ok(result.centroidDistance < 0.44);
});

test('evaluateBiometricFaceMatch supports multi-variant registered features (e.g. mirrored front-camera alignment)', () => {
  const canonicalDesc = makeBaseDescriptor(21);
  const mirroredDesc = makeDescriptorAtDistance(canonicalDesc, 0.22, 53);

  const canonicalReg = makeExtractedFeatures(canonicalDesc, buildSyntheticLandmarks68(), 0.95, 'canonical');
  const mirroredReg = makeExtractedFeatures(mirroredDesc, buildSyntheticLandmarks68(), 0.95, 'mirrored');

  // Live front-camera frame aligns closely with the mirrored reference
  const liveFrames = [
    makeExtractedFeatures(
      makeDescriptorAtDistance(mirroredDesc, 0.39, 59),
      buildSyntheticLandmarks68(),
      0.93
    ),
  ];

  const result = evaluateBiometricFaceMatch([canonicalReg, mirroredReg], liveFrames);
  assert.equal(result.isMatch, true);
  assert.ok(result.centroidDistance <= 0.40);
});

test('descriptor math helpers compute exact Euclidean distance, cosine similarity, and norm-preserving average', () => {
  const a = new Float32Array([1, 0, 0, 0]);
  const b = new Float32Array([0, 1, 0, 0]);
  assert.ok(Math.abs(computeEuclideanDistance(a, b) - Math.SQRT2) < 1e-6);
  assert.ok(Math.abs(computeCosineSimilarity(a, b) - 0) < 1e-6);
  assert.ok(Math.abs(computeCosineSimilarity(a, a) - 1) < 1e-6);

  const avg = averageDescriptors([a, b]);
  const expected = Math.SQRT1_2;
  assert.ok(Math.abs(avg[0] - expected) < 1e-5);
  assert.ok(Math.abs(avg[1] - expected) < 1e-5);
  assert.ok(Math.abs(Math.hypot(avg[0], avg[1]) - 1) < 1e-5);
});
