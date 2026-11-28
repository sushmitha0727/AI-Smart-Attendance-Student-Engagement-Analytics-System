import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAttendanceStats,
  calculateAttendanceRecovery,
  projectAttendanceScenario,
  calculateParticipationScore,
  evaluateEngagement,
  generateDynamicQrToken,
  validateAttendanceScan,
  DEFAULT_RUBRIC_WEIGHTS,
  calculateWeeklyParticipationTrends,
  evaluateStudentParticipationAlert,
  generateParticipationAlertNotice,
  checkAndGenerateParticipationAlerts,
  buildStudentSubjectRubricBreakdowns,
  computeFacePortraitCrop,
  MAX_FACE_MATCH_ATTEMPTS,
  FACE_MATCH_LOCKOUT_DURATION_MINUTES,
  FACE_MATCH_LOCKOUT_DURATION_MS,
  formatLockoutCountdown,
  evaluateFaceMatchLockout,
} from './academicCalculations';
import { AttendanceRecord, AttendanceSession, ParticipationScore, User, Subject, CodingTest, Quiz, Assignment } from '../types';
import {
  SEED_USERS,
  SEED_ATTENDANCE_RECORDS,
  SEED_ASSIGNMENT_SUBMISSIONS,
  SEED_QUIZ_ATTEMPTS,
  SEED_CODING_SUBMISSIONS,
  SEED_PARTICIPATION_ENTRIES,
  SEED_PARTICIPATION_SCORES,
  SEED_GROUP_PROJECTS,
} from '../data/seedData';

test('calculateAttendanceStats calculates correct percentages', () => {
  const records: AttendanceRecord[] = [
    { id: '1', sessionId: 's1', studentId: 'st1', subjectId: 'sub1', sectionId: 'sec1', date: '2026-10-01', status: 'Present', verificationType: 'Face+QR' },
    { id: '2', sessionId: 's2', studentId: 'st1', subjectId: 'sub1', sectionId: 'sec1', date: '2026-10-02', status: 'Present', verificationType: 'Face+QR' },
    { id: '3', sessionId: 's3', studentId: 'st1', subjectId: 'sub1', sectionId: 'sec1', date: '2026-10-03', status: 'Absent', verificationType: 'Manual Override' },
    { id: '4', sessionId: 's4', studentId: 'st1', subjectId: 'sub1', sectionId: 'sec1', date: '2026-10-04', status: 'Late', verificationType: 'Face+QR' },
  ];

  const stats = calculateAttendanceStats(records);
  assert.equal(stats.conducted, 4);
  assert.equal(stats.present, 3); // 2 Present + 1 Late
  assert.equal(stats.absent, 1);
  assert.equal(stats.percentage, 75.0);
});

test('calculateAttendanceRecovery calculates classes needed when below threshold', () => {
  // Conducted 20, Present 12 -> 60% attendance. Target is 75%.
  // (12 + X) / (20 + X) >= 0.75 => 12 + X >= 15 + 0.75X => 0.25X >= 3 => X >= 12.
  const recovery = calculateAttendanceRecovery(20, 12, 75);
  assert.equal(recovery.currentPercentage, 60.0);
  assert.equal(recovery.meetsThreshold, false);
  assert.equal(recovery.classesNeeded, 12);
  assert.equal(recovery.canMissClasses, 0);
});

test('calculateAttendanceRecovery calculates classes student can safely miss when above threshold', () => {
  // Conducted 20, Present 18 -> 90% attendance. Target is 75%.
  // 18 / (20 + M) >= 0.75 => 20 + M <= 24 => M <= 4.
  const recovery = calculateAttendanceRecovery(20, 18, 75);
  assert.equal(recovery.currentPercentage, 90.0);
  assert.equal(recovery.meetsThreshold, true);
  assert.equal(recovery.classesNeeded, 0);
  assert.equal(recovery.canMissClasses, 4);
});

test('projectAttendanceScenario accurately predicts future rate', () => {
  // Currently 10 / 15. Student attends 4 out of next 5 classes -> (10+4)/(15+5) = 14/20 = 70.0%
  const projected = projectAttendanceScenario(15, 10, 4, 5);
  assert.equal(projected, 70.0);
});

test('calculateParticipationScore out of 5 with standard weights', () => {
  const inputs = {
    assignmentNormalized: 1.0, // 1.0 * 1.0 = 1.0
    quizNormalized: 0.8,       // 0.8 * 1.0 = 0.8
    codingNormalized: 1.0,     // 1.0 * 1.5 = 1.5
    discussionNormalized: 0.5, // 0.5 * 1.0 = 0.5
    consistencyNormalized: 1.0,// 1.0 * 0.5 = 0.5
  };
  const result = calculateParticipationScore(inputs, {}, DEFAULT_RUBRIC_WEIGHTS);
  // Total expected = 1.0 + 0.8 + 1.5 + 0.5 + 0.5 = 4.30
  assert.equal(result.provisionalScore, 4.30);
  assert.equal(result.effectiveWeights.codingWeight, 1.5);
});

