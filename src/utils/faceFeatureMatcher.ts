export interface Point2D {
  x: number;
  y: number;
}

export interface FaceBoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FaceGeometryFeatures {
  interOcularToFaceWidth: number;
  leftEyeWidthToInterOcular: number;
  rightEyeWidthToInterOcular: number;
  eyeAspectSymmetry: number;
  noseLengthToFaceHeight: number;
  noseWidthToInterOcular: number;
  mouthWidthToInterOcular: number;
  mouthWidthToJawWidth: number;
  noseToMouthToFaceHeight: number;
  mouthToChinToFaceHeight: number;
  browToEyeToInterOcular: number;
  cheekToJawRatio: number;
  chinTaperRatio: number;
}

export interface FacePoseMetrics {
  yawRatio: number;
  rollDegrees: number;
  isFrontal: boolean;
  qualityScore: number; // 0..1
}

export interface ExtractedFaceFeatures {
  descriptor: Float32Array;
  landmarks68: Point2D[];
  geometry: FaceGeometryFeatures;
  pose: FacePoseMetrics;
  detectionScore: number;
  box: FaceBoundingBox;
  variantLabel?: 'canonical' | 'mirrored' | 'normalized' | 'live';
}

export interface FaceMatchThresholds {
  strongEuclideanDistance: number;
  maxCentroidDistance: number;
  maxBestDistance: number;
  maxMedianDistance: number;
  minCosineSimilarity: number;
  minGeometrySimilarity: number;
  relaxedGeometryForStrongIdentity: number;
  minCompositeScore: number;
}

export const FACE_MATCH_THRESHOLDS: FaceMatchThresholds = {
  strongEuclideanDistance: 0.46,
  maxCentroidDistance: 0.54,
  maxBestDistance: 0.52,
  maxMedianDistance: 0.56,
  minCosineSimilarity: 0.82,
  minGeometrySimilarity: 0.72,
  relaxedGeometryForStrongIdentity: 0.66,
  minCompositeScore: 74,
};

export interface FeatureCheckItem {
  label: string;
  scorePercent: number;
  passed: boolean;
  detail: string;
}

export interface GeometryComparisonBreakdown {
  similarity: number; // 0..1
  regionScores: {
    eyes: number;
    nose: number;
    mouth: number;
    jawline: number;
  };
}

