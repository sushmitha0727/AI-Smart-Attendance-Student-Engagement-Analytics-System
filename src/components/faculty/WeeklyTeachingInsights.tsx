import React, { useMemo, useState, useEffect } from 'react';
import {
  Calendar,
  TrendingUp,
  TrendingDown,
  Sparkles,
  FileText,
  Download,
  AlertTriangle,
  Award,
  CheckCircle2,
  X,
  ChevronLeft,
  ChevronRight,
  BarChart3,
  Users,
  Activity,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { useApp } from '../../context/AppContext';
import {
  getAvailableWeeks,
  computeWeeklyTeachingInsights,
  buildWeeklyReportPayload,
  formatWeeklyReportText,
  formatWeeklyReportCsv,
  shortenSectionLabel,
} from '../../utils/teacherAnalytics';
import { WeeklyTeachingReport } from '../../types';

interface WeeklyTeachingInsightsProps {
  onOpenStudent360: (studentId: string) => void;
}

export const WeeklyTeachingInsights: React.FC<WeeklyTeachingInsightsProps> = ({
  onOpenStudent360,
}) => {
  const {
    currentUser,
    users,
    sections,
    subjects,
    facultyAssignments,
    attendanceRecords,
    assignments,
    assignmentSubmissions,
    quizzes,
    quizAttempts,
    codingTests,
    codingSubmissions,
    classParticipationEntries,
    participationScores,
    interventions,
    systemSettings,
    isDarkMode,
    saveWeeklyReport,
  } = useApp();

  const myAssignments = useMemo(
    () => facultyAssignments.filter(fa => fa.facultyId === currentUser.id),
    [facultyAssignments, currentUser.id]
  );
  const mySectionIds = useMemo(
    () => Array.from(new Set(myAssignments.map(fa => fa.sectionId))),
    [myAssignments]
  );
  const mySubjectIds = useMemo(
    () => Array.from(new Set(myAssignments.map(fa => fa.subjectId))),
    [myAssignments]
  );

  const scopedAttendance = useMemo(
    () => attendanceRecords.filter(r => mySectionIds.includes(r.sectionId)),
    [attendanceRecords, mySectionIds]
  );
  const scopedParticipation = useMemo(
    () =>
      classParticipationEntries.filter(
        e => mySectionIds.includes(e.sectionId) && mySubjectIds.includes(e.subjectId)
      ),
    [classParticipationEntries, mySectionIds, mySubjectIds]
  );

  const { weeks, defaultWeekStart } = useMemo(
    () =>
      getAvailableWeeks({
        attendanceRecords: scopedAttendance,
        participationEntries: scopedParticipation,
        assignmentSubmissions,
        quizAttempts,
      }),
    [scopedAttendance, scopedParticipation, assignmentSubmissions, quizAttempts]
  );

  const [selectedWeekStart, setSelectedWeekStart] = useState<string>(defaultWeekStart);
  const [generatedReport, setGeneratedReport] = useState<WeeklyTeachingReport | null>(null);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [reportNotice, setReportNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!weeks.some(w => w.weekStart === selectedWeekStart)) {
      setSelectedWeekStart(defaultWeekStart);
    }
  }, [weeks, selectedWeekStart, defaultWeekStart]);

  const insights = useMemo(
    () =>
      computeWeeklyTeachingInsights({
        facultyId: currentUser.id,
        weekStart: selectedWeekStart,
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
        participationEntries: classParticipationEntries,
        participationScores,
        interventions,
        systemSettings,
      }),
    [
      currentUser.id,
      selectedWeekStart,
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
      classParticipationEntries,
      participationScores,
      interventions,
      systemSettings,
    ]
  );

  const currentWeekIdx = weeks.findIndex(w => w.weekStart === selectedWeekStart);

  const triggerFileDownload = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleGenerateReport = async () => {
    setGeneratingReport(true);
    setReportNotice(null);
    try {
      const payload = buildWeeklyReportPayload(currentUser, insights);
      const saved = await saveWeeklyReport(payload);
      setGeneratedReport(saved);
      setReportNotice(`Weekly report generated & saved for ${insights.weekLabel}.`);
    } catch (e: any) {
      setReportNotice(e?.message || 'Generated weekly report preview.');
    } finally {
      setGeneratingReport(false);
    }
  };

  const handleDownloadTextReport = () => {
    const payload = generatedReport || buildWeeklyReportPayload(currentUser, insights);
    const txt = formatWeeklyReportText(payload);
    triggerFileDownload(
      txt,
      `weekly-teaching-insights-${insights.weekStart}.txt`,
      'text/plain;charset=utf-8'
    );
  };

  const handleDownloadCsvReport = () => {
    const payload = generatedReport || buildWeeklyReportPayload(currentUser, insights);
    const csv = formatWeeklyReportCsv(payload);
    triggerFileDownload(
      csv,
      `weekly-teaching-insights-${insights.weekStart}.csv`,
      'text/csv;charset=utf-8'
    );
  };

  const axisTickColor = isDarkMode ? '#94a3b8' : '#64748b';
  const gridColor = isDarkMode ? '#334155' : '#e2e8f0';
  const tooltipStyle = {
    backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
    borderColor: isDarkMode ? '#334155' : '#e2e8f0',
    borderRadius: '0.75rem',
    fontSize: '12px',
    color: isDarkMode ? '#f1f5f9' : '#0f172a',
  };

  const renderDeltaBadge = (delta: number, suffix = '%', hasPrev = true) => {
    if (!hasPrev) {
      return (
        <span className="text-[11px] text-slate-400 font-medium">No prior week baseline</span>
      );
    }
    const positive = delta >= 0;
    return (
      <span
        className={`inline-flex items-center gap-0.5 text-[11px] font-bold px-2 py-0.5 rounded-full ${
          positive
            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
            : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
        }`}
      >
        {positive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
        {positive ? '+' : ''}
        {delta.toFixed(1)}
        {suffix} vs prev wk
      </span>
    );
  };

  return (
    <section
      aria-label="Weekly Teaching Insights"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xs overflow-hidden"
    >
      {/* Section Header + Week Selector + Report Controls */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
              Weekly Teaching Insights
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Comparing <span className="font-semibold text-slate-700 dark:text-slate-300">{insights.weekLabel}</span>{' '}
            against previous week ({insights.prevWeekLabel})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Week Selector with prev/next arrows */}
          <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl overflow-hidden">
            <button
              type="button"
              aria-label="Older Week"
              disabled={currentWeekIdx < 0 || currentWeekIdx >= weeks.length - 1}
              onClick={() => {
                if (currentWeekIdx >= 0 && currentWeekIdx < weeks.length - 1) {
                  setSelectedWeekStart(weeks[currentWeekIdx + 1].weekStart);
                }
              }}
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-1.5 px-2">
              <Calendar className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
              <select
                aria-label="Select Teaching Week"
                value={selectedWeekStart}
                onChange={e => setSelectedWeekStart(e.target.value)}
                className="py-1.5 pr-1 text-xs font-semibold bg-transparent text-slate-900 dark:text-slate-100 focus:outline-hidden cursor-pointer"
              >
                {weeks.map(w => (
                  <option key={w.weekStart} value={w.weekStart} className="bg-white dark:bg-slate-900">
                    {w.label} {w.hasData ? `(${w.recordCount} logs)` : '(No logs yet)'}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              aria-label="Newer Week"
              disabled={currentWeekIdx <= 0}
              onClick={() => {
                if (currentWeekIdx > 0) {
                  setSelectedWeekStart(weeks[currentWeekIdx - 1].weekStart);
                }
              }}
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            disabled={generatingReport}
            onClick={handleGenerateReport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            {generatingReport ? 'Generating...' : 'Generate Weekly Report'}
          </button>

          <button
            type="button"
            onClick={handleDownloadTextReport}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Report
          </button>
        </div>
      </div>

      <div className="p-5 space-y-5">
        {reportNotice && (
          <div className="px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center justify-between">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              {reportNotice}
            </span>
            <button
              type="button"
              onClick={() => setReportNotice(null)}
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* AI-Generated Data-Driven Weekly Summary */}
        <div className="rounded-xl p-4 bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/70">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-800 dark:text-blue-300 mb-1.5">
            <Sparkles className="w-4 h-4" />
            AI-Generated Weekly Summary (Live System Data)
          </div>
          <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
            {insights.aiSummary}
          </p>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 bg-slate-50/50 dark:bg-slate-800/40">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Avg Attendance
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
              {insights.averageAttendancePercent.toFixed(1)}%
            </div>
            <div className="mt-2">
              {renderDeltaBadge(
                insights.attendanceDelta,
                '%',
                insights.prevAttendancePercent > 0
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 bg-slate-50/50 dark:bg-slate-800/40">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Avg Engagement
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
              {insights.averageEngagementScore.toFixed(1)}
              <span className="text-xs font-medium text-slate-400">/100</span>
            </div>
            <div className="mt-2">
              {renderDeltaBadge(
                insights.engagementDelta,
                ' pts',
                insights.prevEngagementScore > 0
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 bg-slate-50/50 dark:bg-slate-800/40">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>Participation Avg</span>
              <Activity className="w-3.5 h-3.5 text-emerald-600" />
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
              {insights.averageParticipationScore > 0
                ? `${insights.averageParticipationScore.toFixed(1)}/10`
                : 'N/A'}
            </div>
            <div className="mt-2">
              {renderDeltaBadge(
                insights.participationDelta,
                '',
                insights.prevParticipationScore > 0
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 bg-slate-50/50 dark:bg-slate-800/40">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Assignment Completion
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
              {insights.assignmentCompletionPercent !== null
                ? `${insights.assignmentCompletionPercent.toFixed(1)}%`
                : 'N/A'}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
              {insights.assignmentsSubmittedCount}/{insights.assignmentsExpectedCount} submitted
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 bg-slate-50/50 dark:bg-slate-800/40">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>Requiring Attention</span>
              <Users className="w-3.5 h-3.5 text-rose-500" />
            </div>
            <div className="mt-1.5 text-2xl font-bold text-rose-600 dark:text-rose-400">
              {insights.studentsRequiringAttentionCount}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
              At-Risk or Attention Needed
            </p>
          </div>
        </div>

        {/* Most Engaged Class & Lowest Attendance Class Highlights */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="rounded-xl p-4 border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/20 flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5" />
                Most Engaged Class
              </div>
              <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 mt-1">
                {insights.mostEngagedClass?.sectionName || 'No class data for selected week'}
              </div>
              {insights.mostEngagedClass && (
                <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  {insights.mostEngagedClass.subjectName} · Attendance {insights.mostEngagedClass.attendancePercent}% · Participation {insights.mostEngagedClass.participationAvg}/10
                </div>
              )}
            </div>
            {insights.mostEngagedClass && (
              <div className="text-right shrink-0">
                <div className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300">
                  {insights.mostEngagedClass.engagementScore}
                </div>
                <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                  Engagement
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl p-4 border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                Class with Lowest Attendance
              </div>
              <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 mt-1">
                {insights.lowestAttendanceClass?.sectionName || 'No attendance logged this week'}
              </div>
              {insights.lowestAttendanceClass && (
                <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  {insights.lowestAttendanceClass.subjectName} · {insights.lowestAttendanceClass.studentCount} students tracked
                </div>
              )}
            </div>
            {insights.lowestAttendanceClass && (
              <div className="text-right shrink-0">
                <div className="text-xl font-extrabold text-amber-700 dark:text-amber-300">
                  {insights.lowestAttendanceClass.attendancePercent}%
                </div>
                <div className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                  Attendance
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Charts Row 1: Weekly Attendance Trend & Engagement Trend */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Weekly Attendance Trend (%)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Current week vs previous week daily attendance rate
            </p>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={insights.dailyTrends}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: axisTickColor }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: axisTickColor }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line
                    type="monotone"
                    dataKey="attendancePercent"
                    name="Current Week %"
                    stroke="#1d4ed8"
                    strokeWidth={2.5}
                    dot={{ r: 3.5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="prevAttendancePercent"
                    name="Previous Week %"
                    stroke="#94a3b8"
                    strokeDasharray="4 4"
                    strokeWidth={2}
                    dot={{ r: 2.5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Weekly Engagement Trend (/100)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Daily composite engagement index integrating classroom participation
            </p>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={insights.dailyTrends}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: axisTickColor }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: axisTickColor }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Area
                    type="monotone"
                    dataKey="engagementScore"
                    name="Current Week"
                    stroke="#6366f1"
                    fill="#6366f1"
                    fillOpacity={0.18}
                    strokeWidth={2.5}
                  />
                  <Area
                    type="monotone"
                    dataKey="prevEngagementScore"
                    name="Previous Week"
                    stroke="#94a3b8"
                    fill="#94a3b8"
                    fillOpacity={0.08}
                    strokeDasharray="4 4"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Charts Row 2: Class-Wise Comparison & Previous vs Current Week Comparison */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Class-Wise Performance Comparison
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Attendance % and Engagement Score across your assigned sections
            </p>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={insights.classComparison} margin={{ top: 4, right: 8, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis
                    dataKey="sectionName"
                    tick={{ fontSize: 10, fill: axisTickColor }}
                    interval={0}
                    angle={-22}
                    textAnchor="end"
                    height={46}
                    tickFormatter={(v: string) => shortenSectionLabel(v)}
                  />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: axisTickColor }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="attendancePercent" name="Attendance %" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="engagementScore" name="Engagement" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Previous Week vs Current Week
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Side-by-side comparison of core weekly teaching indicators
            </p>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={insights.weekComparisonBars}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="metric" tick={{ fontSize: 11, fill: axisTickColor }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: axisTickColor }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="previousWeek" name="Previous Week" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="currentWeek" name="Current Week" fill="#2563eb" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Declining Students Panels */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <TrendingDown className="w-4 h-4 text-rose-500" />
                Students Showing Declining Attendance
              </h3>
              <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                {insights.decliningAttendanceStudents.length}
              </span>
            </div>
            {insights.decliningAttendanceStudents.length > 0 ? (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {insights.decliningAttendanceStudents.map(st => (
                  <div
                    key={st.studentId}
                    className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenStudent360(st.studentId)}
                        className="text-xs sm:text-sm font-bold text-blue-700 dark:text-blue-400 hover:underline text-left cursor-pointer"
                      >
                        {st.studentName}
                      </button>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {st.sectionName} · {st.reason}
                      </div>
                    </div>
                    <span className="text-xs font-bold text-rose-600 dark:text-rose-400 shrink-0">
                      {st.currentValue.toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-emerald-700 dark:text-emerald-400 py-4 text-center">
                No students showed a significant attendance drop in this week.
              </p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                Students Showing Declining Engagement
              </h3>
              <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                {insights.decliningEngagementStudents.length}
              </span>
            </div>
            {insights.decliningEngagementStudents.length > 0 ? (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {insights.decliningEngagementStudents.map(st => (
                  <div
                    key={st.studentId}
                    className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenStudent360(st.studentId)}
                        className="text-xs sm:text-sm font-bold text-blue-700 dark:text-blue-400 hover:underline text-left cursor-pointer"
                      >
                        {st.studentName}
                      </button>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {st.sectionName} · {st.reason}
                      </div>
                    </div>
                    <span className="text-xs font-bold text-amber-600 dark:text-amber-400 shrink-0">
                      {st.currentValue.toFixed(1)}/100
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-emerald-700 dark:text-emerald-400 py-4 text-center">
                No students showed a significant engagement decline in this week.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* GENERATED WEEKLY REPORT PREVIEW MODAL */}
      {generatedReport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Weekly Teaching Insights Report"
          onClick={e => {
            if (e.target === e.currentTarget) setGeneratedReport(null);
          }}
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Weekly Teaching Insights Report
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {generatedReport.facultyName} · {generatedReport.weekStart} to {generatedReport.weekEnd}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close Report Modal"
                onClick={() => setGeneratedReport(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs sm:text-sm">
              <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800">
                <div className="text-xs font-bold uppercase text-blue-800 dark:text-blue-300 mb-1">
                  Executive Summary
                </div>
                <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                  {generatedReport.summary}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] text-slate-500">Attendance</div>
                  <div className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {generatedReport.averageAttendancePercent}%
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] text-slate-500">Engagement</div>
                  <div className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {generatedReport.averageEngagementScore}/100
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] text-slate-500">Participation</div>
                  <div className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {generatedReport.averageParticipationScore}/10
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] text-slate-500">Attention Needed</div>
                  <div className="text-lg font-bold text-rose-600 dark:text-rose-400">
                    {generatedReport.studentsRequiringAttentionCount}
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                  Class-Wise Performance
                </h4>
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400">
                      <tr>
                        <th className="py-2 px-3">Section</th>
                        <th className="py-2 px-3">Subject</th>
                        <th className="py-2 px-3">Attendance</th>
                        <th className="py-2 px-3">Engagement</th>
                        <th className="py-2 px-3">Participation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {generatedReport.classBreakdown.map(c => (
                        <tr key={c.sectionId}>
                          <td className="py-2 px-3 font-semibold text-slate-900 dark:text-slate-100">
                            {c.sectionName}
                          </td>
                          <td className="py-2 px-3 text-slate-600 dark:text-slate-300">
                            {c.subjectName}
                          </td>
                          <td className="py-2 px-3 font-semibold">{c.attendancePercent}%</td>
                          <td className="py-2 px-3 font-semibold">{c.engagementScore}/100</td>
                          <td className="py-2 px-3 font-semibold">{c.participationAvg}/10</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                  Student Concerns ({generatedReport.studentConcerns.length})
                </h4>
                {generatedReport.studentConcerns.length > 0 ? (
                  <ul className="space-y-1.5">
                    {generatedReport.studentConcerns.map(c => (
                      <li
                        key={c.studentId}
                        className="text-xs p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setGeneratedReport(null);
                            onOpenStudent360(c.studentId);
                          }}
                          className="font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          {c.studentName}
                        </button>{' '}
                        <span className="text-slate-500">({c.sectionName}):</span>{' '}
                        <span className="text-slate-700 dark:text-slate-300">{c.reason}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400">
                    No student concerns flagged for this week.
                  </p>
                )}
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                  Suggested Teacher Actions
                </h4>
                <ul className="space-y-1.5">
                  {generatedReport.suggestedActions.map((act, idx) => (
                    <li
                      key={idx}
                      className="text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                      <span>{act}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleDownloadCsvReport}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download CSV
              </button>
              <button
                type="button"
                onClick={handleDownloadTextReport}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Report (.txt)
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
