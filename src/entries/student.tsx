import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { AppProvider, useApp } from '../context/AppContext';
import { StudentLogin } from '../components/student/StudentLogin';
import { StudentPortal } from '../components/student/StudentPortal';
import { GraduationCap, Menu, ArrowLeft } from 'lucide-react';
import { loadFaceApiModels } from '../utils/faceVerification';
import '../index.css';

const StudentAppContent: React.FC = () => {
  const { currentUser, isAuthenticated, logout, mobileNavOpen, setMobileNavOpen } = useApp();
  const [roleError, setRoleError] = useState<string | null>(null);

  useEffect(() => {
    loadFaceApiModels().catch(err => console.log('Background face-api model preload notice:', err));
  }, []);

  useEffect(() => {
    if (isAuthenticated && currentUser.role !== 'student') {
      setRoleError('This account is not a Student account.');
      logout();
    }
  }, [isAuthenticated, currentUser, logout]);

  if (!isAuthenticated || currentUser.role !== 'student') {
    return (
      <div>
        {roleError && (
          <div className="bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 p-3 text-center text-xs font-medium border-b border-rose-200 dark:border-rose-800">
            {roleError}
          </div>
        )}
        <StudentLogin />
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full max-w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans">
      {/* Responsive Student Navbar */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3.5 flex items-center justify-between gap-2 sticky top-0 z-40 shadow-xs w-full">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {/* Mobile Hamburger Button */}
          <button
            type="button"
            onClick={() => setMobileNavOpen(prev => !prev)}
            aria-label="Open navigation menu"
            aria-expanded={mobileNavOpen}
            className="lg:hidden flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0 transition-colors cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-emerald-700 flex items-center justify-center text-white shadow-xs shrink-0">
            <GraduationCap className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <span className="font-bold text-[#162b78] dark:text-emerald-400 text-sm sm:text-[17px] font-[Verdana] tracking-tight italic truncate">
                Attendly AI
              </span>
              <span className="px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10px] uppercase font-semibold tracking-wider rounded bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0 whitespace-nowrap">
                Student
                <span className="hidden xs:inline sm:inline"> Portal</span>
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 hidden md:block truncate">
              Enrolled Student Dashboard · Biometric & QR Attendance
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <a
            href="/"
            className="flex items-center gap-1 px-2.5 sm:px-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            title="Return to Institutional Gateway"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Gateway</span>
          </a>

          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs max-w-[240px]">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span className="text-slate-700 dark:text-slate-200 font-medium truncate">{currentUser.name}</span>
            <span className="text-emerald-800 dark:text-emerald-400 font-bold uppercase text-[10px] shrink-0">{currentUser.rollNumber}</span>
          </div>
        </div>
      </header>

      <main className="flex-1 min-w-0 w-full">
        <StudentPortal />
      </main>

      <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-4 sm:py-5 text-center text-xs text-slate-500 dark:text-slate-400 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="break-words">
            <span>Student Portal · Attendly AI</span>
            <span className="hidden sm:inline"> · </span>
            <span className="block sm:inline text-slate-400 dark:text-slate-500">National Institute of Computing & Engineering</span>
          </div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500">
            <span>Academic Session 2025–2026 · Demo – not production biometric verification</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default function StudentApp() {
  return (
    <AppProvider>
      <StudentAppContent />
    </AppProvider>
  );
}

const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(<StudentApp />);
}
