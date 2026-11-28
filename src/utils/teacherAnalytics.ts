import {
  User,
  Section,
  Subject,
  FacultyAssignment,
  AttendanceRecord,
  Assignment,
  AssignmentSubmission,
  Quiz,
  QuizAttempt,
  CodingTest,
  CodingSubmission,
  ClassParticipationEntry,
  ParticipationActivities,
  ParticipationLevel,
  ParticipationScore,
  Intervention,
  SystemSettings,
  WeeklyTeachingReport,
} from '../types';

export type Student360DateRange = '7d' | '14d' | '30d' | 'all';
export type StudentRiskStatus = 'Normal' | 'Attention Needed' | 'At Risk';

export interface WeekOption {
  weekStart: string; // YYYY-MM-DD (Monday)
  weekEnd: string;   // YYYY-MM-DD (Sunday)
  label: string;
  hasData: boolean;
  recordCount: number;
}

export interface Student360TrendPoint {
  date: string;
  label: string;
  attendancePercent?: number;
  engagementScore?: number;
  participationScore?: number;
  academicPercent?: number;
}

export interface Student360ProfileData {
  student: User;
  overview: {
    attendancePercentage: number;
    totalClassesConducted: number;
    classesAttended: number;
    classesAbsent: number;
    classesLate: number;
    classesExcused: number;
    engagementScore: number; // 0 - 100
    participationScore: number; // 0 - 10
    participationEntryCount: number;
    rubricScoreOutOf5: number | null;
    assignmentCompletionPercent: number | null;
    assignmentsSubmitted: number;
    assignmentsTotal: number;
    assignmentAveragePercent: number | null;
    quizAveragePercent: number | null;
    quizzesAttempted: number;
    quizzesTotal: number;
    codingAveragePercent: number | null;
    codingSubmitted: number;
    codingTotal: number;
  };
  trends: {
    attendance: Student360TrendPoint[];
    engagement: Student360TrendPoint[];
    participation: Student360TrendPoint[];
    academic: Student360TrendPoint[];
  };
  riskAnalysis: {
    status: StudentRiskStatus;
    riskScore: number; // 0 - 100
    reasons: string[];
    positiveSignals: string[];
  };
  recentAttendance: AttendanceRecord[];
  studentParticipationEntries: ClassParticipationEntry[];
  studentInterventions: Intervention[];
}

export interface StudentParticipationSummary {
  studentId: string;
  studentName: string;
  rollNumber: string;
  sectionId: string;
  sectionName: string;
  averageScore: number; // 0 - 10
  averagePoints: number; // 0 - 5
  entryCount: number;
  questionsAsked: number;
  questionsAnswered: number;
  discussionsCount: number;
  groupActivitiesCount: number;
  quizParticipationsCount: number;
  classroomActivitiesCount: number;
  latestLevel: ParticipationLevel | 'No Data';
  latestDate: string | null;
  trend: 'Improving' | 'Stable' | 'Declining';
}

export interface ParticipationAnalyticsResult {
  overallAverageScore: number;
  totalEntries: number;
  activeStudentsCount: number;
  lowParticipationCount: number;
  individualSummaries: StudentParticipationSummary[];
  mostActiveStudents: StudentParticipationSummary[];
  consistentlyLowStudents: StudentParticipationSummary[];
  classComparison: Array<{
    sectionId: string;
    sectionName: string;
    averageScore: number;
    entryCount: number;
    highCount: number;
    moderateCount: number;
    lowCount: number;
  }>;
  subjectComparison: Array<{
    subjectId: string;
    subjectName: string;
    subjectCode: string;
    averageScore: number;
    entryCount: number;
  }>;
  trendOverTime: Array<{
    date: string;
    label: string;
    averageScore: number;
    entryCount: number;
  }>;
}

export interface DecliningStudentInsight {
  studentId: string;
  studentName: string;
  rollNumber: string;
  sectionId: string;
  sectionName: string;
  currentValue: number;
  previousValue: number;
  delta: number;
  reason: string;
}

export interface WeeklyClassInsight {
  sectionId: string;
  sectionName: string;
  subjectId: string;
  subjectName: string;
  attendancePercent: number;
  prevAttendancePercent: number;
  attendanceDelta: number;
  engagementScore: number;
  prevEngagementScore: number;
  engagementDelta: number;
  participationAvg: number; // 0 - 10
  studentCount: number;
  recordsCount: number;
}

export interface WeeklyTeachingInsightsResult {
  weekStart: string;
  weekEnd: string;
  weekLabel: string;
  prevWeekStart: string;
  prevWeekEnd: string;
  prevWeekLabel: string;
  averageAttendancePercent: number;
  prevAttendancePercent: number;
  attendanceDelta: number;
  averageEngagementScore: number;
  prevEngagementScore: number;
  engagementDelta: number;
  assignmentCompletionPercent: number | null;
  assignmentsSubmittedCount: number;
  assignmentsExpectedCount: number;
  averageParticipationScore: number; // 0 - 10
  prevParticipationScore: number;
  participationDelta: number;
  studentsRequiringAttentionCount: number;
  attentionStudents: Array<{
    studentId: string;
    studentName: string;
    rollNumber: string;
    sectionId: string;
    sectionName: string;
    status: StudentRiskStatus;
    attendancePercent: number;
    engagementScore: number;
    reason: string;
  }>;
  mostEngagedClass: WeeklyClassInsight | null;
  lowestAttendanceClass: WeeklyClassInsight | null;
  decliningAttendanceStudents: DecliningStudentInsight[];
  decliningEngagementStudents: DecliningStudentInsight[];
  dailyTrends: Array<{
    day: string;
    date: string;
    attendancePercent: number;
    prevAttendancePercent: number;
    engagementScore: number;
    prevEngagementScore: number;
    participationAvg: number;
  }>;
  classComparison: WeeklyClassInsight[];
  weekComparisonBars: Array<{
    metric: string;
    previousWeek: number;
    currentWeek: number;
    unit: string;
  }>;
  aiSummary: string;
  suggestedActions: string[];
  hasCurrentWeekData: boolean;
}

// ============================================================================
// DATE HELPERS
// ============================================================================