test('calculateParticipationScore redistributes weight when coding is marked Not Applicable', () => {
  // If coding (1.5) is marked N/A:
  // Remaining available sum = 1.0 + 1.0 + 1.0 + 0.5 = 3.5
  // Scale = 5.0 / 3.5 ~= 1.42857
  const inputs = {
    assignmentNormalized: 1.0,
    quizNormalized: 1.0,
    codingNormalized: 0.0, // Should be ignored because N/A
    discussionNormalized: 1.0,
    consistencyNormalized: 1.0,
  };
  const result = calculateParticipationScore(inputs, { coding: true }, DEFAULT_RUBRIC_WEIGHTS);

  // When all applicable components are 1.0, total provisional score must equal 5.0!
  assert.equal(result.provisionalScore, 5.0);
  assert.equal(result.effectiveWeights.codingWeight, 0);

  // Sum of effective weights should be exactly 5.0 (allowing tiny float precision)
  const sumWeights =
    result.effectiveWeights.assignmentWeight +
    result.effectiveWeights.quizWeight +
    result.effectiveWeights.discussionWeight +
    result.effectiveWeights.consistencyWeight;
  assert.ok(Math.abs(sumWeights - 5.0) < 0.05);
});

test('evaluateEngagement returns Insufficient evidence when activities < 3', () => {
  const res = evaluateEngagement({
    attendanceRate: 90,
    assignmentRate: 85,
    quizRate: 80,
    discussionPoints: 2,
    totalActivitiesOffered: 2, // Less than 3
    recentActivityTrendRatio: 1.0,
  });
  assert.equal(res.level, 'Insufficient evidence');
  assert.equal(res.confidence, 'Low');
  assert.ok(res.reasons[0].includes('Fewer than 3'));
});

test('evaluateEngagement computes High engagement with plain language reasons', () => {
  const res = evaluateEngagement({
    attendanceRate: 92,
    assignmentRate: 90,
    quizRate: 85,
    codingRate: 95,
    discussionPoints: 4,
    totalActivitiesOffered: 10,
    recentActivityTrendRatio: 1.2,
  });
  assert.equal(res.level, 'High');
  assert.equal(res.trend, 'Improving');
  assert.equal(res.confidence, 'High');
  assert.ok(res.reasons.some(r => r.includes('attendance record')));
  assert.ok(res.reasons.some(r => r.includes('assignment completion')));
});

test('validateAttendanceScan enforces window, QR freshness, duplicate, and section match', () => {
  const now = 1000000;
  const session: AttendanceSession = {
    id: 'sess-100',
    subjectId: 'sub-java',
    sectionId: 'sec-2a',
    facultyId: 'fac-ramesh',
    date: '2026-11-01',
    period: 1,
    room: 'Lab 402',
    scheduledStartTime: '09:00',
    sessionStartedAt: now,
    windowMinutes: 15,
    active: true,
    currentQrToken: '',
    qrGeneratedAt: now,
  };

  const currentQr = generateDynamicQrToken('sess-100', now);
  session.currentQrToken = currentQr.token;

  const validStudent: User = {
    id: 'stud-aarav',
    name: 'Aarav Sharma',
    email: 'aarav@univ.edu',
    role: 'student',
    avatarUrl: '',
    sectionId: 'sec-2a',
  };

  // 1. Valid scan
  const validRes = validateAttendanceScan({
    session,
    student: validStudent,
    scannedToken: currentQr.token,
    existingRecords: [],
    currentTimeMs: now + 2000,
  });
  assert.equal(validRes.isValid, true);
  assert.equal(validRes.status, 'ACCEPTED');

  // 2. Expired 15-minute window
  const expiredWindowRes = validateAttendanceScan({
    session,
    student: validStudent,
    scannedToken: currentQr.token,
    existingRecords: [],
    currentTimeMs: now + (16 * 60 * 1000), // 16 minutes later
  });
  assert.equal(expiredWindowRes.isValid, false);
  assert.equal(expiredWindowRes.status, 'REJECTED');
  assert.ok(expiredWindowRes.reason?.includes('15-minute'));

  // 3. Invalid / stale QR token
  const invalidQrRes = validateAttendanceScan({
    session,
    student: validStudent,
    scannedToken: 'QR-RANDOM-FAKE-TOKEN',
    existingRecords: [],
    currentTimeMs: now + 2000,
  });
  assert.equal(invalidQrRes.isValid, false);
  assert.equal(invalidQrRes.status, 'SUSPICIOUS');

  // 4. Duplicate scan
  const duplicateRes = validateAttendanceScan({
    session,
    student: validStudent,
    scannedToken: currentQr.token,
    existingRecords: [{
      id: 'r1',
      sessionId: 'sess-100',
      studentId: 'stud-aarav',
      subjectId: 'sub-java',
      sectionId: 'sec-2a',
      date: '2026-11-01',
      status: 'Present',
      verificationType: 'Face+QR',
    }],
    currentTimeMs: now + 2000,
  });
  assert.equal(duplicateRes.isValid, false);
  assert.equal(duplicateRes.status, 'REJECTED');
  assert.ok(duplicateRes.reason?.includes('already been recorded'));

  // 5. Wrong section
  const wrongSectionStudent: User = {
    id: 'stud-sneha',
    name: 'Sneha Reddy',
    email: 'sneha@univ.edu',
    role: 'student',
    avatarUrl: '',
    sectionId: 'sec-1a', // enrolled in 1st Year - A instead of 2nd Year - A
  };
  const wrongSecRes = validateAttendanceScan({
    session,
    student: wrongSectionStudent,
    scannedToken: currentQr.token,
    existingRecords: [],
    currentTimeMs: now + 2000,
  });
  assert.equal(wrongSecRes.isValid, false);
  assert.equal(wrongSecRes.status, 'SUSPICIOUS');
  assert.ok(wrongSecRes.reason?.includes('not enrolled'));
});