export interface FeatureComparisonResult {
  isMatch: boolean;
  confidencePercent: number;
  identitySimilarityPercent: number;
  cosineSimilarityPercent: number;
  geometrySimilarityPercent: number;
  centroidDistance: number;
  bestDistance: number;
  medianDistance: number;
  cosineSimilarity: number;
  framesEvaluated: number;
  frontalFramesUsed: number;
  regionScores: {
    eyes: number;
    nose: number;
    mouth: number;
    jawline: number;
  };
  reason: string;
  featureChecks: FeatureCheckItem[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function midpoint(a: Point2D, b: Point2D): Point2D {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function centroid(points: Point2D[]): Point2D {
  if (points.length === 0) return { x: 0, y: 0 };
  let sx = 0;
  let sy = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / points.length, y: sy / points.length };
}

/**
 * L2-normalizes a 128-D face embedding descriptor to unit length.
 */
export function l2NormalizeDescriptor(descriptor: ArrayLike<number>): Float32Array {
  const out = new Float32Array(descriptor.length);
  let sumSq = 0;
  for (let i = 0; i < descriptor.length; i++) {
    const v = descriptor[i] || 0;
    sumSq += v * v;
  }
  const norm = Math.sqrt(sumSq);
  if (norm <= 1e-12) return out;
  for (let i = 0; i < descriptor.length; i++) {
    out[i] = (descriptor[i] || 0) / norm;
  }
  return out;
}

/**
 * Computes standard Euclidean distance between two face embedding descriptors.
 */
export function computeEuclideanDistance(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return Number.POSITIVE_INFINITY;
  let sumSq = 0;
  for (let i = 0; i < len; i++) {
    const diff = (a[i] || 0) - (b[i] || 0);
    sumSq += diff * diff;
  }
  return Math.sqrt(sumSq);
}

/**
 * Computes cosine similarity in [-1, 1] between two face embedding descriptors.
 */
export function computeCosineSimilarity(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    const av = a[i] || 0;
    const bv = b[i] || 0;
    dot += av * bv;
    normA += av * av;
    normB += bv * bv;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom <= 1e-12) return 0;
  return clamp(dot / denom, -1, 1);
}

/**
 * Averages multiple face descriptors while preserving the mean L2 norm so
 * random frame jitter is denoised without hypersphere norm shrinkage.
 */
export function averageDescriptors(descriptors: Array<ArrayLike<number>>): Float32Array {
  if (descriptors.length === 0) return new Float32Array(0);
  const len = descriptors[0].length;
  const mean = new Float32Array(len);
  let meanNorm = 0;

  for (const desc of descriptors) {
    let normSq = 0;
    for (let i = 0; i < len; i++) {
      const v = desc[i] || 0;
      mean[i] += v;
      normSq += v * v;
    }
    meanNorm += Math.sqrt(normSq);
  }

  const inv = 1 / descriptors.length;
  meanNorm *= inv;

  let resultNormSq = 0;
  for (let i = 0; i < len; i++) {
    mean[i] *= inv;
    resultNormSq += mean[i] * mean[i];
  }

  const resultNorm = Math.sqrt(resultNormSq);
  if (resultNorm > 1e-12 && meanNorm > 1e-12) {
    const scale = meanNorm / resultNorm;
    for (let i = 0; i < len; i++) {
      mean[i] *= scale;
    }
  }

  return mean;
}

/**
 * Computes pose alignment (yaw symmetry and roll angle) and frame quality from 68 landmarks.
 */
export function computeFacePoseMetrics(
  landmarks68: Point2D[],
  detectionScore = 0.8
): FacePoseMetrics {
  if (!landmarks68 || landmarks68.length < 68) {
    return {
      yawRatio: 1,
      rollDegrees: 0,
      isFrontal: false,
      qualityScore: 0,
    };
  }

  const leftEyeCenter = centroid(landmarks68.slice(36, 42));
  const rightEyeCenter = centroid(landmarks68.slice(42, 48));
  const dx = rightEyeCenter.x - leftEyeCenter.x;
  const dy = rightEyeCenter.y - leftEyeCenter.y;
  const rollRadians = Math.atan2(dy, dx);
  const rollDegrees = Math.abs((rollRadians * 180) / Math.PI);

  // Measure yaw using perpendicular projection along the eye axis (rotation-invariant)
  const cosR = Math.cos(-rollRadians);
  const sinR = Math.sin(-rollRadians);
  const rotateX = (p: Point2D) => p.x * cosR - p.y * sinR;

  const noseTipX = rotateX(landmarks68[30]);
  const leftJawX = rotateX(landmarks68[0]);
  const rightJawX = rotateX(landmarks68[16]);

  const leftDist = Math.abs(noseTipX - leftJawX);
  const rightDist = Math.abs(rightJawX - noseTipX);
  const yawRatio = leftDist / Math.max(1e-3, rightDist);

  const yawDeviation = Math.abs(Math.log(Math.max(0.2, Math.min(5, yawRatio))));
  const yawScore = clamp(1 - yawDeviation / 0.55, 0, 1);
  const rollScore = clamp(1 - rollDegrees / 25, 0, 1);
  const detScore = clamp(detectionScore, 0, 1);

  const isFrontal = yawRatio >= 0.72 && yawRatio <= 1.38 && rollDegrees <= 18 && detScore >= 0.45;
  const qualityScore = Number((detScore * 0.4 + yawScore * 0.4 + rollScore * 0.2).toFixed(3));

  return {
    yawRatio: Number(yawRatio.toFixed(3)),
    rollDegrees: Number(rollDegrees.toFixed(1)),
    isFrontal,
    qualityScore,
  };
}

/**
 * Extracts scale-, translation-, and rotation-invariant facial geometry ratios from 68 landmarks.
 */
export function extractFaceGeometryFeatures(landmarks68: Point2D[]): FaceGeometryFeatures {
  if (!landmarks68 || landmarks68.length < 68) {
    return {
      interOcularToFaceWidth: 0,
      leftEyeWidthToInterOcular: 0,
      rightEyeWidthToInterOcular: 0,
      eyeAspectSymmetry: 0,
      noseLengthToFaceHeight: 0,
      noseWidthToInterOcular: 0,
      mouthWidthToInterOcular: 0,
      mouthWidthToJawWidth: 0,
      noseToMouthToFaceHeight: 0,
      mouthToChinToFaceHeight: 0,
      browToEyeToInterOcular: 0,
      cheekToJawRatio: 0,
      chinTaperRatio: 0,
    };
  }

  const leftEyeCenter = centroid(landmarks68.slice(36, 42));
  const rightEyeCenter = centroid(landmarks68.slice(42, 48));
  const eyeMid = midpoint(leftEyeCenter, rightEyeCenter);

  const interOcular = Math.max(1e-3, dist(leftEyeCenter, rightEyeCenter));
  const faceWidth = Math.max(1e-3, dist(landmarks68[0], landmarks68[16]));
  const cheekWidth = Math.max(1e-3, dist(landmarks68[2], landmarks68[14]));
  const midJawWidth = Math.max(1e-3, dist(landmarks68[4], landmarks68[12]));
  const lowerJawWidth = Math.max(1e-3, dist(landmarks68[6], landmarks68[10]));

  const chin = landmarks68[8];
  const noseBridge = landmarks68[27];
  const noseTip = landmarks68[30];
  const noseBottom = landmarks68[33];
  const noseLeft = landmarks68[31];
  const noseRight = landmarks68[35];

  const faceHeight = Math.max(1e-3, dist(eyeMid, chin));

  const leftEyeWidth = dist(landmarks68[36], landmarks68[39]);
  const rightEyeWidth = dist(landmarks68[42], landmarks68[45]);
  const leftEyeHeight = (dist(landmarks68[37], landmarks68[41]) + dist(landmarks68[38], landmarks68[40])) / 2;
  const rightEyeHeight = (dist(landmarks68[43], landmarks68[47]) + dist(landmarks68[44], landmarks68[46])) / 2;
  const leftEar = leftEyeHeight / Math.max(1e-3, leftEyeWidth);
  const rightEar = rightEyeHeight / Math.max(1e-3, rightEyeWidth);

  const noseLength = dist(noseBridge, noseTip);
  const noseWidth = dist(noseLeft, noseRight);

  const mouthLeft = landmarks68[48];
  const mouthRight = landmarks68[54];
  const mouthCenter = midpoint(landmarks68[51], landmarks68[57]);
  const mouthWidth = dist(mouthLeft, mouthRight);

  const leftBrowMid = landmarks68[19];
  const rightBrowMid = landmarks68[24];
  const browToEye = (dist(leftBrowMid, leftEyeCenter) + dist(rightBrowMid, rightEyeCenter)) / 2;

  return {
    interOcularToFaceWidth: interOcular / faceWidth,
    leftEyeWidthToInterOcular: leftEyeWidth / interOcular,
    rightEyeWidthToInterOcular: rightEyeWidth / interOcular,
    eyeAspectSymmetry: (leftEar + rightEar) / 2,
    noseLengthToFaceHeight: noseLength / faceHeight,
    noseWidthToInterOcular: noseWidth / interOcular,
    mouthWidthToInterOcular: mouthWidth / interOcular,
    mouthWidthToJawWidth: mouthWidth / midJawWidth,
    noseToMouthToFaceHeight: dist(noseBottom, mouthCenter) / faceHeight,
    mouthToChinToFaceHeight: dist(mouthCenter, chin) / faceHeight,
    browToEyeToInterOcular: browToEye / interOcular,
    cheekToJawRatio: midJawWidth / cheekWidth,
    chinTaperRatio: lowerJawWidth / midJawWidth,
  };
}

function ratioSimilarity(a: number, b: number, tolerance: number): number {
  if (a <= 0 || b <= 0) return 0;
  const relDiff = Math.abs(a - b) / Math.max(1e-4, (a + b) / 2);
  return clamp(1 - relDiff / tolerance, 0, 1);
}

/**
 * Compares 68-point facial landmark geometry ratios between registered and live images.
 */
export function compareFaceGeometry(
  reg: FaceGeometryFeatures,
  live: FaceGeometryFeatures
): GeometryComparisonBreakdown {
  const eyes =
    (ratioSimilarity(reg.interOcularToFaceWidth, live.interOcularToFaceWidth, 0.28) * 0.35 +
      ratioSimilarity(reg.leftEyeWidthToInterOcular, live.leftEyeWidthToInterOcular, 0.32) * 0.2 +
      ratioSimilarity(reg.rightEyeWidthToInterOcular, live.rightEyeWidthToInterOcular, 0.32) * 0.2 +
      ratioSimilarity(reg.browToEyeToInterOcular, live.browToEyeToInterOcular, 0.38) * 0.25);

  const nose =
    (ratioSimilarity(reg.noseLengthToFaceHeight, live.noseLengthToFaceHeight, 0.30) * 0.5 +
      ratioSimilarity(reg.noseWidthToInterOcular, live.noseWidthToInterOcular, 0.32) * 0.5);

  const mouth =
    (ratioSimilarity(reg.mouthWidthToInterOcular, live.mouthWidthToInterOcular, 0.35) * 0.4 +
      ratioSimilarity(reg.mouthWidthToJawWidth, live.mouthWidthToJawWidth, 0.35) * 0.2 +
      ratioSimilarity(reg.noseToMouthToFaceHeight, live.noseToMouthToFaceHeight, 0.40) * 0.2 +
      ratioSimilarity(reg.mouthToChinToFaceHeight, live.mouthToChinToFaceHeight, 0.36) * 0.2);

  const jawline =
    (ratioSimilarity(reg.cheekToJawRatio, live.cheekToJawRatio, 0.25) * 0.55 +
      ratioSimilarity(reg.chinTaperRatio, live.chinTaperRatio, 0.28) * 0.45);

  const similarity = clamp(eyes * 0.32 + nose * 0.26 + mouth * 0.18 + jawline * 0.24, 0, 1);

  return {
    similarity: Number(similarity.toFixed(4)),
    regionScores: {
      eyes: Math.round(eyes * 100),
      nose: Math.round(nose * 100),
      mouth: Math.round(mouth * 100),
      jawline: Math.round(jawline * 100),
    },
  };
}

/**
 * Maps Euclidean distance on 128-D face embeddings to an intuitive 0-100% identity score.
 * 0.25 -> ~98%, 0.42 -> ~87%, 0.52 -> ~77%, 0.58 -> ~66%, 0.70+ -> <45%
 */
export function euclideanDistanceToScorePercent(distance: number): number {
  if (!Number.isFinite(distance)) return 0;
  // Smooth calibrated sigmoid centered around 0.57
  const normalized = 1 / (1 + Math.exp((distance - 0.59) * 11.5));
  return Math.round(clamp(normalized * 100, 0, 100));
}

/**
 * Maps cosine similarity to a 0-100% alignment score.
 */
export function cosineSimilarityToScorePercent(cosine: number): number {
  if (!Number.isFinite(cosine)) return 0;
  // 0.65 -> 0%, 0.83 -> ~60%, 0.90 -> ~83%, 0.96+ -> 100%
  const scaled = (cosine - 0.65) / (0.95 - 0.65);
  return Math.round(clamp(scaled * 100, 0, 100));
}

/**
 * Evaluates biometric face match by fusing multi-frame 128-D deep identity embeddings,
 * cosine vector alignment, and 68-point facial landmark geometry across both images.
 */
export function evaluateBiometricFaceMatch(
  registeredVariants: ExtractedFaceFeatures[],
  liveFrames: ExtractedFaceFeatures[],
  customThresholds?: Partial<FaceMatchThresholds>
): FeatureComparisonResult {
  const t: FaceMatchThresholds = { ...FACE_MATCH_THRESHOLDS, ...customThresholds };

  if (!registeredVariants.length || !liveFrames.length) {
    return {
      isMatch: false,
      confidencePercent: 0,
      identitySimilarityPercent: 0,
      cosineSimilarityPercent: 0,
      geometrySimilarityPercent: 0,
      centroidDistance: Number.POSITIVE_INFINITY,
      bestDistance: Number.POSITIVE_INFINITY,
      medianDistance: Number.POSITIVE_INFINITY,
      cosineSimilarity: 0,
      framesEvaluated: liveFrames.length,
      frontalFramesUsed: 0,
      regionScores: { eyes: 0, nose: 0, mouth: 0, jawline: 0 },
      reason: 'Could not extract facial features from both images.',
      featureChecks: [
        { label: 'Deep Identity (128-D)', scorePercent: 0, passed: false, detail: 'Missing features' },
        { label: 'Vector Alignment (Cosine)', scorePercent: 0, passed: false, detail: 'Missing features' },
        { label: 'Facial Geometry (68-pt)', scorePercent: 0, passed: false, detail: 'Missing features' },
      ],
    };
  }

  // Prefer frontal, high-quality live frames; fall back to highest-quality available frames if needed
  const frontalFrames = liveFrames.filter(f => f.pose.isFrontal);
  const selectedFrames =
    frontalFrames.length > 0
      ? [...frontalFrames].sort((a, b) => b.pose.qualityScore - a.pose.qualityScore)
      : [...liveFrames].sort((a, b) => b.pose.qualityScore - a.pose.qualityScore).slice(0, 3);

  const liveCentroidDescriptor = averageDescriptors(selectedFrames.map(f => f.descriptor));

  // Evaluate against each registered photo variant (canonical, contrast-normalized, mirrored)
  // and select the best-aligned variant (handles front-camera mirror orientation & lighting differences)
  let bestVariantResult: {
    variant: ExtractedFaceFeatures;
    centroidDistance: number;
    cosineSimilarity: number;
    frameDistances: number[];
    geometry: GeometryComparisonBreakdown;
  } | null = null;

  for (const variant of registeredVariants) {
    const centroidDistance = computeEuclideanDistance(variant.descriptor, liveCentroidDescriptor);
    const cosineSimilarity = computeCosineSimilarity(variant.descriptor, liveCentroidDescriptor);
    const frameDistances = selectedFrames
      .map(frame => computeEuclideanDistance(variant.descriptor, frame.descriptor))
      .sort((a, b) => a - b);

    // Compare geometry against the most frontal live frame (or average top frontal frames)
    const geoComparisons = selectedFrames.map(frame => compareFaceGeometry(variant.geometry, frame.geometry));
    geoComparisons.sort((a, b) => b.similarity - a.similarity);
    const medianGeo = geoComparisons[Math.floor(geoComparisons.length / 2)];
    const avgGeoSim =
      geoComparisons.reduce((acc, g) => acc + g.similarity, 0) / Math.max(1, geoComparisons.length);
    const blendedGeometry: GeometryComparisonBreakdown = {
      similarity: Number(Math.max(medianGeo.similarity, avgGeoSim).toFixed(4)),
      regionScores: medianGeo.regionScores,
    };

    if (!bestVariantResult || centroidDistance < bestVariantResult.centroidDistance) {
      bestVariantResult = {
        variant,
        centroidDistance,
        cosineSimilarity,
        frameDistances,
        geometry: blendedGeometry,
      };
    }
  }

  const chosen = bestVariantResult!;
  const bestDistance = chosen.frameDistances[0];
  const medianDistance = chosen.frameDistances[Math.floor(chosen.frameDistances.length / 2)];
  const centroidDistance = Number(chosen.centroidDistance.toFixed(4));
  const cosineSimilarity = Number(chosen.cosineSimilarity.toFixed(4));
  const geometrySimilarity = chosen.geometry.similarity;

  const identitySimilarityPercent = euclideanDistanceToScorePercent(centroidDistance);
  const cosineSimilarityPercent = cosineSimilarityToScorePercent(cosineSimilarity);
  const geometrySimilarityPercent = Math.round(geometrySimilarity * 100);

  // Weighted composite biometric confidence
  const confidencePercent = Math.round(
    clamp(
      identitySimilarityPercent * 0.65 +
        cosineSimilarityPercent * 0.2 +
        geometrySimilarityPercent * 0.15,
      0,
      100
    )
  );

  // Strict multi-feature verification decision:
  // 1. Deep 128-D embedding centroid & median consensus must be within calibrated bounds
  const identityPassed =
    centroidDistance <= t.maxCentroidDistance &&
    medianDistance <= t.maxMedianDistance &&
    (selectedFrames.length === 1 || bestDistance <= t.maxBestDistance);

  // 2. Cosine vector alignment must confirm same angular identity subspace
  const cosinePassed = cosineSimilarity >= t.minCosineSimilarity;

  // 3. 68-point facial geometry must match (slightly relaxed only when 128-D identity is very strong,
  //    to tolerate subtle smile/expression differences without allowing impostors)
  const isStrongIdentity = centroidDistance <= t.strongEuclideanDistance && cosineSimilarity >= 0.86;
  const requiredGeometry = isStrongIdentity
    ? t.relaxedGeometryForStrongIdentity
    : t.minGeometrySimilarity;
  const geometryPassed = geometrySimilarity >= requiredGeometry;

  const compositePassed = confidencePercent >= t.minCompositeScore;

  const isMatch = identityPassed && cosinePassed && geometryPassed && compositePassed;

  let reason: string;
  if (isMatch) {
    reason = `High-confidence biometric match (${confidencePercent}% overall · 128-D distance ${centroidDistance.toFixed(2)} · 68-pt geometry ${geometrySimilarityPercent}%).`;
  } else if (!identityPassed || !cosinePassed) {
    reason = `Facial identity features do not match the registered photo (128-D distance ${centroidDistance.toFixed(2)} > ${t.maxCentroidDistance.toFixed(2)}, cosine ${(cosineSimilarity * 100).toFixed(0)}%).`;
  } else if (!geometryPassed) {
    reason = `Facial structure proportions (eyes, nose, mouth, jawline) differ too significantly (${geometrySimilarityPercent}% < ${Math.round(requiredGeometry * 100)}%).`;
  } else {
    reason = `Combined facial feature confidence (${confidencePercent}%) is below the required ${t.minCompositeScore}% threshold.`;
  }

  const featureChecks: FeatureCheckItem[] = [
    {
      label: 'Deep Identity (128-D)',
      scorePercent: identitySimilarityPercent,
      passed: identityPassed,
      detail: `Dist ${centroidDistance.toFixed(2)} (≤ ${t.maxCentroidDistance.toFixed(2)})`,
    },
    {
      label: 'Vector Alignment (Cosine)',
      scorePercent: cosineSimilarityPercent,
      passed: cosinePassed,
      detail: `${(cosineSimilarity * 100).toFixed(1)}% cosine`,
    },
    {
      label: 'Facial Geometry (68-pt)',
      scorePercent: geometrySimilarityPercent,
      passed: geometryPassed,
      detail: `Eyes ${chosen.geometry.regionScores.eyes}% · Nose ${chosen.geometry.regionScores.nose}% · Jaw ${chosen.geometry.regionScores.jawline}%`,
    },
  ];

  return {
    isMatch,
    confidencePercent,
    identitySimilarityPercent,
    cosineSimilarityPercent,
    geometrySimilarityPercent,
    centroidDistance,
    bestDistance: Number(bestDistance.toFixed(4)),
    medianDistance: Number(medianDistance.toFixed(4)),
    cosineSimilarity,
    framesEvaluated: liveFrames.length,
    frontalFramesUsed: frontalFrames.length,
    regionScores: chosen.geometry.regionScores,
    reason,
    featureChecks,
  };
}
