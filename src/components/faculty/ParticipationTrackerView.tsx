import React, { useMemo, useState, useEffect } from 'react';
import {
  Activity,
  Award,
  CheckCircle2,
  Edit3,
  MessageSquare,
  Plus,
  Minus,
  Save,
  TrendingUp,
  TrendingDown,
  Users,
  AlertTriangle,
  Sparkles,
  Filter,
  X,
  ArrowRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { useApp } from '../../context/AppContext';
import {
  ClassParticipationEntry,
  ParticipationActivities,
  ParticipationLevel,
} from '../../types';
import {
  DEFAULT_PARTICIPATION_ACTIVITIES,
  computeParticipationScoreFromInput,
  computeParticipationAnalytics,
  getEntryNormalizedScore,
  getEntryLevel,
  shortenSectionLabel,
} from '../../utils/teacherAnalytics';

interface ParticipationTrackerViewProps {
  onOpenStudent360: (studentId: string) => void;
}

export const ParticipationTrackerView: React.FC<ParticipationTrackerViewProps> = ({
  onOpenStudent360,
}) => {
  const {
    currentUser,
    users,
    sections,
    subjects,
    facultyAssignments,
    classParticipationEntries,
    recordClassParticipation,
    updateClassParticipation,
    isDarkMode,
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

  const mySections = useMemo(
    () => sections.filter(s => mySectionIds.includes(s.id)),
    [sections, mySectionIds]
  );

  // Quick Recording form state
  const [selectedSectionId, setSelectedSectionId] = useState<string>(() => mySections[0]?.id || '');
  const subjectsForSelectedSection = useMemo(() => {
    const subIds = myAssignments
      .filter(fa => fa.sectionId === selectedSectionId)
      .map(fa => fa.subjectId);
    return subjects.filter(s => subIds.includes(s.id));
  }, [myAssignments, selectedSectionId, subjects]);

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(
    () => new Date().toISOString().split('T')[0]
  );

  const studentsInSelectedSection = useMemo(
    () =>
      users
        .filter(u => u.role === 'student' && u.sectionId === selectedSectionId)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [users, selectedSectionId]
  );

  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [level, setLevel] = useState<ParticipationLevel>('High');
  const [activities, setActivities] = useState<ParticipationActivities>({
    ...DEFAULT_PARTICIPATION_ACTIVITIES,
    questionsAsked: 1,
    discussionParticipation: true,
    classroomActivitiesCompleted: true,
  });
  const [manualScoreOverride, setManualScoreOverride] = useState<number | null>(null);
  const [remarks, setRemarks] = useState('');
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Analytics filter state
  const [analyticsSectionFilter, setAnalyticsSectionFilter] = useState<string>('all');
  const [analyticsSubjectFilter, setAnalyticsSubjectFilter] = useState<string>('all');

  // Keep dependent selectors synchronized
  useEffect(() => {
    if (!selectedSectionId && mySections.length > 0) {
      setSelectedSectionId(mySections[0].id);
    }
  }, [mySections, selectedSectionId]);

  useEffect(() => {
    if (subjectsForSelectedSection.length > 0) {
      if (!subjectsForSelectedSection.some(s => s.id === selectedSubjectId)) {
        setSelectedSubjectId(subjectsForSelectedSection[0].id);
      }
    } else {
      setSelectedSubjectId('');
    }
  }, [subjectsForSelectedSection, selectedSubjectId]);

  useEffect(() => {
    if (studentsInSelectedSection.length > 0) {
      if (!studentsInSelectedSection.some(st => st.id === selectedStudentId)) {
        setSelectedStudentId(studentsInSelectedSection[0].id);
      }
    } else {
      setSelectedStudentId('');
    }
  }, [studentsInSelectedSection, selectedStudentId]);

  const computedScoreObj = useMemo(
    () => computeParticipationScoreFromInput(activities, level),
    [activities, level]
  );

  const effectiveScore =
    manualScoreOverride !== null ? manualScoreOverride : computedScoreObj.score;
  const effectivePoints = Math.max(1, Math.min(5, Math.round((effectiveScore / 2) * 10) / 10));

  const analytics = useMemo(
    () =>
      computeParticipationAnalytics({
        entries: classParticipationEntries,
        students: users,
        sections,
        subjects,
        allowedSectionIds: mySectionIds,
        allowedSubjectIds: mySubjectIds,
        filterSectionId: analyticsSectionFilter,
        filterSubjectId: analyticsSubjectFilter,
      }),
    [
      classParticipationEntries,
      users,
      sections,
      subjects,
      mySectionIds,
      mySubjectIds,
      analyticsSectionFilter,
      analyticsSubjectFilter,
    ]
  );

  const filteredHistoryEntries = useMemo(() => {
    return classParticipationEntries
      .filter(e => {
        if (!mySectionIds.includes(e.sectionId)) return false;
        if (analyticsSectionFilter !== 'all' && e.sectionId !== analyticsSectionFilter) return false;
        if (analyticsSubjectFilter !== 'all' && e.subjectId !== analyticsSubjectFilter) return false;
        return true;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }, [classParticipationEntries, mySectionIds, analyticsSectionFilter, analyticsSubjectFilter]);

  const applyPreset = (preset: ParticipationLevel) => {
    setLevel(preset);
    setManualScoreOverride(null);
    if (preset === 'High') {
      setActivities({
        questionsAsked: 1,
        questionsAnswered: 2,
        discussionParticipation: true,
        groupActivityParticipation: true,
        quizParticipation: true,
        classroomActivitiesCompleted: true,
      });
    } else if (preset === 'Moderate') {
      setActivities({
        questionsAsked: 0,
        questionsAnswered: 1,
        discussionParticipation: true,
        groupActivityParticipation: false,
        quizParticipation: true,
        classroomActivitiesCompleted: true,
      });
    } else {
      setActivities({
        questionsAsked: 0,
        questionsAnswered: 0,
        discussionParticipation: false,
        groupActivityParticipation: false,
        quizParticipation: false,
        classroomActivitiesCompleted: false,
      });
    }
  };

  const resetForm = () => {
    setEditingEntryId(null);
    setManualScoreOverride(null);
    setRemarks('');
    applyPreset('High');
  };

  const handleSave = (advanceNext = false) => {
    setFeedback(null);
    if (!selectedSectionId || !selectedSubjectId || !selectedStudentId) {
      setFeedback({ type: 'error', text: 'Please select a class, subject, and student.' });
      return;
    }

    const student = users.find(u => u.id === selectedStudentId);
    try {
      if (editingEntryId) {
        updateClassParticipation(editingEntryId, {
          sectionId: selectedSectionId,
          subjectId: selectedSubjectId,
          studentId: selectedStudentId,
          date: selectedDate,
          category: computedScoreObj.category,
          points: effectivePoints,
          score: effectiveScore,
          level,
          activities: { ...activities },
          facultyNotes: remarks.trim(),
        });
        setFeedback({
          type: 'success',
          text: `Updated participation record for ${student?.name || 'student'} (${effectiveScore}/10).`,
        });
        setEditingEntryId(null);
        setRemarks('');
        setManualScoreOverride(null);
      } else {
        recordClassParticipation({
          sectionId: selectedSectionId,
          subjectId: selectedSubjectId,
          studentId: selectedStudentId,
          facultyId: currentUser.id,
          date: selectedDate,
          category: computedScoreObj.category,
          points: effectivePoints,
          score: effectiveScore,
          level,
          activities: { ...activities },
          facultyNotes: remarks.trim(),
        });
        setFeedback({
          type: 'success',
          text: `Saved ${level} participation (${effectiveScore}/10) for ${student?.name || 'student'}.`,
        });
        setRemarks('');
        setManualScoreOverride(null);

        if (advanceNext && studentsInSelectedSection.length > 1) {
          const curIdx = studentsInSelectedSection.findIndex(s => s.id === selectedStudentId);
          const nextStudent = studentsInSelectedSection[(curIdx + 1) % studentsInSelectedSection.length];
          if (nextStudent) setSelectedStudentId(nextStudent.id);
        }
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to save participation record.' });
    }
  };

  const handleStartEdit = (entry: ClassParticipationEntry) => {
    setEditingEntryId(entry.id);
    setSelectedSectionId(entry.sectionId);
    setSelectedSubjectId(entry.subjectId);
    setSelectedDate(entry.date);
    setSelectedStudentId(entry.studentId);
    const lvl = getEntryLevel(entry);
    setLevel(lvl);
    setActivities(
      entry.activities
        ? { ...entry.activities }
        : {
            ...DEFAULT_PARTICIPATION_ACTIVITIES,
            questionsAsked: entry.category === 'Question' ? 1 : 0,
            questionsAnswered: entry.category === 'Answer' ? 1 : 0,
            discussionParticipation: entry.category === 'Discussion',
            quizParticipation: entry.category === 'Poll',
            classroomActivitiesCompleted: entry.category === 'Activity',
          }
    );
    setManualScoreOverride(getEntryNormalizedScore(entry));
    setRemarks(entry.facultyNotes || '');
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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

  const mySubjects = useMemo(
    () => subjects.filter(s => mySubjectIds.includes(s.id)),
    [subjects, mySubjectIds]
  );

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Activity className="w-6 h-6 text-blue-700 dark:text-blue-400" />
            Classroom Participation Tracker
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Fast in-class participation recording with live class, subject, and longitudinal student analytics
          </p>
        </div>
      </div>

      {/* QUICK RECORDING INTERFACE */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {editingEntryId ? 'Edit Participation Record' : 'Quick Recording Interface'}
            </h3>
          </div>
          {editingEntryId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Cancel Edit
            </button>
          )}
        </div>

        <div className="p-5 space-y-5">
          {feedback && (
            <div
              className={`px-4 py-2.5 rounded-xl text-xs font-semibold border flex items-center justify-between ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                  : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
              }`}
            >
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                {feedback.text}
              </span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Row 1: Class, Subject, Date, Student Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Class / Section
              </label>
              <select
                aria-label="Class Section"
                value={selectedSectionId}
                onChange={e => setSelectedSectionId(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {mySections.map(sec => (
                  <option key={sec.id} value={sec.id}>
                    {sec.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Subject
              </label>
              <select
                aria-label="Subject"
                value={selectedSubjectId}
                onChange={e => setSelectedSubjectId(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {subjectsForSelectedSection.map(sub => (
                  <option key={sub.id} value={sub.id}>
                    {sub.code} — {sub.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Date
              </label>
              <input
                aria-label="Participation Date"
                type="date"
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Student
              </label>
              <select
                aria-label="Student"
                value={selectedStudentId}
                onChange={e => setSelectedStudentId(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {studentsInSelectedSection.map(st => (
                  <option key={st.id} value={st.id}>
                    {st.name} ({st.rollNumber || st.id})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Quick Student Strip for 1-click switching during class */}
          {studentsInSelectedSection.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
                Quick Select:
              </span>
              {studentsInSelectedSection.map(st => {
                const active = st.id === selectedStudentId;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedStudentId(st.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-400'
                    }`}
                  >
                    {st.name}
                  </button>
                );
              })}
            </div>
          )}

          {/* Row 2: High / Moderate / Low Level + 6 Tracked Activities */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1">
            {/* Level & Score Selector */}
            <div className="lg:col-span-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3">
              <div>
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">
                  Participation Level
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['High', 'Moderate', 'Low'] as ParticipationLevel[]).map(lvl => {
                    const isSelected = level === lvl;
                    const activeClass =
                      lvl === 'High'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : lvl === 'Moderate'
                          ? 'bg-amber-500 text-white border-amber-500'
                          : 'bg-rose-600 text-white border-rose-600';
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => applyPreset(lvl)}
                        className={`py-2 px-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                          isSelected
                            ? activeClass
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        {lvl}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Participation Score
                  </span>
                  <span className="text-lg font-extrabold text-blue-700 dark:text-blue-400">
                    {effectiveScore.toFixed(1)}
                    <span className="text-xs font-semibold text-slate-400"> / 10</span>
                  </span>
                </div>
                <input
                  aria-label="Participation Score Slider"
                  type="range"
                  min={0.5}
                  max={10}
                  step={0.5}
                  value={effectiveScore}
                  onChange={e => setManualScoreOverride(Number(e.target.value))}
                  className="w-full accent-blue-700 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                  <span>0.5 (Minimal)</span>
                  <span>5.0 (Average)</span>
                  <span>10.0 (Exemplary)</span>
                </div>
              </div>
            </div>

            {/* 6 Quick Activity Controls */}
            <div className="lg:col-span-8 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-3">
                Quick Participation Activities
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {/* Counter 1: Questions Asked */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Questions Asked
                    </div>
                    <div className="text-[11px] text-slate-400">Tap + / -</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Decrease Questions Asked"
                      onClick={() => {
                        setManualScoreOverride(null);
                        setActivities(prev => ({
                          ...prev,
                          questionsAsked: Math.max(0, prev.questionsAsked - 1),
                        }));
                      }}
                      className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-5 text-center text-xs font-bold text-slate-900 dark:text-slate-100">
                      {activities.questionsAsked}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase Questions Asked"
                      onClick={() => {
                        setManualScoreOverride(null);
                        setActivities(prev => ({
                          ...prev,
                          questionsAsked: prev.questionsAsked + 1,
                        }));
                      }}
                      className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/70 hover:bg-blue-100 text-blue-700 dark:text-blue-300 flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Counter 2: Questions Answered */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Questions Answered
                    </div>
                    <div className="text-[11px] text-slate-400">Tap + / -</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Decrease Questions Answered"
                      onClick={() => {
                        setManualScoreOverride(null);
                        setActivities(prev => ({
                          ...prev,
                          questionsAnswered: Math.max(0, prev.questionsAnswered - 1),
                        }));
                      }}
                      className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-5 text-center text-xs font-bold text-slate-900 dark:text-slate-100">
                      {activities.questionsAnswered}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase Questions Answered"
                      onClick={() => {
                        setManualScoreOverride(null);
                        setActivities(prev => ({
                          ...prev,
                          questionsAnswered: prev.questionsAnswered + 1,
                        }));
                      }}
                      className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/70 hover:bg-blue-100 text-blue-700 dark:text-blue-300 flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Toggle Buttons for 4 remaining activities */}
                {(
                  [
                    { key: 'discussionParticipation', label: 'Discussion Participation' },
                    { key: 'groupActivityParticipation', label: 'Group Activity' },
                    { key: 'quizParticipation', label: 'Quiz Participation' },
                    { key: 'classroomActivitiesCompleted', label: 'Classroom Activities' },
                  ] as Array<{ key: keyof ParticipationActivities; label: string }>
                ).map(item => {
                  const active = Boolean(activities[item.key]);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        setManualScoreOverride(null);
                        setActivities(prev => ({ ...prev, [item.key]: !prev[item.key] }));
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                        active
                          ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-800 dark:text-blue-200'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                      }`}
                    >
                      <span className="text-xs font-semibold">{item.label}</span>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-blue-700 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Optional Remarks + Save Buttons */}
              <div className="mt-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <input
                  type="text"
                  value={remarks}
                  onChange={e => setRemarks(e.target.value)}
                  placeholder="Optional quick remark (e.g., Great explanation during Q&A)..."
                  className="flex-1 px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSave(false)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {editingEntryId ? 'Update Record' : 'Save Participation'}
                  </button>
                  {!editingEntryId && studentsInSelectedSection.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleSave(true)}
                      className="inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Save & Next
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ANALYTICS FILTER BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-3">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
          <Filter className="w-4 h-4 text-blue-700 dark:text-blue-400" />
          Participation Analytics Scope
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter analytics by class"
            value={analyticsSectionFilter}
            onChange={e => setAnalyticsSectionFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            <option value="all">All My Classes ({mySections.length})</option>
            {mySections.map(s => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter analytics by subject"
            value={analyticsSubjectFilter}
            onChange={e => setAnalyticsSubjectFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            <option value="all">All My Subjects ({mySubjects.length})</option>
            {mySubjects.map(s => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI SUMMARY CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Class Participation Avg</span>
            <Award className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            {analytics.overallAverageScore.toFixed(1)}
            <span className="text-sm font-medium text-slate-400"> / 10</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Across {analytics.totalEntries} recorded sessions
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Tracked Students</span>
            <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            {analytics.activeStudentsCount}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            of {analytics.individualSummaries.length} enrolled in scope
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Most Active Leader</span>
            <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="mt-2 text-base font-bold text-slate-900 dark:text-slate-100 truncate">
            {analytics.mostActiveStudents[0] ? (
              <button
                type="button"
                onClick={() => onOpenStudent360(analytics.mostActiveStudents[0].studentId)}
                className="text-blue-700 dark:text-blue-400 hover:underline text-left cursor-pointer"
              >
                {analytics.mostActiveStudents[0].studentName}
              </button>
            ) : (
              '—'
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {analytics.mostActiveStudents[0]
              ? `Avg ${analytics.mostActiveStudents[0].averageScore}/10`
              : 'No data yet'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Low Participation Flags</span>
            <AlertTriangle className="w-4 h-4 text-rose-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-rose-600 dark:text-rose-400">
            {analytics.lowParticipationCount}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Students averaging below 5.0 / 10
          </p>
        </div>
      </div>

      {/* ANALYTICS CHARTS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Participation Trend Over Time */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Participation Trend Over Time
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Average class score (/10) by session date
          </p>
          {analytics.trendOverTime.length > 0 ? (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={analytics.trendOverTime}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisTickColor }} />
                  <YAxis domain={[0, 10]} tick={{ fontSize: 11, fill: axisTickColor }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Line
                    type="monotone"
                    dataKey="averageScore"
                    name="Avg Score (/10)"
                    stroke="#1d4ed8"
                    strokeWidth={2.5}
                    dot={{ r: 3.5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">
              Record participation entries to view trend over time.
            </div>
          )}
        </div>

        {/* Class-to-Class Participation Comparison */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Participation Between Classes
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Average score (/10) across assigned sections
          </p>
          {analytics.classComparison.length > 0 ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.classComparison} margin={{ top: 4, right: 8, left: 0, bottom: 8 }}>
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
                  <YAxis domain={[0, 10]} tick={{ fontSize: 11, fill: axisTickColor }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar
                    dataKey="averageScore"
                    name="Avg Score (/10)"
                    fill="#10b981"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">
              No class participation comparison available yet.
            </div>
          )}
        </div>

        {/* Subject-Wise Participation */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Subject-Wise Participation
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Average participation intensity per course
          </p>
          {analytics.subjectComparison.length > 0 ? (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.subjectComparison}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis
                    dataKey="subjectCode"
                    tick={{ fontSize: 11, fill: axisTickColor }}
                  />
                  <YAxis domain={[0, 10]} tick={{ fontSize: 11, fill: axisTickColor }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar
                    dataKey="averageScore"
                    name="Avg Score (/10)"
                    fill="#6366f1"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">
              No subject participation metrics recorded yet.
            </div>
          )}
        </div>
      </div>

      {/* MOST ACTIVE vs CONSISTENTLY LOW STUDENTS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Award className="w-4 h-4 text-emerald-600" />
              Most Active Students
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">Top contributors</span>
          </div>
          {analytics.mostActiveStudents.length > 0 ? (
            <div className="space-y-2.5">
              {analytics.mostActiveStudents.map(st => (
                <div
                  key={st.studentId}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenStudent360(st.studentId)}
                      className="text-sm font-bold text-blue-700 dark:text-blue-400 hover:underline text-left cursor-pointer"
                    >
                      {st.studentName}
                    </button>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {st.sectionName} · {st.questionsAsked} Qs asked · {st.questionsAnswered} answered
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                      {st.averageScore.toFixed(1)}/10
                    </div>
                    <div className="text-[11px] text-slate-400">{st.entryCount} logs</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
              No active participation leaders recorded in this filter scope.
            </p>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <TrendingDown className="w-4 h-4 text-rose-600" />
              Students with Consistently Low Participation
            </h3>
            <span className="text-xs text-rose-600 dark:text-rose-400 font-semibold">
              {analytics.consistentlyLowStudents.length} flagged
            </span>
          </div>
          {analytics.consistentlyLowStudents.length > 0 ? (
            <div className="space-y-2.5">
              {analytics.consistentlyLowStudents.map(st => (
                <div
                  key={st.studentId}
                  className="p-3 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-800/60 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenStudent360(st.studentId)}
                      className="text-sm font-bold text-rose-700 dark:text-rose-300 hover:underline text-left cursor-pointer"
                    >
                      {st.studentName}
                    </button>
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      {st.sectionName} · Latest: {st.latestLevel} ({st.latestDate || 'N/A'})
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-sm font-extrabold text-rose-600 dark:text-rose-400">
                      {st.averageScore.toFixed(1)}/10
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenStudent360(st.studentId)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer"
                    >
                      360° Profile
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-emerald-700 dark:text-emerald-400 py-6 text-center">
              All tracked students in this filter are maintaining healthy participation levels.
            </p>
          )}
        </div>
      </div>

      {/* RECORDED PARTICIPATION HISTORY TABLE WITH EDIT */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              Recorded Participation Entries ({filteredHistoryEntries.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any student name for their 360° Profile or click Edit to modify a recorded entry
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 font-bold">Date</th>
                <th className="py-3 px-4 font-bold">Student</th>
                <th className="py-3 px-4 font-bold">Class & Subject</th>
                <th className="py-3 px-4 font-bold">Activities Tracked</th>
                <th className="py-3 px-4 font-bold">Level / Score</th>
                <th className="py-3 px-4 font-bold">Remarks</th>
                <th className="py-3 px-4 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800 text-xs">
              {filteredHistoryEntries.length > 0 ? (
                filteredHistoryEntries.map(entry => {
                  const student = users.find(u => u.id === entry.studentId);
                  const sec = sections.find(s => s.id === entry.sectionId);
                  const sub = subjects.find(s => s.id === entry.subjectId);
                  const score = getEntryNormalizedScore(entry);
                  const lvl = getEntryLevel(entry);
                  const act = entry.activities;

                  return (
                    <tr
                      key={entry.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {entry.date}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => onOpenStudent360(entry.studentId)}
                          className="font-bold text-blue-700 dark:text-blue-400 hover:underline text-left cursor-pointer"
                        >
                          {student?.name || entry.studentId}
                        </button>
                        <div className="text-[11px] text-slate-400">
                          {student?.rollNumber || ''}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {sec?.name || entry.sectionId}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {sub ? `${sub.code} — ${sub.name}` : entry.subjectId}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {act ? (
                          <div className="flex flex-wrap gap-1 max-w-xs">
                            {act.questionsAsked > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[10px] font-semibold">
                                Q Asked: {act.questionsAsked}
                              </span>
                            )}
                            {act.questionsAnswered > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold">
                                Q Ans: {act.questionsAnswered}
                              </span>
                            )}
                            {act.discussionParticipation && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                                Discussion
                              </span>
                            )}
                            {act.groupActivityParticipation && (
                              <span className="px-1.5 py-0.5 rounded bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 text-[10px] font-semibold">
                                Group
                              </span>
                            )}
                            {act.quizParticipation && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[10px] font-semibold">
                                Quiz
                              </span>
                            )}
                            {act.classroomActivitiesCompleted && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-semibold">
                                Class Activity
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold">
                            {entry.category}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          {score.toFixed(1)} / 10
                        </div>
                        <span
                          className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full mt-0.5 ${
                            lvl === 'High'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                              : lvl === 'Moderate'
                                ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                                : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                          }`}
                        >
                          {lvl}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-xs">
                        {entry.facultyNotes || <span className="text-slate-400 italic">No remarks</span>}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(entry)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No classroom participation entries recorded for this filter yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