export function extractIsoDate(value?: string | null): string | null {
  if (!value) return null;
  const isoMatch = value.match(/(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().split('T')[0];
}

function parseUtcDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const dt = parseUtcDate(isoDate);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatUtcDate(dt);
}

export function formatShortDate(isoDate: string): string {
  const dt = parseUtcDate(isoDate);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[dt.getUTCMonth()]} ${dt.getUTCDate()}`;
}

export function shortenSectionLabel(name: string): string {
  const cleaned = name
    .replace(/^(VII|VI|V|IV|III|II|I)\s+B[Tt]ech\s+\d{4}\s*[-–]?\s*/i, '')
    .replace(/^ASAC_/i, '')
    .replace(/CSE\s+AIML\s*[-–]\s*/i, 'AIML-')
    .replace(/BTECH\s*[-–]\s*/i, 'BT-')
    .replace(/CSE\s*[-–]\s*/i, 'CSE-')
    .replace(/(\d+(?:st|nd|rd|th))\s+Year\s*[-–]\s*/i, '$1 Yr-')
    .replace(/_/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= 10) return cleaned;
  return `${cleaned.slice(0, 9)}…`;
}

export function getWeekBounds(isoDate: string): { weekStart: string; weekEnd: string; label: string } {
  const dt = parseUtcDate(isoDate);
  const day = dt.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diffToMonday);
  const weekStart = formatUtcDate(dt);
  const weekEnd = addDaysIso(weekStart, 6);
  return {
    weekStart,
    weekEnd,
    label: `${formatShortDate(weekStart)} – ${formatShortDate(weekEnd)}, ${weekStart.slice(0, 4)}`,
  };
}

export function getPreviousWeekBounds(weekStart: string): { weekStart: string; weekEnd: string; label: string } {
  const prevStart = addDaysIso(weekStart, -7);
  return getWeekBounds(prevStart);
}

export function isDateInRange(dateStr: string | null, startIso: string, endIso: string): boolean {
  if (!dateStr) return false;
  return dateStr >= startIso && dateStr <= endIso;
}

export function getAvailableWeeks(params: {
  attendanceRecords: AttendanceRecord[];
  participationEntries: ClassParticipationEntry[];
  assignmentSubmissions: AssignmentSubmission[];
  quizAttempts: QuizAttempt[];
  referenceDateIso?: string;
}): { weeks: WeekOption[]; defaultWeekStart: string } {
  const weekCountMap = new Map<
    string,
    { weekEnd: string; label: string; count: number; attendanceCount: number }
  >();

  const registerDate = (raw?: string, isAttendance = false) => {
    const iso = extractIsoDate(raw);
    if (!iso) return;
    const bounds = getWeekBounds(iso);
    const existing = weekCountMap.get(bounds.weekStart);
    if (existing) {
      existing.count += 1;
      if (isAttendance) existing.attendanceCount += 1;
    } else {
      weekCountMap.set(bounds.weekStart, {
        weekEnd: bounds.weekEnd,
        label: bounds.label,
        count: 1,
        attendanceCount: isAttendance ? 1 : 0,
      });
    }
  };

  params.attendanceRecords.forEach(r => registerDate(r.date, true));
  params.participationEntries.forEach(e => registerDate(e.date, false));
  params.assignmentSubmissions.forEach(s => registerDate(s.submittedAt, false));
  params.quizAttempts.forEach(q => registerDate(q.attemptedAt, false));

  // Always include the current reference week so teachers can inspect today's week too
  const todayIso = params.referenceDateIso || new Date().toISOString().split('T')[0];
  const currentBounds = getWeekBounds(todayIso);
  if (!weekCountMap.has(currentBounds.weekStart)) {
    weekCountMap.set(currentBounds.weekStart, {
      weekEnd: currentBounds.weekEnd,
      label: currentBounds.label,
      count: 0,
      attendanceCount: 0,
    });
  }

  const weeks: WeekOption[] = Array.from(weekCountMap.entries())
    .map(([weekStart, info]) => ({
      weekStart,
      weekEnd: info.weekEnd,
      label: info.label,
      hasData: info.count > 0,
      recordCount: info.count,
    }))
    .sort((a, b) => b.weekStart.localeCompare(a.weekStart));

  const latestSubstantialWeek = weeks.find(
    w => (weekCountMap.get(w.weekStart)?.attendanceCount || 0) >= 10
  );
  const latestWithData = weeks.find(w => w.hasData);
  const defaultWeekStart = latestSubstantialWeek
    ? latestSubstantialWeek.weekStart
    : latestWithData
      ? latestWithData.weekStart
      : currentBounds.weekStart;

  return { weeks, defaultWeekStart };
}

// ============================================================================
// PARTICIPATION SCORING HELPERS (FEATURE 2)
// ============================================================================

export const DEFAULT_PARTICIPATION_ACTIVITIES: ParticipationActivities = {
  questionsAsked: 0,
  questionsAnswered: 0,
  discussionParticipation: false,
  groupActivityParticipation: false,
  quizParticipation: false,
  classroomActivitiesCompleted: false,
};

export function getEntryNormalizedScore(entry: ClassParticipationEntry): number {
  if (typeof entry.score === 'number' && !Number.isNaN(entry.score)) {
    return Math.max(0, Math.min(10, Math.round(entry.score * 10) / 10));
  }
  const pts = typeof entry.points === 'number' ? entry.points : 0;
  return Math.max(0, Math.min(10, Math.round(pts * 2 * 10) / 10));
}

export function getEntryLevel(entry: ClassParticipationEntry): ParticipationLevel {
  if (entry.level === 'High' || entry.level === 'Moderate' || entry.level === 'Low') {
    return entry.level;
  }
  const score = getEntryNormalizedScore(entry);
  if (score >= 7.5) return 'High';
  if (score >= 4.5) return 'Moderate';
  return 'Low';
}

export function computeParticipationScoreFromInput(
  activities: ParticipationActivities,
  level: ParticipationLevel
): { score: number; points: number; category: ClassParticipationEntry['category'] } {
  // Base score from qualitative teacher selection
  const levelBase = level === 'High' ? 5.5 : level === 'Moderate' ? 3.5 : 1.5;

  // Activity-based additive contribution (up to 4.5 additional points -> max 10)
  const qAskedPts = Math.min(2, Math.max(0, activities.questionsAsked)) * 0.6; // up to 1.2
  const qAnsPts = Math.min(2, Math.max(0, activities.questionsAnswered)) * 0.6; // up to 1.2
  const discussionPts = activities.discussionParticipation ? 0.7 : 0;
  const groupPts = activities.groupActivityParticipation ? 0.5 : 0;
  const quizPts = activities.quizParticipation ? 0.45 : 0;
  const classActPts = activities.classroomActivitiesCompleted ? 0.45 : 0;

  const rawScore = Math.min(
    10,
    Math.max(0.5, levelBase + qAskedPts + qAnsPts + discussionPts + groupPts + quizPts + classActPts)
  );
  const score = Math.round(rawScore * 10) / 10;
  const points = Math.max(1, Math.min(5, Math.round((score / 2) * 10) / 10));

  let category: ClassParticipationEntry['category'] = 'Activity';
  if (activities.questionsAsked > 0 && activities.questionsAsked >= activities.questionsAnswered) {
    category = 'Question';
  } else if (activities.questionsAnswered > 0) {
    category = 'Answer';
  } else if (activities.discussionParticipation) {
    category = 'Discussion';
  } else if (activities.quizParticipation) {
    category = 'Poll';
  }

  return { score, points, category };
}

export function computeParticipationAnalytics(params: {
  entries: ClassParticipationEntry[];
  students: User[];
  sections: Section[];
  subjects: Subject[];
  allowedSectionIds: string[];
  allowedSubjectIds: string[];
  filterSectionId?: string;
  filterSubjectId?: string;
}): ParticipationAnalyticsResult {
  const {
    entries,
    students,
    sections,
    subjects,
    allowedSectionIds,
    allowedSubjectIds,
    filterSectionId,
    filterSubjectId,
  } = params;

  const authorizedEntries = entries.filter(e => {
    const secOk = allowedSectionIds.length === 0 || allowedSectionIds.includes(e.sectionId);
    const subOk = allowedSubjectIds.length === 0 || allowedSubjectIds.includes(e.subjectId);
    return secOk && subOk;
  });

  const scopedEntries = authorizedEntries.filter(e => {
    if (filterSectionId && filterSectionId !== 'all' && e.sectionId !== filterSectionId) return false;
    if (filterSubjectId && filterSubjectId !== 'all' && e.subjectId !== filterSubjectId) return false;
    return true;
  });

  const scopedStudents = students.filter(s => {
    if (s.role !== 'student') return false;
    const secOk = allowedSectionIds.length === 0 || (s.sectionId && allowedSectionIds.includes(s.sectionId));
    if (!secOk) return false;
    if (filterSectionId && filterSectionId !== 'all' && s.sectionId !== filterSectionId) return false;
    return true;
  });

  const sectionNameById = new Map(sections.map(s => [s.id, s.name]));
  const subjectById = new Map(subjects.map(s => [s.id, s]));

  // Individual student summaries
  const individualSummaries: StudentParticipationSummary[] = scopedStudents.map(st => {
    const stEntries = scopedEntries
      .filter(e => e.studentId === st.id)
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

    const scores = stEntries.map(getEntryNormalizedScore);
    const avgScore =
      scores.length > 0
        ? Math.round((scores.reduce((sum, v) => sum + v, 0) / scores.length) * 10) / 10
        : 0;
    const avgPoints =
      stEntries.length > 0
        ? Math.round((stEntries.reduce((sum, e) => sum + e.points, 0) / stEntries.length) * 10) / 10
        : 0;

    let questionsAsked = 0;
    let questionsAnswered = 0;
    let discussionsCount = 0;
    let groupActivitiesCount = 0;
    let quizParticipationsCount = 0;
    let classroomActivitiesCount = 0;

    stEntries.forEach(e => {
      if (e.activities) {
        questionsAsked += e.activities.questionsAsked || 0;
        questionsAnswered += e.activities.questionsAnswered || 0;
        if (e.activities.discussionParticipation) discussionsCount += 1;
        if (e.activities.groupActivityParticipation) groupActivitiesCount += 1;
        if (e.activities.quizParticipation) quizParticipationsCount += 1;
        if (e.activities.classroomActivitiesCompleted) classroomActivitiesCount += 1;
      } else {
        if (e.category === 'Question') questionsAsked += 1;
        else if (e.category === 'Answer') questionsAnswered += 1;
        else if (e.category === 'Discussion') discussionsCount += 1;
        else if (e.category === 'Poll') quizParticipationsCount += 1;
        else classroomActivitiesCount += 1;
      }
    });

    let trend: 'Improving' | 'Stable' | 'Declining' = 'Stable';
    if (scores.length >= 2) {
      const mid = Math.floor(scores.length / 2);
      const firstHalf = scores.slice(0, mid).reduce((a, b) => a + b, 0) / mid;
      const secondHalf = scores.slice(mid).reduce((a, b) => a + b, 0) / (scores.length - mid);
      if (secondHalf - firstHalf >= 0.8) trend = 'Improving';
      else if (firstHalf - secondHalf >= 0.8) trend = 'Declining';
    }

    const latest = stEntries[stEntries.length - 1];

    return {
      studentId: st.id,
      studentName: st.name,
      rollNumber: st.rollNumber || st.id,
      sectionId: st.sectionId || '',
      sectionName: sectionNameById.get(st.sectionId || '') || st.sectionId || 'Unassigned',
      averageScore: avgScore,
      averagePoints: avgPoints,
      entryCount: stEntries.length,
      questionsAsked,
      questionsAnswered,
      discussionsCount,
      groupActivitiesCount,
      quizParticipationsCount,
      classroomActivitiesCount,
      latestLevel: latest ? getEntryLevel(latest) : 'No Data',
      latestDate: latest?.date || null,
      trend,
    };
  });

  const entriesScores = scopedEntries.map(getEntryNormalizedScore);
  const overallAverageScore =
    entriesScores.length > 0
      ? Math.round((entriesScores.reduce((a, b) => a + b, 0) / entriesScores.length) * 10) / 10
      : 0;

  const mostActiveStudents = [...individualSummaries]
    .filter(s => s.entryCount > 0)
    .sort((a, b) => b.averageScore - a.averageScore || b.entryCount - a.entryCount)
    .slice(0, 6);

  const consistentlyLowStudents = [...individualSummaries]
    .filter(s => (s.entryCount > 0 && s.averageScore < 5.0) || s.latestLevel === 'Low')
    .sort((a, b) => a.averageScore - b.averageScore);

  // Class comparison across ALL teacher's authorized sections
  const classComparison = allowedSectionIds
    .map(secId => {
      const secEntries = authorizedEntries.filter(e => e.sectionId === secId);
      const secScores = secEntries.map(getEntryNormalizedScore);
      const avg =
        secScores.length > 0
          ? Math.round((secScores.reduce((a, b) => a + b, 0) / secScores.length) * 10) / 10
          : 0;
      let highCount = 0;
      let moderateCount = 0;
      let lowCount = 0;
      secEntries.forEach(e => {
        const lvl = getEntryLevel(e);
        if (lvl === 'High') highCount += 1;
        else if (lvl === 'Moderate') moderateCount += 1;
        else lowCount += 1;
      });
      return {
        sectionId: secId,
        sectionName: sectionNameById.get(secId) || secId,
        averageScore: avg,
        entryCount: secEntries.length,
        highCount,
        moderateCount,
        lowCount,
      };
    })
    .filter(c => c.entryCount > 0 || allowedSectionIds.length <= 6);

  // Subject comparison
  const subjectIdsPresent = Array.from(
    new Set([
      ...allowedSubjectIds,
      ...scopedEntries.map(e => e.subjectId),
    ])
  );
  const subjectComparison = subjectIdsPresent
    .map(subId => {
      const subEntries = authorizedEntries.filter(e => e.subjectId === subId);
      if (subEntries.length === 0) return null;
      const scores = subEntries.map(getEntryNormalizedScore);
      const avg = Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10;
      const sub = subjectById.get(subId);
      return {
        subjectId: subId,
        subjectName: sub?.name || subId,
        subjectCode: sub?.code || '',
        averageScore: avg,
        entryCount: subEntries.length,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => b.averageScore - a.averageScore);

  // Trend over time (by date)
  const dateBuckets = new Map<string, number[]>();
  scopedEntries.forEach(e => {
    const iso = extractIsoDate(e.date);
    if (!iso) return;
    const list = dateBuckets.get(iso) || [];
    list.push(getEntryNormalizedScore(e));
    dateBuckets.set(iso, list);
  });

  const trendOverTime = Array.from(dateBuckets.entries())
    .sort(([d1], [d2]) => d1.localeCompare(d2))
    .map(([date, scores]) => ({
      date,
      label: formatShortDate(date),
      averageScore: Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10,
      entryCount: scores.length,
    }));

  return {
    overallAverageScore,
    totalEntries: scopedEntries.length,
    activeStudentsCount: individualSummaries.filter(s => s.entryCount > 0).length,
    lowParticipationCount: consistentlyLowStudents.length,
    individualSummaries,
    mostActiveStudents,
    consistentlyLowStudents,
    classComparison,
    subjectComparison,
    trendOverTime,
  };
}

// ============================================================================
// STUDENT 360° PROFILE ANALYTICS (FEATURE 1)
// ============================================================================

export function computeStudent360Profile(params: {
  student: User;
  attendanceRecords: AttendanceRecord[];
  assignments: Assignment[];
  assignmentSubmissions: AssignmentSubmission[];
  quizzes: Quiz[];
  quizAttempts: QuizAttempt[];
  codingTests: CodingTest[];
  codingSubmissions: CodingSubmission[];
  participationEntries: ClassParticipationEntry[];
  participationScores: ParticipationScore[];
  interventions: Intervention[];
  systemSettings: SystemSettings;
  dateRange: Student360DateRange;
  allowedSubjectIds?: string[];
}): Student360ProfileData {
  const {
    student,
    attendanceRecords,
    assignments,
    assignmentSubmissions,
    quizzes,
    quizAttempts,
    codingTests,
    codingSubmissions,
    participationEntries,
    participationScores,
    interventions,
    systemSettings,
    dateRange,
  } = params;

  const threshold = systemSettings.attendanceThresholdPercent || 75;

  const studentAttendance = attendanceRecords
    .filter(r => r.studentId === student.id && !r.suspiciousAttempt)
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

  const totalClassesConducted = studentAttendance.length;
  const classesPresent = studentAttendance.filter(r => r.status === 'Present').length;
  const classesLate = studentAttendance.filter(r => r.status === 'Late').length;
  const classesExcused = studentAttendance.filter(r => r.status === 'Excused').length;
  const classesAttended = classesPresent + classesLate + classesExcused;
  const classesAbsent = studentAttendance.filter(r => r.status === 'Absent').length;
  const attendancePercentage =
    totalClassesConducted > 0
      ? Math.round((classesAttended / totalClassesConducted) * 1000) / 10
      : 0;

  // Assignments
  const studentAssignments = assignments.filter(a => a.sectionId === student.sectionId);
  const studentSubms = assignmentSubmissions.filter(s => s.studentId === student.id);
  const assignmentsTotal = studentAssignments.length;
  const assignmentsSubmitted = studentAssignments.filter(a =>
    studentSubms.some(s => s.assignmentId === a.id)
  ).length;
  const assignmentCompletionPercent =
    assignmentsTotal > 0 ? Math.round((assignmentsSubmitted / assignmentsTotal) * 1000) / 10 : null;

  const gradedSubms = studentSubms
    .map(s => {
      const asg = assignments.find(a => a.id === s.assignmentId);
      if (s.score === undefined || !asg || asg.totalMarks <= 0) return null;
      return (s.score / asg.totalMarks) * 100;
    })
    .filter((v): v is number => v !== null);
  const assignmentAveragePercent =
    gradedSubms.length > 0
      ? Math.round((gradedSubms.reduce((a, b) => a + b, 0) / gradedSubms.length) * 10) / 10
      : null;

  // Quizzes
  const studentQuizzes = quizzes.filter(q => q.sectionId === student.sectionId);
  const studentQuizAttempts = quizAttempts.filter(qa => qa.studentId === student.id);
  const quizzesTotal = studentQuizzes.length;
  const quizzesAttempted = studentQuizAttempts.length;
  const quizPercentages = studentQuizAttempts
    .filter(qa => qa.maxScore > 0)
    .map(qa => (qa.score / qa.maxScore) * 100);
  const quizAveragePercent =
    quizPercentages.length > 0
      ? Math.round((quizPercentages.reduce((a, b) => a + b, 0) / quizPercentages.length) * 10) / 10
      : null;

  // Coding Tests
  const studentCodingTests = codingTests.filter(ct => ct.sectionId === student.sectionId);
  const studentCodingSubms = codingSubmissions.filter(cs => cs.studentId === student.id);
  const codingTotal = studentCodingTests.length;
  const codingSubmitted = studentCodingSubms.length;
  const codingPercentages = studentCodingSubms
    .map(cs => {
      const ct = codingTests.find(t => t.id === cs.testId);
      if (!ct || ct.totalMarks <= 0) return null;
      return (cs.score / ct.totalMarks) * 100;
    })
    .filter((v): v is number => v !== null);
  const codingAveragePercent =
    codingPercentages.length > 0
      ? Math.round((codingPercentages.reduce((a, b) => a + b, 0) / codingPercentages.length) * 10) / 10
      : null;

  // Classroom Participation
  const studentParticipationEntries = participationEntries
    .filter(e => e.studentId === student.id)
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const participationScoresList = studentParticipationEntries.map(getEntryNormalizedScore);
  const participationScore =
    participationScoresList.length > 0
      ? Math.round(
          (participationScoresList.reduce((a, b) => a + b, 0) / participationScoresList.length) * 10
        ) / 10
      : 0;

  const studentRubricScores = participationScores.filter(ps => ps.studentId === student.id);
  const rubricScoreOutOf5 =
    studentRubricScores.length > 0
      ? Math.round(
          (studentRubricScores.reduce((a, b) => a + b.approvedScore, 0) / studentRubricScores.length) *
            100
        ) / 100
      : null;

  // Composite Engagement Score (0 - 100) dynamically weighted by available evidence
  const components: Array<{ value: number; weight: number }> = [];
  if (totalClassesConducted > 0) components.push({ value: attendancePercentage, weight: 0.35 });
  if (participationScoresList.length > 0) {
    components.push({ value: participationScore * 10, weight: 0.25 });
  } else if (rubricScoreOutOf5 !== null) {
    components.push({ value: (rubricScoreOutOf5 / 5) * 100, weight: 0.25 });
  }
  if (assignmentCompletionPercent !== null) {
    const asgMetric =
      assignmentAveragePercent !== null
        ? assignmentCompletionPercent * 0.5 + assignmentAveragePercent * 0.5
        : assignmentCompletionPercent;
    components.push({ value: asgMetric, weight: 0.2 });
  }
  if (quizAveragePercent !== null) components.push({ value: quizAveragePercent, weight: 0.1 });
  if (codingAveragePercent !== null) components.push({ value: codingAveragePercent, weight: 0.1 });

  const totalWeight = components.reduce((s, c) => s + c.weight, 0);
  const engagementScore =
    totalWeight > 0
      ? Math.round(
          (components.reduce((s, c) => s + c.value * c.weight, 0) / totalWeight) * 10
        ) / 10
      : 0;

  // Determine anchor date for date range filtering so historical records always filter accurately
  const allDates: string[] = [];
  studentAttendance.forEach(r => {
    const d = extractIsoDate(r.date);
    if (d) allDates.push(d);
  });
  studentParticipationEntries.forEach(e => {
    const d = extractIsoDate(e.date);
    if (d) allDates.push(d);
  });
  studentSubms.forEach(s => {
    const d = extractIsoDate(s.submittedAt);
    if (d) allDates.push(d);
  });
  studentQuizAttempts.forEach(qa => {
    const d = extractIsoDate(qa.attemptedAt);
    if (d) allDates.push(d);
  });
  allDates.sort();
  const latestActivityDate = allDates[allDates.length - 1] || new Date().toISOString().split('T')[0];

  const daysBack = dateRange === '7d' ? 6 : dateRange === '14d' ? 13 : dateRange === '30d' ? 29 : null;
  const cutoffDate = daysBack !== null ? addDaysIso(latestActivityDate, -daysBack) : null;
  const inWindow = (iso: string | null): boolean => {
    if (!iso) return false;
    if (!cutoffDate) return true;
    return iso >= cutoffDate && iso <= latestActivityDate;
  };

  // Attendance Trend (cumulative + session rate per date)
  const attByDate = new Map<string, { attended: number; total: number }>();
  studentAttendance.forEach(r => {
    const d = extractIsoDate(r.date);
    if (!d) return;
    const cur = attByDate.get(d) || { attended: 0, total: 0 };
    cur.total += 1;
    if (r.status === 'Present' || r.status === 'Late' || r.status === 'Excused') {
      cur.attended += 1;
    }
    attByDate.set(d, cur);
  });

  let runningAttended = 0;
  let runningTotal = 0;
  const attendanceTrendAll: Student360TrendPoint[] = Array.from(attByDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, counts]) => {
      runningAttended += counts.attended;
      runningTotal += counts.total;
      return {
        date,
        label: formatShortDate(date),
        attendancePercent: Math.round((runningAttended / runningTotal) * 1000) / 10,
      };
    });
  const attendanceTrend = attendanceTrendAll.filter(p => inWindow(p.date));

  // Participation Trend
  const partByDate = new Map<string, number[]>();
  studentParticipationEntries.forEach(e => {
    const d = extractIsoDate(e.date);
    if (!d || !inWindow(d)) return;
    const arr = partByDate.get(d) || [];
    arr.push(getEntryNormalizedScore(e));
    partByDate.set(d, arr);
  });
  const participationTrend: Student360TrendPoint[] = Array.from(partByDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, vals]) => ({
      date,
      label: formatShortDate(date),
      participationScore: Math.round((vals.reduce((s, v) => s + v, 0) / vals.length) * 10) / 10,
    }));

  // Academic Performance Trend (graded assignments, quizzes, coding)
  const acadByDate = new Map<string, number[]>();
  studentSubms.forEach(s => {
    const d = extractIsoDate(s.submittedAt);
    const asg = assignments.find(a => a.id === s.assignmentId);
    if (!d || !inWindow(d) || s.score === undefined || !asg || asg.totalMarks <= 0) return;
    const arr = acadByDate.get(d) || [];
    arr.push((s.score / asg.totalMarks) * 100);
    acadByDate.set(d, arr);
  });
  studentQuizAttempts.forEach(qa => {
    const d = extractIsoDate(qa.attemptedAt);
    if (!d || !inWindow(d) || qa.maxScore <= 0) return;
    const arr = acadByDate.get(d) || [];
    arr.push((qa.score / qa.maxScore) * 100);
    acadByDate.set(d, arr);
  });
  studentCodingSubms.forEach(cs => {
    const d = extractIsoDate(cs.submittedAt);
    const ct = codingTests.find(t => t.id === cs.testId);
    if (!d || !inWindow(d) || !ct || ct.totalMarks <= 0) return;
    const arr = acadByDate.get(d) || [];
    arr.push((cs.score / ct.totalMarks) * 100);
    acadByDate.set(d, arr);
  });
  const academicTrend: Student360TrendPoint[] = Array.from(acadByDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, vals]) => ({
      date,
      label: formatShortDate(date),
      academicPercent: Math.round((vals.reduce((s, v) => s + v, 0) / vals.length) * 10) / 10,
    }));

  // Engagement Trend combining attendance, participation, and academic points chronologically
  const engagementDates = Array.from(
    new Set([
      ...attendanceTrend.map(p => p.date),
      ...participationTrend.map(p => p.date),
      ...academicTrend.map(p => p.date),
    ])
  ).sort();

  const attMap = new Map(attendanceTrend.map(p => [p.date, p.attendancePercent!]));
  const partMap = new Map(participationTrend.map(p => [p.date, p.participationScore!]));
  const acadMap = new Map(academicTrend.map(p => [p.date, p.academicPercent!]));

  let lastAtt = attendancePercentage;
  let lastPart = participationScoresList.length > 0 ? participationScore * 10 : null;
  let lastAcad = assignmentAveragePercent ?? quizAveragePercent ?? codingAveragePercent ?? null;

  const engagementTrend: Student360TrendPoint[] = engagementDates.map(date => {
    if (attMap.has(date)) lastAtt = attMap.get(date)!;
    if (partMap.has(date)) lastPart = partMap.get(date)! * 10;
    if (acadMap.has(date)) lastAcad = acadMap.get(date)!;

    const pieces: Array<{ v: number; w: number }> = [{ v: lastAtt, w: 0.45 }];
    if (lastPart !== null) pieces.push({ v: lastPart, w: 0.3 });
    if (lastAcad !== null) pieces.push({ v: lastAcad, w: 0.25 });
    const wSum = pieces.reduce((s, p) => s + p.w, 0);
    const score = Math.round((pieces.reduce((s, p) => s + p.v * p.w, 0) / wSum) * 10) / 10;
    return {
      date,
      label: formatShortDate(date),
      engagementScore: score,
    };
  });

  // Deterministic Risk Analysis
  const reasons: string[] = [];
  const positiveSignals: string[] = [];
  let riskScore = 0;

  if (totalClassesConducted > 0) {
    if (attendancePercentage < threshold) {
      riskScore += attendancePercentage < threshold - 10 ? 45 : 35;
      reasons.push(
        `Attendance is ${attendancePercentage}% (${classesAttended}/${totalClassesConducted} classes), below the ${threshold}% threshold.`
      );
    } else if (attendancePercentage < threshold + 5) {
      riskScore += 18;
      reasons.push(
        `Attendance is borderline at ${attendancePercentage}%, within 5% of the ${threshold}% minimum.`
      );
    } else {
      positiveSignals.push(`Strong attendance record at ${attendancePercentage}%.`);
    }

    // Check repeated recent absences (only escalate severely if attendance is not well above threshold)
    const recent5 = studentAttendance.slice(-5);
    const recentAbsences = recent5.filter(r => r.status === 'Absent').length;
    if (recentAbsences >= 3 && attendancePercentage < threshold + 10) {
      riskScore += 20;
      reasons.push(`Repeated recent absences (${recentAbsences} of the last ${recent5.length} sessions missed).`);
    } else if (classesAbsent >= 5 && attendancePercentage < threshold + 10) {
      riskScore += 10;
      reasons.push(`Accumulated ${classesAbsent} total absences across recorded sessions.`);
    }

    // Declining attendance trend check
    if (attendanceTrendAll.length >= 4 && attendancePercentage < threshold + 10) {
      const earlier = attendanceTrendAll[Math.floor(attendanceTrendAll.length / 2)].attendancePercent || 0;
      const latest = attendanceTrendAll[attendanceTrendAll.length - 1].attendancePercent || 0;
      if (earlier - latest >= 6) {
        riskScore += 12;
        reasons.push(`Attendance trend declined by ${(earlier - latest).toFixed(1)}% in recent sessions.`);
      }
    }
  }

  if (participationScoresList.length > 0) {
    if (participationScore < 4.5) {
      riskScore += 22;
      reasons.push(`Consistently low classroom participation score (${participationScore}/10).`);
    } else if (participationScore < 6.0) {
      riskScore += 10;
      reasons.push(`Moderate-low classroom participation (${participationScore}/10) with room to engage.`);
    } else if (participationScore >= 7.5) {
      positiveSignals.push(`High classroom participation average (${participationScore}/10).`);
    }
  }

  // Only flag overdue assignments (due on or before latestActivityDate) as missing coursework
  const overdueAssignments = studentAssignments.filter(a => {
    const dueIso = extractIsoDate(a.dueDate);
    return dueIso !== null && dueIso <= latestActivityDate;
  });
  const overdueMissingCount = overdueAssignments.filter(
    a => !studentSubms.some(s => s.assignmentId === a.id)
  ).length;

  if (overdueAssignments.length > 0) {
    if (overdueMissingCount > 0) {
      riskScore += overdueMissingCount >= 2 ? 22 : 14;
      reasons.push(
        `Missing overdue coursework: ${overdueMissingCount} of ${overdueAssignments.length} past-due assignments not submitted.`
      );
    } else {
      positiveSignals.push(
        `Submitted all ${overdueAssignments.length} due assignment${overdueAssignments.length === 1 ? '' : 's'} on time.`
      );
    }
  }

  if (quizAveragePercent !== null && quizAveragePercent < 65) {
    riskScore += 14;
    reasons.push(`Below-target quiz average (${quizAveragePercent}% across ${quizzesAttempted} attempts).`);
  } else if (quizAveragePercent !== null && quizAveragePercent >= 85) {
    positiveSignals.push(`High quiz mastery (${quizAveragePercent}% average).`);
  }

  if (codingAveragePercent !== null && codingAveragePercent < 60) {
    riskScore += 12;
    reasons.push(`Low coding lab score (${codingAveragePercent}%).`);
  } else if (codingAveragePercent !== null && codingAveragePercent >= 85) {
    positiveSignals.push(`Strong coding lab execution (${codingAveragePercent}%).`);
  }

  if (engagementScore > 0 && engagementScore < 55) {
    riskScore += 15;
    reasons.push(`Overall engagement index is low at ${engagementScore}/100.`);
  }

  riskScore = Math.min(100, riskScore);

  let status: StudentRiskStatus = 'Normal';
  if (riskScore >= 45 || (totalClassesConducted > 0 && attendancePercentage < threshold - 5)) {
    status = 'At Risk';
  } else if (riskScore >= 20 || (totalClassesConducted > 0 && attendancePercentage < threshold)) {
    status = 'Attention Needed';
  }

  const studentInterventions = interventions
    .filter(i => i.studentId === student.id)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  return {
    student,
    overview: {
      attendancePercentage,
      totalClassesConducted,
      classesAttended,
      classesAbsent,
      classesLate,
      classesExcused,
      engagementScore,
      participationScore,
      participationEntryCount: studentParticipationEntries.length,
      rubricScoreOutOf5,
      assignmentCompletionPercent,
      assignmentsSubmitted,
      assignmentsTotal,
      assignmentAveragePercent,
      quizAveragePercent,
      quizzesAttempted,
      quizzesTotal,
      codingAveragePercent,
      codingSubmitted,
      codingTotal,
    },
    trends: {
      attendance: attendanceTrend,
      engagement: engagementTrend,
      participation: participationTrend,
      academic: academicTrend,
    },
    riskAnalysis: {
      status,
      riskScore,
      reasons,
      positiveSignals,
    },
    recentAttendance: [...studentAttendance].reverse(),
    studentParticipationEntries,
    studentInterventions,
  };
}

// ============================================================================
// WEEKLY TEACHING INSIGHTS ANALYTICS (FEATURE 3)
// ============================================================================

function computeAttendancePct(records: AttendanceRecord[]): number {
  const valid = records.filter(r => !r.suspiciousAttempt);
  if (valid.length === 0) return 0;
  const attended = valid.filter(
    r => r.status === 'Present' || r.status === 'Late' || r.status === 'Excused'
  ).length;
  return Math.round((attended / valid.length) * 1000) / 10;
}

function computeEngagementFromSlices(params: {
  attendancePct: number;
  hasAttendance: boolean;
  participationAvg: number; // 0 - 10
  hasParticipation: boolean;
  assignmentCompletionPct: number | null;
  quizAvgPct: number | null;
}): number {
  const parts: Array<{ v: number; w: number }> = [];
  if (params.hasAttendance) parts.push({ v: params.attendancePct, w: 0.45 });
  if (params.hasParticipation) parts.push({ v: params.participationAvg * 10, w: 0.3 });
  if (params.assignmentCompletionPct !== null) parts.push({ v: params.assignmentCompletionPct, w: 0.15 });
  if (params.quizAvgPct !== null) parts.push({ v: params.quizAvgPct, w: 0.1 });
  const wSum = parts.reduce((s, p) => s + p.w, 0);
  if (wSum === 0) return 0;
  return Math.round((parts.reduce((s, p) => s + p.v * p.w, 0) / wSum) * 10) / 10;
}

export function computeWeeklyTeachingInsights(params: {
  facultyId: string;
  weekStart: string;
  facultyAssignments: FacultyAssignment[];
  sections: Section[];
  subjects: Subject[];
  users: User[];
  attendanceRecords: AttendanceRecord[];
  assignments: Assignment[];
  assignmentSubmissions: AssignmentSubmission[];
  quizzes: Quiz[];
  quizAttempts: QuizAttempt[];
  codingTests: CodingTest[];
  codingSubmissions: CodingSubmission[];
  participationEntries: ClassParticipationEntry[];
  participationScores: ParticipationScore[];
  interventions: Intervention[];
  systemSettings: SystemSettings;
}): WeeklyTeachingInsightsResult {
  const {
    facultyId,
    weekStart,
    facultyAssignments,
    sections,
    subjects,
    users,
    attendanceRecords,
    assignments,
    assignmentSubmissions,
    quizzes,
    quizAttempts,
    codingTests,
    codingSubmissions,
    participationEntries,
    participationScores,
    interventions,
    systemSettings,
  } = params;

  const myAssignments = facultyAssignments.filter(fa => fa.facultyId === facultyId);
  const mySectionIds = Array.from(new Set(myAssignments.map(fa => fa.sectionId)));
  const mySubjectIds = Array.from(new Set(myAssignments.map(fa => fa.subjectId)));

  const myStudents = users.filter(
    u => u.role === 'student' && u.sectionId && mySectionIds.includes(u.sectionId)
  );
  const myStudentIds = new Set(myStudents.map(s => s.id));
  const sectionMap = new Map(sections.map(s => [s.id, s]));
  const subjectMap = new Map(subjects.map(s => [s.id, s]));

  const currentBounds = getWeekBounds(weekStart);
  const prevBounds = getPreviousWeekBounds(currentBounds.weekStart);

  // Scope records to this teacher's sections & subjects
  const scopedAttendance = attendanceRecords.filter(
    r =>
      !r.suspiciousAttempt &&
      mySectionIds.includes(r.sectionId) &&
      (mySubjectIds.includes(r.subjectId) || myStudentIds.has(r.studentId))
  );
  const scopedParticipation = participationEntries.filter(
    e => mySectionIds.includes(e.sectionId) && mySubjectIds.includes(e.subjectId)
  );
  const scopedAssignments = assignments.filter(
    a => mySectionIds.includes(a.sectionId) && (a.facultyId === facultyId || mySubjectIds.includes(a.subjectId))
  );
  const scopedQuizzes = quizzes.filter(
    q => mySectionIds.includes(q.sectionId) && (q.facultyId === facultyId || mySubjectIds.includes(q.subjectId))
  );

  // Current & Previous week slices
  const curAtt = scopedAttendance.filter(r =>
    isDateInRange(extractIsoDate(r.date), currentBounds.weekStart, currentBounds.weekEnd)
  );
  const prevAtt = scopedAttendance.filter(r =>
    isDateInRange(extractIsoDate(r.date), prevBounds.weekStart, prevBounds.weekEnd)
  );

  const curPart = scopedParticipation.filter(e =>
    isDateInRange(extractIsoDate(e.date), currentBounds.weekStart, currentBounds.weekEnd)
  );
  const prevPart = scopedParticipation.filter(e =>
    isDateInRange(extractIsoDate(e.date), prevBounds.weekStart, prevBounds.weekEnd)
  );

  const curQuizAttempts = quizAttempts.filter(
    qa =>
      myStudentIds.has(qa.studentId) &&
      scopedQuizzes.some(q => q.id === qa.quizId) &&
      isDateInRange(extractIsoDate(qa.attemptedAt), currentBounds.weekStart, currentBounds.weekEnd)
  );
  const prevQuizAttempts = quizAttempts.filter(
    qa =>
      myStudentIds.has(qa.studentId) &&
      scopedQuizzes.some(q => q.id === qa.quizId) &&
      isDateInRange(extractIsoDate(qa.attemptedAt), prevBounds.weekStart, prevBounds.weekEnd)
  );

  const averageAttendancePercent = computeAttendancePct(curAtt);
  const prevAttendancePercent = computeAttendancePct(prevAtt);
  const attendanceDelta = Math.round((averageAttendancePercent - prevAttendancePercent) * 10) / 10;

  const averageParticipationScore =
    curPart.length > 0
      ? Math.round((curPart.reduce((s, e) => s + getEntryNormalizedScore(e), 0) / curPart.length) * 10) / 10
      : 0;
  const prevParticipationScore =
    prevPart.length > 0
      ? Math.round((prevPart.reduce((s, e) => s + getEntryNormalizedScore(e), 0) / prevPart.length) * 10) / 10
      : 0;
  const participationDelta = Math.round((averageParticipationScore - prevParticipationScore) * 10) / 10;

  // Assignment completion across active teacher assignments (created on or before weekEnd)
  const relevantAssignments = scopedAssignments.filter(a => {
    const createdIso = extractIsoDate(a.createdAt);
    return !createdIso || createdIso <= currentBounds.weekEnd;
  });
  let assignmentsExpectedCount = 0;
  let assignmentsSubmittedCount = 0;
  relevantAssignments.forEach(asg => {
    const secStudents = myStudents.filter(st => st.sectionId === asg.sectionId);
    assignmentsExpectedCount += secStudents.length;
    secStudents.forEach(st => {
      const submitted = assignmentSubmissions.some(
        s =>
          s.assignmentId === asg.id &&
          s.studentId === st.id &&
          (!extractIsoDate(s.submittedAt) || extractIsoDate(s.submittedAt)! <= currentBounds.weekEnd)
      );
      if (submitted) assignmentsSubmittedCount += 1;
    });
  });
  const assignmentCompletionPercent =
    assignmentsExpectedCount > 0
      ? Math.round((assignmentsSubmittedCount / assignmentsExpectedCount) * 1000) / 10
      : null;

  const curQuizAvg =
    curQuizAttempts.length > 0
      ? Math.round(
          (curQuizAttempts.reduce((s, q) => s + (q.maxScore > 0 ? (q.score / q.maxScore) * 100 : 0), 0) /
            curQuizAttempts.length) *
            10
        ) / 10
      : null;
  const prevQuizAvg =
    prevQuizAttempts.length > 0
      ? Math.round(
          (prevQuizAttempts.reduce((s, q) => s + (q.maxScore > 0 ? (q.score / q.maxScore) * 100 : 0), 0) /
            prevQuizAttempts.length) *
            10
        ) / 10
      : null;

  const averageEngagementScore = computeEngagementFromSlices({
    attendancePct: averageAttendancePercent,
    hasAttendance: curAtt.length > 0,
    participationAvg: averageParticipationScore,
    hasParticipation: curPart.length > 0,
    assignmentCompletionPct: assignmentCompletionPercent,
    quizAvgPct: curQuizAvg,
  });

  const prevEngagementScore = computeEngagementFromSlices({
    attendancePct: prevAttendancePercent,
    hasAttendance: prevAtt.length > 0,
    participationAvg: prevParticipationScore,
    hasParticipation: prevPart.length > 0,
    assignmentCompletionPct: assignmentCompletionPercent,
    quizAvgPct: prevQuizAvg,
  });

  const engagementDelta = Math.round((averageEngagementScore - prevEngagementScore) * 10) / 10;

  // Class-wise breakdown
  const classComparison: WeeklyClassInsight[] = mySectionIds.map(secId => {
    const fa = myAssignments.find(a => a.sectionId === secId);
    const sub = fa ? subjectMap.get(fa.subjectId) : undefined;
    const secStudents = myStudents.filter(s => s.sectionId === secId);
    const secCurAtt = curAtt.filter(r => r.sectionId === secId);
    const secPrevAtt = prevAtt.filter(r => r.sectionId === secId);
    const secCurPart = curPart.filter(e => e.sectionId === secId);
    const secPrevPart = prevPart.filter(e => e.sectionId === secId);

    const attPct = computeAttendancePct(secCurAtt);
    const prevAttPct = computeAttendancePct(secPrevAtt);
    const partAvg =
      secCurPart.length > 0
        ? Math.round((secCurPart.reduce((s, e) => s + getEntryNormalizedScore(e), 0) / secCurPart.length) * 10) / 10
        : 0;
    const prevPartAvg =
      secPrevPart.length > 0
        ? Math.round((secPrevPart.reduce((s, e) => s + getEntryNormalizedScore(e), 0) / secPrevPart.length) * 10) / 10
        : 0;

    const engScore = computeEngagementFromSlices({
      attendancePct: attPct,
      hasAttendance: secCurAtt.length > 0,
      participationAvg: partAvg,
      hasParticipation: secCurPart.length > 0,
      assignmentCompletionPct: null,
      quizAvgPct: null,
    });
    const prevEngScore = computeEngagementFromSlices({
      attendancePct: prevAttPct,
      hasAttendance: secPrevAtt.length > 0,
      participationAvg: prevPartAvg,
      hasParticipation: secPrevPart.length > 0,
      assignmentCompletionPct: null,
      quizAvgPct: null,
    });

    return {
      sectionId: secId,
      sectionName: sectionMap.get(secId)?.name || secId,
      subjectId: fa?.subjectId || '',
      subjectName: sub?.name || 'Assigned Course',
      attendancePercent: attPct,
      prevAttendancePercent: prevAttPct,
      attendanceDelta: Math.round((attPct - prevAttPct) * 10) / 10,
      engagementScore: engScore,
      prevEngagementScore: prevEngScore,
      engagementDelta: Math.round((engScore - prevEngScore) * 10) / 10,
      participationAvg: partAvg,
      studentCount: secStudents.length,
      recordsCount: secCurAtt.length + secCurPart.length,
    };
  });

  const classesWithData = classComparison.filter(c => c.recordsCount > 0);
  const mostEngagedClass =
    classesWithData.length > 0
      ? [...classesWithData].sort((a, b) => b.engagementScore - a.engagementScore || b.participationAvg - a.participationAvg)[0]
      : null;
  const lowestAttendanceClass =
    classesWithData.filter(c => curAtt.some(r => r.sectionId === c.sectionId)).length > 0
      ? [...classesWithData]
          .filter(c => curAtt.some(r => r.sectionId === c.sectionId))
          .sort((a, b) => a.attendancePercent - b.attendancePercent)[0]
      : null;

  // Daily trends (Mon - Sun)
  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const dailyTrends = dayNames.map((day, idx) => {
    const curDate = addDaysIso(currentBounds.weekStart, idx);
    const prevDate = addDaysIso(prevBounds.weekStart, idx);

    const dCurAtt = curAtt.filter(r => extractIsoDate(r.date) === curDate);
    const dPrevAtt = prevAtt.filter(r => extractIsoDate(r.date) === prevDate);
    const dCurPart = curPart.filter(e => extractIsoDate(e.date) === curDate);
    const dPrevPart = prevPart.filter(e => extractIsoDate(e.date) === prevDate);

    const curAttPct = computeAttendancePct(dCurAtt);
    const prevAttPct = computeAttendancePct(dPrevAtt);
    const curPartAvg =
      dCurPart.length > 0
        ? Math.round((dCurPart.reduce((s, e) => s + getEntryNormalizedScore(e), 0) / dCurPart.length) * 10) / 10
        : 0;
    const prevPartAvg =
      dPrevPart.length > 0
        ? Math.round((dPrevPart.reduce((s, e) => s + getEntryNormalizedScore(e), 0) / dPrevPart.length) * 10) / 10
        : 0;

    return {
      day,
      date: curDate,
      attendancePercent: curAttPct,
      prevAttendancePercent: prevAttPct,
      engagementScore: computeEngagementFromSlices({
        attendancePct: curAttPct,
        hasAttendance: dCurAtt.length > 0,
        participationAvg: curPartAvg,
        hasParticipation: dCurPart.length > 0,
        assignmentCompletionPct: null,
        quizAvgPct: null,
      }),
      prevEngagementScore: computeEngagementFromSlices({
        attendancePct: prevAttPct,
        hasAttendance: dPrevAtt.length > 0,
        participationAvg: prevPartAvg,
        hasParticipation: dPrevPart.length > 0,
        assignmentCompletionPct: null,
        quizAvgPct: null,
      }),
      participationAvg: curPartAvg,
    };
  });

  // Per-student risk & declining checks
  const threshold = systemSettings.attendanceThresholdPercent || 75;
  const attentionStudents: WeeklyTeachingInsightsResult['attentionStudents'] = [];
  const decliningAttendanceStudents: DecliningStudentInsight[] = [];
  const decliningEngagementStudents: DecliningStudentInsight[] = [];

  myStudents.forEach(student => {
    const profile = computeStudent360Profile({
      student,
      attendanceRecords: scopedAttendance,
      assignments: scopedAssignments,
      assignmentSubmissions,
      quizzes: scopedQuizzes,
      quizAttempts,
      codingTests,
      codingSubmissions,
      participationEntries: scopedParticipation,
      participationScores,
      interventions,
      systemSettings,
      dateRange: 'all',
    });

    const secName = sectionMap.get(student.sectionId || '')?.name || student.sectionId || 'Unknown';

    if (profile.riskAnalysis.status !== 'Normal') {
      attentionStudents.push({
        studentId: student.id,
        studentName: student.name,
        rollNumber: student.rollNumber || student.id,
        sectionId: student.sectionId || '',
        sectionName: secName,
        status: profile.riskAnalysis.status,
        attendancePercent: profile.overview.attendancePercentage,
        engagementScore: profile.overview.engagementScore,
        reason: profile.riskAnalysis.reasons[0] || 'Requires academic review',
      });
    }

    // Compare student's current week vs previous week attendance
    const stCurAtt = curAtt.filter(r => r.studentId === student.id);
    const stPrevAtt = prevAtt.filter(r => r.studentId === student.id);
    if (stCurAtt.length > 0 && stPrevAtt.length > 0) {
      const curPct = computeAttendancePct(stCurAtt);
      const prevPct = computeAttendancePct(stPrevAtt);
      const delta = Math.round((curPct - prevPct) * 10) / 10;
      if (delta <= -5 || (curPct < threshold && delta < 0)) {
        decliningAttendanceStudents.push({
          studentId: student.id,
          studentName: student.name,
          rollNumber: student.rollNumber || student.id,
          sectionId: student.sectionId || '',
          sectionName: secName,
          currentValue: curPct,
          previousValue: prevPct,
          delta,
          reason: `Dropped from ${prevPct}% to ${curPct}% (${delta}%)`,
        });
      }
    } else if (stCurAtt.length > 0) {
      const curPct = computeAttendancePct(stCurAtt);
      if (curPct < threshold) {
        decliningAttendanceStudents.push({
          studentId: student.id,
          studentName: student.name,
          rollNumber: student.rollNumber || student.id,
          sectionId: student.sectionId || '',
          sectionName: secName,
          currentValue: curPct,
          previousValue: profile.overview.attendancePercentage,
          delta: Math.round((curPct - profile.overview.attendancePercentage) * 10) / 10,
          reason: `Weekly attendance fell to ${curPct}% (below ${threshold}%)`,
        });
      }
    }

    // Compare student's current week vs previous week engagement
    const stCurPart = curPart.filter(e => e.studentId === student.id);
    const stPrevPart = prevPart.filter(e => e.studentId === student.id);
    const curEng = computeEngagementFromSlices({
      attendancePct: computeAttendancePct(stCurAtt),
      hasAttendance: stCurAtt.length > 0,
      participationAvg:
        stCurPart.length > 0
          ? stCurPart.reduce((s, e) => s + getEntryNormalizedScore(e), 0) / stCurPart.length
          : 0,
      hasParticipation: stCurPart.length > 0,
      assignmentCompletionPct: null,
      quizAvgPct: null,
    });
    const prevEng = computeEngagementFromSlices({
      attendancePct: computeAttendancePct(stPrevAtt),
      hasAttendance: stPrevAtt.length > 0,
      participationAvg:
        stPrevPart.length > 0
          ? stPrevPart.reduce((s, e) => s + getEntryNormalizedScore(e), 0) / stPrevPart.length
          : 0,
      hasParticipation: stPrevPart.length > 0,
      assignmentCompletionPct: null,
      quizAvgPct: null,
    });

    if ((stCurAtt.length > 0 || stCurPart.length > 0) && (stPrevAtt.length > 0 || stPrevPart.length > 0)) {
      const engDelta = Math.round((curEng - prevEng) * 10) / 10;
      if (engDelta <= -5 || (curEng < 60 && engDelta < 0)) {
        decliningEngagementStudents.push({
          studentId: student.id,
          studentName: student.name,
          rollNumber: student.rollNumber || student.id,
          sectionId: student.sectionId || '',
          sectionName: secName,
          currentValue: curEng,
          previousValue: prevEng,
          delta: engDelta,
          reason: `Engagement fell from ${prevEng} to ${curEng} (${engDelta} pts)`,
        });
      }
    } else if (stCurPart.length > 0 && curEng < 55) {
      decliningEngagementStudents.push({
        studentId: student.id,
        studentName: student.name,
        rollNumber: student.rollNumber || student.id,
        sectionId: student.sectionId || '',
        sectionName: secName,
        currentValue: curEng,
        previousValue: profile.overview.engagementScore,
        delta: Math.round((curEng - profile.overview.engagementScore) * 10) / 10,
        reason: `Low weekly engagement (${curEng}/100) with Low participation`,
      });
    }
  });

  decliningAttendanceStudents.sort((a, b) => a.delta - b.delta);
  decliningEngagementStudents.sort((a, b) => a.delta - b.delta);
  attentionStudents.sort((a, b) => a.attendancePercent - b.attendancePercent);

  const weekComparisonBars = [
    {
      metric: 'Attendance %',
      previousWeek: prevAttendancePercent,
      currentWeek: averageAttendancePercent,
      unit: '%',
    },
    {
      metric: 'Engagement',
      previousWeek: prevEngagementScore,
      currentWeek: averageEngagementScore,
      unit: '/100',
    },
    {
      metric: 'Participation',
      previousWeek: Math.round(prevParticipationScore * 100) / 10,
      currentWeek: Math.round(averageParticipationScore * 100) / 10,
      unit: '%',
    },
  ];
  if (assignmentCompletionPercent !== null) {
    weekComparisonBars.push({
      metric: 'Assignments',
      previousWeek: assignmentCompletionPercent,
      currentWeek: assignmentCompletionPercent,
      unit: '%',
    });
  }

  const hasCurrentWeekData = curAtt.length > 0 || curPart.length > 0 || curQuizAttempts.length > 0;

  // Synthesize data-driven AI Weekly Summary strictly from actual computed numbers
  const decliningClassCount = classComparison.filter(
    c => c.recordsCount > 0 && c.engagementDelta < 0
  ).length;

  let aiSummary = '';
  if (!hasCurrentWeekData) {
    aiSummary = `No lecture attendance or participation logs have been recorded for ${currentBounds.label} yet. Select an active teaching week above to inspect historical trends, or start a live attendance session and record classroom participation to populate this week's analytics.`;
  } else {
    const attPhrase =
      prevAtt.length > 0
        ? attendanceDelta > 0
          ? `Attendance improved this week by ${Math.abs(attendanceDelta).toFixed(1)}% to ${averageAttendancePercent.toFixed(1)}%.`
          : attendanceDelta < 0
            ? `Attendance declined this week by ${Math.abs(attendanceDelta).toFixed(1)}% to ${averageAttendancePercent.toFixed(1)}%.`
            : `Attendance remained steady this week at ${averageAttendancePercent.toFixed(1)}%.`
        : `Average weekly attendance stands at ${averageAttendancePercent.toFixed(1)}% across ${curAtt.length} recorded student check-ins.`;

    const engPhrase =
      decliningClassCount > 0
        ? ` Engagement declined in ${decliningClassCount} ${decliningClassCount === 1 ? 'class' : 'classes'}, with an overall engagement index of ${averageEngagementScore.toFixed(1)}/100${curPart.length > 0 ? ` and a classroom participation average of ${averageParticipationScore.toFixed(1)}/10` : ''}.`
        : ` Overall engagement stands at ${averageEngagementScore.toFixed(1)}/100${prevEngagementScore > 0 ? ` (${engagementDelta >= 0 ? '+' : ''}${engagementDelta.toFixed(1)} pts vs previous week)` : ''}${curPart.length > 0 ? `, supported by a ${averageParticipationScore.toFixed(1)}/10 participation average` : ''}.`;

    const riskPhrase =
      attentionStudents.length > 0
        ? ` ${attentionStudents.length} ${attentionStudents.length === 1 ? 'student shows' : 'students show'} low attendance or engagement and may require proactive intervention${lowestAttendanceClass ? `, with ${lowestAttendanceClass.sectionName} recording the lowest attendance (${lowestAttendanceClass.attendancePercent.toFixed(1)}%)` : ''}.`
        : ` All tracked students are currently meeting attendance and engagement benchmarks.`;

    aiSummary = `${attPhrase}${engPhrase}${riskPhrase}`;
  }

  // Suggested teacher actions strictly driven by real metrics
  const suggestedActions: string[] = [];
  if (lowestAttendanceClass && lowestAttendanceClass.attendancePercent < threshold + 5) {
    suggestedActions.push(
      `Review attendance drop in ${lowestAttendanceClass.sectionName} (${lowestAttendanceClass.attendancePercent.toFixed(1)}%) and schedule a brief check-in at the start of the next ${lowestAttendanceClass.subjectName} lecture.`
    );
  }
  if (decliningAttendanceStudents.length > 0) {
    const topNames = decliningAttendanceStudents
      .slice(0, 3)
      .map(s => s.studentName)
      .join(', ');
    suggestedActions.push(
      `Follow up with ${topNames} regarding recent attendance decline and open a Recovery Plan from their Student 360° Profile.`
    );
  }
  if (decliningEngagementStudents.length > 0) {
    const topNames = decliningEngagementStudents
      .slice(0, 3)
      .map(s => s.studentName)
      .join(', ');
    suggestedActions.push(
      `Encourage active classroom participation from ${topNames} via targeted cold-calling, pair lab reviews, or live poll checks.`
    );
  }
  if (assignmentCompletionPercent !== null && assignmentCompletionPercent < 75) {
    suggestedActions.push(
      `Send an assignment reminder notice: current submission completion is ${assignmentCompletionPercent.toFixed(1)}% (${assignmentsSubmittedCount}/${assignmentsExpectedCount}).`
    );
  }
  if (mostEngagedClass) {
    suggestedActions.push(
      `Replicate interactive practices from ${mostEngagedClass.sectionName} (highest engagement at ${mostEngagedClass.engagementScore.toFixed(1)}/100) across lower-engagement sections.`
    );
  }
  if (suggestedActions.length === 0) {
    suggestedActions.push(
      'Continue recording live attendance and quick classroom participation scores each session to maintain accurate weekly trend tracking.'
    );
  }

  return {
    weekStart: currentBounds.weekStart,
    weekEnd: currentBounds.weekEnd,
    weekLabel: currentBounds.label,
    prevWeekStart: prevBounds.weekStart,
    prevWeekEnd: prevBounds.weekEnd,
    prevWeekLabel: prevBounds.label,
    averageAttendancePercent,
    prevAttendancePercent,
    attendanceDelta,
    averageEngagementScore,
    prevEngagementScore,
    engagementDelta,
    assignmentCompletionPercent,
    assignmentsSubmittedCount,
    assignmentsExpectedCount,
    averageParticipationScore,
    prevParticipationScore,
    participationDelta,
    studentsRequiringAttentionCount: attentionStudents.length,
    attentionStudents,
    mostEngagedClass,
    lowestAttendanceClass,
    decliningAttendanceStudents,
    decliningEngagementStudents,
    dailyTrends,
    classComparison,
    weekComparisonBars,
    aiSummary,
    suggestedActions,
    hasCurrentWeekData,
  };
}

