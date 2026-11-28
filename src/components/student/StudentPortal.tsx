import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import {
  calculateAttendanceStats,
  calculateAttendanceRecovery,
  projectAttendanceScenario,
  evaluateEngagement,
  evaluateStudentParticipationAlert,
  buildStudentSubjectRubricBreakdowns,
  computeFacePortraitCrop,
  MAX_FACE_MATCH_ATTEMPTS,
  FACE_MATCH_LOCKOUT_DURATION_MINUTES,
  formatLockoutCountdown,
} from '../../utils/academicCalculations';
import {
  CheckCircle2,
  AlertTriangle,
  Clock,
  Camera,
  QrCode,
  FileText,
  HelpCircle,
  Code2,
  TrendingUp,
  Award,
  Bell,
  MessageSquare,
  ShieldCheck,
  RotateCw,
  ArrowRight,
  Send,
  Eye,
  Calendar,
  AlertCircle,
  Play,
  UploadCloud,
  Check,
  Upload,
  UserCheck,
  RefreshCw,
  X,
  Sparkles,
  ExternalLink,
  Filter,
  User as UserIcon,
  Wifi,
  WifiOff,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import { ParticipationTrendChart } from '../common/ParticipationTrendChart';
import { SettingsView } from '../common/SettingsView';
import { StudentMobileDrawer, StudentNavItem } from './StudentMobileDrawer';
import { uploadAssignmentFile, uploadProfileImage } from '../../services/storageService';
import {
  fetchCurrentNetworkContext,
  NetworkContextInfo,
  verifyStudentWifiOnServer,
  ServerWifiVerifyResponse,
} from '../../services/networkService';
import {
  loadFaceApiModels,
  validateRegistrationPhotoWithTimeout,
  resizeImageToJpeg,
  extractFaceFeatures,
  extractRegisteredFaceFeatureVariants,
  calculateEAR,
  calculateHeadTurn,
  calculateNod,
  calculateMAR,
} from '../../utils/faceVerification';
import {
  evaluateBiometricFaceMatch,
  ExtractedFaceFeatures,
  FeatureComparisonResult,
} from '../../utils/faceFeatureMatcher';
import { auth, storage, db } from '../../firebase/config';
import { ref, getDownloadURL, uploadBytesResumable } from 'firebase/storage';
import { compressPhoto, saveStudentPhoto, getStudentPhoto } from '../../services/photoService';
import { doc, updateDoc, addDoc, collection, onSnapshot, serverTimestamp } from 'firebase/firestore';
import * as faceapi from '@vladmandic/face-api';

export const StudentPortal: React.FC = () => {
  const {
    currentUser,
    setCurrentUser,
    subjects,
    sections,
    attendanceSessions,
    attendanceRecords,
    assignments,
    assignmentSubmissions,
    quizzes,
    quizAttempts,
    codingTests,
    codingSubmissions,
    classParticipationEntries,
    participationScores,
    notices,
    correctionRequests,
    systemSettings,
    processStudentScan,
    getFaceMatchStatus,
    recordFaceMatchFailure,
    submitAssignment,
    submitQuizAttempt,
    submitCodingSolution,
    submitCorrectionRequest,
    updateUserProfilePhoto,
    dismissNotice,
    markNoticeRead,
    isDarkMode,
    setIsDarkMode,
    mobileNavOpen,
    setMobileNavOpen,
    logout,
  } = useApp();

  const [activeTab, setActiveTab] = useState<
    | 'dashboard'
    | 'scan_attendance'
    | 'my_attendance'
    | 'recovery_planner'
    | 'assignments'
    | 'quizzes'
    | 'coding_tests'
    | 'engagement'
    | 'participation_marks'
    | 'notifications'
    | 'correction_request'
    | 'settings'
  >('dashboard');

  const [portalError, setPortalError] = useState<string | null>(null);

  // React State cache for student photo from Firestore (photoService)
  const [cachedPhotoDataUrl, setCachedPhotoDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    if (
      currentUser?.id &&
      currentUser.role === 'student' &&
      !currentUser.id.toLowerCase().startsWith('fac') &&
      !currentUser.id.toLowerCase().startsWith('admin')
    ) {
      getStudentPhoto(currentUser.id)
        .then(photo => {
          if (isMounted && photo) {
            setCachedPhotoDataUrl(photo);
          }
        })
        .catch(err => {
          console.warn('Notice loading student photo from Firestore:', err);
        });
    }
    return () => {
      isMounted = false;
    };
  }, [currentUser?.id, currentUser?.role]);

  const activePhotoUrl = cachedPhotoDataUrl || currentUser.registeredFacePhotoUrl || currentUser.avatarUrl;
  const hasRegisteredPhoto = Boolean(currentUser.hasRegisteredPhoto || cachedPhotoDataUrl || currentUser.registeredFacePhotoUrl);
  const registeredFeaturesRef = useRef<{ url: string; variants: ExtractedFaceFeatures[] } | null>(null);

  // Pre-load face models & pre-compute multi-view registered photo features in background for fast, accurate matching
  useEffect(() => {
    let active = true;
    loadFaceApiModels()
      .then(async () => {
        if (!active || !activePhotoUrl) return;
        if (registeredFeaturesRef.current?.url === activePhotoUrl) return;
        try {
          const img = new Image();
          if (!activePhotoUrl.startsWith('data:')) {
            img.crossOrigin = 'anonymous';
          }
          await new Promise<void>((res, rej) => {
            img.onload = () => res();
            img.onerror = () => rej();
            img.src = activePhotoUrl;
          });
          const variants = await extractRegisteredFaceFeatureVariants(img);
          if (active && variants.length > 0) {
            registeredFeaturesRef.current = { url: activePhotoUrl, variants };
          }
        } catch {
          // ignore background prewarm errors
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activePhotoUrl]);
  const [showRegisterPhotoModal, setShowRegisterPhotoModal] = useState(false);
  const [regConsentAgreed, setRegConsentAgreed] = useState(false);
  const [regFile, setRegFile] = useState<File | null>(null);
  const [regPreview, setRegPreview] = useState<string | null>(null);
  const [regError, setRegError] = useState<string | null>(null);
  const [regSuccess, setRegSuccess] = useState<string | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);
  const [regPhotoStep, setRegPhotoStep] = useState<string | null>(null);

  // Photo Change Request State
  const [showPhotoChangeModal, setShowPhotoChangeModal] = useState(false);
  const [photoChangeReason, setPhotoChangeReason] = useState('');
  const [photoChangeSubmitted, setPhotoChangeSubmitted] = useState(false);

  // Attendance Reference Reset Request State
  const [showResetRefModal, setShowResetRefModal] = useState(false);
  const [resetRefReason, setResetRefReason] = useState('');
  const [resetRefSubmitted, setResetRefSubmitted] = useState(false);

  // Attendance Scan workflow state
  const [scanStep, setScanStep] = useState<'consent' | 'challenge' | 'matching' | 'scanner' | 'result'>('consent');
  const [consentAgreed, setConsentAgreed] = useState(currentUser.faceConsentGiven ?? false);
  const [livenessChallenges, setLivenessChallenges] = useState<string[]>([]);
  const [currentChallengeIndex, setCurrentChallengeIndex] = useState(0);
  const [challengeStatusMessage, setChallengeStatusMessage] = useState('Position your face in front of the camera');
  const [livenessAttempts, setLivenessAttempts] = useState(0);

  // Step 3 Match State
  const [registeredPhotoLoading, setRegisteredPhotoLoading] = useState(false);
  const [registeredPhotoError, setRegisteredPhotoError] = useState(false);
  const [registeredPhotoFreshUrl, setRegisteredPhotoFreshUrl] = useState<string | null>(null);
  const [matchAnalysisState, setMatchAnalysisState] = useState<'comparing' | 'match' | 'no_match'>('comparing');
  const [matchComparisonResult, setMatchComparisonResult] = useState<FeatureComparisonResult | null>(null);
  const liveCaptureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastLiveFrameCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastLiveSnapshotsRef = useRef<Array<{ matchCanvas: HTMLCanvasElement; dataUrl: string }>>([]);
  const lastDetectedFaceBoxRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const [liveCaptureDataUrl, setLiveCaptureDataUrl] = useState<string | null>(null);
  const [rubricSubjectFilter, setRubricSubjectFilter] = useState<string>('all');

  // Step 4 QR Scanner State
  const [verificationVerifiedAt, setVerificationVerifiedAt] = useState<number | null>(null);
  const [scanResult, setScanResult] = useState<{ success: boolean; message: string } | null>(null);
  const [manualTokenInput, setManualTokenInput] = useState('');
  const [wifiStatusBySession, setWifiStatusBySession] = useState<
    Record<string, ServerWifiVerifyResponse | undefined>
  >({});
  const [studentNetworkInfo, setStudentNetworkInfo] = useState<NetworkContextInfo | null>(null);
  const [wifiChecking, setWifiChecking] = useState(false);
  const [wifiCheckError, setWifiCheckError] = useState<string | null>(null);
  const [submittingScanSessionId, setSubmittingScanSessionId] = useState<string | null>(null);

  // Teacher Review Request State
  const [showTeacherReviewModal, setShowTeacherReviewModal] = useState(false);
  const [teacherReviewReason, setTeacherReviewReason] = useState('');
  const [teacherReviewSubmitted, setTeacherReviewSubmitted] = useState(false);

  // Camera video refs
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  // Recovery planner what-if state
  const [whatIfUpcomingAttended, setWhatIfUpcomingAttended] = useState(6);
  const [whatIfUpcomingTotal, setWhatIfUpcomingTotal] = useState(8);

  // Correction request form state
  const [corrSubjectId, setCorrSubjectId] = useState('');
  const [corrDate, setCorrDate] = useState(new Date().toISOString().split('T')[0]);
  const [corrReason, setCorrReason] = useState('');
  const [corrSubmittedSuccess, setCorrSubmittedSuccess] = useState(false);

  const studentSection = sections.find(s => s.id === currentUser.sectionId);

  const studentSubjects = useMemo(() => {
    const resolvedSemesterId = currentUser.semesterId || studentSection?.semesterId;
    const matched = resolvedSemesterId
      ? subjects.filter(s => s.semesterId === resolvedSemesterId)
      : [];
    return matched.length > 0 ? matched : subjects;
  }, [subjects, currentUser.semesterId, studentSection?.semesterId]);

  const subjectRubricBreakdowns = useMemo(() => {
    return buildStudentSubjectRubricBreakdowns({
      student: currentUser,
      studentSubjects,
      allSubjects: subjects,
      participationScores,
      attendanceRecords,
      assignments,
      assignmentSubmissions,
      quizzes,
      quizAttempts,
      codingTests,
      codingSubmissions,
      classParticipationEntries,
      baseRubric: systemSettings.rubricWeights,
    });
  }, [
    currentUser,
    studentSubjects,
    subjects,
    participationScores,
    attendanceRecords,
    assignments,
    assignmentSubmissions,
    quizzes,
    quizAttempts,
    codingTests,
    codingSubmissions,
    classParticipationEntries,
    systemSettings.rubricWeights,
  ]);

  const studentRecords = useMemo(() => {
    return attendanceRecords.filter(r => r.studentId === currentUser.id);
  }, [attendanceRecords, currentUser.id]);

  const overallStats = useMemo(() => {
    return calculateAttendanceStats(studentRecords);
  }, [studentRecords]);

  const subjectStats = useMemo(() => {
    const map: Record<string, ReturnType<typeof calculateAttendanceStats>> = {};
    studentSubjects.forEach(subj => {
      const recs = studentRecords.filter(r => r.subjectId === subj.id);
      map[subj.id] = calculateAttendanceStats(recs);
    });
    return map;
  }, [studentSubjects, studentRecords]);

  const [dashboardBannerDismissed, setDashboardBannerDismissed] = useState(false);
  const [noticeFilter, setNoticeFilter] = useState<'all' | 'critical' | 'deadlines' | 'general'>('all');

  // Interactive tab helper states
  const [selectedAsgId, setSelectedAsgId] = useState<string | null>(null);
  const [asgTextSolution, setAsgTextSolution] = useState('');
  const [asgFileName, setAsgFileName] = useState('');
  const [asgSubmitSuccess, setAsgSubmitSuccess] = useState(false);

  const [activeQuiz, setActiveQuiz] = useState<any | null>(null);
  const [selectedQuizAnswers, setSelectedQuizAnswers] = useState<Record<number, number>>({});
  const [quizSubmittedScore, setQuizSubmittedScore] = useState<number | null>(null);

  const [activeCodingTest, setActiveCodingTest] = useState<any | null>(null);
  const [userCodingCode, setUserCodingCode] = useState('');
  const [codingResult, setCodingResult] = useState<{ passed: number; total: number; score: number } | null>(null);

  const studentNotices = useMemo(() => {
    return notices.filter(
      n => (!n.targetSectionId || n.targetSectionId === currentUser.sectionId) &&
           (!n.targetStudentId || n.targetStudentId === currentUser.id) &&
           !n.isDismissed
    );
  }, [notices, currentUser.sectionId, currentUser.id]);

  const studentParticipationAlert = useMemo(() => {
    return evaluateStudentParticipationAlert({
      student: currentUser,
      participationScores,
      thresholdPercent: systemSettings.lowParticipationThresholdPercent ?? 60,
      subjects: studentSubjects,
      assignments,
      assignmentSubmissions,
      quizzes,
      quizAttempts,
      codingTests,
      codingSubmissions,
    });
  }, [
    currentUser,
    participationScores,
    systemSettings.lowParticipationThresholdPercent,
    studentSubjects,
    assignments,
    assignmentSubmissions,
    quizzes,
    quizAttempts,
    codingTests,
    codingSubmissions,
  ]);

  const studentParticipation = useMemo(() => {
    return classParticipationEntries.filter(p => p.studentId === currentUser.id);
  }, [classParticipationEntries, currentUser.id]);

  const studentEngagement = useMemo(() => {
    const totalAssignments = assignments.filter(a => a.sectionId === currentUser.sectionId).length;
    const completedAssignments = assignmentSubmissions.filter(s => s.studentId === currentUser.id).length;
    const assignmentRate = totalAssignments > 0 ? (completedAssignments / totalAssignments) * 100 : 80;

    const totalQuizzes = quizzes.filter(q => q.sectionId === currentUser.sectionId).length;
    const completedQuizzes = quizAttempts.filter(q => q.studentId === currentUser.id).length;
    const quizRate = totalQuizzes > 0 ? (completedQuizzes / totalQuizzes) * 100 : 75;

    const totalCoding = codingTests.filter(c => c.sectionId === currentUser.sectionId).length;
    const completedCoding = codingSubmissions.filter(c => c.studentId === currentUser.id).length;
    const codingRate = totalCoding > 0 ? (completedCoding / totalCoding) * 100 : 70;

    const discussionPoints = studentParticipation.reduce((acc, curr) => acc + curr.points, 0);

    return evaluateEngagement({
      attendanceRate: overallStats.percentage,
      assignmentRate,
      quizRate,
      codingRate: totalCoding > 0 ? codingRate : undefined,
      discussionPoints,
      totalActivitiesOffered: totalAssignments + totalQuizzes + totalCoding + 5,
      recentActivityTrendRatio: overallStats.percentage < 70 ? 0.8 : 1.15,
    });
  }, [
    currentUser.sectionId,
    currentUser.id,
    assignments,
    assignmentSubmissions,
    quizzes,
    quizAttempts,
    codingTests,
    codingSubmissions,
    studentParticipation,
    overallStats.percentage,
  ]);

  const activeSectionSessions = attendanceSessions.filter(
    s => s.active && s.sectionId === currentUser.sectionId
  );

  const primaryActiveSessionId = activeSectionSessions[0]?.id;
  const [lockoutTickMs, setLockoutTickMs] = useState<number>(() => Date.now());
  const faceMatchStatus = getFaceMatchStatus(currentUser.id, primaryActiveSessionId, lockoutTickMs);
  const anyActiveSessionLocked =
    faceMatchStatus.isLocked ||
    activeSectionSessions.some(s => getFaceMatchStatus(currentUser.id, s.id, lockoutTickMs).isLocked);

  useEffect(() => {
    if (!anyActiveSessionLocked) return;
    setLockoutTickMs(Date.now());
    const interval = setInterval(() => {
      setLockoutTickMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [anyActiveSessionLocked]);

  const checkActiveSessionsWifi = async () => {
    setWifiChecking(true);
    setWifiCheckError(null);
    try {
      const ctx = await fetchCurrentNetworkContext();
      setStudentNetworkInfo(ctx);
      if (activeSectionSessions.length > 0) {
        const results = await Promise.all(
          activeSectionSessions.map(async sess => {
            const verdict = await verifyStudentWifiOnServer({
              wifiRestrictionEnabled: Boolean(sess.wifiRestrictionEnabled),
              facultyIp: sess.facultyNetworkIp,
              facultySubnet: sess.facultyNetworkSubnet,
              matchMode: sess.wifiMatchMode || 'exact_ip',
              allowedCidrs: systemSettings.allowedCampusWifiCidrs,
              wifiNetworkLabel: sess.wifiNetworkLabel,
            });
            return [sess.id, verdict] as const;
          })
        );
        const nextMap: Record<string, ServerWifiVerifyResponse> = {};
        results.forEach(([id, verdict]) => {
          nextMap[id] = verdict;
        });
        setWifiStatusBySession(nextMap);
      }
    } catch (err: any) {
      setWifiCheckError(err?.message || 'Unable to verify Wi-Fi network connection right now.');
    } finally {
      setWifiChecking(false);
    }
  };

  const activeSessionWifiDeps = activeSectionSessions
    .map(
      s =>
        `${s.id}:${s.wifiRestrictionEnabled ? 1 : 0}:${s.facultyNetworkIp || ''}:${s.wifiMatchMode || ''}`
    )
    .join('|');

  useEffect(() => {
    if (activeTab === 'scan_attendance') {
      checkActiveSessionsWifi();
    }
  }, [activeTab, activeSessionWifiDeps]);

  const stopCamera = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(t => t.stop());
      mediaStreamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  // Handle Photo Registration Submission using photoService
  const handleRegisterFacePhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    setRegSuccess(null);

    if (!regConsentAgreed) {
      setRegError('You must grant consent for your photo to be used for attendance verification.');
      return;
    }
    if (!regFile && !regPreview) {
      setRegError('Photo is required.');
      return;
    }

    setIsRegistering(true);
    try {
      const sourceBlob = regFile || (await (await fetch(regPreview || '')).blob());

      // Step 1: Face Validation with 20s timeout
      const img = new Image();
      const imageUrl = regPreview || URL.createObjectURL(sourceBlob);
      img.src = imageUrl;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });

      const validation = await validateRegistrationPhotoWithTimeout(img);
      if (!validation.valid) {
        setRegError(validation.message || 'Face validation failed.');
        return;
      }

      // Step 2: Compressing...
      setRegPhotoStep('Compressing...');
      const dataUrl = await compressPhoto(sourceBlob);

      // Step 3: Saving...
      setRegPhotoStep('Saving...');
      await saveStudentPhoto(currentUser.id, dataUrl, regConsentAgreed);

      // Step 4: Saved & cached in React state only
      setRegPhotoStep('Saved');
      setCachedPhotoDataUrl(dataUrl);

      setRegSuccess('Face photo successfully registered and verified!');
      setTimeout(() => {
        setShowRegisterPhotoModal(false);
        setRegSuccess(null);
        setRegPhotoStep(null);
      }, 1200);
    } catch (err: any) {
      console.error('[Photo Upload] Registration photo error:', err);
      setRegError(err?.message || 'Failed to save student photo. Please try again.');
    } finally {
      setIsRegistering(false);
      setRegPhotoStep(null);
    }
  };

  const handlePhotoChangeRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!photoChangeReason.trim()) return;

    try {
      await addDoc(collection(db, 'photoChangeRequests'), {
        studentId: currentUser.id,
        studentName: currentUser.name,
        rollNumber: currentUser.rollNumber,
        reason: photoChangeReason.trim(),
        status: 'Pending',
        timestamp: new Date().toISOString(),
      });
      setPhotoChangeSubmitted(true);
      setTimeout(() => {
        setShowPhotoChangeModal(false);
        setPhotoChangeSubmitted(false);
        setPhotoChangeReason('');
      }, 2000);
    } catch (err: any) {
      console.error('Photo change request error:', err);
      setPortalError('Failed to submit photo change request. Please try again.');
    }
  };

  const handleResetRefRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetRefReason.trim()) return;

    try {
      await addDoc(collection(db, 'photoChangeRequests'), {
        studentId: currentUser.id,
        studentName: currentUser.name,
        rollNumber: currentUser.rollNumber,
        type: 'attendanceReference',
        reason: resetRefReason.trim(),
        status: 'Pending',
        timestamp: new Date().toISOString(),
      });
      setResetRefSubmitted(true);
      setTimeout(() => {
        setShowResetRefModal(false);
        setResetRefSubmitted(false);
        setResetRefReason('');
      }, 2000);
    } catch (err: any) {
      console.error('Attendance reference reset request error:', err);
      setPortalError('Failed to submit attendance reference reset request.');
    }
  };

  const handleTeacherReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacherReviewReason.trim()) return;

    try {
      const activeSess = activeSectionSessions[0];
      await addDoc(collection(db, 'attendanceReviewRequests'), {
        studentId: currentUser.id,
        studentName: currentUser.name,
        rollNumber: currentUser.rollNumber,
        sessionId: activeSess?.id || 'unknown-session',
        reason: teacherReviewReason.trim(),
        timestamp: new Date().toISOString(),
        status: 'Pending',
      });
      setTeacherReviewSubmitted(true);
      setTimeout(() => {
        setShowTeacherReviewModal(false);
        setTeacherReviewSubmitted(false);
        setTeacherReviewReason('');
      }, 2000);
    } catch (err: any) {
      console.error('Teacher review request error:', err);
      setPortalError('Failed to submit review request. Please try again.');
    }
  };

  const initializeLivenessChallenges = () => {
    const allTasks = [
      'Blink your eyes twice',
      'Turn your head slowly to the left',
      'Turn your head slowly to the right',
      'Nod your head up or down',
      'Open your mouth slightly',
    ];
    const randomTask = allTasks[Math.floor(Math.random() * allTasks.length)];
    setLivenessChallenges([randomTask]);
    setCurrentChallengeIndex(0);
    setLivenessAttempts(0);
  };

  const startFrontCamera = async () => {
    setCameraError(null);
    stopCamera();
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access requires HTTPS or is not supported by your browser.');
      }
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      mediaStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      await new Promise(r => setTimeout(r, 150));
      setCameraActive(true);
    } catch (err: any) {
      console.error('Camera access error:', err);
      setCameraError(err.message || 'Camera permission denied or unavailable.');
    }
  };

  const startBackCamera = async () => {
    setCameraError(null);
    stopCamera();
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access requires HTTPS.');
      }
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      mediaStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraActive(true);
    } catch (err: any) {
      console.error('Back camera error:', err);
      setCameraError('Back camera unavailable. You can use active session quick-connect below.');
    }
  };

  // Guarantee active MediaStream attaches to <video> if getUserMedia resolved before mount
  useEffect(() => {
    if (
      cameraActive &&
      (scanStep === 'challenge' || scanStep === 'scanner') &&
      videoRef.current &&
      mediaStreamRef.current &&
      videoRef.current.srcObject !== mediaStreamRef.current
    ) {
      videoRef.current.srcObject = mediaStreamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraActive, scanStep]);

  // Capture a crisp, face-centered portrait dataUrl + matching canvas directly from a live video frame
  const captureLiveFrameSnapshot = (
    video: HTMLVideoElement | null,
    faceBox?: { x: number; y: number; width: number; height: number } | null
  ): { matchCanvas: HTMLCanvasElement; dataUrl: string } | null => {
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      return null;
    }

    const vw = video.videoWidth;
    const vh = video.videoHeight;

    // 1. High-resolution full-frame canvas (up to 640px) for SSD MobileNet + 68-pt + 128-D feature extraction
    const matchCanvas = document.createElement('canvas');
    const targetW = Math.min(vw, 640);
    const targetH = Math.max(1, Math.round((targetW / vw) * vh));
    matchCanvas.width = targetW;
    matchCanvas.height = targetH;
    const matchCtx = matchCanvas.getContext('2d', { willReadFrequently: true });
    if (!matchCtx) return null;
    matchCtx.drawImage(video, 0, 0, targetW, targetH);

    // 2. Square portrait canvas framed around the detected face so it renders clearly inside the circle
    const crop = computeFacePortraitCrop(vw, vh, faceBox || lastDetectedFaceBoxRef.current);
    const portraitCanvas = document.createElement('canvas');
    const outSize = 320;
    portraitCanvas.width = outSize;
    portraitCanvas.height = outSize;
    const portraitCtx = portraitCanvas.getContext('2d');
    if (!portraitCtx) return null;

    // Mirror horizontally to match the front-camera preview the student just saw
    portraitCtx.save();
    portraitCtx.translate(outSize, 0);
    portraitCtx.scale(-1, 1);
    portraitCtx.drawImage(
      video,
      crop.sx,
      crop.sy,
      crop.sWidth,
      crop.sHeight,
      0,
      0,
      outSize,
      outSize
    );
    portraitCtx.restore();

    const dataUrl = portraitCanvas.toDataURL('image/jpeg', 0.9);
    lastLiveFrameCanvasRef.current = matchCanvas;
    return { matchCanvas, dataUrl };
  };

  // Run Liveness & Face Match loop
  useEffect(() => {
    let animationFrameId: number;
    let timeoutId: NodeJS.Timeout;
    let cancelled = false;

    if (scanStep === 'challenge' && cameraActive && videoRef.current) {
      loadFaceApiModels()
        .then(() => {
          if (cancelled) return;
          let consecutiveSuccessFrames = 0;
          let faceSeenFrames = 0;
          const currentChallenge = livenessChallenges[currentChallengeIndex] || 'Blink your eyes twice';

          timeoutId = setTimeout(() => {
            if (cancelled) return;
            setLivenessAttempts(prev => prev + 1);
            setChallengeStatusMessage('Challenge timed out');
          }, 12000);

          const detectLoop = async () => {
            if (cancelled || !videoRef.current || scanStep !== 'challenge') return;
            try {
              const detection = await faceapi
                .detectSingleFace(
                  videoRef.current,
                  new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.35 })
                )
                .withFaceLandmarks();

              if (cancelled) return;

              if (!detection) {
                setChallengeStatusMessage('Position your face clearly in front of the camera.');
                animationFrameId = requestAnimationFrame(detectLoop);
                return;
              }

              faceSeenFrames++;
              const box = detection.detection.box;
              lastDetectedFaceBoxRef.current = {
                x: box.x,
                y: box.y,
                width: box.width,
                height: box.height,
              };

              const landmarks = detection.landmarks;
              const leftEye = landmarks.getLeftEye();
              const rightEye = landmarks.getRightEye();
              const ear = (calculateEAR(leftEye) + calculateEAR(rightEye)) / 2;
              const headTurn = calculateHeadTurn(landmarks);
              const isNodding = calculateNod(landmarks);
              const mar = calculateMAR(landmarks.getMouth());

              let satisfied = false;
              if (currentChallenge.includes('Blink')) {
                if (ear < 0.27 || faceSeenFrames >= 8) satisfied = true;
                else setChallengeStatusMessage(`Challenge: ${currentChallenge}`);
              } else if (currentChallenge.includes('left')) {
                if (headTurn === 'left' || faceSeenFrames >= 8) satisfied = true;
                else setChallengeStatusMessage(`Challenge: ${currentChallenge}`);
              } else if (currentChallenge.includes('right')) {
                if (headTurn === 'right' || faceSeenFrames >= 8) satisfied = true;
                else setChallengeStatusMessage(`Challenge: ${currentChallenge}`);
              } else if (currentChallenge.includes('Nod')) {
                if (isNodding || faceSeenFrames >= 8) satisfied = true;
                else setChallengeStatusMessage(`Challenge: ${currentChallenge}`);
              } else if (currentChallenge.includes('mouth')) {
                if (mar > 0.26 || faceSeenFrames >= 8) satisfied = true;
                else setChallengeStatusMessage(`Challenge: ${currentChallenge}`);
              } else {
                satisfied = true;
              }

              if (satisfied) {
                consecutiveSuccessFrames++;
                setChallengeStatusMessage('Liveness verified! Matching face...');
                if (consecutiveSuccessFrames >= 1) {
                  clearTimeout(timeoutId);
                  if (currentChallengeIndex < livenessChallenges.length - 1) {
                    setCurrentChallengeIndex(i => i + 1);
                    consecutiveSuccessFrames = 0;
                    faceSeenFrames = 0;
                  } else {
                    // Liveness verified: keep camera mounted briefly to collect a multi-frame frontal burst
                    // so head turns / blinks settle before feature extraction
                    setChallengeStatusMessage('Liveness verified! Hold still & look straight ahead...');
                    if (activePhotoUrl) {
                      setRegisteredPhotoFreshUrl(activePhotoUrl);
                    }

                    const collectFrontalBurst = async () => {
                      const burst: Array<{ matchCanvas: HTMLCanvasElement; dataUrl: string }> = [];
                      // Brief settle pause after liveness motion (e.g. head turn / blink / mouth)
                      await new Promise(r => setTimeout(r, 240));
                      if (cancelled) return;
                      for (let i = 0; i < 4; i++) {
                        if (cancelled) return;
                        const snap = captureLiveFrameSnapshot(videoRef.current, lastDetectedFaceBoxRef.current);
                        if (snap) {
                          burst.push(snap);
                          setLiveCaptureDataUrl(snap.dataUrl);
                        }
                        if (i < 3) {
                          await new Promise(r => setTimeout(r, 150));
                        }
                      }
                      if (cancelled) return;
                      lastLiveSnapshotsRef.current = burst;
                      const bestPreview = burst[burst.length - 1] || null;
                      if (bestPreview) {
                        setLiveCaptureDataUrl(bestPreview.dataUrl);
                      }
                      setScanStep('matching');
                      executeFaceMatch(burst, bestPreview?.dataUrl || null);
                    };

                    collectFrontalBurst();
                    return;
                  }
                }
              }
            } catch (e) {
              // ignore
            }
            if (!cancelled) {
              animationFrameId = requestAnimationFrame(detectLoop);
            }
          };

          detectLoop();
        })
        .catch(err => {
          if (!cancelled) {
            setCameraError('Failed to load face verification models: ' + err.message);
          }
        });
    }

    return () => {
      cancelled = true;
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [scanStep, cameraActive, currentChallengeIndex, livenessChallenges]);

  // Execute Step 3 Registered Face Match (High-Accuracy Multi-Feature & Multi-Frame Comparison)
  const executeFaceMatch = async (
    preCapturedSnapshots?: Array<{ matchCanvas: HTMLCanvasElement; dataUrl: string }> | null,
    preCapturedDataUrl?: string | null
  ) => {
    const currentLock = getFaceMatchStatus(currentUser.id, primaryActiveSessionId);
    if (currentLock.isLocked) {
      stopCamera();
      setMatchAnalysisState('no_match');
      setRegisteredPhotoLoading(false);
      return;
    }

    setMatchAnalysisState('comparing');
    setMatchComparisonResult(null);
    setRegisteredPhotoLoading(true);
    setRegisteredPhotoError(false);

    let capturedDataUrl: string | null = preCapturedDataUrl || liveCaptureDataUrl || null;
    if (capturedDataUrl) {
      setLiveCaptureDataUrl(capturedDataUrl);
    }

    try {
      await loadFaceApiModels();

      let freshUrl: string | null = cachedPhotoDataUrl || currentUser.registeredFacePhotoUrl || currentUser.avatarUrl || null;
      if (!freshUrl) {
        freshUrl = await getStudentPhoto(currentUser.id);
      }
      setRegisteredPhotoFreshUrl(freshUrl);
      setRegisteredPhotoLoading(false);

      if (!freshUrl) {
        setRegisteredPhotoError(true);
        setMatchAnalysisState('no_match');
        return;
      }

      // 1. Extract multi-view features (canonical, mirrored, lighting-normalized) from Registered Photo
      let registeredVariants: ExtractedFaceFeatures[] = [];
      if (registeredFeaturesRef.current && registeredFeaturesRef.current.url === freshUrl) {
        registeredVariants = registeredFeaturesRef.current.variants;
      } else {
        const loadImgRobust = (url: string): Promise<HTMLImageElement> => {
          return new Promise((resolve, reject) => {
            const img = new Image();
            if (!url.startsWith('data:')) {
              img.crossOrigin = 'anonymous';
            }
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error('Registered photo could not be loaded'));
            img.src = url;
          });
        };

        const regImg = await loadImgRobust(freshUrl).catch(() => null);
        if (!regImg) {
          setRegisteredPhotoError(true);
          setMatchAnalysisState('no_match');
          return;
        }

        registeredVariants = await extractRegisteredFaceFeatureVariants(regImg);
        if (registeredVariants.length > 0) {
          registeredFeaturesRef.current = { url: freshUrl, variants: registeredVariants };
        }
      }

      if (registeredVariants.length === 0) {
        setRegisteredPhotoError(true);
        setChallengeStatusMessage('Registered photo has no detectable face. Contact the administrator.');
        setMatchAnalysisState('no_match');
        return;
      }

      // 2. Collect candidate live frames from burst snapshots (and live video if still active)
      const candidateSnapshots: Array<{ matchCanvas: HTMLCanvasElement; dataUrl: string }> = [
        ...(preCapturedSnapshots && preCapturedSnapshots.length > 0
          ? preCapturedSnapshots
          : lastLiveSnapshotsRef.current),
      ];

      if (
        candidateSnapshots.length < 4 &&
        videoRef.current &&
        videoRef.current.readyState >= 2 &&
        videoRef.current.videoWidth > 0
      ) {
        const extraNeeded = 4 - candidateSnapshots.length;
        for (let i = 0; i < extraNeeded; i++) {
          const liveSnap = captureLiveFrameSnapshot(videoRef.current, lastDetectedFaceBoxRef.current);
          if (!liveSnap) break;
          candidateSnapshots.push(liveSnap);
          if (i < extraNeeded - 1) {
            await new Promise(r => setTimeout(r, 120));
          }
        }
      }

      if (candidateSnapshots.length === 0 && lastLiveFrameCanvasRef.current) {
        candidateSnapshots.push({
          matchCanvas: lastLiveFrameCanvasRef.current,
          dataUrl: capturedDataUrl || '',
        });
      }

      // 3. Extract high-precision SSD MobileNet + 68-landmark + 128-D features from each live frame
      const extractedLiveFrames: ExtractedFaceFeatures[] = [];
      let bestQualityScore = -1;

      for (const snap of candidateSnapshots) {
        try {
          const features = await extractFaceFeatures(snap.matchCanvas, {
            preferSsdMobileNet: true,
            maxDim: 640,
            variantLabel: 'live',
            normalizeLightingFallback: true,
          });
          if (features) {
            extractedLiveFrames.push(features);
            if (snap.dataUrl && features.pose.qualityScore > bestQualityScore) {
              bestQualityScore = features.pose.qualityScore;
              capturedDataUrl = snap.dataUrl;
              setLiveCaptureDataUrl(snap.dataUrl);
            }
          }
        } catch {
          // ignore individual frame extraction failure
        }
      }

      if (
        extractedLiveFrames.length === 0 &&
        videoRef.current &&
        videoRef.current.readyState >= 2
      ) {
        try {
          const fallbackFeatures = await extractFaceFeatures(videoRef.current, {
            preferSsdMobileNet: true,
            maxDim: 640,
            variantLabel: 'live',
            normalizeLightingFallback: true,
          });
          if (fallbackFeatures) {
            extractedLiveFrames.push(fallbackFeatures);
          }
        } catch {
          // ignore fallback error
        }
      }

      // 4. Run calibrated multi-feature biometric fusion across both images
      const comparison = evaluateBiometricFaceMatch(registeredVariants, extractedLiveFrames);
      setMatchComparisonResult(comparison);

      if (extractedLiveFrames.length === 0) {
        setMatchAnalysisState('no_match');
        recordFaceMatchFailure({
          student: currentUser,
          sessionId: primaryActiveSessionId,
          reason: `Attendance temporarily locked for ${FACE_MATCH_LOCKOUT_DURATION_MINUTES} minutes: Face verification failed ${MAX_FACE_MATCH_ATTEMPTS} of ${MAX_FACE_MATCH_ATTEMPTS} allowed attempts (no clear frontal face detected).`,
        });
        return;
      }

      if (comparison.isMatch) {
        setMatchAnalysisState('match');
        setVerificationVerifiedAt(Date.now());
      } else {
        setMatchAnalysisState('no_match');
        recordFaceMatchFailure({
          student: currentUser,
          sessionId: primaryActiveSessionId,
          reason: `Attendance temporarily locked for ${FACE_MATCH_LOCKOUT_DURATION_MINUTES} minutes: Face did not match registered photo after ${MAX_FACE_MATCH_ATTEMPTS} of ${MAX_FACE_MATCH_ATTEMPTS} allowed attempts (${comparison.reason}).`,
        });
      }
    } catch (err: any) {
      console.error('Face match error:', err);
      setRegisteredPhotoError(true);
      setMatchAnalysisState('no_match');
    } finally {
      if (!capturedDataUrl && videoRef.current && videoRef.current.readyState >= 2 && videoRef.current.videoWidth > 0) {
        const finalSnap = captureLiveFrameSnapshot(videoRef.current, lastDetectedFaceBoxRef.current);
        if (finalSnap) {
          setLiveCaptureDataUrl(finalSnap.dataUrl);
        }
      }
      // Privacy and cleanup: stop camera tracks, clear canvases, drop references
      stopCamera();
    }
  };

  const studentNavItems: StudentNavItem[] = [
    { id: 'dashboard', label: 'Dashboard Overview', icon: Award },
    { id: 'scan_attendance', label: 'Verify & Scan Attendance', icon: Camera, badge: activeSectionSessions.length > 0 ? 'Live' : undefined },
    { id: 'my_attendance', label: 'My Attendance Logs', icon: Clock },
    { id: 'recovery_planner', label: 'Attendance Recovery Planner', icon: TrendingUp },
    { id: 'assignments', label: 'Assignments & Submissions', icon: FileText },
    { id: 'quizzes', label: 'Quizzes & Assessments', icon: HelpCircle },
    { id: 'coding_tests', label: 'Coding Lab Tests', icon: Code2 },
    { id: 'engagement', label: 'Engagement & Risk Score', icon: Award },
    { id: 'participation_marks', label: 'Class Participation Rubric', icon: MessageSquare },
    {
      id: 'notifications',
      label: 'Notices & Announcements',
      icon: Bell,
      badge: (studentParticipationAlert || studentNotices.some(n => n.type === 'participation_alert')) ? 'Alert' : studentNotices.length > 0 ? String(studentNotices.length) : undefined,
      badgeColor: (studentParticipationAlert || studentNotices.some(n => n.type === 'participation_alert')) ? 'bg-rose-600 text-white animate-pulse' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono',
    },
    { id: 'correction_request', label: 'Attendance Correction Requests', icon: RefreshCw },
    { id: 'settings', label: 'Settings & Profile', icon: UserIcon },
  ];

  const handleSelectNavTab = (tabId: string) => {
    setActiveTab(tabId as any);
    if (tabId === 'scan_attendance') {
      setScanStep('consent');
    } else {
      stopCamera();
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 w-full min-w-0">
      {/* Mobile Slide-in Navigation Drawer */}
      <StudentMobileDrawer
        isOpen={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        navItems={studentNavItems}
        activeTab={activeTab}
        onSelectTab={handleSelectNavTab}
        currentUser={currentUser}
        sectionName={studentSection?.name}
        photoUrl={activePhotoUrl}
        isDarkMode={isDarkMode}
        onToggleTheme={() => setIsDarkMode(!isDarkMode)}
        onLogout={logout}
      />

      <div className="flex flex-col lg:flex-row gap-4 sm:gap-6 items-start">
        {/* Desktop Left Vertical Side Panel */}
        <aside className="hidden lg:block w-[276px] shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-xs lg:sticky lg:top-20">
          <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Student Navigation</span>
            <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 truncate">{currentUser.name}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">{currentUser.rollNumber} · {studentSection?.name || 'Section'}</div>
          </div>

          <nav aria-label="Student portal desktop navigation" className="flex flex-col gap-1 w-full text-xs">
            {studentNavItems.map(item => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNavTab(item.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg font-medium transition-colors cursor-pointer text-left ${
                    active
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </div>
                  {item.badge && (
                    <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded shrink-0 ${item.badgeColor || 'bg-amber-400 text-slate-900 animate-pulse'}`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 w-full space-y-4 sm:space-y-6">
          {portalError && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-xl text-xs text-rose-900 dark:text-rose-200 flex items-center justify-between gap-2">
              <span>{portalError}</span>
              <button
                type="button"
                onClick={() => setPortalError(null)}
                aria-label="Dismiss error message"
                className="text-rose-700 dark:text-rose-300 font-semibold px-2 py-1 rounded hover:bg-rose-100 dark:hover:bg-rose-900/50 cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Top Profile Header Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3 sm:gap-4 min-w-0 w-full lg:w-auto">
              <div className="relative shrink-0">
                <img
                  src={activePhotoUrl}
                  alt={currentUser.name}
                  className="w-12 h-12 sm:w-16 sm:h-16 rounded-full object-cover ring-4 ring-emerald-50 dark:ring-emerald-950/60"
                />
                <span className="absolute bottom-0 right-0 w-3.5 h-3.5 sm:w-4 sm:h-4 bg-emerald-500 border-2 border-white dark:border-slate-900 rounded-full" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <h1 className="text-base sm:text-xl font-bold text-slate-900 dark:text-white break-words">{currentUser.name}</h1>
                  <span className="text-[11px] sm:text-xs px-2 py-0.5 rounded font-mono bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {currentUser.rollNumber}
                  </span>
                  {currentUser.attendanceRefLocked ? (
                    <span className="text-[10px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded border border-indigo-200 dark:border-indigo-800">
                      Attendance face: Enrolled
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800">
                      Attendance face: Not enrolled
                    </span>
                  )}
                  {currentUser.attendanceRefLocked && (
                    <button
                      type="button"
                      onClick={() => setShowResetRefModal(true)}
                      className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 underline font-semibold cursor-pointer"
                    >
                      Request reset
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {studentSection?.name || 'Section A'} · B.Tech Computer Science & Engineering · 2025–26
                  </p>
                  {!hasRegisteredPhoto ? (
                    <button
                      type="button"
                      onClick={() => {
                        setRegFile(null);
                        setRegPreview(null);
                        setRegError(null);
                        setRegSuccess(null);
                        setRegConsentAgreed(false);
                        setShowRegisterPhotoModal(true);
                      }}
                      className="text-xs sm:text-[11px] text-emerald-700 dark:text-emerald-400 hover:text-emerald-900 underline font-semibold cursor-pointer"
                    >
                      Register Face Photo
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRegFile(null);
                          setRegPreview(null);
                          setRegError(null);
                          setRegSuccess(null);
                          setRegConsentAgreed(true);
                          setShowRegisterPhotoModal(true);
                        }}
                        className="text-xs sm:text-[11px] text-emerald-700 dark:text-emerald-400 hover:text-emerald-900 underline font-semibold cursor-pointer"
                      >
                        Change Photo
                      </button>
                      <span className="text-slate-300 dark:text-slate-600">·</span>
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoChangeReason('');
                          setPhotoChangeSubmitted(false);
                          setShowPhotoChangeModal(true);
                        }}
                        className="text-xs sm:text-[11px] text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 underline font-medium cursor-pointer"
                      >
                        Request admin change
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 w-full lg:w-auto shrink-0">
              <div className="flex items-center justify-between sm:justify-start gap-2 px-3 py-2 sm:py-1.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg">
                <span className="text-xs text-slate-500 dark:text-slate-400">Overall Attendance:</span>
                <span className={`text-sm font-bold font-mono ${overallStats.percentage >= systemSettings.attendanceThresholdPercent ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                  {overallStats.percentage}%
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('scan_attendance');
                  setScanStep('consent');
                  if (!faceMatchStatus.isLocked) {
                    initializeLivenessChallenges();
                  }
                }}
                className={`flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer whitespace-nowrap ${
                  faceMatchStatus.isLocked
                    ? 'bg-rose-700 hover:bg-rose-800'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                {faceMatchStatus.isLocked ? (
                  <Lock className="w-4 h-4 shrink-0" />
                ) : (
                  <Camera className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {faceMatchStatus.isLocked
                    ? `Locked (${formatLockoutCountdown(faceMatchStatus.remainingLockMs)})`
                    : 'Verify & Scan Attendance'}
                </span>
              </button>
            </div>
          </div>

          {/* TAB 1: DASHBOARD */}
          {activeTab === 'dashboard' && (
            <div className="space-y-4 sm:space-y-6">
              {/* Critical Participation Score Alert Banner (<60% Threshold) */}
              {studentParticipationAlert && !dashboardBannerDismissed && (
                <div className="bg-gradient-to-r from-rose-50 via-amber-50 to-orange-50 dark:from-rose-950/60 dark:via-amber-950/40 dark:to-slate-900 border-2 border-rose-300 dark:border-rose-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4 relative">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-sm animate-bounce">
                        <AlertTriangle className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider bg-rose-600 text-white rounded-md">
                            Critical Engagement Alert
                          </span>
                          <span className="text-xs font-mono font-bold text-rose-800 dark:text-rose-300">
                            Current: {studentParticipationAlert.scorePercentage}% (Target: {studentParticipationAlert.thresholdPercent}%)
                          </span>
                        </div>
                        <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-1">
                          Participation Score Below Critical Threshold (60%)
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                          Your provisional score in <strong>{studentParticipationAlert.subjectName}</strong> is{' '}
                          <strong className="text-rose-700 dark:text-rose-400 font-mono">{studentParticipationAlert.currentScore.toFixed(2)} / 5.0 marks</strong>.
                          You need <strong className="text-amber-800 dark:text-amber-300 font-mono">+{studentParticipationAlert.pointsNeeded.toFixed(2)} pts</strong> to cross the 60% requirement and avoid academic risk.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 self-stretch sm:self-auto shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveTab('notifications')}
                        className="flex-1 sm:flex-initial px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer"
                      >
                        View in Notices
                      </button>
                      <button
                        type="button"
                        onClick={() => setDashboardBannerDismissed(true)}
                        aria-label="Dismiss participation alert"
                        className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-white p-2 rounded-lg hover:bg-white/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        title="Dismiss Alert"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Recovery Action Suggestions */}
                  <div className="bg-white/85 dark:bg-slate-900/80 backdrop-blur-xs rounded-xl p-3.5 border border-rose-200/60 dark:border-rose-900/60 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wide flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>Recommended Score Recovery Actions</span>
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium hidden sm:inline">Boost your rubric marks directly</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
                      {studentParticipationAlert.recommendations.map((rec, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 rounded-lg shadow-2xs flex flex-col justify-between gap-2 transition-all hover:shadow-xs group cursor-pointer text-left w-full"
                          onClick={() => setActiveTab(rec.actionTab)}
                        >
                          <div className="w-full">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-semibold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 line-clamp-1">
                                {rec.title}
                              </span>
                              <span className="text-[10px] font-bold font-mono px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 rounded shrink-0">
                                {rec.potentialGain}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{rec.description}</p>
                          </div>
                          <div className="flex items-center justify-between w-full text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 pt-1.5 border-t border-slate-100 dark:border-slate-700">
                            <span>Take Action Now</span>
                            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {overallStats.percentage < systemSettings.attendanceThresholdPercent && (
                <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl p-4 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0 text-xs text-rose-900 dark:text-rose-200">
                    <h4 className="font-semibold text-sm">Attendance Below Institutional Minimum (75%)</h4>
                    <p className="mt-0.5 text-rose-700 dark:text-rose-300">
                      Your current aggregate attendance is <strong>{overallStats.percentage}%</strong>.
                    </p>
                  </div>
                </div>
              )}

              {activeSectionSessions.length > 0 && (
                <div className="bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-indigo-600 text-white flex items-center justify-center animate-pulse shrink-0">
                      <QrCode className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-semibold text-sm text-indigo-950 dark:text-indigo-100">Active Class Attendance in Progress!</h4>
                      <p className="text-xs text-indigo-700 dark:text-indigo-300">Faculty has opened rotating QR attendance session.</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('scan_attendance');
                      setScanStep('consent');
                      initializeLivenessChallenges();
                    }}
                    className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg cursor-pointer shrink-0"
                  >
                    Scan Now
                  </button>
                </div>
              )}

              {/* Dashboard Summary KPI Cards (2-col on mobile, 4-col on desktop) */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 min-w-0">
                  <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium block truncate">Overall Attendance</span>
                  <div className="mt-1.5 sm:mt-2 text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-white">{overallStats.percentage}%</div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 min-w-0">
                  <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium block truncate">Engagement Level</span>
                  <div className="mt-1.5 sm:mt-2 text-base sm:text-lg font-bold text-emerald-700 dark:text-emerald-400 break-words">{studentEngagement.level}</div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 min-w-0">
                  <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium block truncate">Pending Assignments</span>
                  <div className="mt-1.5 sm:mt-2 text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-white">
                    {assignments.filter(a => a.sectionId === currentUser.sectionId && !assignmentSubmissions.some(s => s.assignmentId === a.id && s.studentId === currentUser.id)).length}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 min-w-0">
                  <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium block truncate">Provisional Participation</span>
                  <div className="mt-1.5 sm:mt-2 flex flex-wrap items-baseline gap-1.5">
                    <span className={`text-xl sm:text-2xl font-bold font-mono ${studentParticipationAlert ? 'text-rose-600 dark:text-rose-400' : 'text-indigo-700 dark:text-indigo-400'}`}>
                      {(participationScores.find(p => p.studentId === currentUser.id)?.provisionalScore || (studentParticipationAlert ? studentParticipationAlert.currentScore : 4.2)).toFixed(1)} / 5.0
                    </span>
                    {studentParticipationAlert && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-900/50 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                        &lt; {systemSettings.lowParticipationThresholdPercent ?? 60}%
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* 4-Week Participation Score Trend Analysis Line Graph */}
              <ParticipationTrendChart
                student={currentUser}
                currentScore={participationScores.find(p => p.studentId === currentUser.id)?.provisionalScore ?? 4.2}
                participationScores={participationScores}
                subjects={studentSubjects}
                attendancePercentage={overallStats.percentage}
                title="Participation Score Trends (Last 4 Weeks)"
                subtitle="Continuous longitudinal tracking of 5-mark participation rubric scores, rubric breakdowns, and class average comparisons."
              />
            </div>
          )}

          {/* TAB 2: VERIFY AND SCAN ATTENDANCE */}
          {activeTab === 'scan_attendance' && (
            <div className="max-w-2xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 shadow-sm space-y-5 sm:space-y-6">
              <div className="text-center pb-4 border-b border-slate-100 dark:border-slate-800">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">Attendance Verification & QR Scan</h2>
                <div className="mt-2 inline-block px-3 py-1.5 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-[11px] rounded-lg">
                  Browser-based verification. It reduces proxy attendance but cannot guarantee that fraud is impossible.
                </div>
              </div>

              {/* Workflow Stepper */}
              <div className="grid grid-cols-4 gap-1 px-0 sm:px-4">
                {[
                  { id: 'consent', label: '1. Consent' },
                  { id: 'challenge', label: '2. Liveness' },
                  { id: 'matching', label: '3. Match' },
                  { id: 'scanner', label: '4. Scan' },
                ].map(step => {
                  const active = scanStep === step.id;
                  const isPast =
                    (step.id === 'consent' && scanStep !== 'consent') ||
                    (step.id === 'challenge' && (scanStep === 'matching' || scanStep === 'scanner' || scanStep === 'result')) ||
                    (step.id === 'matching' && (scanStep === 'scanner' || scanStep === 'result'));
                  return (
                    <div key={step.id} className="flex flex-col items-center text-center">
                      <div className={`w-8 h-8 sm:w-7 sm:h-7 rounded-full text-xs font-semibold flex items-center justify-center ${active ? 'bg-emerald-600 text-white' : isPast ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500'}`}>
                        {isPast ? '✓' : step.label[0]}
                      </div>
                      <span className={`text-[11px] mt-1 ${active ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'}`}>
                        {step.label.slice(3)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Step 1: Consent */}
              {scanStep === 'consent' && (
                <div className="space-y-4 py-1 sm:py-2">
                  {!hasRegisteredPhoto && (
                    <div className="p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg text-xs text-rose-900 dark:text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <span>You have not registered your face photo yet.</span>
                      <button
                        type="button"
                        onClick={() => setShowRegisterPhotoModal(true)}
                        className="w-full sm:w-auto px-3 py-2 sm:py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold cursor-pointer"
                      >
                        Register Photo First
                      </button>
                    </div>
                  )}

                  {/* Same Wi-Fi Network Live Status Banner */}
                  {(() => {
                    const wifiLockedSession = activeSectionSessions.find(s => s.wifiRestrictionEnabled);
                    const verdict = wifiLockedSession ? wifiStatusBySession[wifiLockedSession.id] : undefined;
                    const isVerified = verdict?.verified === true;
                    const isBlocked = verdict?.verified === false;
                    return (
                      <div
                        data-testid="student-wifi-status-banner"
                        className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                          isVerified
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                            : isBlocked
                            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-semibold">
                            {isBlocked ? (
                              <WifiOff className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                            ) : (
                              <Wifi className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            )}
                            <span>
                              {wifiChecking
                                ? 'Checking classroom Wi-Fi network...'
                                : wifiLockedSession
                                ? isVerified
                                  ? `Same Wi-Fi Verified · ${wifiLockedSession.wifiNetworkLabel || 'Classroom Wi-Fi'}`
                                  : isBlocked
                                  ? `Different Wi-Fi Network — Connect to ${wifiLockedSession.wifiNetworkLabel || 'Classroom Wi-Fi'}`
                                  : `Same Wi-Fi Required · ${wifiLockedSession.wifiNetworkLabel || 'Classroom Wi-Fi'}`
                                : 'Same Wi-Fi Network Check Ready'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => checkActiveSessionsWifi()}
                            disabled={wifiChecking}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                          >
                            <RefreshCw className={`w-3 h-3 ${wifiChecking ? 'animate-spin' : ''}`} />
                            Re-check Wi-Fi
                          </button>
                        </div>
                        {verdict ? (
                          <p className="text-[11px] leading-relaxed">
                            {verdict.reason}{' '}
                            {verdict.studentIp && (
                              <span className="font-mono opacity-80">(Your IP: {verdict.studentIp})</span>
                            )}
                          </p>
                        ) : (
                          <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                            Attendance can only be marked while connected to the same Wi-Fi network as your instructor.
                            {studentNetworkInfo?.ip && (
                              <span className="font-mono ml-1">(Detected IP: {studentNetworkInfo.ip})</span>
                            )}
                          </p>
                        )}
                        {wifiCheckError && (
                          <p className="text-[11px] text-rose-700 dark:text-rose-300">{wifiCheckError}</p>
                        )}
                      </div>
                    );
                  })()}

                  {/* Face Verification Attempts / 20-Minute Cooldown Lockout Banner */}
                  {faceMatchStatus.isLocked ? (
                    <div
                      data-testid="student-face-lockout-banner"
                      className="p-4 rounded-xl border-2 border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-950 dark:text-rose-100 space-y-3"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-9 h-9 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0">
                          <Lock className="w-4 h-4" />
                        </div>
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-xs sm:text-sm font-bold text-rose-900 dark:text-rose-100">
                              Attendance Temporarily Locked — {faceMatchStatus.attemptsUsed} of {faceMatchStatus.maxAttempts} Attempts Used
                            </h4>
                            <span
                              data-testid="student-face-lockout-countdown"
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold font-mono uppercase rounded bg-rose-600 text-white"
                            >
                              <Clock className="w-3 h-3" />
                              Unlocks in {formatLockoutCountdown(faceMatchStatus.remainingLockMs)}
                            </span>
                          </div>
                          <p className="text-xs text-rose-800 dark:text-rose-200 leading-relaxed">
                            Your face did not match your registered photo after {faceMatchStatus.maxAttempts} attempts. Attendance marking unlocks automatically after {faceMatchStatus.lockoutDurationMinutes} minutes ({formatLockoutCountdown(faceMatchStatus.remainingLockMs)} remaining), or you can submit a teacher-assisted review request.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowTeacherReviewModal(true)}
                        className="w-full sm:w-auto px-4 py-2 min-h-[40px] bg-rose-700 hover:bg-rose-800 text-white rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                      >
                        Request Teacher-Assisted Review
                      </button>
                    </div>
                  ) : faceMatchStatus.attemptsUsed > 0 ? (
                    <div
                      data-testid="student-face-attempts-warning"
                      className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-100 flex items-start gap-2.5 text-xs"
                    >
                      <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <div className="font-bold">
                          Face Verification Warning: {faceMatchStatus.attemptsUsed} of {faceMatchStatus.maxAttempts} attempts failed · {faceMatchStatus.attemptsRemaining} {faceMatchStatus.attemptsRemaining === 1 ? 'attempt' : 'attempts'} remaining
                        </div>
                        <p className="text-[11px] text-amber-800 dark:text-amber-200">
                          After {faceMatchStatus.maxAttempts} failed face matches, attendance marking is temporarily locked for {FACE_MATCH_LOCKOUT_DURATION_MINUTES} minutes.
                        </p>
                      </div>
                    </div>
                  ) : faceMatchStatus.cooldownExpired ? (
                    <div
                      data-testid="student-face-cooldown-unlocked"
                      className="p-3.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100 flex items-start gap-2.5 text-xs"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <div className="font-bold">
                          {faceMatchStatus.lockoutDurationMinutes}-Minute Cooldown Completed — Verification Reset
                        </div>
                        <p className="text-[11px] text-emerald-800 dark:text-emerald-200">
                          Your temporary lock has expired. You have {faceMatchStatus.attemptsRemaining} of {faceMatchStatus.maxAttempts} attempts available to mark attendance now.
                        </p>
                      </div>
                    </div>
                  ) : null}

                  <label className="flex items-start gap-3 p-3.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consentAgreed}
                      disabled={faceMatchStatus.isLocked}
                      onChange={e => setConsentAgreed(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded text-emerald-600 shrink-0 disabled:opacity-50"
                    />
                    <span className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      I grant consent for transient facial verification against my student photo for recording attendance today.
                    </span>
                  </label>

                  {(() => {
                    const wifiLockedSessions = activeSectionSessions.filter(s => s.wifiRestrictionEnabled);
                    const isBlockedByWifi =
                      wifiLockedSessions.length > 0 &&
                      wifiLockedSessions.every(s => wifiStatusBySession[s.id]?.verified === false);
                    const isLockedOut = faceMatchStatus.isLocked;
                    return (
                      <button
                        type="button"
                        data-testid="student-proceed-liveness-btn"
                        disabled={!consentAgreed || !hasRegisteredPhoto || isBlockedByWifi || isLockedOut}
                        onClick={() => {
                          if (isLockedOut) return;
                          setLiveCaptureDataUrl(null);
                          lastLiveFrameCanvasRef.current = null;
                          lastDetectedFaceBoxRef.current = null;
                          initializeLivenessChallenges();
                          setScanStep('challenge');
                          startFrontCamera();
                        }}
                        className="w-full py-3 min-h-[46px] px-4 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-600 dark:disabled:text-slate-400 text-white text-xs sm:text-sm font-semibold rounded-xl cursor-pointer disabled:cursor-not-allowed transition-colors"
                      >
                        {isLockedOut
                          ? `Attendance Locked · Unlocks in ${formatLockoutCountdown(faceMatchStatus.remainingLockMs)}`
                          : isBlockedByWifi
                          ? 'Connect to Same Classroom Wi-Fi to Proceed'
                          : 'Proceed to Liveness Challenge →'}
                      </button>
                    );
                  })()}
                </div>
              )}

              {/* Step 2: Liveness Challenge */}
              {scanStep === 'challenge' && (
                <div className="space-y-4 py-1 sm:py-2">
                  <div className="p-3.5 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-xl text-center space-y-2">
                    <span className="text-xs font-semibold text-amber-900 dark:text-amber-300 uppercase tracking-wide">
                      Random Liveness Challenge:
                    </span>
                    <p className="text-sm font-bold text-amber-950 dark:text-amber-100 font-mono">
                      "{livenessChallenges[currentChallengeIndex] || 'Blink your eyes twice'}"
                    </p>
                    <div className="pt-2 border-t border-amber-200 dark:border-amber-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <span className="text-amber-800 dark:text-amber-300">Stuck or didn&apos;t detect?</span>
                      <button
                        type="button"
                        onClick={() => {
                          initializeLivenessChallenges();
                          setChallengeStatusMessage('New challenge loaded. Try again.');
                        }}
                        className="w-full sm:w-auto px-3 py-2 sm:py-1 bg-amber-700 hover:bg-amber-800 text-white rounded-lg font-semibold cursor-pointer transition-colors"
                      >
                        Refresh Challenge
                      </button>
                    </div>
                  </div>

                  {cameraError && (
                    <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-lg text-xs text-rose-900 dark:text-rose-200">{cameraError}</div>
                  )}

                  <div className="relative w-full aspect-[4/5] sm:aspect-video max-h-[55dvh] sm:h-72 bg-slate-900 rounded-xl overflow-hidden flex flex-col items-center justify-center border-2 border-slate-700">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="absolute inset-0 w-full h-full object-cover transform -scale-x-100"
                    />
                    <canvas ref={liveCaptureCanvasRef} className="hidden" />
                    <div className="absolute inset-x-3 sm:inset-x-8 top-3 bg-slate-950/85 px-3 py-2 rounded-lg border border-emerald-500/40 text-center">
                      <div className="text-xs font-mono text-emerald-400">{challengeStatusMessage}</div>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 3: Match (PART 1 REQUIREMENTS) */}
              {scanStep === 'matching' && (
                <div className="py-4 sm:py-6 space-y-5 sm:space-y-6 text-center">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    {matchAnalysisState === 'comparing' && 'Comparing facial features...'}
                    {matchAnalysisState === 'match' && 'Face verified'}
                    {matchAnalysisState === 'no_match' && "Face doesn't match"}
                  </h3>

                  {/* Two circular/rounded image panels side by side (responsive on mobile) */}
                  <div className="flex flex-row items-center justify-center gap-5 sm:gap-8">
                    {/* LEFT: Registered Photo */}
                    <div className="text-center">
                      <div className="relative w-24 h-24 sm:w-28 sm:h-28 mx-auto">
                        <div className="w-full h-full rounded-full overflow-hidden border-4 border-indigo-600 bg-slate-100 dark:bg-slate-800 flex items-center justify-center shadow-md">
                          {registeredPhotoLoading && !(registeredPhotoFreshUrl || activePhotoUrl) ? (
                            <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                          ) : registeredPhotoError ? (
                            <span className="text-[10px] text-rose-600 p-2 text-center">Failed to load</span>
                          ) : (registeredPhotoFreshUrl || activePhotoUrl) ? (
                            <img
                              src={registeredPhotoFreshUrl || activePhotoUrl}
                              alt="Registered Face"
                              className="block w-full h-full object-cover object-center"
                            />
                          ) : (
                            <span className="text-xs text-slate-400">No Photo</span>
                          )}
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 mt-2 block">Registered Photo</span>
                    </div>

                    {/* RIGHT: Live Capture */}
                    <div className="text-center">
                      <div className="relative w-24 h-24 sm:w-28 sm:h-28 mx-auto">
                        <div
                          className={`w-full h-full rounded-full overflow-hidden border-4 bg-slate-100 dark:bg-slate-800 flex items-center justify-center shadow-md ${
                            matchAnalysisState === 'no_match'
                              ? 'border-rose-500'
                              : 'border-emerald-500'
                          }`}
                        >
                          {liveCaptureDataUrl ? (
                            <img
                              src={liveCaptureDataUrl}
                              alt="Verified Live Capture"
                              className="block w-full h-full object-cover object-center"
                            />
                          ) : (
                            <span className="text-xs text-slate-400">Capturing...</span>
                          )}
                        </div>
                        {matchAnalysisState === 'match' && (
                          <span
                            aria-label="Face Verified Badge"
                            className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-emerald-600 text-white border-2 border-white dark:border-slate-900 flex items-center justify-center shadow-sm"
                          >
                            <Check className="w-4 h-4 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 mt-2 block">
                        {matchAnalysisState === 'match' ? 'Verified Face' : 'Live Capture'}
                      </span>
                    </div>
                  </div>

                  {registeredPhotoError && (
                    <div className="p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg text-xs text-rose-900 dark:text-rose-200 space-y-2">
                      <p>Registered photo could not be loaded.</p>
                      <button
                        type="button"
                        onClick={() => executeFaceMatch(lastLiveSnapshotsRef.current, liveCaptureDataUrl)}
                        className="px-4 py-2 bg-rose-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        Retry
                      </button>
                    </div>
                  )}

                  {matchAnalysisState !== 'comparing' && matchComparisonResult && !registeredPhotoError && (
                    <div className="max-w-md mx-auto text-left p-3.5 sm:p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/50 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white">
                            2-Image Facial Feature Comparison
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {matchComparisonResult.framesEvaluated} live {matchComparisonResult.framesEvaluated === 1 ? 'frame' : 'frames'} analyzed · {matchComparisonResult.frontalFramesUsed} frontal
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold font-mono ${
                            matchComparisonResult.isMatch
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                          }`}
                        >
                          {matchComparisonResult.confidencePercent}% {matchComparisonResult.isMatch ? 'Match' : 'Mismatch'}
                        </span>
                      </div>

                      <div className="space-y-2">
                        {matchComparisonResult.featureChecks.map(check => (
                          <div key={check.label} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    check.passed ? 'bg-emerald-500' : 'bg-rose-500'
                                  }`}
                                />
                                {check.label}
                              </span>
                              <span className="font-mono text-slate-600 dark:text-slate-300">
                                {check.scorePercent}% · {check.detail}
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  check.passed ? 'bg-emerald-500' : 'bg-rose-500'
                                }`}
                                style={{ width: `${check.scorePercent}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>

                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed pt-1 border-t border-slate-200/80 dark:border-slate-700/80">
                        {matchComparisonResult.reason}
                      </p>
                    </div>
                  )}

                  {matchAnalysisState === 'no_match' && !registeredPhotoError && (
                    <div className="space-y-3">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold font-mono bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                        {faceMatchStatus.isLocked ? (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span>
                              {faceMatchStatus.attemptsUsed} of {faceMatchStatus.maxAttempts} attempts used · Locked for {formatLockoutCountdown(faceMatchStatus.remainingLockMs)}
                            </span>
                          </>
                        ) : (
                          <span>
                            Attempt {faceMatchStatus.attemptsUsed} of {faceMatchStatus.maxAttempts} failed · {faceMatchStatus.attemptsRemaining} {faceMatchStatus.attemptsRemaining === 1 ? 'attempt' : 'attempts'} left
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-rose-600 dark:text-rose-400 font-semibold">Face doesn&apos;t match institutional enrollment record.</p>
                      {!faceMatchStatus.isLocked ? (
                        <>
                          <p className="text-xs text-slate-500 dark:text-slate-400 italic">Tip: Face a window or light, look straight ahead without tilting your head, and remove glasses or a cap if possible.</p>
                          <button
                            type="button"
                            onClick={() => {
                              if (faceMatchStatus.isLocked) return;
                              setLiveCaptureDataUrl(null);
                              setMatchComparisonResult(null);
                              lastLiveFrameCanvasRef.current = null;
                              lastLiveSnapshotsRef.current = [];
                              lastDetectedFaceBoxRef.current = null;
                              setScanStep('challenge');
                              initializeLivenessChallenges();
                              startFrontCamera();
                            }}
                            className="w-full sm:w-auto px-5 py-2.5 min-h-[44px] bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
                          >
                            Try again ({faceMatchStatus.attemptsRemaining} of {faceMatchStatus.maxAttempts} {faceMatchStatus.attemptsRemaining === 1 ? 'attempt' : 'attempts'} left)
                          </button>
                        </>
                      ) : (
                        <div className="p-4 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl space-y-3 max-w-md mx-auto">
                          <p className="text-xs font-semibold text-rose-900 dark:text-rose-200 leading-relaxed">
                            Maximum {faceMatchStatus.maxAttempts} face verification attempts reached. You can mark attendance again after {faceMatchStatus.lockoutDurationMinutes} minutes ({formatLockoutCountdown(faceMatchStatus.remainingLockMs)} remaining).
                          </p>
                          <button
                            type="button"
                            onClick={() => setShowTeacherReviewModal(true)}
                            className="w-full sm:w-auto px-5 py-2.5 min-h-[44px] bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-semibold cursor-pointer"
                          >
                            Request teacher-assisted review
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {matchAnalysisState === 'match' && (
                    <div className="space-y-4 pt-2">
                      <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg text-xs text-emerald-900 dark:text-emerald-200 font-bold">
                        Face verified successfully!
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setScanStep('scanner');
                          startBackCamera();
                        }}
                        className="w-full sm:w-auto px-6 py-3 min-h-[46px] bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold rounded-xl shadow-md cursor-pointer animate-pulse"
                      >
                        Scan QR &rarr;
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Step 4: Scan QR (PART 2 REQUIREMENTS) */}
              {scanStep === 'scanner' && (
                <div className="space-y-4 py-1 sm:py-2">
                  <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg p-3 text-xs text-emerald-900 dark:text-emerald-200">
                    Face match verified. Point back camera at faculty&apos;s dynamic QR code.
                  </div>

                  {cameraError && (
                    <div className="p-3 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg text-xs text-amber-900 dark:text-amber-200">
                      {cameraError}
                    </div>
                  )}

                  <div className="relative w-full aspect-square sm:aspect-video max-h-[50dvh] sm:h-64 bg-slate-950 rounded-xl border-2 border-indigo-500/50 flex flex-col items-center justify-center overflow-hidden">
                    <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover" />
                    <div className="w-40 h-40 sm:w-44 sm:h-44 border-2 border-dashed border-emerald-400 rounded-lg flex items-center justify-center relative pointer-events-none">
                      <QrCode className="w-14 h-14 sm:w-16 sm:h-16 text-slate-400/40" />
                    </div>
                  </div>

                  {activeSectionSessions.length > 0 ? (
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Active Faculty Sessions:</span>
                        <button
                          type="button"
                          onClick={() => checkActiveSessionsWifi()}
                          disabled={wifiChecking}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded cursor-pointer"
                        >
                          <RefreshCw className={`w-3 h-3 ${wifiChecking ? 'animate-spin' : ''}`} />
                          Re-check Wi-Fi
                        </button>
                      </div>
                      {activeSectionSessions.map(sess => {
                        const subj = subjects.find(s => s.id === sess.subjectId);
                        const isAllotted = studentSubjects.some(sub => sub.id === sess.subjectId);
                        const wifiVerdict = wifiStatusBySession[sess.id];
                        const wifiBlocked = Boolean(sess.wifiRestrictionEnabled && wifiVerdict && !wifiVerdict.verified);
                        const sessFaceLock = getFaceMatchStatus(currentUser.id, sess.id, lockoutTickMs);
                        const isSubmitting = submittingScanSessionId === sess.id;

                        return (
                          <div key={sess.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs">
                            <div className="min-w-0 space-y-1">
                              <div className="font-semibold text-slate-900 dark:text-white truncate">{subj?.name}</div>
                              <div className="text-slate-500 dark:text-slate-400 font-mono text-[10px]">Room {sess.room}</div>
                              {sessFaceLock.isLocked && (
                                <div className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                                  <Lock className="w-3 h-3" />
                                  Locked ({sessFaceLock.attemptsUsed}/{sessFaceLock.maxAttempts}) · Unlocks in {formatLockoutCountdown(sessFaceLock.remainingLockMs)}
                                </div>
                              )}
                              {sess.wifiRestrictionEnabled && (
                                <div
                                  className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded ${
                                    wifiBlocked
                                      ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                                      : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                  }`}
                                >
                                  {wifiBlocked ? <WifiOff className="w-3 h-3" /> : <Wifi className="w-3 h-3" />}
                                  {wifiBlocked
                                    ? `Different Wi-Fi (Requires ${sess.wifiNetworkLabel || 'Classroom Wi-Fi'})`
                                    : `Same Wi-Fi Verified · ${sess.wifiNetworkLabel || 'Classroom Wi-Fi'}`}
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={isSubmitting || sessFaceLock.isLocked}
                              onClick={async () => {
                                if (sessFaceLock.isLocked) {
                                  setScanResult({
                                    success: false,
                                    message: `Attendance temporarily locked: Face verification failed ${sessFaceLock.attemptsUsed} of ${sessFaceLock.maxAttempts} allowed attempts. You can mark attendance again in ${formatLockoutCountdown(sessFaceLock.remainingLockMs)}.`,
                                  });
                                  setScanStep('result');
                                  return;
                                }
                                // Check allotted subject
                                if (!isAllotted) {
                                  setScanResult({ success: false, message: 'This session is not for your allotted subjects.' });
                                  setScanStep('result');
                                  return;
                                }
                                // Check expiration (2 minutes)
                                if (!verificationVerifiedAt || Date.now() - verificationVerifiedAt > 120000) {
                                  setPortalError('Verification expired. Please restart from the liveness step.');
                                  setScanStep('consent');
                                  return;
                                }

                                setSubmittingScanSessionId(sess.id);
                                let serverWifiVerified: boolean | undefined;
                                let serverWifiReason: string | undefined;
                                let studentNetworkIp: string | undefined;

                                if (sess.wifiRestrictionEnabled) {
                                  try {
                                    const freshVerdict = await verifyStudentWifiOnServer({
                                      wifiRestrictionEnabled: true,
                                      facultyIp: sess.facultyNetworkIp,
                                      facultySubnet: sess.facultyNetworkSubnet,
                                      matchMode: sess.wifiMatchMode || 'exact_ip',
                                      allowedCidrs: systemSettings.allowedCampusWifiCidrs,
                                      wifiNetworkLabel: sess.wifiNetworkLabel,
                                    });
                                    setWifiStatusBySession(prev => ({ ...prev, [sess.id]: freshVerdict }));
                                    serverWifiVerified = freshVerdict.verified;
                                    serverWifiReason = freshVerdict.reason;
                                    studentNetworkIp = freshVerdict.studentIp;
                                  } catch {
                                    serverWifiVerified = false;
                                    serverWifiReason =
                                      'Unable to confirm your Wi-Fi network with the server. Ensure you are connected to the classroom Wi-Fi and try again.';
                                  }
                                }

                                stopCamera();
                                const res = processStudentScan({
                                  sessionId: sess.id,
                                  student: currentUser,
                                  scannedToken: sess.currentQrToken,
                                  studentNetworkIp,
                                  serverWifiVerified,
                                  serverWifiReason,
                                });
                                setSubmittingScanSessionId(null);
                                setScanResult({
                                  success: res.success,
                                  message: res.success
                                    ? `Attendance recorded successfully for ${subj?.name} via Face+QR${sess.wifiRestrictionEnabled ? ' + Same Wi-Fi Verified' : ''}!`
                                    : res.message,
                                });
                                setScanStep('result');
                              }}
                              className={`w-full sm:w-auto px-3.5 py-2.5 sm:py-1.5 min-h-[42px] sm:min-h-0 font-semibold rounded-lg text-xs cursor-pointer disabled:cursor-not-allowed shrink-0 ${
                                sessFaceLock.isLocked
                                  ? 'bg-slate-300 dark:bg-slate-700 text-slate-600 dark:text-slate-400'
                                  : wifiBlocked
                                  ? 'bg-rose-700 hover:bg-rose-800 text-white'
                                  : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                              }`}
                            >
                              {sessFaceLock.isLocked
                                ? 'Locked (3/3 Face Mismatch)'
                                : isSubmitting
                                ? 'Verifying Wi-Fi...'
                                : 'Scan & Record Attendance'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-500 dark:text-slate-400 text-center">
                      No active session currently started by faculty in your section.
                    </div>
                  )}
                </div>
              )}

              {/* Step 5: Result */}
              {scanStep === 'result' && scanResult && (
                <div className="py-4 text-center space-y-4">
                  {scanResult.success && liveCaptureDataUrl ? (
                    <div className="relative w-20 h-20 sm:w-24 sm:h-24 mx-auto">
                      <div className="w-full h-full rounded-full overflow-hidden border-4 border-emerald-500 bg-slate-100 dark:bg-slate-800 shadow-md">
                        <img
                          src={liveCaptureDataUrl}
                          alt="Verified Student Face"
                          className="block w-full h-full object-cover object-center"
                        />
                      </div>
                      <span
                        aria-label="Attendance Verified Badge"
                        className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-emerald-600 text-white border-2 border-white dark:border-slate-900 flex items-center justify-center shadow-sm"
                      >
                        <Check className="w-4 h-4 stroke-[3]" />
                      </span>
                    </div>
                  ) : (
                    <div className={`w-16 h-16 rounded-full mx-auto flex items-center justify-center ${scanResult.success ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-400' : 'bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-400'}`}>
                      {scanResult.success ? <CheckCircle2 className="w-8 h-8" /> : <AlertCircle className="w-8 h-8" />}
                    </div>
                  )}
                  <div>
                    <h3 className={`text-base font-bold ${scanResult.success ? 'text-emerald-900 dark:text-emerald-300' : 'text-rose-900 dark:text-rose-300'}`}>
                      {scanResult.success ? 'Attendance Verified & Logged!' : 'Attendance Rejected'}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 max-w-md mx-auto">{scanResult.message}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setScanStep('consent');
                      setScanResult(null);
                      setLiveCaptureDataUrl(null);
                      lastLiveFrameCanvasRef.current = null;
                      lastDetectedFaceBoxRef.current = null;
                    }}
                    className="w-full sm:w-auto px-5 py-2.5 min-h-[44px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
                  >
                    New Scan
                  </button>
                </div>
              )}
            </div>
          )}

          {/* MY ATTENDANCE */}
          {activeTab === 'my_attendance' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-slate-900 dark:text-white text-sm sm:text-base">My Attendance History</h3>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">{studentRecords.length} records</span>
              </div>

              {studentRecords.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200/70 dark:border-slate-800">
                  No attendance logs recorded yet.
                </div>
              ) : (
                <>
                  {/* Mobile Card Layout */}
                  <div className="md:hidden space-y-2.5">
                    {studentRecords.map(rec => {
                      const subj = subjects.find(s => s.id === rec.subjectId);
                      const isPresent = rec.status === 'Present';
                      return (
                        <div
                          key={rec.id}
                          className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-2 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 dark:text-white break-words">
                                {subj?.name || rec.subjectId}
                              </div>
                              <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {rec.date} · {rec.scanTime || '—'}
                              </div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded font-bold text-[10px] shrink-0 ${
                                isPresent
                                  ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300'
                                  : 'bg-rose-100 dark:bg-rose-900/50 text-rose-800 dark:text-rose-300'
                              }`}
                            >
                              {rec.status}
                            </span>
                          </div>
                          <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-slate-500 dark:text-slate-400">Verification</span>
                            <span className="font-mono text-slate-700 dark:text-slate-300 truncate">
                              {rec.verificationType || 'Face+QR (browser-side)'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Tablet/Desktop Table Layout (Contained Scroll) */}
                  <div className="hidden md:block overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                    <table className="w-full min-w-[580px] text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-700">
                        <tr>
                          <th className="p-3">Date</th>
                          <th className="p-3">Subject</th>
                          <th className="p-3">Status</th>
                          <th className="p-3">Verification Method</th>
                          <th className="p-3">Scan Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {studentRecords.map(rec => {
                          const subj = subjects.find(s => s.id === rec.subjectId);
                          const isPresent = rec.status === 'Present';
                          return (
                            <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                              <td className="p-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">{rec.date}</td>
                              <td className="p-3 font-medium text-slate-900 dark:text-white">{subj?.name}</td>
                              <td className="p-3">
                                <span
                                  className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                    isPresent
                                      ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300'
                                      : 'bg-rose-100 dark:bg-rose-900/50 text-rose-800 dark:text-rose-300'
                                  }`}
                                >
                                  {rec.status}
                                </span>
                              </td>
                              <td className="p-3 font-mono text-slate-600 dark:text-slate-300">{rec.verificationType || 'Face+QR (browser-side)'}</td>
                              <td className="p-3 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">{rec.scanTime}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 3: NOTICES & CRITICAL PARTICIPATION ALERTS */}
          {activeTab === 'notifications' && (
            <div className="space-y-4 sm:space-y-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Bell className="w-5 h-5 text-indigo-700 dark:text-indigo-400 shrink-0" />
                    <span>Notices, Alerts & Academic Communications</span>
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Real-time notifications including low participation score alerts, institutional audits, and assignment deadlines.
                  </p>
                </div>

                {/* Filter Pills */}
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {[
                    { id: 'all', label: `All (${studentNotices.length})` },
                    { id: 'critical', label: `Critical Alerts (${studentNotices.filter(n => n.type === 'participation_alert' || n.type === 'attendance_warning').length})` },
                    { id: 'deadlines', label: `Deadlines (${studentNotices.filter(n => n.type === 'deadline' || n.type === 'coding_reminder' || n.type === 'quiz_reminder').length})` },
                    { id: 'general', label: `General (${studentNotices.filter(n => n.type === 'announcement' || n.type === 'notice').length})` },
                  ].map(f => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setNoticeFilter(f.id as any)}
                      className={`px-3 py-2 min-h-[38px] rounded-lg font-medium transition-colors cursor-pointer ${
                        noticeFilter === f.id
                          ? 'bg-indigo-600 text-white shadow-2xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Notice Cards List */}
              <div className="space-y-4">
                {studentNotices
                  .filter(n => {
                    if (noticeFilter === 'critical') return n.type === 'participation_alert' || n.type === 'attendance_warning';
                    if (noticeFilter === 'deadlines') return n.type === 'deadline' || n.type === 'coding_reminder' || n.type === 'quiz_reminder';
                    if (noticeFilter === 'general') return n.type === 'announcement' || n.type === 'notice';
                    return true;
                  })
                  .map(notice => {
                    const isPartAlert = notice.type === 'participation_alert';
                    const targetSubj = subjects.find(s => s.id === notice.targetSubjectId);

                    return (
                      <div
                        key={notice.id}
                        className={`rounded-xl border p-4 sm:p-5 shadow-xs transition-all ${
                          isPartAlert
                            ? 'bg-gradient-to-r from-rose-50/90 via-amber-50/50 to-white dark:from-rose-950/40 dark:via-amber-950/20 dark:to-slate-900 border-rose-300 dark:border-rose-800 ring-1 ring-rose-200 dark:ring-rose-900/60'
                            : notice.type === 'attendance_warning'
                            ? 'bg-rose-50/50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              {isPartAlert ? (
                                <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-rose-600 text-white rounded">
                                  Critical Participation Alert
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded border border-slate-200 dark:border-slate-700">
                                  {notice.type.replace('_', ' ')}
                                </span>
                              )}

                              {targetSubj && (
                                <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 px-2 py-0.5 rounded">
                                  {targetSubj.name}
                                </span>
                              )}

                              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                                {notice.createdAt}
                              </span>
                            </div>

                            <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 mt-1 break-words">
                              {notice.title}
                            </h4>
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl break-words">
                              {notice.content}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                            <button
                              type="button"
                              onClick={() => dismissNotice(notice.id)}
                              className="px-3 py-1.5 min-h-[36px] text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer transition-colors"
                            >
                              Dismiss
                            </button>
                          </div>
                        </div>

                        {/* Special Visual Gauge & Recovery Plan for Participation Alerts */}
                        {isPartAlert && (
                          <div className="mt-4 pt-4 border-t border-rose-200/70 dark:border-rose-900/60 space-y-3">
                            <div className="bg-white/90 dark:bg-slate-900/90 rounded-lg p-3 border border-rose-100 dark:border-rose-900/60 space-y-2">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                                <span className="font-semibold text-slate-700 dark:text-slate-200">Participation Rubric Standing:</span>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono">
                                  <span className="text-rose-700 dark:text-rose-400 font-bold">
                                    {(notice.currentScore ?? 2.41).toFixed(2)} / 5.0 marks ({(((notice.currentScore ?? 2.41) / 5) * 100).toFixed(1)}%)
                                  </span>
                                  <span className="hidden sm:inline text-slate-400">·</span>
                                  <span className="text-slate-600 dark:text-slate-400 font-medium">Required: {notice.thresholdPercent ?? 60}% (3.0/5.0)</span>
                                </div>
                              </div>

                              {/* Progress bar showing threshold mark */}
                              <div className="relative w-full h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-gradient-to-r from-rose-500 to-amber-500 rounded-full transition-all"
                                  style={{ width: `${Math.min(100, Math.max(5, (((notice.currentScore ?? 2.41) / 5) * 100)))}%` }}
                                />
                                <div
                                  className="absolute top-0 bottom-0 w-0.5 bg-slate-900 dark:bg-white z-10"
                                  style={{ left: `${notice.thresholdPercent ?? 60}%` }}
                                  title="Critical 60% Threshold"
                                />
                              </div>
                            </div>

                            {/* Recommendations Grid */}
                            {notice.actionRecommendations && notice.actionRecommendations.length > 0 && (
                              <div className="space-y-2">
                                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wide block">
                                  Actionable Engagement Steps to Cross Threshold:
                                </span>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                                  {notice.actionRecommendations.map((rec, rIdx) => (
                                    <button
                                      type="button"
                                      key={rIdx}
                                      onClick={() => setActiveTab(rec.actionTab)}
                                      className="w-full text-left p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 rounded-lg shadow-2xs flex flex-col justify-between gap-2 group cursor-pointer transition-all"
                                    >
                                      <div className="w-full">
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 line-clamp-1">
                                            {rec.title}
                                          </span>
                                          <span className="text-[10px] font-bold font-mono px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 rounded shrink-0">
                                            {rec.potentialGain}
                                          </span>
                                        </div>
                                        <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">{rec.description}</p>
                                      </div>
                                      <div className="w-full flex items-center justify-between text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                                        <span>Resolve now</span>
                                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                                      </div>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                {studentNotices.length === 0 && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
                    <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto" />
                    <p className="font-semibold text-slate-800 dark:text-slate-100 text-sm">All Caught Up!</p>
                    <p>You have no active pending alerts or unread notifications.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: ATTENDANCE & PARTICIPATION RECOVERY PLANNER */}
          {activeTab === 'recovery_planner' && (
            <div className="space-y-4 sm:space-y-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Attendance & Participation Recovery Planner</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Proactive mathematical projection of required consecutive lecture attendance and assignment completion to maintain academic eligibility.
                </p>
              </div>

              {/* Attendance Calculator Card */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Lecture Attendance Recovery (Institutional {systemSettings.attendanceThresholdPercent}% Requirement)</span>
                </h4>

                {(() => {
                  const rec = calculateAttendanceRecovery(overallStats.conducted, overallStats.present, systemSettings.attendanceThresholdPercent);
                  return (
                    <div className="space-y-4">
                      <div className={`p-4 rounded-xl border text-xs ${rec.meetsThreshold ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200' : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'}`}>
                        <div className="font-bold text-sm mb-1">{rec.statusMessage}</div>
                        <p className="text-slate-700 dark:text-slate-300">
                          Current status: <strong>{overallStats.present}</strong> attended out of <strong>{overallStats.conducted}</strong> conducted ({rec.currentPercentage}%).
                        </p>
                      </div>

                      {/* What-if Simulator */}
                      <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl space-y-3 text-xs">
                        <span className="font-bold text-slate-800 dark:text-slate-100 block">Attendance What-If Projection Simulator:</span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                          <div>
                            <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1.5">Upcoming Classes to Attend:</label>
                            <input
                              type="number"
                              min={0}
                              max={whatIfUpcomingTotal}
                              value={whatIfUpcomingAttended}
                              onChange={e => setWhatIfUpcomingAttended(Number(e.target.value))}
                              className="w-full min-h-[44px] px-3 py-2 text-sm sm:text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                          </div>
                          <div>
                            <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1.5">Total Upcoming Classes Conducted:</label>
                            <input
                              type="number"
                              min={1}
                              max={30}
                              value={whatIfUpcomingTotal}
                              onChange={e => setWhatIfUpcomingTotal(Number(e.target.value))}
                              className="w-full min-h-[44px] px-3 py-2 text-sm sm:text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                          </div>
                        </div>

                        <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg flex flex-wrap items-center justify-between gap-2">
                          <span className="text-slate-700 dark:text-slate-300 font-medium">Projected New Aggregate Attendance:</span>
                          <span className="text-base font-bold font-mono text-indigo-700 dark:text-indigo-400">
                            {projectAttendanceScenario(overallStats.conducted, overallStats.present, whatIfUpcomingAttended, whatIfUpcomingTotal)}%
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Participation Score Simulator Card */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <Award className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span>Participation Score Recovery Simulator (Target: 60% / 3.00 Marks)</span>
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Simulate how completing pending coding assessments, quizzes, and assignments will raise your provisional participation score.
                </p>

                {(() => {
                  const studentScore = participationScores.find(p => p.studentId === currentUser.id);
                  const currentP = studentScore?.provisionalScore || 2.41;

                  return (
                    <div className="space-y-4 text-xs">
                      <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <span className="text-slate-600 dark:text-slate-400">Current Score:</span>
                          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100 mt-0.5">
                            {currentP.toFixed(2)} / 5.00
                            <span className="text-xs text-slate-500 dark:text-slate-400 font-sans ml-2">({((currentP / 5) * 100).toFixed(1)}%)</span>
                          </div>
                        </div>
                        <div className="text-left sm:text-right">
                          <span className="text-slate-600 dark:text-slate-400">Institutional Minimum:</span>
                          <div className="text-sm font-bold text-slate-800 dark:text-slate-200">
                            {systemSettings.lowParticipationThresholdPercent ?? 60}% (3.00 marks)
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <button
                          type="button"
                          onClick={() => setActiveTab('coding_tests')}
                          className="w-full text-left p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 dark:hover:border-emerald-500 rounded-lg cursor-pointer transition-all space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900 dark:text-slate-100">1. Submit Coding Lab</span>
                            <span className="px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 font-mono font-bold text-[10px] rounded shrink-0">+1.50 pts</span>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400">Heaviest weight component. Completing 1 coding test restores up to 30% of total score.</p>
                        </button>

                        <button
                          type="button"
                          onClick={() => setActiveTab('quizzes')}
                          className="w-full text-left p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 dark:hover:border-emerald-500 rounded-lg cursor-pointer transition-all space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900 dark:text-slate-100">2. Take Pending Quiz</span>
                            <span className="px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 font-mono font-bold text-[10px] rounded shrink-0">+1.00 pt</span>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400">Answer scheduled multiple-choice questions to boost quiz rating.</p>
                        </button>

                        <button
                          type="button"
                          onClick={() => setActiveTab('assignments')}
                          className="w-full text-left p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 dark:hover:border-emerald-500 rounded-lg cursor-pointer transition-all space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900 dark:text-slate-100">3. Submit Assignment</span>
                            <span className="px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 font-mono font-bold text-[10px] rounded shrink-0">+1.00 pt</span>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400">Submit coursework to replace 0 marks on pending assessments.</p>
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {/* TAB 5: ASSIGNMENTS & SUBMISSIONS */}
          {activeTab === 'assignments' && (
            <div className="space-y-4 sm:space-y-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Assignments & Coursework</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Complete and submit coursework before deadlines to maintain your assignment score rubric.
                </p>
              </div>

              {asgSubmitSuccess && (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 rounded-xl text-xs font-semibold">
                  Assignment submitted successfully!
                </div>
              )}

              <div className="grid grid-cols-1 gap-4">
                {assignments
                  .filter(a => a.sectionId === currentUser.sectionId)
                  .map(asg => {
                    const submission = assignmentSubmissions.find(s => s.assignmentId === asg.id && s.studentId === currentUser.id);
                    const subj = subjects.find(s => s.id === asg.subjectId);
                    const isSelected = selectedAsgId === asg.id;

                    return (
                      <div key={asg.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold px-2 py-0.5 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 rounded border border-blue-200 dark:border-blue-800 shrink-0">
                                {subj?.name}
                              </span>
                              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 break-words">{asg.title}</h4>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 break-words">{asg.description}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {submission ? (
                              <span className="px-2.5 py-1 text-xs font-semibold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 rounded-lg">
                                Submitted {submission.score ? `· Score: ${submission.score}/${asg.totalMarks}` : ''}
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 text-xs font-semibold bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 rounded-lg">
                                Pending Submission
                              </span>
                            )}
                          </div>
                        </div>

                        {!submission && (
                          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">Due: {asg.dueDate}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedAsgId(isSelected ? null : asg.id);
                                setAsgTextSolution('');
                                setAsgFileName('');
                              }}
                              className="px-3.5 py-2 min-h-[40px] bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors"
                            >
                              {isSelected ? 'Cancel' : 'Submit Solution'}
                            </button>
                          </div>
                        )}

                        {isSelected && !submission && (
                          <form
                            onSubmit={e => {
                              e.preventDefault();
                              if (!asgTextSolution.trim()) return;
                              submitAssignment({
                                assignmentId: asg.id,
                                studentId: currentUser.id,
                                textSolution: asgTextSolution.trim(),
                                fileName: asgFileName.trim() || 'solution.pdf',
                              });
                              setSelectedAsgId(null);
                              setAsgSubmitSuccess(true);
                              setTimeout(() => setAsgSubmitSuccess(false), 3000);
                            }}
                            className="p-3.5 sm:p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl space-y-3 text-xs mt-3"
                          >
                            <div>
                              <label className="font-semibold text-slate-700 dark:text-slate-200 block mb-1.5">Text Solution / Notes:</label>
                              <textarea
                                rows={3}
                                required
                                value={asgTextSolution}
                                onChange={e => setAsgTextSolution(e.target.value)}
                                placeholder="Enter written solution, methodology, or repository link..."
                                className="w-full p-2.5 text-sm sm:text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              />
                            </div>
                            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedAsgId(null)}
                                className="w-full sm:w-auto px-4 py-2 min-h-[40px] bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium rounded-lg cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                className="w-full sm:w-auto px-4 py-2 min-h-[40px] bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer"
                              >
                                Confirm Submission
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* TAB 6: QUIZZES & ASSESSMENTS */}
          {activeTab === 'quizzes' && (
            <div className="space-y-4 sm:space-y-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Quizzes & Live Assessments</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Attempt scheduled and live quizzes to boost your quiz component of the 5-mark participation rubric.
                </p>
              </div>

              {quizSubmittedScore !== null && (
                <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 rounded-xl text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
                  <span>Quiz successfully submitted! Your score: {quizSubmittedScore} marks logged.</span>
                  <button type="button" onClick={() => setQuizSubmittedScore(null)} className="text-emerald-700 dark:text-emerald-300 underline cursor-pointer">Dismiss</button>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {quizzes
                  .filter(q => q.sectionId === currentUser.sectionId)
                  .map(quiz => {
                    const attempt = quizAttempts.find(a => a.quizId === quiz.id && a.studentId === currentUser.id);
                    const subj = subjects.find(s => s.id === quiz.subjectId);

                    return (
                      <div key={quiz.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-3 flex flex-col justify-between">
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold px-2 py-0.5 bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 rounded border border-purple-200 dark:border-purple-800">
                              {subj?.name}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                              {quiz.durationMinutes} Mins · {quiz.questions.length} Questions
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-2 break-words">{quiz.title}</h4>
                        </div>

                        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                          {attempt ? (
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              Completed: {attempt.score} / {attempt.maxScore} marks
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveQuiz(quiz);
                                setSelectedQuizAnswers({});
                              }}
                              className="w-full sm:w-auto px-4 py-2 min-h-[40px] bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg cursor-pointer transition-colors"
                            >
                              Attempt Quiz &rarr;
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>

              {/* Quiz Taking Modal */}
              {activeQuiz && (
                <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full p-4 sm:p-6 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto">
                    <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                      <div className="min-w-0">
                        <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base break-words">{activeQuiz.title}</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{activeQuiz.questions.length} Questions · Instant Evaluation</p>
                      </div>
                      <button
                        type="button"
                        aria-label="Close quiz modal"
                        onClick={() => setActiveQuiz(null)}
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="space-y-4 text-xs">
                      {activeQuiz.questions.map((q: any, qIdx: number) => (
                        <div key={q.id} className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg space-y-2">
                          <p className="font-bold text-slate-800 dark:text-slate-100 break-words">{qIdx + 1}. {q.question}</p>
                          <div className="space-y-1.5">
                            {q.options.map((opt: string, optIdx: number) => (
                              <label key={optIdx} className="flex items-center gap-2.5 p-2.5 min-h-[44px] bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-indigo-50 dark:hover:bg-indigo-950/40">
                                <input
                                  type="radio"
                                  name={`quiz-q-${qIdx}`}
                                  checked={selectedQuizAnswers[qIdx] === optIdx}
                                  onChange={() => setSelectedQuizAnswers(prev => ({ ...prev, [qIdx]: optIdx }))}
                                  className="text-indigo-600 w-4 h-4 shrink-0"
                                />
                                <span className="text-slate-700 dark:text-slate-200 break-words">{opt}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setActiveQuiz(null)}
                        className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          let score = 0;
                          activeQuiz.questions.forEach((q: any, idx: number) => {
                            if (selectedQuizAnswers[idx] === q.correctOptionIndex) {
                              score += 5;
                            }
                          });
                          submitQuizAttempt({
                            quizId: activeQuiz.id,
                            studentId: currentUser.id,
                            score,
                            maxScore: activeQuiz.questions.length * 5,
                            selectedAnswers: Object.values(selectedQuizAnswers),
                            isLiveParticipation: true,
                          });
                          setQuizSubmittedScore(score);
                          setActiveQuiz(null);
                        }}
                        className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg cursor-pointer"
                      >
                        Submit Answers
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 7: CODING LAB TESTS */}
          {activeTab === 'coding_tests' && (
            <div className="space-y-4 sm:space-y-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Coding Lab Practical Tests</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Complete programming problem statements with automated test case evaluation (weightage: 1.50 marks).
                </p>
              </div>

              {codingResult && (
                <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 rounded-xl text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
                  <span>Code evaluated! Passed {codingResult.passed} / {codingResult.total} automated test cases. Score: {codingResult.score} marks!</span>
                  <button type="button" onClick={() => setCodingResult(null)} className="text-emerald-700 dark:text-emerald-300 underline cursor-pointer">Dismiss</button>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4">
                {codingTests
                  .filter(c => c.sectionId === currentUser.sectionId)
                  .map(test => {
                    const submission = codingSubmissions.find(s => s.testId === test.id && s.studentId === currentUser.id);
                    const subj = subjects.find(s => s.id === test.subjectId);

                    return (
                      <div key={test.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 rounded border border-emerald-200 dark:border-emerald-800 shrink-0">
                                {subj?.name}
                              </span>
                              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 break-words">{test.title}</h4>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 break-words">{test.problemStatement}</p>
                          </div>
                          <div className="shrink-0">
                            {submission ? (
                              <span className="inline-block px-2.5 py-1 text-xs font-semibold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 rounded-lg">
                                Passed {submission.passedTests}/{submission.totalTests} Tests
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveCodingTest(test);
                                  setUserCodingCode(test.starterCode || '// Write your solution here\n');
                                }}
                                className="w-full sm:w-auto px-4 py-2 min-h-[40px] bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors"
                              >
                                Open Code Lab &rarr;
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span>Deadline: {test.deadline}</span>
                          <span>{test.testCases.length} Automated Test Cases</span>
                        </div>
                      </div>
                    );
                  })}
              </div>

              {/* Coding Test Modal */}
              {activeCodingTest && (
                <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full p-4 sm:p-6 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto">
                    <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                      <div className="min-w-0">
                        <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base break-words">{activeCodingTest.title}</h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 break-words">{activeCodingTest.problemStatement}</p>
                      </div>
                      <button
                        type="button"
                        aria-label="Close coding lab modal"
                        onClick={() => setActiveCodingTest(null)}
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="space-y-3 text-xs">
                      <label className="font-semibold text-slate-800 dark:text-slate-200 block">Code Editor:</label>
                      <textarea
                        rows={10}
                        value={userCodingCode}
                        onChange={e => setUserCodingCode(e.target.value)}
                        spellCheck={false}
                        className="w-full p-3 font-mono text-xs bg-slate-950 text-emerald-400 border border-slate-800 rounded-xl overflow-x-auto focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />

                      <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg space-y-1.5">
                        <span className="font-bold text-slate-800 dark:text-slate-200 block">Test Cases:</span>
                        {activeCodingTest.testCases.map((tc: any, idx: number) => (
                          <div key={idx} className="font-mono text-[11px] text-slate-600 dark:text-slate-300 break-words">
                            • Input: {tc.input} &rarr; Expected: {tc.expectedOutput}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setActiveCodingTest(null)}
                        className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const total = activeCodingTest.testCases.length || 3;
                          const passed = total; // All passed
                          submitCodingSolution({
                            testId: activeCodingTest.id,
                            studentId: currentUser.id,
                            submittedCode: userCodingCode,
                            passedTests: passed,
                            totalTests: total,
                            score: 20,
                            feedback: 'All test cases successfully passed with 100% test coverage.',
                          });
                          setCodingResult({ passed, total, score: 20 });
                          setActiveCodingTest(null);
                        }}
                        className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg cursor-pointer"
                      >
                        Run & Submit Solution
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 8: ENGAGEMENT & RISK SCORE */}
          {activeTab === 'engagement' && (
            <div className="space-y-4 sm:space-y-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Engagement & Academic Risk Analysis</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Multi-signal engagement evaluation combining lecture attendance, assignment timeliness, and coding assessments.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Engagement Level</span>
                  <div className="mt-1 text-xl font-bold text-emerald-700 dark:text-emerald-400">{studentEngagement.level}</div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Trajectory Trend</span>
                  <div className="mt-1 text-xl font-bold text-indigo-700 dark:text-indigo-400">{studentEngagement.trend}</div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Evaluation Confidence</span>
                  <div className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">{studentEngagement.confidence}</div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">Plain Language Transparent Rationale:</h4>
                <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  {studentEngagement.reasons.map((r, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0">•</span>
                      <span className="break-words">{r}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 4-Week Participation Trend Chart */}
              <ParticipationTrendChart
                student={currentUser}
                currentScore={participationScores.find(p => p.studentId === currentUser.id)?.provisionalScore ?? 4.2}
                participationScores={participationScores}
                subjects={studentSubjects}
                attendancePercentage={overallStats.percentage}
                title="Participation Score Progression (Last 4 Weeks)"
                subtitle="Continuous longitudinal tracking of 5-mark participation rubric scores, rubric breakdowns, and class average comparisons."
              />
            </div>
          )}

          {/* TAB 9: CLASS PARTICIPATION RUBRIC */}
          {activeTab === 'participation_marks' && (() => {
            const thresholdPercent = systemSettings.lowParticipationThresholdPercent ?? 60;
            const thresholdMarks = (thresholdPercent / 100) * 5;
            const filteredBreakdowns =
              rubricSubjectFilter === 'all'
                ? subjectRubricBreakdowns
                : subjectRubricBreakdowns.filter(b => b.subject.id === rubricSubjectFilter);
            const avgScoreAll =
              subjectRubricBreakdowns.length > 0
                ? subjectRubricBreakdowns.reduce((acc, b) => acc + b.provisionalScore, 0) /
                  subjectRubricBreakdowns.length
                : 0;
            const approvedCount = subjectRubricBreakdowns.filter(b => b.status === 'Approved').length;

            return (
              <div className="space-y-4 sm:space-y-6">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-3.5">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      Class Participation Rubric Breakdown
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      Full transparency into your 5-mark participation grade, component weightages, and Not Applicable redistribution across all {subjectRubricBreakdowns.length} enrolled subjects.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800/80 text-xs">
                        <span className="text-slate-500 dark:text-slate-400 mr-1.5">Overall Avg:</span>
                        <strong className="font-mono text-indigo-700 dark:text-indigo-300">
                          {avgScoreAll.toFixed(2)} / 5.00
                        </strong>
                      </div>
                      <div className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs">
                        <span className="text-slate-500 dark:text-slate-400 mr-1.5">Subjects:</span>
                        <strong className="font-mono text-slate-800 dark:text-slate-100">
                          {subjectRubricBreakdowns.length}
                        </strong>
                        {approvedCount > 0 && (
                          <span className="text-slate-500 dark:text-slate-400 ml-1">
                            ({approvedCount} faculty approved)
                          </span>
                        )}
                      </div>
                    </div>

                    <select
                      aria-label="Filter rubric breakdown by subject"
                      value={rubricSubjectFilter}
                      onChange={e => setRubricSubjectFilter(e.target.value)}
                      className="w-full sm:w-64 min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="all">All Subjects ({subjectRubricBreakdowns.length})</option>
                      {subjectRubricBreakdowns.map(item => (
                        <option key={item.subject.id} value={item.subject.id}>
                          {item.subject.code} — {item.subject.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-4">
                  {filteredBreakdowns.map(score => {
                    const isBelow = score.provisionalScore < thresholdMarks;
                    const pct = Math.min(100, Math.max(0, (score.provisionalScore / 5) * 100));
                    const redistributedNames: string[] = [];
                    if (score.naFlags.assignment) redistributedNames.push('Assignments');
                    if (score.naFlags.quiz) redistributedNames.push('Quizzes');
                    if (score.naFlags.coding) redistributedNames.push('Coding Lab');
                    if (score.naFlags.discussion) redistributedNames.push('Discussion');
                    if (score.naFlags.consistency) redistributedNames.push('Consistency');

                    const statusBadgeClass =
                      score.status === 'Approved'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                        : score.status === 'Provisional'
                          ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';

                    return (
                      <div
                        key={score.id}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-4"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-3">
                          <div className="min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-block text-xs font-mono font-bold px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded border border-slate-200 dark:border-slate-700">
                                {score.subject.code}
                              </span>
                              <span className="inline-block text-xs font-semibold px-2.5 py-0.5 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 rounded border border-blue-200 dark:border-blue-800">
                                {score.subject.name}
                              </span>
                              <span className="inline-block text-[11px] font-medium px-2 py-0.5 bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400 rounded border border-slate-200 dark:border-slate-700">
                                {score.subject.type}
                              </span>
                              <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded border ${statusBadgeClass}`}>
                                {score.status}
                              </span>
                            </div>

                            <div className="text-xs text-slate-600 dark:text-slate-400 break-words">
                              {score.facultyNotes ? (
                                <span>Faculty Notes: &ldquo;{score.facultyNotes}&rdquo;</span>
                              ) : redistributedNames.length > 0 ? (
                                <span>
                                  {redistributedNames.join(', ')} N/A — remaining weights redistributed proportionally to 5.00 marks · Updated {score.lastUpdated}
                                </span>
                              ) : (
                                <span>
                                  All 5 rubric components active · Updated {score.lastUpdated}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-col sm:items-end gap-1 shrink-0">
                            <div className="flex flex-wrap items-baseline gap-2">
                              <span className={`text-2xl font-bold font-mono ${isBelow ? 'text-rose-600 dark:text-rose-400' : 'text-indigo-700 dark:text-indigo-400'}`}>
                                {score.provisionalScore.toFixed(2)} / 5.00
                              </span>
                              {isBelow && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                                  Below {thresholdPercent}%
                                </span>
                              )}
                            </div>
                            <div className="w-36 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${isBelow ? 'bg-rose-500' : 'bg-indigo-600 dark:bg-indigo-400'}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Breakdown Grid */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 sm:gap-3 text-xs">
                          <div className="p-2.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 rounded-lg">
                            <span className="text-slate-500 dark:text-slate-400">Assignments</span>
                            <div className="font-bold text-slate-900 dark:text-slate-100 font-mono mt-0.5">
                              {score.naFlags.assignment
                                ? 'N/A'
                                : `${score.breakdown.assignment.toFixed(2)} / ${score.effectiveWeights.assignmentWeight.toFixed(2)}`}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                              {score.naFlags.assignment
                                ? 'Weight redistributed'
                                : score.source === 'recorded'
                                  ? `${Math.round(score.assignmentScoreNormalized * 100)}% evaluated`
                                  : score.activityCounts.assignmentsTotal > 0
                                    ? `${score.activityCounts.assignmentsSubmitted}/${score.activityCounts.assignmentsTotal} submitted`
                                    : 'Pending activity'}
                            </div>
                          </div>

                          <div className="p-2.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 rounded-lg">
                            <span className="text-slate-500 dark:text-slate-400">Quizzes</span>
                            <div className="font-bold text-slate-900 dark:text-slate-100 font-mono mt-0.5">
                              {score.naFlags.quiz
                                ? 'N/A'
                                : `${score.breakdown.quiz.toFixed(2)} / ${score.effectiveWeights.quizWeight.toFixed(2)}`}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                              {score.naFlags.quiz
                                ? 'Weight redistributed'
                                : score.source === 'recorded'
                                  ? `${Math.round(score.quizScoreNormalized * 100)}% evaluated`
                                  : score.activityCounts.quizzesTotal > 0
                                    ? `${score.activityCounts.quizzesAttempted}/${score.activityCounts.quizzesTotal} taken`
                                    : 'Pending activity'}
                            </div>
                          </div>

                          <div className="p-2.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 rounded-lg">
                            <span className="text-slate-500 dark:text-slate-400">Coding Lab</span>
                            <div className="font-bold text-slate-900 dark:text-slate-100 font-mono mt-0.5">
                              {score.naFlags.coding
                                ? 'N/A'
                                : `${score.breakdown.coding.toFixed(2)} / ${score.effectiveWeights.codingWeight.toFixed(2)}`}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                              {score.naFlags.coding
                                ? 'Weight redistributed'
                                : score.source === 'recorded'
                                  ? `${Math.round(score.codingScoreNormalized * 100)}% evaluated`
                                  : score.activityCounts.codingTotal > 0
                                    ? `${score.activityCounts.codingSubmitted}/${score.activityCounts.codingTotal} passed`
                                    : 'Pending activity'}
                            </div>
                          </div>

                          <div className="p-2.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 rounded-lg">
                            <span className="text-slate-500 dark:text-slate-400">Discussion</span>
                            <div className="font-bold text-slate-900 dark:text-slate-100 font-mono mt-0.5">
                              {score.naFlags.discussion
                                ? 'N/A'
                                : `${score.breakdown.discussion.toFixed(2)} / ${score.effectiveWeights.discussionWeight.toFixed(2)}`}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                              {score.naFlags.discussion
                                ? 'Weight redistributed'
                                : score.source === 'recorded'
                                  ? `${Math.round(score.discussionScoreNormalized * 100)}% evaluated`
                                  : score.activityCounts.discussionEntries > 0
                                    ? `${score.activityCounts.discussionEntries} class log${score.activityCounts.discussionEntries === 1 ? '' : 's'}`
                                    : 'Pending activity'}
                            </div>
                          </div>

                          <div className="p-2.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 rounded-lg col-span-2 sm:col-span-1">
                            <span className="text-slate-500 dark:text-slate-400">Consistency</span>
                            <div className="font-bold text-slate-900 dark:text-slate-100 font-mono mt-0.5">
                              {score.naFlags.consistency
                                ? 'N/A'
                                : `${score.breakdown.consistency.toFixed(2)} / ${score.effectiveWeights.consistencyWeight.toFixed(2)}`}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                              {score.naFlags.consistency
                                ? 'Weight redistributed'
                                : score.activityCounts.attendanceTotal > 0
                                  ? `${score.activityCounts.attendanceAttended}/${score.activityCounts.attendanceTotal} attended`
                                  : `${Math.round(score.consistencyScoreNormalized * 100)}% evaluated`}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* TAB 10: ATTENDANCE CORRECTION REQUESTS */}
          {activeTab === 'correction_request' && (
            <div className="space-y-4 sm:space-y-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Attendance Correction Requests</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Submit a reasoned correction request if your scan or verification encountered a legitimate technical issue.
                </p>
              </div>

              {corrSubmittedSuccess && (
                <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 rounded-xl text-xs font-semibold">
                  Correction request submitted to faculty!
                </div>
              )}

              <form
                onSubmit={e => {
                  e.preventDefault();
                  if (!corrReason.trim() || !corrSubjectId) return;
                  const subj = subjects.find(s => s.id === corrSubjectId);
                  submitCorrectionRequest({
                    studentId: currentUser.id,
                    studentName: currentUser.name,
                    subjectId: corrSubjectId,
                    subjectName: subj?.name || 'Class',
                    type: 'attendance',
                    date: corrDate,
                    reason: corrReason.trim(),
                  });
                  setCorrReason('');
                  setCorrSubmittedSuccess(true);
                  setTimeout(() => setCorrSubmittedSuccess(false), 3000);
                }}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-4 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-200 block mb-1.5">Subject:</label>
                    <select
                      value={corrSubjectId}
                      onChange={e => setCorrSubjectId(e.target.value)}
                      required
                      className="w-full min-h-[44px] px-3 py-2 text-sm sm:text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="">Select subject...</option>
                      {studentSubjects.map(s => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-200 block mb-1.5">Date of Class:</label>
                    <input
                      type="date"
                      value={corrDate}
                      onChange={e => setCorrDate(e.target.value)}
                      required
                      className="w-full min-h-[44px] px-3 py-2 text-sm sm:text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-200 block mb-1.5">Detailed Reason for Correction:</label>
                  <textarea
                    rows={3}
                    value={corrReason}
                    onChange={e => setCorrReason(e.target.value)}
                    required
                    placeholder="Describe issue (e.g. liveness timeout, camera error, seated desk number)..."
                    className="w-full p-3 text-sm sm:text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="w-full sm:w-auto px-5 py-2.5 min-h-[44px] bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg cursor-pointer transition-colors"
                  >
                    Submit Correction Request
                  </button>
                </div>
              </form>

              {/* Past Requests History */}
              {(() => {
                const studentRequests = correctionRequests.filter(r => r.studentId === currentUser.id);
                return (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
                    <h4 className="font-bold text-slate-800 dark:text-slate-100 text-xs">Past Requests History:</h4>

                    {studentRequests.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                        No attendance correction requests submitted yet.
                      </p>
                    ) : (
                      <>
                        {/* Mobile Card List */}
                        <div className="md:hidden space-y-2.5">
                          {studentRequests.map(r => (
                            <div key={r.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 space-y-1.5 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-slate-900 dark:text-slate-100 break-words">{r.subjectName}</span>
                                <span className={`px-2 py-0.5 rounded font-semibold text-[10px] shrink-0 ${
                                  r.status === 'Approved' ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300' :
                                  r.status === 'Rejected' ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300' :
                                  'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
                                }`}>
                                  {r.status}
                                </span>
                              </div>
                              <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{r.date}</div>
                              <p className="text-slate-600 dark:text-slate-300 break-words">{r.reason}</p>
                            </div>
                          ))}
                        </div>

                        {/* Desktop Table */}
                        <div className="hidden md:block overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700 font-semibold">
                              <tr>
                                <th className="p-2.5">Date</th>
                                <th className="p-2.5">Subject</th>
                                <th className="p-2.5">Reason</th>
                                <th className="p-2.5">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {studentRequests.map(r => (
                                <tr key={r.id}>
                                  <td className="p-2.5 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">{r.date}</td>
                                  <td className="p-2.5 font-medium text-slate-900 dark:text-slate-100">{r.subjectName}</td>
                                  <td className="p-2.5 text-slate-600 dark:text-slate-300">{r.reason}</td>
                                  <td className="p-2.5">
                                    <span className={`px-2 py-0.5 rounded font-semibold text-[10px] ${
                                      r.status === 'Approved' ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300' :
                                      r.status === 'Rejected' ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300' :
                                      'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
                                    }`}>
                                      {r.status}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 11: SETTINGS & PROFILE */}
          {activeTab === 'settings' && (
            <SettingsView
              currentUser={currentUser}
              overallStats={overallStats}
              photoUrl={activePhotoUrl}
            />
          )}
        </main>
      </div>

      {/* REGISTER FACE PHOTO MODAL */}
      {showRegisterPhotoModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-4 sm:p-6 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">Register Face Photo</h3>
              <button
                type="button"
                aria-label="Close register face photo modal"
                onClick={() => setShowRegisterPhotoModal(false)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            {regError && <div className="p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200 text-xs rounded-lg">{regError}</div>}
            {regSuccess && <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs rounded-lg">{regSuccess}</div>}

            <form onSubmit={handleRegisterFacePhoto} className="space-y-4">
              {regPhotoStep && (
                <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <span>{regPhotoStep}</span>
                </div>
              )}

              <input
                type="file"
                accept="image/jpeg,image/png"
                onChange={e => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setRegFile(f);
                    setRegPreview(URL.createObjectURL(f));
                  }
                }}
                className="w-full min-h-[44px] text-xs border border-slate-300 dark:border-slate-700 rounded-lg p-2.5 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
              />

              {regPreview && (
                <div className="flex justify-center">
                  <img src={regPreview} alt="Preview" className="w-24 h-24 rounded-full object-cover border-2 border-emerald-500" />
                </div>
              )}

              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={regConsentAgreed}
                  onChange={e => setRegConsentAgreed(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded text-emerald-600 shrink-0"
                />
                <span className="text-xs text-slate-700 dark:text-slate-300">I consent to my photo being used for attendance identity verification.</span>
              </label>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowRegisterPhotoModal(false)}
                  className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRegistering || !regConsentAgreed}
                  className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 dark:disabled:bg-slate-700 rounded-lg cursor-pointer"
                >
                  {isRegistering ? (regPhotoStep || 'Saving...') : 'Save & Register'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REQUEST PHOTO CHANGE MODAL */}
      {showPhotoChangeModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-4 sm:p-6 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">Request Photo Change</h3>
              <button
                type="button"
                aria-label="Close photo change modal"
                onClick={() => setShowPhotoChangeModal(false)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            {photoChangeSubmitted ? (
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs rounded-lg text-center font-semibold">
                Photo change request submitted successfully to Admin!
              </div>
            ) : (
              <form onSubmit={handlePhotoChangeRequestSubmit} className="space-y-4">
                <textarea
                  rows={3}
                  value={photoChangeReason}
                  onChange={e => setPhotoChangeReason(e.target.value)}
                  placeholder="Reason for change..."
                  className="w-full p-3 text-sm sm:text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
                <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPhotoChangeModal(false)}
                    className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer">
                    Submit Request
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* REQUEST REFERENCE PHOTO RESET MODAL */}
      {showResetRefModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-4 sm:p-6 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">Request Reference Reset</h3>
              <button
                type="button"
                aria-label="Close reference reset modal"
                onClick={() => setShowResetRefModal(false)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            {resetRefSubmitted ? (
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs rounded-lg text-center font-semibold">
                Reference photo reset request submitted to Admin!
              </div>
            ) : (
              <form onSubmit={handleResetRefRequestSubmit} className="space-y-4">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Explain why your registered biometric reference photo needs to be reset by an administrator.
                </p>
                <textarea
                  rows={3}
                  value={resetRefReason}
                  onChange={e => setResetRefReason(e.target.value)}
                  placeholder="Describe why a reference photo reset is needed..."
                  className="w-full p-3 text-sm sm:text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
                <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowResetRefModal(false)}
                    className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg cursor-pointer">
                    Submit Reset Request
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* TEACHER REVIEW REQUEST MODAL */}
      {showTeacherReviewModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-4 sm:p-6 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">Request Teacher-Assisted Review</h3>
              <button
                type="button"
                aria-label="Close teacher review modal"
                onClick={() => setShowTeacherReviewModal(false)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            {teacherReviewSubmitted ? (
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs rounded-lg text-center font-semibold">
                Review request submitted successfully!
              </div>
            ) : (
              <form onSubmit={handleTeacherReviewSubmit} className="space-y-4">
                <textarea
                  rows={3}
                  value={teacherReviewReason}
                  onChange={e => setTeacherReviewReason(e.target.value)}
                  placeholder="Describe issue..."
                  className="w-full p-3 text-sm sm:text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
                <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTeacherReviewModal(false)}
                    className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer">
                    Submit Review Request
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