test('calculateWeeklyParticipationTrends accurately analyzes 4-week progression', () => {
  const aaravTrends = calculateWeeklyParticipationTrends({
    studentId: 'stud-aarav',
    currentParticipationScore: 4.83,
    attendancePercentage: 87.5,
  });

  assert.equal(aaravTrends.trendData.length, 4);
  assert.equal(aaravTrends.currentScore, 4.83);
  assert.equal(aaravTrends.direction, 'Improving');
  assert.ok(aaravTrends.delta > 0);
  assert.ok(aaravTrends.fourWeekAverage > 4.0);

  const priyaTrends = calculateWeeklyParticipationTrends({
    studentId: 'stud-priya',
    currentParticipationScore: 2.41,
    attendancePercentage: 62.5,
  });

  assert.equal(priyaTrends.trendData.length, 4);
  assert.equal(priyaTrends.currentScore, 2.41);
  assert.ok(priyaTrends.trendData[3].score === 2.41);
  assert.ok(priyaTrends.trendData.every(d => d.targetThreshold === 3.75));
});

test('evaluateStudentParticipationAlert detects students below critical 60% threshold', () => {
  const student: User = {
    id: 'stud-test-low',
    name: 'Test Low Student',
    email: 'test@student.univ.edu',
    role: 'student',
    avatarUrl: 'https://images.unsplash.com/photo-1?w=100',
    rollNumber: '2024CS99',
    sectionId: 'sec-2a',
  };

  const scores: ParticipationScore[] = [
    {
      id: 'ps-1',
      studentId: 'stud-test-low',
      subjectId: 'sub-java',
      sectionId: 'sec-2a',
      assignmentScoreNormalized: 0.6,
      quizScoreNormalized: 0.5,
      codingScoreNormalized: 0.0,
      discussionScoreNormalized: 0.4,
      consistencyScoreNormalized: 0.5,
      naFlags: {},
      effectiveWeights: DEFAULT_RUBRIC_WEIGHTS,
      provisionalScore: 2.30, // 2.30 / 5.0 = 46.0% (< 60%)
      approvedScore: 2.30,
      status: 'Provisional',
      lastUpdated: '2026-10-30',
    },
  ];

  const subjects: Subject[] = [
    { id: 'sub-java', code: 'CS301', name: 'Java Programming', programId: 'prog-cse', semesterId: 'sem-3', credits: 4, type: 'Theory+Lab', hasCodingComponent: true, hasLiveQuiz: true },
  ];

  const codingTests: CodingTest[] = [
    { id: 'ct-1', subjectId: 'sub-java', sectionId: 'sec-2a', facultyId: 'fac-1', title: 'LRU Cache', problemStatement: '', starterCode: '', testCases: [], deadline: '2026-11-05', totalMarks: 20, createdAt: '2026-10-25' },
  ];

  const alert = evaluateStudentParticipationAlert({
    student,
    participationScores: scores,
    thresholdPercent: 60,
    subjects,
    codingTests,
    codingSubmissions: [],
  });

  assert.ok(alert !== null);
  assert.equal(alert.studentId, 'stud-test-low');
  assert.equal(alert.currentScore, 2.30);
  assert.equal(alert.scorePercentage, 46.0);
  assert.equal(alert.thresholdPercent, 60);
  assert.equal(alert.pointsNeeded, 0.70); // 3.00 - 2.30 = 0.70
  assert.equal(alert.urgency, 'critical');
  assert.ok(alert.recommendations.length > 0);
  assert.equal(alert.recommendations[0].actionTab, 'coding_tests');
  assert.ok(alert.recommendations[0].title.includes('LRU Cache'));
});

test('evaluateStudentParticipationAlert returns null when student score meets or exceeds 60%', () => {
  const student: User = {
    id: 'stud-test-high',
    name: 'Test High Student',
    email: 'test.high@student.univ.edu',
    role: 'student',
    avatarUrl: 'https://images.unsplash.com/photo-1?w=100',
    rollNumber: '2024CS98',
    sectionId: 'sec-2a',
  };

  const scores: ParticipationScore[] = [
    {
      id: 'ps-high',
      studentId: 'stud-test-high',
      subjectId: 'sub-java',
      sectionId: 'sec-2a',
      assignmentScoreNormalized: 0.9,
      quizScoreNormalized: 0.9,
      codingScoreNormalized: 0.9,
      discussionScoreNormalized: 0.8,
      consistencyScoreNormalized: 1.0,
      naFlags: {},
      effectiveWeights: DEFAULT_RUBRIC_WEIGHTS,
      provisionalScore: 4.50, // 4.50 / 5.0 = 90.0% (>= 60%)
      approvedScore: 4.50,
      status: 'Approved',
      lastUpdated: '2026-10-30',
    },
  ];

  const alert = evaluateStudentParticipationAlert({
    student,
    participationScores: scores,
    thresholdPercent: 60,
  });

  assert.equal(alert, null);
});

