import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getWeekBounds,
  getPreviousWeekBounds,
  getAvailableWeeks,
  computeParticipationScoreFromInput,
  computeParticipationAnalytics,
  computeStudent360Profile,
  computeWeeklyTeachingInsights,
  buildWeeklyReportPayload,
  formatWeeklyReportText,
  formatWeeklyReportCsv,
} from './teacherAnalytics';
import {
  SEED_USERS,
  SEED_SECTIONS,
  SEED_SUBJECTS,
  SEED_FACULTY_ASSIGNMENTS,
  SEED_ATTENDANCE_RECORDS,
  SEED_ASSIGNMENTS,
  SEED_ASSIGNMENT_SUBMISSIONS,
  SEED_QUIZZES,
  SEED_QUIZ_ATTEMPTS,
  SEED_CODING_TESTS,
  SEED_CODING_SUBMISSIONS,
  SEED_PARTICIPATION_ENTRIES,
  SEED_PARTICIPATION_SCORES,
  SEED_INTERVENTIONS,
  DEFAULT_SYSTEM_SETTINGS,
} from '../data/seedData';

describe('teacherAnalytics — Date & Week Helpers', () => {
  it('computes Monday-to-Sunday ISO week bounds accurately', () => {
    // 2026-10-28 is a Wednesday
    const bounds = getWeekBounds('2026-10-28');
    assert.equal(bounds.weekStart, '2026-10-26');
    assert.equal(bounds.weekEnd, '2026-11-01');

    const prev = getPreviousWeekBounds(bounds.weekStart);
    assert.equal(prev.weekStart, '2026-10-19');
    assert.equal(prev.weekEnd, '2026-10-25');
  });

  it('defaults available weeks to the latest week containing actual records', () => {
    const { weeks, defaultWeekStart } = getAvailableWeeks({
      attendanceRecords: SEED_ATTENDANCE_RECORDS,
      participationEntries: SEED_PARTICIPATION_ENTRIES,
      assignmentSubmissions: SEED_ASSIGNMENT_SUBMISSIONS,
      quizAttempts: SEED_QUIZ_ATTEMPTS,
      referenceDateIso: '2026-11-27',
    });
    assert.ok(weeks.length >= 2);
    assert.equal(defaultWeekStart, '2026-10-19');
  });
});

describe('teacherAnalytics — Feature 1: Student 360 Profile', () => {
  it('classifies low-attendance student (Priya Patel) as At Risk with concrete reasons', () => {
    const priya = SEED_USERS.find(u => u.id === 'stud-priya')!;
    const profile = computeStudent360Profile({
      student: priya,
      attendanceRecords: SEED_ATTENDANCE_RECORDS,
      assignments: SEED_ASSIGNMENTS,
      assignmentSubmissions: SEED_ASSIGNMENT_SUBMISSIONS,
      quizzes: SEED_QUIZZES,
      quizAttempts: SEED_QUIZ_ATTEMPTS,
      codingTests: SEED_CODING_TESTS,
      codingSubmissions: SEED_CODING_SUBMISSIONS,
      participationEntries: SEED_PARTICIPATION_ENTRIES,
      participationScores: SEED_PARTICIPATION_SCORES,
      interventions: SEED_INTERVENTIONS,
      systemSettings: DEFAULT_SYSTEM_SETTINGS,
      dateRange: 'all',
    });

    assert.ok(profile.overview.totalClassesConducted > 0);
    assert.ok(profile.overview.attendancePercentage < 75);
    assert.equal(profile.riskAnalysis.status, 'At Risk');
    assert.ok(profile.riskAnalysis.reasons.length >= 2);
    assert.ok(profile.trends.attendance.length > 0);
    assert.ok(profile.trends.participation.length > 0);
    assert.equal(profile.studentInterventions.length, 1);
  });

  it('classifies high-performing student (Aarav Sharma) as Normal with positive signals', () => {
    const aarav = SEED_USERS.find(u => u.id === 'stud-aarav')!;
    const profile = computeStudent360Profile({
      student: aarav,
      attendanceRecords: SEED_ATTENDANCE_RECORDS,
      assignments: SEED_ASSIGNMENTS,
      assignmentSubmissions: SEED_ASSIGNMENT_SUBMISSIONS,
      quizzes: SEED_QUIZZES,
      quizAttempts: SEED_QUIZ_ATTEMPTS,
      codingTests: SEED_CODING_TESTS,
      codingSubmissions: SEED_CODING_SUBMISSIONS,
      participationEntries: SEED_PARTICIPATION_ENTRIES,
      participationScores: SEED_PARTICIPATION_SCORES,
      interventions: SEED_INTERVENTIONS,
      systemSettings: DEFAULT_SYSTEM_SETTINGS,
      dateRange: '14d',
    });

    assert.equal(profile.riskAnalysis.status, 'Normal');
    assert.ok(profile.overview.attendancePercentage >= 85);
    assert.ok(profile.overview.participationScore >= 8);
    assert.ok(profile.riskAnalysis.positiveSignals.length >= 1);
  });
});