// ============================================================================
// WEEKLY REPORT EXPORT FORMATTERS
// ============================================================================

export function buildWeeklyReportPayload(
  faculty: User,
  insights: WeeklyTeachingInsightsResult
): Omit<WeeklyTeachingReport, 'id' | 'generatedAt'> {
  return {
    facultyId: faculty.id,
    facultyName: faculty.name,
    weekStart: insights.weekStart,
    weekEnd: insights.weekEnd,
    averageAttendancePercent: insights.averageAttendancePercent,
    attendanceDelta: insights.attendanceDelta,
    averageEngagementScore: insights.averageEngagementScore,
    engagementDelta: insights.engagementDelta,
    assignmentCompletionPercent: insights.assignmentCompletionPercent,
    averageParticipationScore: insights.averageParticipationScore,
    studentsRequiringAttentionCount: insights.studentsRequiringAttentionCount,
    mostEngagedClass: insights.mostEngagedClass?.sectionName || 'N/A',
    lowestAttendanceClass: insights.lowestAttendanceClass?.sectionName || 'N/A',
    summary: insights.aiSummary,
    suggestedActions: insights.suggestedActions,
    classBreakdown: insights.classComparison.map(c => ({
      sectionId: c.sectionId,
      sectionName: c.sectionName,
      subjectName: c.subjectName,
      attendancePercent: c.attendancePercent,
      engagementScore: c.engagementScore,
      participationAvg: c.participationAvg,
      studentCount: c.studentCount,
    })),
    studentConcerns: insights.attentionStudents.map(s => ({
      studentId: s.studentId,
      studentName: s.studentName,
      sectionName: s.sectionName,
      reason: s.reason,
    })),
  };
}