test('checkAndGenerateParticipationAlerts generates and deduplicates notices', () => {
  const student: User = {
    id: 'stud-test-low',
    name: 'Test Low Student',
    email: 'test@student.univ.edu',
    role: 'student',
    avatarUrl: 'https://images.unsplash.com/photo-1?w=100',
    rollNumber: '2024CS99',
    sectionId: 'sec-2a',
  };

  const scores: ParticipationScore[] = [
    {
      id: 'ps-1',
      studentId: 'stud-test-low',
      subjectId: 'sub-java',
      sectionId: 'sec-2a',
      assignmentScoreNormalized: 0.5,
      quizScoreNormalized: 0.5,
      codingScoreNormalized: 0.0,
      discussionScoreNormalized: 0.4,
      consistencyScoreNormalized: 0.5,
      naFlags: {},
      effectiveWeights: DEFAULT_RUBRIC_WEIGHTS,
      provisionalScore: 2.10,
      approvedScore: 2.10,
      status: 'Provisional',
      lastUpdated: '2026-10-30',
    },
  ];

  // 1st run: no existing notices -> creates a new notice
  const newNotices = checkAndGenerateParticipationAlerts({
    students: [student],
    participationScores: scores,
    thresholdPercent: 60,
    existingNotices: [],
  });

  assert.equal(newNotices.length, 1);
  assert.equal(newNotices[0].type, 'participation_alert');
  assert.equal(newNotices[0].targetStudentId, 'stud-test-low');
  assert.equal(newNotices[0].currentScore, 2.10);

  // 2nd run: existing notice already present -> deduplicates and does not create another
  const subsequentNotices = checkAndGenerateParticipationAlerts({
    students: [student],
    participationScores: scores,
    thresholdPercent: 60,
    existingNotices: newNotices,
  });

  assert.equal(subsequentNotices.length, 0);
});

test('buildStudentSubjectRubricBreakdowns generates breakdown for EVERY enrolled subject with N/A weight redistribution', () => {
  const student: User = {
    id: 'stud-test',
    name: 'Test Student',
    email: 'test@student.univ.edu',
    role: 'student',
    avatarUrl: 'https://example.com/a.jpg',
    rollNumber: '2024CS01',
    sectionId: 'sec-2a',
    semesterId: 'sem-3',
  };

  const subjCoding: Subject = {
    id: 'sub-java',
    code: 'CS301',
    name: 'Java Programming',
    programId: 'prog-cse',
    semesterId: 'sem-3',
    credits: 4,
    type: 'Theory+Lab',
    hasCodingComponent: true,
    hasLiveQuiz: true,
  };

  const subjTheory: Subject = {
    id: 'sub-crypto',
    code: 'CS304',
    name: 'Modern Cryptography',
    programId: 'prog-cse',
    semesterId: 'sem-3',
    credits: 4,
    type: 'Theory',
    hasCodingComponent: false,
    hasLiveQuiz: true,
  };

  const subjProject: Subject = {
    id: 'sub-proj',
    code: 'PR201',
    name: 'Design Project-I',
    programId: 'prog-cse',
    semesterId: 'sem-3',
    credits: 3,
    type: 'Practical/Lab',
    hasCodingComponent: false,
    hasLiveQuiz: false,
  };

  const storedScores: ParticipationScore[] = [
    {
      id: 'ps-stored-java',
      studentId: 'stud-test',
      subjectId: 'sub-java',
      sectionId: 'sec-2a',
      assignmentScoreNormalized: 0.9,
      quizScoreNormalized: 1.0,
      codingScoreNormalized: 0.8,
      discussionScoreNormalized: 0.8,
      consistencyScoreNormalized: 1.0,
      naFlags: {},
      effectiveWeights: DEFAULT_RUBRIC_WEIGHTS,
      provisionalScore: 4.4,
      approvedScore: 4.4,
      status: 'Approved',
      lastUpdated: '2026-10-30',
    },
  ];

  const attendance: AttendanceRecord[] = [
    { id: 'r1', sessionId: 's1', studentId: 'stud-test', subjectId: 'sub-crypto', sectionId: 'sec-2a', date: '2026-10-20', status: 'Present', verificationType: 'Face+QR' },
    { id: 'r2', sessionId: 's2', studentId: 'stud-test', subjectId: 'sub-crypto', sectionId: 'sec-2a', date: '2026-10-21', status: 'Present', verificationType: 'Face+QR' },
  ];

  const breakdowns = buildStudentSubjectRubricBreakdowns({
    student,
    studentSubjects: [subjCoding, subjTheory, subjProject],
    allSubjects: [subjCoding, subjTheory, subjProject],
    participationScores: storedScores,
    attendanceRecords: attendance,
    assignments: [],
    assignmentSubmissions: [],
    quizzes: [],
    quizAttempts: [],
    codingTests: [],
    codingSubmissions: [],
    classParticipationEntries: [
      {
        id: 'cpe-1',
        studentId: 'stud-test',
        subjectId: 'sub-crypto',
        sectionId: 'sec-2a',
        date: '2026-10-21',
        category: 'Answer',
        points: 4,
        score: 8,
        facultyNotes: 'Answered cryptography proof question clearly.',
      },
    ],
  });

  // Must produce one breakdown for every enrolled subject
  assert.equal(breakdowns.length, 3);

  // Stored subject preserves recorded status and score
  const javaItem = breakdowns.find(b => b.subject.id === 'sub-java')!;
  assert.equal(javaItem.source, 'recorded');
  assert.equal(javaItem.status, 'Approved');
  assert.equal(javaItem.provisionalScore, 4.4);

  // Theory subject marks coding as N/A and redistributes weights to sum to 5.00
  const cryptoItem = breakdowns.find(b => b.subject.id === 'sub-crypto')!;
  assert.equal(cryptoItem.source, 'computed');
  assert.equal(cryptoItem.naFlags.coding, true);
  assert.equal(cryptoItem.effectiveWeights.codingWeight, 0);
  const cryptoWeightSum =
    cryptoItem.effectiveWeights.assignmentWeight +
    cryptoItem.effectiveWeights.quizWeight +
    cryptoItem.effectiveWeights.codingWeight +
    cryptoItem.effectiveWeights.discussionWeight +
    cryptoItem.effectiveWeights.consistencyWeight;
  assert.ok(Math.abs(cryptoWeightSum - 5.0) < 0.02);
  assert.ok(cryptoItem.breakdown.discussion > 0);
  assert.ok(cryptoItem.breakdown.consistency > 0);

  // Project subject marks both coding and quiz as N/A and redistributes weights to sum to 5.00
  const projItem = breakdowns.find(b => b.subject.id === 'sub-proj')!;
  assert.equal(projItem.naFlags.coding, true);
  assert.equal(projItem.naFlags.quiz, true);
  const projWeightSum =
    projItem.effectiveWeights.assignmentWeight +
    projItem.effectiveWeights.quizWeight +
    projItem.effectiveWeights.codingWeight +
    projItem.effectiveWeights.discussionWeight +
    projItem.effectiveWeights.consistencyWeight;
  assert.ok(Math.abs(projWeightSum - 5.0) < 0.02);
});

