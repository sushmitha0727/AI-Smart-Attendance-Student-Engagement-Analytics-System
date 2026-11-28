import React, { useState, useEffect } from 'react';
import { User } from '../../types';
import { useApp } from '../../context/AppContext';
import { getStudentPhoto } from '../../services/photoService';
import {
  User as UserIcon,
  Mail,
  Phone,
  Sun,
  Moon,
  LogOut,
  GraduationCap,
  Calendar,
  Heart,
  ExternalLink,
  MapPin,
} from 'lucide-react';

interface SettingsViewProps {
  currentUser: User;
  overallStats?: { percentage: number };
  photoUrl?: string;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  overallStats,
  photoUrl,
}) => {
  const { logout, isDarkMode, setIsDarkMode, sections, semesters, programs } = useApp();
  const [studentPhoto, setStudentPhoto] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    if (
      currentUser?.role === 'student' &&
      currentUser?.id &&
      !currentUser.id.toLowerCase().startsWith('fac') &&
      !currentUser.id.toLowerCase().startsWith('admin')
    ) {
      getStudentPhoto(currentUser.id)
        .then(photo => {
          if (isMounted && photo) {
            setStudentPhoto(photo);
          }
        })
        .catch(() => {});
    }
    return () => {
      isMounted = false;
    };
  }, [currentUser?.id, currentUser?.role]);

  const displayPhotoUrl =
    photoUrl ||
    (currentUser.role === 'student' && studentPhoto) ||
    currentUser.registeredFacePhotoUrl ||
    currentUser.avatarUrl ||
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80';

  const isStudent = currentUser.role === 'student';
  const isFaculty = currentUser.role === 'faculty';
  const studentSection = isStudent ? sections.find(s => s.id === currentUser.sectionId) : undefined;
  const studentSemester = isStudent ? semesters.find(s => s.id === currentUser.semesterId) : undefined;
  const studentProgram = isStudent ? programs.find(p => p.id === currentUser.programId) : undefined;
  const studentAcademicSubtitle =
    studentSection || studentSemester || studentProgram
      ? [studentSection?.name, studentSemester?.name, studentProgram?.code || studentProgram?.name]
          .filter(Boolean)
          .join(' · ')
      : 'Section A · 3rd Year · 5th Sem · AI&DS';

  return (
    <div className="space-y-4 sm:space-y-6 max-w-5xl mx-auto p-0 sm:p-2 font-sans text-slate-900 dark:text-slate-100 min-w-0">
      {/* Header Banner */}
      <div className="rounded-2xl p-4 sm:p-6 shadow-sm border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 sm:gap-4 min-w-0 w-full sm:w-auto">
            <img
              src={displayPhotoUrl}
              alt={currentUser.name}
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover ring-2 ring-emerald-500 shadow-sm shrink-0"
            />
            <div className="min-w-0 flex-1">
              <h1 className="text-lg sm:text-2xl font-bold tracking-tight uppercase text-slate-900 dark:text-white break-words">
                {currentUser.name}
              </h1>
              <p className="text-xs font-mono text-emerald-600 dark:text-emerald-400 font-bold mt-0.5 truncate">
                {currentUser.rollNumber || currentUser.employeeId || currentUser.id}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 break-words">
                {isStudent ? studentAcademicSubtitle : isFaculty ? `${currentUser.department || 'Computer Science'} · ${currentUser.designation || 'Professor'}` : 'System Administrator'}
              </p>
            </div>
          </div>

          {/* Theme Toggle Pill */}
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <div className="flex items-center justify-between sm:justify-start gap-2 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs w-full sm:w-auto">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Theme:</span>
              <button
                type="button"
                onClick={() => setIsDarkMode(!isDarkMode)}
                className="flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-200 shadow-2xs rounded-md text-xs font-semibold cursor-pointer transition-colors"
              >
                {isDarkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-indigo-600" />}
                <span>{isDarkMode ? 'Dark Mode' : 'Light Mode'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Quick Academic Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 mt-5 pt-4 sm:mt-6 sm:pt-5 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200/60 dark:border-slate-800 min-w-0">
            <div className="text-slate-500 dark:text-slate-400 font-medium truncate">CGPA</div>
            <div className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-0.5 font-mono">0.00</div>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200/60 dark:border-slate-800 min-w-0">
            <div className="text-slate-500 dark:text-slate-400 font-medium truncate">Attendance</div>
            <div className="text-base sm:text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 font-mono">
              {overallStats ? `${overallStats.percentage}%` : '0%'}
            </div>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200/60 dark:border-slate-800 min-w-0">
            <div className="text-slate-500 dark:text-slate-400 font-medium truncate">Role</div>
            <div className="text-xs sm:text-sm font-bold uppercase text-indigo-600 dark:text-indigo-400 mt-1 truncate">
              {currentUser.role}
            </div>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200/60 dark:border-slate-800 min-w-0">
            <div className="text-slate-500 dark:text-slate-400 font-medium truncate">Status</div>
            <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-1 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              <span className="truncate">Active & Verified</span>
            </div>
          </div>
        </div>
      </div>

      {/* Basic Info Section */}
      <div className="rounded-xl p-4 sm:p-6 shadow-sm border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 space-y-4">
        <h3 className="text-base font-bold flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3 text-slate-900 dark:text-white">
          <UserIcon className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>Basic Information</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 text-xs">
          <div className="space-y-1 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200/60 dark:border-slate-800 min-w-0">
            <span className="text-slate-500 dark:text-slate-400 block font-medium">College Email</span>
            <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200 min-w-0">
              <Mail className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="truncate">{currentUser.email}</span>
            </div>
            <span className="inline-block px-1.5 py-0.5 text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 rounded font-bold">Verified</span>
          </div>

          <div className="space-y-1 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200/60 dark:border-slate-800 min-w-0">
            <span className="text-slate-500 dark:text-slate-400 block font-medium">Personal Email</span>
            {currentUser.personalEmail ? (
              <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200 min-w-0">
                <Mail className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="truncate">{currentUser.personalEmail}</span>
              </div>
            ) : (
              <span className="text-slate-700 dark:text-slate-300 font-medium">—</span>
            )}
          </div>

          <div className="space-y-1 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200/60 dark:border-slate-800 min-w-0">
            <span className="text-slate-500 dark:text-slate-400 block font-medium">Phone Number</span>
            <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200 min-w-0">
              <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="truncate">{currentUser.phoneNumber || '+91 9036006837'}</span>
            </div>
            <span className="inline-block px-1.5 py-0.5 text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 rounded font-bold">Verified</span>
          </div>

          <div className="space-y-1 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200/60 dark:border-slate-800 min-w-0">
            <span className="text-slate-500 dark:text-slate-400 block font-medium">Alternate Phone</span>
            {currentUser.alternatePhone ? (
              <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200 min-w-0">
                <Phone className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span className="truncate font-mono">{currentUser.alternatePhone}</span>
              </div>
            ) : (
              <span className="text-slate-700 dark:text-slate-300">—</span>
            )}
          </div>

          <div className="space-y-1 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200/60 dark:border-slate-800 min-w-0">
            <span className="text-slate-500 dark:text-slate-400 block font-medium">Current Address</span>
            {currentUser.currentAddress ? (
              <div className="flex items-start gap-1.5 font-semibold text-slate-800 dark:text-slate-200 min-w-0">
                <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span className="break-words leading-relaxed">{currentUser.currentAddress}</span>
              </div>
            ) : (
              <span className="text-slate-700 dark:text-slate-300">—</span>
            )}
          </div>

          <div className="space-y-1 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200/60 dark:border-slate-800 min-w-0">
            <span className="text-slate-500 dark:text-slate-400 block font-medium">Permanent Address</span>
            <span className="text-slate-700 dark:text-slate-300 break-words">{currentUser.permanentAddress || '—'}</span>
          </div>

          <div className="space-y-1 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200/60 dark:border-slate-800 min-w-0">
            <span className="text-slate-500 dark:text-slate-400 block font-medium">GitHub Profile</span>
            {currentUser.githubUrl && /^https?:\/\//i.test(currentUser.githubUrl) ? (
              <a
                href={currentUser.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-start gap-1.5 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline break-all"
              >
                <span>{currentUser.githubUrl}</span>
                <ExternalLink className="w-3 h-3 shrink-0 mt-0.5" />
              </a>
            ) : (
              <span className="text-slate-700 dark:text-slate-300">—</span>
            )}
          </div>

          <div className="space-y-1 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200/60 dark:border-slate-800 min-w-0">
            <span className="text-slate-500 dark:text-slate-400 block font-medium">LinkedIn Profile</span>
            {currentUser.linkedinUrl && /^https?:\/\//i.test(currentUser.linkedinUrl) ? (
              <a
                href={currentUser.linkedinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-start gap-1.5 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline break-all"
              >
                <span>{currentUser.linkedinUrl}</span>
                <ExternalLink className="w-3 h-3 shrink-0 mt-0.5" />
              </a>
            ) : (
              <span className="text-slate-700 dark:text-slate-300">—</span>
            )}
          </div>

          <div className="space-y-1 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200/60 dark:border-slate-800 min-w-0">
            <span className="text-slate-500 dark:text-slate-400 block font-medium">Portfolio / Website</span>
            {currentUser.portfolioUrl && /^https?:\/\//i.test(currentUser.portfolioUrl) ? (
              <a
                href={currentUser.portfolioUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-start gap-1.5 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline break-all"
              >
                <span>{currentUser.portfolioUrl}</span>
                <ExternalLink className="w-3 h-3 shrink-0 mt-0.5" />
              </a>
            ) : (
              <span className="text-slate-700 dark:text-slate-300">—</span>
            )}
          </div>
        </div>
      </div>

      {/* Personal Details & Guardians */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        <div className="rounded-xl p-4 sm:p-6 shadow-sm border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 space-y-4">
          <h3 className="text-base font-bold flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3 text-slate-900 dark:text-white">
            <Calendar className="w-5 h-5 text-indigo-600 shrink-0" />
            <span>Personal Details</span>
          </h3>
          <div className="space-y-3 text-xs">
            <div className="flex justify-between gap-2 py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Date of Birth</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 font-mono">
                {currentUser.dateOfBirth || '—'}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Gender</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 uppercase">
                {currentUser.gender || (isStudent ? 'FEMALE' : 'NOT SPECIFIED')}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Blood Group</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {currentUser.bloodGroup || '—'}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-2">
              <span className="text-slate-500 dark:text-slate-400">Nationality</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">Indian</span>
            </div>
          </div>
        </div>

        <div className="rounded-xl p-4 sm:p-6 shadow-sm border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 space-y-4">
          <h3 className="text-base font-bold flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3 text-slate-900 dark:text-white">
            <Heart className="w-5 h-5 text-rose-500 shrink-0" />
            <span>Guardians & Emergency</span>
          </h3>
          <div className="space-y-3 text-xs">
            <div className="flex justify-between gap-2 py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Primary Father / Guardian</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {currentUser.fatherName || '—'}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Mother / Guardian</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {currentUser.motherName || '—'}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-2">
              <span className="text-slate-500 dark:text-slate-400">Emergency Contact</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 font-mono">
                {currentUser.emergencyContact || '—'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Educations and Certifications */}
      <div className="rounded-xl p-4 sm:p-6 shadow-sm border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 space-y-4">
        <h3 className="text-base font-bold flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3 text-slate-900 dark:text-white">
          <GraduationCap className="w-5 h-5 text-blue-600 shrink-0" />
          <span>Educations and Certifications · Academic Snapshot</span>
        </h3>
        <div className="p-3.5 sm:p-4 bg-slate-50 dark:bg-slate-800/40 rounded-xl space-y-2 text-xs border border-slate-200/60 dark:border-slate-800">
          <div className="font-bold text-slate-900 dark:text-white">National Institute of Computing & Engineering</div>
          <div className="text-slate-600 dark:text-slate-300">B.Tech in Artificial Intelligence & Data Science (2024–2028)</div>
          <div className="text-emerald-600 dark:text-emerald-400 font-semibold">Active Enrollment · Semester 5 · Academic Session 2025–2026</div>
        </div>
      </div>

      {/* Sign Out Section */}
      <div className="rounded-xl p-4 sm:p-6 shadow-sm border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100">
        <div>
          <h4 className="text-sm font-bold text-slate-900 dark:text-white">Session Management</h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Sign out securely from your current portal session on this device.</p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer shrink-0"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out of Portal</span>
        </button>
      </div>
    </div>
  );
};