export function formatWeeklyReportText(report: Omit<WeeklyTeachingReport, 'id' | 'generatedAt'> & { generatedAt?: string }): string {
  const lines: string[] = [
    '====================================================================',
    'WEEKLY TEACHING INSIGHTS REPORT',
    '====================================================================',
    `Faculty:        ${report.facultyName}`,
    `Reporting Week: ${report.weekStart} to ${report.weekEnd}`,
    `Generated At:   ${report.generatedAt || new Date().toISOString()}`,
    '',
    '1. EXECUTIVE SUMMARY',
    '--------------------------------------------------------------------',
    report.summary,
    '',
    '2. KEY WEEKLY METRICS',
    '--------------------------------------------------------------------',
    `- Average Attendance:           ${report.averageAttendancePercent}% (${report.attendanceDelta >= 0 ? '+' : ''}${report.attendanceDelta}% vs prev week)`,
    `- Average Engagement Score:     ${report.averageEngagementScore}/100 (${report.engagementDelta >= 0 ? '+' : ''}${report.engagementDelta} vs prev week)`,
    `- Classroom Participation Avg:  ${report.averageParticipationScore}/10`,
    `- Assignment Completion:        ${report.assignmentCompletionPercent !== null ? `${report.assignmentCompletionPercent}%` : 'N/A'}`,
    `- Students Requiring Attention: ${report.studentsRequiringAttentionCount}`,
    `- Most Engaged Class:           ${report.mostEngagedClass}`,
    `- Lowest Attendance Class:      ${report.lowestAttendanceClass}`,
    '',
    '3. CLASS-WISE PERFORMANCE',
    '--------------------------------------------------------------------',
    ...report.classBreakdown.map(
      c =>
        `- ${c.sectionName} (${c.subjectName}): Attendance ${c.attendancePercent}% | Engagement ${c.engagementScore}/100 | Participation ${c.participationAvg}/10 | Students: ${c.studentCount}`
    ),
    '',
    '4. STUDENT CONCERNS',
    '--------------------------------------------------------------------',
    ...(report.studentConcerns.length > 0
      ? report.studentConcerns.map(s => `- ${s.studentName} (${s.sectionName}): ${s.reason}`)
      : ['- No students currently flagged as Attention Needed or At Risk.']),
    '',
    '5. SUGGESTED TEACHER ACTIONS',
    '--------------------------------------------------------------------',
    ...report.suggestedActions.map((a, idx) => `${idx + 1}. ${a}`),
    '',
  ];
  return lines.join('\n');
}

export function formatWeeklyReportCsv(report: Omit<WeeklyTeachingReport, 'id' | 'generatedAt'>): string {
  const escapeCsv = (val: string | number | null) => {
    const str = val === null ? '' : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };
  const rows: string[] = [
    'Section,Subject,Attendance %,Engagement Score,Participation Avg (/10),Student Count',
    ...report.classBreakdown.map(c =>
      [
        escapeCsv(c.sectionName),
        escapeCsv(c.subjectName),
        c.attendancePercent,
        c.engagementScore,
        c.participationAvg,
        c.studentCount,
      ].join(',')
    ),
    '',
    'Flagged Student,Section,Concern Reason',
    ...report.studentConcerns.map(s =>
      [escapeCsv(s.studentName), escapeCsv(s.sectionName), escapeCsv(s.reason)].join(',')
    ),
  ];
  return rows.join('\n');
}