test('computeFacePortraitCrop frames detected faces inside clamped square bounds', () => {
  // Centered fallback when no face box is provided
  const fallback = computeFacePortraitCrop(640, 480, null);
  assert.equal(fallback.sWidth, 480);
  assert.equal(fallback.sHeight, 480);
  assert.equal(fallback.sx, 80);
  assert.equal(fallback.sy, 0);

  // Face box near top-left edge stays safely clamped inside [0..640, 0..480]
  const edgeCrop = computeFacePortraitCrop(640, 480, { x: 10, y: 15, width: 120, height: 120 });
  assert.equal(edgeCrop.sWidth, edgeCrop.sHeight);
  assert.ok(edgeCrop.sx >= 0 && edgeCrop.sx + edgeCrop.sWidth <= 640);
  assert.ok(edgeCrop.sy >= 0 && edgeCrop.sy + edgeCrop.sHeight <= 480);
});

test('validateAttendanceScan enforces Same Wi-Fi network restriction', () => {
  const now = Date.now();
  const { token } = generateDynamicQrToken('sess-wifi-1', now);

  const student: User = {
    id: 'stud-wifi-1',
    name: 'Aarav Sharma',
    email: 'aarav@student.univ.edu',
    role: 'student',
    avatarUrl: 'https://images.unsplash.com/photo-1?w=100',
    sectionId: 'sec-2a',
  };

  const session: AttendanceSession = {
    id: 'sess-wifi-1',
    subjectId: 'sub-java',
    sectionId: 'sec-2a',
    facultyId: 'fac-ramesh',
    date: '2026-10-31',
    period: 1,
    room: 'Lab 402',
    scheduledStartTime: '09:00',
    sessionStartedAt: now - 60_000,
    windowMinutes: 15,
    active: true,
    currentQrToken: token,
    qrGeneratedAt: now,
    wifiRestrictionEnabled: true,
    facultyNetworkIp: '203.0.113.10',
    facultyNetworkSubnet: '203.0.113.0/24',
    wifiNetworkLabel: 'Lab 402 Wi-Fi',
    wifiMatchMode: 'exact_ip',
  };

  // Same Wi-Fi IP passes
  const sameWifiRes = validateAttendanceScan({
    session,
    student,
    scannedToken: token,
    existingRecords: [],
    currentTimeMs: now,
    studentNetworkIp: '203.0.113.10',
    serverWifiVerified: true,
  });
  assert.equal(sameWifiRes.isValid, true);
  assert.equal(sameWifiRes.status, 'ACCEPTED');
  assert.equal(sameWifiRes.wifiVerified, true);

  // Different Wi-Fi IP is blocked
  const differentWifiRes = validateAttendanceScan({
    session,
    student,
    scannedToken: token,
    existingRecords: [],
    currentTimeMs: now,
    studentNetworkIp: '198.51.100.55',
    serverWifiVerified: false,
    serverWifiReason: 'Different Wi-Fi network detected (198.51.100.55).',
  });
  assert.equal(differentWifiRes.isValid, false);
  assert.equal(differentWifiRes.status, 'SUSPICIOUS');
  assert.equal(differentWifiRes.wifiVerified, false);
  assert.match(differentWifiRes.reason || '', /Different Wi-Fi/);

  // Missing student IP fails closed
  const missingIpRes = validateAttendanceScan({
    session,
    student,
    scannedToken: token,
    existingRecords: [],
    currentTimeMs: now,
  });
  assert.equal(missingIpRes.isValid, false);
  assert.equal(missingIpRes.wifiVerified, false);
});

