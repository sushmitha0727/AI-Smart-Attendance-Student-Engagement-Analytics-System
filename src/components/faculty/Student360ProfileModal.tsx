import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  User as UserIcon,
  Mail,
  BookOpen,
  Calendar,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  MessageSquarePlus,
  Edit3,
  Save,
  ClipboardCheck,
  Award,
  Code2,
  FileText,
  Clock,
  Plus,
  Sparkles,
  Phone,
  MapPin,
  Heart,
  ExternalLink,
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
} from 'recharts';
import { useApp } from '../../context/AppContext';
import { isTeacherAuthorizedForSection } from '../../services/firestoreService';
import {
  computeStudent360Profile,
  Student360DateRange,
  getEntryNormalizedScore,
  getEntryLevel,
} from '../../utils/teacherAnalytics';
import { Intervention, TeacherNote } from '../../types';

interface Student360ProfileModalProps {
  studentId: string | null;
  onClose: () => void;
}

const DATE_RANGE_OPTIONS: Array<{ value: Student360DateRange; label: string }> = [
  { value: '7d', label: 'Last 7 Days' },
  { value: '14d', label: 'Last 14 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: 'all', label: 'Full Term' },
];

export const Student360ProfileModal: React.FC<Student360ProfileModalProps> = ({
  studentId,
  onClose,
}) => {
  const {
    currentUser,
    users,
    sections,
    subjects,
    programs,
    semesters,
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
    teacherNotes,
    systemSettings,
    isDarkMode,
    createIntervention,
    updateIntervention,
    addTeacherNote,
    updateTeacherNote,
  } = useApp();

  const [dateRange, setDateRange] = useState<Student360DateRange>('all');
  const [activeSubSection, setActiveSubSection] = useState<'overview' | 'trends' | 'interventions' | 'notes'>('overview');

  useEffect(() => {
    if (!studentId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [studentId, onClose]);

  // Teacher Note states
  const [noteCategory, setNoteCategory] = useState<TeacherNote['category']>('Observation');
  const [noteSubjectId, setNoteSubjectId] = useState<string>('');
  const [noteContent, setNoteContent] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteFeedback, setNoteFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');
  const [editingNoteCategory, setEditingNoteCategory] = useState<TeacherNote['category']>('Observation');

  // Intervention states
  const [showNewIntervention, setShowNewIntervention] = useState(false);
  const [intType, setIntType] = useState<Intervention['type']>('Mentoring');
  const [intSubjectId, setIntSubjectId] = useState<string>('');
  const [intNotes, setIntNotes] = useState('');
  const [intAction, setIntAction] = useState('');
  const [intFollowUp, setIntFollowUp] = useState('');
  const [intFeedback, setIntFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [editingIntId, setEditingIntId] = useState<string | null>(null);
  const [editIntStatus, setEditIntStatus] = useState<Intervention['status']>('In Progress');
  const [editIntFollowUp, setEditIntFollowUp] = useState('');
  const [editIntProgress, setEditIntProgress] = useState('');

  const student = useMemo(
    () => (studentId ? users.find(u => u.id === studentId && u.role === 'student') || null : null),
    [studentId, users]
  );

  const isAuthorized = useMemo(() => {
    if (!student || !student.sectionId) return false;
    return isTeacherAuthorizedForSection(
      currentUser.id,
      student.sectionId,
      facultyAssignments,
      currentUser.role
    );
  }, [student, currentUser.id, currentUser.role, facultyAssignments]);

  const studentSubjectsForTeacher = useMemo(() => {
    if (!student?.sectionId) return [];
    const assignedSubIds = facultyAssignments
      .filter(fa => fa.facultyId === currentUser.id && fa.sectionId === student.sectionId)
      .map(fa => fa.subjectId);
    return subjects.filter(s => assignedSubIds.includes(s.id));
  }, [student, facultyAssignments, currentUser.id, subjects]);

  const profileData = useMemo(() => {
    if (!student) return null;
    return computeStudent360Profile({
      student,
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
      dateRange,
    });
  }, [
    student,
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
    dateRange,
  ]);

  const studentNotes = useMemo(() => {
    if (!student) return [];
    return teacherNotes
      .filter(n => n.studentId === student.id)
      .sort((a, b) => (b.createdAt || b.date || '').localeCompare(a.createdAt || a.date || ''));
  }, [teacherNotes, student]);

  if (!studentId || !student || !profileData) return null;

  const section = sections.find(s => s.id === student.sectionId);
  const program = programs.find(p => p.id === student.programId);
  const semester = semesters.find(s => s.id === student.semesterId);

  const riskStyles = {
    Normal: {
      badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
      bar: 'bg-emerald-500',
      icon: ShieldCheck,
    },
    'Attention Needed': {
      badge: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
      bar: 'bg-amber-500',
      icon: AlertTriangle,
    },
    'At Risk': {
      badge: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
      bar: 'bg-rose-500',
      icon: ShieldAlert,
    },
  }[profileData.riskAnalysis.status];

  const RiskIcon = riskStyles.icon;

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) {
      setNoteFeedback({ type: 'error', text: 'Please enter an observation or note before saving.' });
      return;
    }
    setSavingNote(true);
    setNoteFeedback(null);
    try {
      await addTeacherNote({
        studentId: student.id,
        facultyId: currentUser.id,
        facultyName: currentUser.name,
        sectionId: student.sectionId || '',
        subjectId: noteSubjectId || studentSubjectsForTeacher[0]?.id,
        category: noteCategory,
        content: noteContent.trim(),
        date: new Date().toISOString().split('T')[0],
      });
      setNoteContent('');
      setNoteFeedback({ type: 'success', text: 'Teacher note saved permanently.' });
    } catch (err: any) {
      setNoteFeedback({ type: 'error', text: err?.message || 'Unable to save teacher note.' });
    } finally {
      setSavingNote(false);
    }
  };

  const handleSaveEditNote = async (noteId: string) => {
    if (!editingNoteContent.trim()) {
      setNoteFeedback({ type: 'error', text: 'Note text cannot be empty.' });
      return;
    }
    setSavingNote(true);
    setNoteFeedback(null);
    try {
      await updateTeacherNote(noteId, {
        content: editingNoteContent.trim(),
        category: editingNoteCategory,
      });
      setEditingNoteId(null);
      setNoteFeedback({ type: 'success', text: 'Teacher note updated permanently.' });
    } catch (err: any) {
      setNoteFeedback({ type: 'error', text: err?.message || 'Unable to update note.' });
    } finally {
      setSavingNote(false);
    }
  };

  const handleCreateIntervention = (e: React.FormEvent) => {
    e.preventDefault();
    if (!intNotes.trim() || !intAction.trim()) {
      setIntFeedback({ type: 'error', text: 'Please enter both remarks and a recommended action plan.' });
      return;
    }
    try {
      createIntervention({
        studentId: student.id,
        studentName: student.name,
        facultyId: currentUser.id,
        subjectId: intSubjectId || studentSubjectsForTeacher[0]?.id || '',
        sectionId: student.sectionId || '',
        type: intType,
        status: 'In Progress',
        notes: intNotes.trim(),
        suggestedAction: intAction.trim(),
        followUpDate: intFollowUp || undefined,
        progressAfterIntervention: '',
      });
      setIntNotes('');
      setIntAction('');
      setIntFollowUp('');
      setShowNewIntervention(false);
      setIntFeedback({ type: 'success', text: 'Intervention logged and saved to student history.' });
    } catch (err: any) {
      setIntFeedback({ type: 'error', text: err?.message || 'Unable to log intervention.' });
    }
  };

  const handleSaveInterventionEdit = (id: string) => {
    updateIntervention(id, {
      status: editIntStatus,
      followUpDate: editIntFollowUp || undefined,
      progressAfterIntervention: editIntProgress.trim(),
      outcomeNotes: editIntProgress.trim() || undefined,
    });
    setEditingIntId(null);
    setIntFeedback({ type: 'success', text: 'Intervention status and progress updated.' });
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Student 360 Profile for ${student.name}`}
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top Sticky Header — Section A: Student Information */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/80 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <img
              src={student.registeredFacePhotoUrl || student.avatarUrl}
              alt={student.name}
              className="w-14 h-14 rounded-2xl object-cover border-2 border-blue-600/30 shadow-xs shrink-0"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 truncate">
                  {student.name}
                </h2>
                <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  {student.rollNumber || student.id}
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full border ${riskStyles.badge}`}
                >
                  <RiskIcon className="w-3.5 h-3.5" />
                  {profileData.riskAnalysis.status}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400 mt-1">
                <span className="inline-flex items-center gap-1">
                  <BookOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  {section?.name || student.sectionId || 'Unassigned Section'}
                </span>
                {program && (
                  <span className="truncate max-w-xs">{program.name}</span>
                )}
                {semester && <span>{semester.name}</span>}
                <span className="inline-flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5" />
                  {student.email}
                </span>
                {student.phoneNumber && (
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    {student.phoneNumber}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Student 360 Profile"
            className="p-2 rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Authorization guard */}
        {!isAuthorized ? (
          <div className="p-8 text-center">
            <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Access Restricted
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              You can only inspect Student 360° profiles for students enrolled in your assigned classes.
            </p>
          </div>
        ) : (
          <>
            {/* Navigation Sub-tabs */}
            <div className="px-5 pt-3 border-b border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 overflow-x-auto">
                {[
                  { id: 'overview', label: 'Overview & Risk', icon: UserIcon },
                  { id: 'trends', label: 'Performance Trends', icon: TrendingUp },
                  {
                    id: 'interventions',
                    label: `Interventions (${profileData.studentInterventions.length})`,
                    icon: ClipboardCheck,
                  },
                  {
                    id: 'notes',
                    label: `Teacher Notes (${studentNotes.length})`,
                    icon: MessageSquarePlus,
                  },
                ].map(tab => {
                  const Icon = tab.icon;
                  const active = activeSubSection === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveSubSection(tab.id as any)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'border-blue-700 text-blue-700 dark:border-blue-400 dark:text-blue-400'
                          : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 pb-2">
                <span className="text-xs text-slate-500 dark:text-slate-400 mr-1 hidden sm:inline">
                  Trend Range:
                </span>
                {DATE_RANGE_OPTIONS.map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDateRange(opt.value)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      dateRange === opt.value
                        ? 'bg-blue-700 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6 bg-slate-50/50 dark:bg-slate-950/40">
              {/* OVERVIEW & RISK TAB */}
              {activeSubSection === 'overview' && (
                <>
                  {/* Section B: Academic Overview Cards */}
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                      Academic Overview
                    </h3>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                          <span>Attendance Rate</span>
                          <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        </div>
                        <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
                          {profileData.overview.attendancePercentage}%
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          {profileData.overview.classesAttended} attended · {profileData.overview.classesAbsent} absent ({profileData.overview.totalClassesConducted} total)
                        </p>
                      </div>

                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                          <span>Engagement Score</span>
                          <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                        </div>
                        <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
                          {profileData.overview.engagementScore}
                          <span className="text-sm font-medium text-slate-400">/100</span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          Composite attendance, participation & coursework
                        </p>
                      </div>

                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                          <span>Participation Score</span>
                          <Award className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        </div>
                        <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
                          {profileData.overview.participationEntryCount > 0
                            ? `${profileData.overview.participationScore}/10`
                            : 'N/A'}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          {profileData.overview.participationEntryCount} class logs
                          {profileData.overview.rubricScoreOutOf5 !== null
                            ? ` · Rubric ${profileData.overview.rubricScoreOutOf5}/5`
                            : ''}
                        </p>
                      </div>

                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                          <span>Assignments</span>
                          <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        </div>
                        <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
                          {profileData.overview.assignmentCompletionPercent !== null
                            ? `${profileData.overview.assignmentCompletionPercent}%`
                            : 'N/A'}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          {profileData.overview.assignmentsSubmitted}/{profileData.overview.assignmentsTotal} submitted
                          {profileData.overview.assignmentAveragePercent !== null
                            ? ` · Avg ${profileData.overview.assignmentAveragePercent}%`
                            : ''}
                        </p>
                      </div>
                    </div>

                    {/* Secondary academic breakdown */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 flex items-center justify-between">
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">Quiz / Assessment Avg</div>
                          <div className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                            {profileData.overview.quizAveragePercent !== null
                              ? `${profileData.overview.quizAveragePercent}%`
                              : 'No attempts'}
                          </div>
                        </div>
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {profileData.overview.quizzesAttempted}/{profileData.overview.quizzesTotal} taken
                        </span>
                      </div>

                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 flex items-center justify-between">
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">Coding Lab Performance</div>
                          <div className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                            {profileData.overview.codingAveragePercent !== null
                              ? `${profileData.overview.codingAveragePercent}%`
                              : 'No submissions'}
                          </div>
                        </div>
                        <Code2 className="w-4 h-4 text-slate-400" />
                      </div>

                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 flex items-center justify-between">
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">Attendance Breakdown</div>
                          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mt-1">
                            Present: {profileData.overview.classesAttended - profileData.overview.classesLate - profileData.overview.classesExcused} · Late: {profileData.overview.classesLate} · Excused: {profileData.overview.classesExcused}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Student Basic Information, Contact & Guardian Details */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <UserIcon className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                        Personal, Contact & Guardian Details
                      </h3>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Institutional & Emergency Directory Record
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 min-w-0">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Personal Email</div>
                        <div className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5 truncate flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span className="truncate">{student.personalEmail || '—'}</span>
                        </div>
                      </div>

                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 min-w-0">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Phone & Alternate Phone</div>
                        <div className="font-semibold font-mono text-slate-800 dark:text-slate-200 mt-0.5 flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            {student.phoneNumber || '—'}
                          </span>
                          {student.alternatePhone && (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              / {student.alternatePhone}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 min-w-0">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">DOB · Gender · Blood Group</div>
                        <div className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5 flex flex-wrap items-center gap-2">
                          <span>{student.dateOfBirth || '—'}</span>
                          <span className="text-slate-400">·</span>
                          <span>{student.gender || '—'}</span>
                          {student.bloodGroup && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-bold text-[10px]">
                              <Heart className="w-3 h-3" />
                              {student.bloodGroup}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 min-w-0">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Father / Mother Name</div>
                        <div className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5 break-words">
                          {[student.fatherName, student.motherName].filter(Boolean).join(' / ') || '—'}
                        </div>
                      </div>

                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 min-w-0">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Emergency Contact</div>
                        <div className="font-semibold font-mono text-rose-700 dark:text-rose-300 mt-0.5 flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 shrink-0" />
                          <span>{student.emergencyContact || '—'}</span>
                        </div>
                      </div>

                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 min-w-0">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Developer & Career Profiles</div>
                        <div className="mt-1 flex flex-wrap items-center gap-3">
                          {student.githubUrl && /^https?:\/\//i.test(student.githubUrl) ? (
                            <a
                              href={student.githubUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                            >
                              <span>GitHub</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="text-slate-400">No GitHub</span>
                          )}
                          {student.linkedinUrl && /^https?:\/\//i.test(student.linkedinUrl) ? (
                            <a
                              href={student.linkedinUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                            >
                              <span>LinkedIn</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="text-slate-400">No LinkedIn</span>
                          )}
                        </div>
                      </div>

                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 sm:col-span-2 lg:col-span-3 min-w-0">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Current Address</div>
                            <div className="font-medium text-slate-800 dark:text-slate-200 mt-0.5 flex items-start gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                              <span className="break-words">{student.currentAddress || '—'}</span>
                            </div>
                          </div>
                          <div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Permanent Address</div>
                            <div className="font-medium text-slate-800 dark:text-slate-200 mt-0.5 break-words">
                              {student.permanentAddress || '—'}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Section D: Student Risk Analysis */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                          <RiskIcon className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                          Student Risk Analysis
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Computed deterministically from attendance records, classroom participation, and assessments
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <div className="text-[11px] uppercase font-semibold text-slate-400">Risk Index</div>
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {profileData.riskAnalysis.riskScore}/100
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full border ${riskStyles.badge}`}
                        >
                          <RiskIcon className="w-3.5 h-3.5" />
                          {profileData.riskAnalysis.status}
                        </span>
                      </div>
                    </div>

                    <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mb-4">
                      <div
                        className={`h-full rounded-full transition-all ${riskStyles.bar}`}
                        style={{ width: `${Math.max(4, profileData.riskAnalysis.riskScore)}%` }}
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3.5 border border-slate-200/70 dark:border-slate-700/70">
                        <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">
                          Identified Risk Factors
                        </div>
                        {profileData.riskAnalysis.reasons.length > 0 ? (
                          <ul className="space-y-1.5">
                            {profileData.riskAnalysis.reasons.map((reason, idx) => (
                              <li
                                key={idx}
                                className="text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2"
                              >
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                                <span>{reason}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4" />
                            No risk factors detected. Student is performing within expected academic benchmarks.
                          </p>
                        )}
                      </div>

                      <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3.5 border border-slate-200/70 dark:border-slate-700/70">
                        <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">
                          Positive Academic Signals
                        </div>
                        {profileData.riskAnalysis.positiveSignals.length > 0 ? (
                          <ul className="space-y-1.5">
                            {profileData.riskAnalysis.positiveSignals.map((sig, idx) => (
                              <li
                                key={idx}
                                className="text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                                <span>{sig}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Continue logging participation and assessments to surface positive strength areas.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Compact Recent Participation & Attendance Snapshot */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          Recent Classroom Participation
                        </h4>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {profileData.studentParticipationEntries.length} total logs
                        </span>
                      </div>
                      {profileData.studentParticipationEntries.length > 0 ? (
                        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                          {profileData.studentParticipationEntries.slice(0, 6).map(entry => {
                            const sub = subjects.find(s => s.id === entry.subjectId);
                            const score = getEntryNormalizedScore(entry);
                            const level = getEntryLevel(entry);
                            return (
                              <div
                                key={entry.id}
                                className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 flex items-start justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                                    <span>{entry.date}</span>
                                    <span className="text-slate-400">·</span>
                                    <span className="truncate">{sub?.name || entry.subjectId}</span>
                                  </div>
                                  {entry.facultyNotes && (
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                                      {entry.facultyNotes}
                                    </p>
                                  )}
                                </div>
                                <div className="text-right shrink-0">
                                  <div className="text-xs font-bold text-blue-700 dark:text-blue-400">
                                    {score}/10
                                  </div>
                                  <span
                                    className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded mt-0.5 ${
                                      level === 'High'
                                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                        : level === 'Moderate'
                                          ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                                          : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                                    }`}
                                  >
                                    {level}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                          No classroom participation entries recorded for this student yet.
                        </p>
                      )}
                    </div>

                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          Recent Attendance Records
                        </h4>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          Latest {Math.min(8, profileData.recentAttendance.length)} of {profileData.recentAttendance.length}
                        </span>
                      </div>
                      {profileData.recentAttendance.length > 0 ? (
                        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                          {profileData.recentAttendance.slice(0, 8).map(rec => {
                            const sub = subjects.find(s => s.id === rec.subjectId);
                            return (
                              <div
                                key={rec.id}
                                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between text-xs"
                              >
                                <div className="min-w-0">
                                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                                    {rec.date}
                                  </span>
                                  <span className="text-slate-400 mx-1.5">·</span>
                                  <span className="text-slate-600 dark:text-slate-300 truncate">
                                    {sub?.name || rec.subjectId}
                                  </span>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded font-bold text-[11px] shrink-0 ${
                                    rec.status === 'Present'
                                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                      : rec.status === 'Absent'
                                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                                        : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                                  }`}
                                >
                                  {rec.status}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                          No attendance logs found for this student.
                        </p>
                      )}
                    </div>
                  </div>
                </>
              )}

              {/* SECTION C: PERFORMANCE TRENDS TAB */}
              {activeSubSection === 'trends' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {/* Attendance Trend */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-1">
                      Attendance Trend (%)
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                      Cumulative attendance trajectory across selected timeframe
                    </p>
                    {profileData.trends.attendance.length > 0 ? (
                      <div className="h-56 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={profileData.trends.attendance}>
                            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                            <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisTickColor }} />
                            <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: axisTickColor }} />
                            <Tooltip contentStyle={tooltipStyle} />
                            <Area
                              type="monotone"
                              dataKey="attendancePercent"
                              name="Attendance %"
                              stroke="#1d4ed8"
                              fill="#3b82f6"
                              fillOpacity={0.18}
                              strokeWidth={2}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <div className="h-56 flex items-center justify-center text-xs text-slate-400">
                        No attendance records in selected date range.
                      </div>
                    )}
                  </div>

                  {/* Engagement Trend */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-1">
                      Engagement Score Trend (/100)
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                      Combined attendance, classroom participation, and assessment momentum
                    </p>
                    {profileData.trends.engagement.length > 0 ? (
                      <div className="h-56 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={profileData.trends.engagement}>
                            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                            <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisTickColor }} />
                            <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: axisTickColor }} />
                            <Tooltip contentStyle={tooltipStyle} />
                            <Line
                              type="monotone"
                              dataKey="engagementScore"
                              name="Engagement"
                              stroke="#6366f1"
                              strokeWidth={2.5}
                              dot={{ r: 3 }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <div className="h-56 flex items-center justify-center text-xs text-slate-400">
                        No engagement timeline data in selected date range.
                      </div>
                    )}
                  </div>

                  {/* Participation Trend */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-1">
                      Classroom Participation Trend (/10)
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                      Recorded in-class activity scores over time
                    </p>
                    {profileData.trends.participation.length > 0 ? (
                      <div className="h-56 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={profileData.trends.participation}>
                            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                            <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisTickColor }} />
                            <YAxis domain={[0, 10]} tick={{ fontSize: 11, fill: axisTickColor }} />
                            <Tooltip contentStyle={tooltipStyle} />
                            <Bar
                              dataKey="participationScore"
                              name="Participation Score"
                              fill="#10b981"
                              radius={[6, 6, 0, 0]}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <div className="h-56 flex items-center justify-center text-xs text-slate-400">
                        No classroom participation entries recorded in this range.
                      </div>
                    )}
                  </div>

                  {/* Academic Performance Trend */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-1">
                      Academic Performance Trend (%)
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                      Graded assignments, quizzes, and coding laboratory evaluations
                    </p>
                    {profileData.trends.academic.length > 0 ? (
                      <div className="h-56 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={profileData.trends.academic}>
                            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                            <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisTickColor }} />
                            <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: axisTickColor }} />
                            <Tooltip contentStyle={tooltipStyle} />
                            <Line
                              type="monotone"
                              dataKey="academicPercent"
                              name="Academic %"
                              stroke="#f59e0b"
                              strokeWidth={2.5}
                              dot={{ r: 4 }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <div className="h-56 flex items-center justify-center text-xs text-slate-400">
                        No graded assignments, quizzes, or coding labs in this range.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SECTION E: INTERVENTION HISTORY TAB */}
              {activeSubSection === 'interventions' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Intervention History & Follow-Up Tracking
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Track mentoring sessions, recovery plans, follow-up dates, and measured progress
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNewIntervention(v => !v);
                        setIntFeedback(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      {showNewIntervention ? 'Cancel' : 'Log Intervention'}
                    </button>
                  </div>

                  {intFeedback && (
                    <div
                      className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold border ${
                        intFeedback.type === 'success'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                          : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
                      }`}
                    >
                      {intFeedback.text}
                    </div>
                  )}

                  {showNewIntervention && (
                    <form
                      onSubmit={handleCreateIntervention}
                      className="bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 rounded-xl p-4 space-y-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Intervention Type
                          </label>
                          <select
                            value={intType}
                            onChange={e => setIntType(e.target.value as Intervention['type'])}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                          >
                            <option value="Mentoring">Mentoring</option>
                            <option value="Recovery Plan">Recovery Plan</option>
                            <option value="Remedial Resource">Remedial Resource</option>
                            <option value="Parent Notification">Parent Notification</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Subject
                          </label>
                          <select
                            value={intSubjectId || studentSubjectsForTeacher[0]?.id || ''}
                            onChange={e => setIntSubjectId(e.target.value)}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                          >
                            {studentSubjectsForTeacher.map(sub => (
                              <option key={sub.id} value={sub.id}>
                                {sub.code} — {sub.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Follow-Up Date
                          </label>
                          <input
                            type="date"
                            value={intFollowUp}
                            onChange={e => setIntFollowUp(e.target.value)}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Teacher Remarks / Observation
                        </label>
                        <textarea
                          rows={2}
                          value={intNotes}
                          onChange={e => setIntNotes(e.target.value)}
                          placeholder="Describe the concern or discussion with the student..."
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Action Plan / Next Steps
                        </label>
                        <input
                          type="text"
                          value={intAction}
                          onChange={e => setIntAction(e.target.value)}
                          placeholder="e.g., Weekly check-in + remedial assignment review"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        />
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
                        >
                          <Save className="w-3.5 h-3.5" />
                          Save Intervention
                        </button>
                      </div>
                    </form>
                  )}

                  {profileData.studentInterventions.length > 0 ? (
                    <div className="space-y-3">
                      {profileData.studentInterventions.map(item => {
                        const sub = subjects.find(s => s.id === item.subjectId);
                        const isEditing = editingIntId === item.id;
                        return (
                          <div
                            key={item.id}
                            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-bold px-2.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                                  {item.type}
                                </span>
                                <span
                                  className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                                    item.status === 'Completed'
                                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                      : item.status === 'In Progress'
                                        ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                  }`}
                                >
                                  {item.status}
                                </span>
                                {sub && (
                                  <span className="text-xs text-slate-500 dark:text-slate-400">
                                    {sub.name}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5" />
                                  Logged: {item.createdAt}
                                </span>
                                {item.followUpDate && (
                                  <span className="inline-flex items-center gap-1 font-semibold text-blue-700 dark:text-blue-400">
                                    <Calendar className="w-3.5 h-3.5" />
                                    Follow-up: {item.followUpDate}
                                  </span>
                                )}
                                {!isEditing && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingIntId(item.id);
                                      setEditIntStatus(item.status);
                                      setEditIntFollowUp(item.followUpDate || '');
                                      setEditIntProgress(
                                        item.progressAfterIntervention || item.outcomeNotes || ''
                                      );
                                    }}
                                    className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline font-semibold cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    Update
                                  </button>
                                )}
                              </div>
                            </div>

                            <p className="text-xs text-slate-700 dark:text-slate-300">
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                Remarks:{' '}
                              </span>
                              {item.notes}
                            </p>
                            <p className="text-xs text-slate-700 dark:text-slate-300">
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                Action Plan:{' '}
                              </span>
                              {item.suggestedAction}
                            </p>

                            {(item.progressAfterIntervention || item.outcomeNotes) && !isEditing && (
                              <div className="p-2.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/70 text-xs text-emerald-900 dark:text-emerald-200">
                                <span className="font-bold">Progress After Intervention: </span>
                                {item.progressAfterIntervention || item.outcomeNotes}
                              </div>
                            )}

                            {isEditing && (
                              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2.5">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                      Status
                                    </label>
                                    <select
                                      value={editIntStatus}
                                      onChange={e =>
                                        setEditIntStatus(e.target.value as Intervention['status'])
                                      }
                                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                    >
                                      <option value="Suggested">Suggested</option>
                                      <option value="In Progress">In Progress</option>
                                      <option value="Completed">Completed</option>
                                    </select>
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                      Follow-Up Date
                                    </label>
                                    <input
                                      type="date"
                                      value={editIntFollowUp}
                                      onChange={e => setEditIntFollowUp(e.target.value)}
                                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                    />
                                  </div>
                                </div>
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                    Progress After Intervention
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={editIntProgress}
                                    onChange={e => setEditIntProgress(e.target.value)}
                                    placeholder="Record observed improvement or follow-up results..."
                                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                  />
                                </div>
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingIntId(null)}
                                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSaveInterventionEdit(item.id)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
                                  >
                                    <Save className="w-3.5 h-3.5" />
                                    Save Changes
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-8 text-center">
                      <ClipboardCheck className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                        No interventions logged yet
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Click "Log Intervention" above to record mentoring, a recovery plan, or remedial guidance.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* SECTION F: TEACHER NOTES TAB */}
              {activeSubSection === 'notes' && (
                <div className="space-y-4">
                  <form
                    onSubmit={handleAddNote}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Add Teacher Observation / Note
                      </h3>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label="Note Category"
                          value={noteCategory}
                          onChange={e => setNoteCategory(e.target.value as TeacherNote['category'])}
                          className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        >
                          <option value="Observation">Observation</option>
                          <option value="Concern">Concern</option>
                          <option value="Praise">Praise</option>
                          <option value="Follow-up">Follow-up</option>
                        </select>
                        {studentSubjectsForTeacher.length > 0 && (
                          <select
                            aria-label="Related Subject"
                            value={noteSubjectId || studentSubjectsForTeacher[0]?.id || ''}
                            onChange={e => setNoteSubjectId(e.target.value)}
                            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                          >
                            {studentSubjectsForTeacher.map(s => (
                              <option key={s.id} value={s.id}>
                                {s.code} — {s.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>

                    <textarea
                      rows={3}
                      value={noteContent}
                      onChange={e => setNoteContent(e.target.value)}
                      placeholder={`Write dated observation, concern, or follow-up note for ${student.name}...`}
                      className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Associated with {currentUser.name} · Saved permanently to Cloud Firestore
                      </span>
                      <button
                        type="submit"
                        disabled={savingNote}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        {savingNote ? 'Saving...' : 'Save Note'}
                      </button>
                    </div>
                  </form>

                  {noteFeedback && (
                    <div
                      className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold border ${
                        noteFeedback.type === 'success'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                          : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
                      }`}
                    >
                      {noteFeedback.text}
                    </div>
                  )}

                  <div className="space-y-3">
                    {studentNotes.length > 0 ? (
                      studentNotes.map(note => {
                        const isOwner = note.facultyId === currentUser.id || currentUser.role === 'admin';
                        const isEditing = editingNoteId === note.id;
                        const sub = subjects.find(s => s.id === note.subjectId);
                        return (
                          <div
                            key={note.id}
                            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                                    note.category === 'Concern'
                                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                                      : note.category === 'Praise'
                                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                        : note.category === 'Follow-up'
                                          ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                                          : 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                                  }`}
                                >
                                  {note.category}
                                </span>
                                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                                  {note.facultyName}
                                </span>
                                {sub && (
                                  <span className="text-xs text-slate-500 dark:text-slate-400">
                                    · {sub.name}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                                <span>{note.date}</span>
                                {isOwner && !isEditing && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingNoteId(note.id);
                                      setEditingNoteContent(note.content);
                                      setEditingNoteCategory(note.category);
                                      setNoteFeedback(null);
                                    }}
                                    className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline font-semibold cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    Edit
                                  </button>
                                )}
                              </div>
                            </div>

                            {isEditing ? (
                              <div className="space-y-2.5 mt-2">
                                <select
                                  value={editingNoteCategory}
                                  onChange={e =>
                                    setEditingNoteCategory(e.target.value as TeacherNote['category'])
                                  }
                                  className="px-2.5 py-1 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                >
                                  <option value="Observation">Observation</option>
                                  <option value="Concern">Concern</option>
                                  <option value="Praise">Praise</option>
                                  <option value="Follow-up">Follow-up</option>
                                </select>
                                <textarea
                                  rows={3}
                                  value={editingNoteContent}
                                  onChange={e => setEditingNoteContent(e.target.value)}
                                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                />
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingNoteId(null)}
                                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    disabled={savingNote}
                                    onClick={() => handleSaveEditNote(note.id)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
                                  >
                                    <Save className="w-3.5 h-3.5" />
                                    Update Note
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                                {note.content}
                              </p>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-8 text-center">
                        <MessageSquarePlus className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                        <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                          No teacher notes recorded yet
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          Add your first observation or concern note above to build a longitudinal record.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