describe('teacherAnalytics — Feature 2: Classroom Participation Tracker', () => {
  it('computes accurate scores from tracked activities and participation level', () => {
    const highResult = computeParticipationScoreFromInput(
      {
        questionsAsked: 2,
        questionsAnswered: 2,
        discussionParticipation: true,
        groupActivityParticipation: true,
        quizParticipation: true,
        classroomActivitiesCompleted: true,
      },
      'High'
    );
    assert.equal(highResult.score, 10);
    assert.equal(highResult.points, 5);
    assert.equal(highResult.category, 'Question');

    const lowResult = computeParticipationScoreFromInput(
      {
        questionsAsked: 0,
        questionsAnswered: 0,
        discussionParticipation: false,
        groupActivityParticipation: false,
        quizParticipation: false,
        classroomActivitiesCompleted: false,
      },
      'Low'
    );
    assert.ok(lowResult.score <= 2.5);
    assert.equal(lowResult.points, 1);
  });

  it('aggregates class, subject, trend, most active, and low-participation students accurately', () => {
    const rameshAssignments = SEED_FACULTY_ASSIGNMENTS.filter(fa => fa.facultyId === 'fac-ramesh');
    const analytics = computeParticipationAnalytics({
      entries: SEED_PARTICIPATION_ENTRIES,
      students: SEED_USERS,
      sections: SEED_SECTIONS,
      subjects: SEED_SUBJECTS,
      allowedSectionIds: Array.from(new Set(rameshAssignments.map(a => a.sectionId))),
      allowedSubjectIds: Array.from(new Set(rameshAssignments.map(a => a.subjectId))),
    });

    assert.equal(analytics.totalEntries, SEED_PARTICIPATION_ENTRIES.length);
    assert.ok(analytics.overallAverageScore > 0);
    assert.ok(analytics.mostActiveStudents.length > 0);
    assert.ok(analytics.consistentlyLowStudents.length > 0);
    assert.ok(analytics.classComparison.length > 0);
    assert.ok(analytics.subjectComparison.length > 0);
    assert.ok(analytics.trendOverTime.length >= 4);
  });
});

describe('teacherAnalytics — Feature 3: Weekly Teaching Insights', () => {
  it('computes week-over-week metrics, class comparison, declining students, and report exports', () => {
    const ramesh = SEED_USERS.find(u => u.id === 'fac-ramesh')!;
    const insights = computeWeeklyTeachingInsights({
      facultyId: ramesh.id,
      weekStart: '2026-10-19',
      facultyAssignments: SEED_FACULTY_ASSIGNMENTS,
      sections: SEED_SECTIONS,
      subjects: SEED_SUBJECTS,
      users: SEED_USERS,
      attendanceRecords: SEED_ATTENDANCE_RECORDS,
      assignments: SEED_ASSIGNMENTS,
      assignmentSubmissions: SEED_ASSIGNMENT_SUBMISSIONS,
      quizzes: SEED_QUIZZES,
      quizAttempts: SEED_QUIZ_ATTEMPTS,
      codingTests: SEED_CODING_TESTS,
      codingSubmissions: SEED_CODING_SUBMISSIONS,
      participationEntries: SEED_PARTICIPATION_ENTRIES,
      participationScores: SEED_PARTICIPATION_SCORES,
      interventions: SEED_INTERVENTIONS,
      systemSettings: DEFAULT_SYSTEM_SETTINGS,
    });

    assert.equal(insights.hasCurrentWeekData, true);
    assert.ok(insights.averageAttendancePercent > 0);
    assert.ok(insights.averageEngagementScore > 0);
    assert.ok(insights.averageParticipationScore > 0);
    assert.ok(insights.studentsRequiringAttentionCount > 0);
    assert.ok(insights.mostEngagedClass !== null);
    assert.ok(insights.lowestAttendanceClass !== null);
    assert.equal(insights.dailyTrends.length, 7);
    assert.ok(insights.aiSummary.length > 40);
    assert.ok(insights.suggestedActions.length >= 1);

    const payload = buildWeeklyReportPayload(ramesh, insights);
    const txt = formatWeeklyReportText(payload);
    const csv = formatWeeklyReportCsv(payload);
    assert.ok(txt.includes('WEEKLY TEACHING INSIGHTS REPORT'));
    assert.ok(txt.includes(ramesh.name));
    assert.ok(csv.includes('Section,Subject,Attendance %'));
  });
});