test('evaluateFaceMatchLockout enforces strict 3-attempt limit and persists across reloads via AttendanceRecord', () => {
  assert.equal(MAX_FACE_MATCH_ATTEMPTS, 3);

  // 0, 1, 2 attempts -> not locked, remaining counts down accurately
  const s0 = evaluateFaceMatchLockout({ sessionId: 'sess-1', studentId: 'stud-1', existingRecords: [], recordedAttempts: 0 });
  assert.equal(s0.isLocked, false);
  assert.equal(s0.attemptsUsed, 0);
  assert.equal(s0.attemptsRemaining, 3);

  const s1 = evaluateFaceMatchLockout({ sessionId: 'sess-1', studentId: 'stud-1', existingRecords: [], recordedAttempts: 1 });
  assert.equal(s1.isLocked, false);
  assert.equal(s1.attemptsUsed, 1);
  assert.equal(s1.attemptsRemaining, 2);

  const s2 = evaluateFaceMatchLockout({ sessionId: 'sess-1', studentId: 'stud-1', existingRecords: [], recordedAttempts: 2 });
  assert.equal(s2.isLocked, false);
  assert.equal(s2.attemptsUsed, 2);
  assert.equal(s2.attemptsRemaining, 1);

  // 3rd attempt -> locked
  const s3 = evaluateFaceMatchLockout({ sessionId: 'sess-1', studentId: 'stud-1', existingRecords: [], recordedAttempts: 3 });
  assert.equal(s3.isLocked, true);
  assert.equal(s3.attemptsUsed, 3);
  assert.equal(s3.attemptsRemaining, 0);

  // Over-limit attempts clamp to 3
  const s5 = evaluateFaceMatchLockout({ sessionId: 'sess-1', studentId: 'stud-1', existingRecords: [], recordedAttempts: 5 });
  assert.equal(s5.isLocked, true);
  assert.equal(s5.attemptsUsed, 3);
  assert.equal(s5.attemptsRemaining, 0);

  // Persisted locked AttendanceRecord keeps student locked even if local recordedAttempts resets to 0
  const lockedRec: AttendanceRecord = {
    id: 'rec-facelock-sess-1-stud-1',
    sessionId: 'sess-1',
    studentId: 'stud-1',
    subjectId: 'sub-java',
    sectionId: 'sec-2a',
    date: '2026-11-01',
    status: 'Absent',
    verificationType: 'Face+QR',
    suspiciousAttempt: true,
    faceMatchLocked: true,
    faceMismatchAttempts: 3,
    rejectionReason: 'Attendance locked: Face verification failed 3 of 3 allowed attempts.',
  };
  const persisted = evaluateFaceMatchLockout({
    sessionId: 'sess-1',
    studentId: 'stud-1',
    existingRecords: [lockedRec],
    recordedAttempts: 0,
  });
  assert.equal(persisted.isLocked, true);
  assert.equal(persisted.attemptsUsed, 3);
  assert.equal(persisted.attemptsRemaining, 0);
  assert.equal(persisted.lockedRecord?.id, lockedRec.id);

  // Different session is unaffected by lockout in sess-1
  const otherSession = evaluateFaceMatchLockout({
    sessionId: 'sess-2',
    studentId: 'stud-1',
    existingRecords: [lockedRec],
    recordedAttempts: 0,
  });
  assert.equal(otherSession.isLocked, false);
  assert.equal(otherSession.attemptsRemaining, 3);
});

test('validateAttendanceScan blocks attendance after 3 failed face-match attempts even with valid QR and same Wi-Fi', () => {
  const now = Date.now();
  const { token } = generateDynamicQrToken('sess-face-lock', now);

  const student: User = {
    id: 'stud-face-1',
    name: 'Aarav Sharma',
    email: 'aarav@student.univ.edu',
    role: 'student',
    avatarUrl: 'https://images.unsplash.com/photo-1?w=100',
    sectionId: 'sec-2a',
  };

  const session: AttendanceSession = {
    id: 'sess-face-lock',
    subjectId: 'sub-java',
    sectionId: 'sec-2a',
    facultyId: 'fac-ramesh',
    date: '2026-11-01',
    period: 1,
    room: 'Lab 402',
    scheduledStartTime: '09:00',
    sessionStartedAt: now - 30_000,
    windowMinutes: 15,
    active: true,
    currentQrToken: token,
    qrGeneratedAt: now,
    wifiRestrictionEnabled: true,
    facultyNetworkIp: '203.0.113.10',
    facultyNetworkSubnet: '203.0.113.0/24',
    wifiNetworkLabel: 'Lab 402 Wi-Fi',
    wifiMatchMode: 'exact_ip',
  };

  // Attempt 2 failed previously -> 3rd attempt succeeds, scan is ALLOWED
  const allowedAfterTwo = validateAttendanceScan({
    session,
    student,
    scannedToken: token,
    existingRecords: [],
    currentTimeMs: now,
    studentNetworkIp: '203.0.113.10',
    serverWifiVerified: true,
    faceMismatchAttempts: 2,
  });
  assert.equal(allowedAfterTwo.isValid, true);
  assert.equal(allowedAfterTwo.status, 'ACCEPTED');

  // 3 failed attempts via counter -> BLOCKED
  const blockedByCount = validateAttendanceScan({
    session,
    student,
    scannedToken: token,
    existingRecords: [],
    currentTimeMs: now,
    studentNetworkIp: '203.0.113.10',
    serverWifiVerified: true,
    faceMismatchAttempts: 3,
  });
  assert.equal(blockedByCount.isValid, false);
  assert.equal(blockedByCount.status, 'SUSPICIOUS');
  assert.match(blockedByCount.reason || '', /3 of 3/);

  // 3 failed attempts via persisted AttendanceRecord -> BLOCKED even when counter is 0
  const blockedByRecord = validateAttendanceScan({
    session,
    student,
    scannedToken: token,
    existingRecords: [
      {
        id: 'rec-facelock-sess-face-lock-stud-face-1',
        sessionId: 'sess-face-lock',
        studentId: 'stud-face-1',
        subjectId: 'sub-java',
        sectionId: 'sec-2a',
        date: '2026-11-01',
        status: 'Absent',
        verificationType: 'Face+QR',
        suspiciousAttempt: true,
        faceMatchLocked: true,
        faceMismatchAttempts: 3,
      },
    ],
    currentTimeMs: now,
    studentNetworkIp: '203.0.113.10',
    serverWifiVerified: true,
    faceMismatchAttempts: 0,
  });
  assert.equal(blockedByRecord.isValid, false);
  assert.equal(blockedByRecord.status, 'SUSPICIOUS');
  assert.match(blockedByRecord.reason || '', /Attendance (temporarily )?locked/);
});

test('evaluateFaceMatchLockout and validateAttendanceScan automatically unlock after 20 minutes', () => {
  assert.equal(FACE_MATCH_LOCKOUT_DURATION_MINUTES, 20);
  assert.equal(FACE_MATCH_LOCKOUT_DURATION_MS, 20 * 60 * 1000);
  assert.equal(formatLockoutCountdown(20 * 60 * 1000), '20m 00s');
  assert.equal(formatLockoutCountdown(65 * 1000), '1m 05s');
  assert.equal(formatLockoutCountdown(1), '0m 01s');
  assert.equal(formatLockoutCountdown(0), '0m 00s');

  const lockedAt = 1_700_000_000_000;
  const lockUntil = lockedAt + FACE_MATCH_LOCKOUT_DURATION_MS;

  const lockRecordWithTimestamp: AttendanceRecord = {
    id: 'rec-facelock-sess-cooldown-stud-1',
    sessionId: 'sess-cooldown',
    studentId: 'stud-1',
    subjectId: 'sub-java',
    sectionId: 'sec-2a',
    date: '2026-11-01',
    status: 'Absent',
    verificationType: 'Face+QR',
    suspiciousAttempt: true,
    faceMatchLocked: true,
    faceMismatchAttempts: 3,
    faceMatchLockedAt: lockedAt,
    faceMatchLockUntil: lockUntil,
  };

  // At +19m 59s -> STILL LOCKED
  const beforeExpiry = evaluateFaceMatchLockout({
    sessionId: 'sess-cooldown',
    studentId: 'stud-1',
    existingRecords: [lockRecordWithTimestamp],
    recordedAttempts: 3,
    currentTimeMs: lockUntil - 1000,
    lockedUntilMs: lockUntil,
  });
  assert.equal(beforeExpiry.isLocked, true);
  assert.equal(beforeExpiry.remainingLockMs, 1000);
  assert.equal(beforeExpiry.remainingLockMinutes, 1);
  assert.equal(beforeExpiry.cooldownExpired, false);
  assert.equal(beforeExpiry.attemptsRemaining, 0);

  // At exact +20m 00s -> UNLOCKED, attempts reset to 0 (3 remaining)
  const atExpiry = evaluateFaceMatchLockout({
    sessionId: 'sess-cooldown',
    studentId: 'stud-1',
    existingRecords: [lockRecordWithTimestamp],
    recordedAttempts: 3,
    currentTimeMs: lockUntil,
    lockedUntilMs: lockUntil,
  });
  assert.equal(atExpiry.isLocked, false);
  assert.equal(atExpiry.cooldownExpired, true);
  assert.equal(atExpiry.attemptsUsed, 0);
  assert.equal(atExpiry.attemptsRemaining, 3);
  assert.equal(atExpiry.remainingLockMs, 0);

  // Post-cooldown 1st failed attempt does NOT immediately re-lock even with old lock record present
  const postCooldownAttempt1 = evaluateFaceMatchLockout({
    sessionId: 'sess-cooldown',
    studentId: 'stud-1',
    existingRecords: [lockRecordWithTimestamp],
    recordedAttempts: 1,
    currentTimeMs: lockUntil + 5000,
  });
  assert.equal(postCooldownAttempt1.isLocked, false);
  assert.equal(postCooldownAttempt1.attemptsUsed, 1);
  assert.equal(postCooldownAttempt1.attemptsRemaining, 2);

  // If locked a second time later, newer lock record supersedes expired one
  const secondLockAt = lockUntil + 60_000;
  const secondLockUntil = secondLockAt + FACE_MATCH_LOCKOUT_DURATION_MS;
  const secondLockRecord: AttendanceRecord = {
    ...lockRecordWithTimestamp,
    id: 'rec-facelock-sess-cooldown-stud-1-second',
    faceMatchLockedAt: secondLockAt,
    faceMatchLockUntil: secondLockUntil,
  };
  const relocked = evaluateFaceMatchLockout({
    sessionId: 'sess-cooldown',
    studentId: 'stud-1',
    existingRecords: [lockRecordWithTimestamp, secondLockRecord],
    recordedAttempts: 3,
    currentTimeMs: secondLockAt + 10_000,
    lockedUntilMs: secondLockUntil,
  });
  assert.equal(relocked.isLocked, true);
  assert.equal(relocked.lockUntilMs, secondLockUntil);
  assert.equal(relocked.lockedRecord?.id, secondLockRecord.id);

  // validateAttendanceScan blocks before 20 minutes and allows marking attendance at +20 minutes
  const sessionStart = lockedAt - 60_000;
  const session: AttendanceSession = {
    id: 'sess-cooldown',
    subjectId: 'sub-java',
    sectionId: 'sec-2a',
    facultyId: 'fac-ramesh',
    date: '2026-11-01',
    period: 1,
    room: 'Lab 402',
    scheduledStartTime: '09:00',
    sessionStartedAt: sessionStart,
    windowMinutes: 45,
    active: true,
    currentQrToken: 'QR-INIT',
    qrGeneratedAt: lockedAt,
    wifiRestrictionEnabled: true,
    facultyNetworkIp: '203.0.113.10',
    facultyNetworkSubnet: '203.0.113.0/24',
    wifiNetworkLabel: 'Lab 402 Wi-Fi',
    wifiMatchMode: 'exact_ip',
  };
  const student: User = {
    id: 'stud-1',
    name: 'Aarav Sharma',
    email: 'aarav@student.univ.edu',
    role: 'student',
    avatarUrl: 'https://images.unsplash.com/photo-1?w=100',
    sectionId: 'sec-2a',
  };

  const scanAt19m = validateAttendanceScan({
    session,
    student,
    scannedToken: generateDynamicQrToken(session.id, lockUntil - 60_000).token,
    existingRecords: [lockRecordWithTimestamp],
    currentTimeMs: lockUntil - 60_000,
    studentNetworkIp: '203.0.113.10',
    serverWifiVerified: true,
    faceMismatchAttempts: 3,
    faceMatchLockUntilMs: lockUntil,
  });
  assert.equal(scanAt19m.isValid, false);
  assert.equal(scanAt19m.status, 'SUSPICIOUS');
  assert.match(scanAt19m.reason || '', /1m 00s/);

  const scanAfter20m = validateAttendanceScan({
    session,
    student,
    scannedToken: generateDynamicQrToken(session.id, lockUntil + 1000).token,
    existingRecords: [lockRecordWithTimestamp],
    currentTimeMs: lockUntil + 1000,
    studentNetworkIp: '203.0.113.10',
    serverWifiVerified: true,
    faceMismatchAttempts: 3,
    faceMatchLockUntilMs: lockUntil,
  });
  assert.equal(scanAfter20m.isValid, true);
  assert.equal(scanAfter20m.status, 'ACCEPTED');
});

test('Chennaiah Abhinath, Venkata Sai Krishna, Nikhil, and Sushmitha are enrolled in Priya Patel class with complete profile and academic data', () => {
  const priya = SEED_USERS.find(u => u.id === 'stud-priya');
  assert.ok(priya, 'Priya Patel seed profile must exist');

  const expectedStudents = [
    { id: 'stud-cs13', name: 'Chennaiah Abhinath', rollNumber: '2024CS13' },
    { id: 'stud-cs14', name: 'Venkata Sai Krishna', rollNumber: '2024CS14' },
    { id: 'stud-cs15', name: 'Nikhil', rollNumber: '2024CS15' },
    { id: 'stud-cs16', name: 'Sushmitha', rollNumber: '2024CS16' },
  ];

  for (const exp of expectedStudents) {
    const user = SEED_USERS.find(u => u.id === exp.id);
    assert.ok(user, `Missing student ${exp.name}`);
    assert.equal(user.name, exp.name);
    assert.equal(user.rollNumber, exp.rollNumber);
    assert.equal(user.password, 'password123');
    assert.equal(user.role, 'student');
    assert.equal(user.sectionId, priya.sectionId);
    assert.equal(user.programId, priya.programId);
    assert.equal(user.semesterId, priya.semesterId);
    assert.equal(user.faceConsentGiven, true);
    assert.ok(user.personalEmail && user.phoneNumber && user.alternatePhone);
    assert.ok(user.currentAddress && user.permanentAddress);
    assert.ok(user.githubUrl && user.linkedinUrl);
    assert.ok(user.dateOfBirth && user.gender && user.bloodGroup);
    assert.ok(user.fatherName && user.motherName && user.emergencyContact);
    assert.ok(user.registeredFacePhotoUrl);

    assert.ok(SEED_ATTENDANCE_RECORDS.some(r => r.studentId === exp.id), `${exp.name} has attendance records`);
    assert.ok(SEED_ASSIGNMENT_SUBMISSIONS.some(s => s.studentId === exp.id), `${exp.name} has assignment submissions`);
    assert.ok(SEED_QUIZ_ATTEMPTS.some(q => q.studentId === exp.id), `${exp.name} has quiz attempts`);
    assert.ok(SEED_PARTICIPATION_ENTRIES.some(e => e.studentId === exp.id), `${exp.name} has participation entries`);
    assert.ok(SEED_PARTICIPATION_SCORES.some(p => p.studentId === exp.id), `${exp.name} has participation scores`);
    assert.ok(SEED_GROUP_PROJECTS.some(gp => gp.members.includes(exp.name)), `${exp.name} is in a group project`);
  }

  assert.ok(SEED_CODING_SUBMISSIONS.some(c => c.studentId === 'stud-cs13'));
  assert.ok(SEED_CODING_SUBMISSIONS.some(c => c.studentId === 'stud-cs14'));
  assert.ok(SEED_CODING_SUBMISSIONS.some(c => c.studentId === 'stud-cs16'));
});






