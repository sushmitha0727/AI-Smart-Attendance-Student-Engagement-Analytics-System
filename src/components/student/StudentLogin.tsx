import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { GraduationCap, Eye, EyeOff, HelpCircle, Sparkles } from 'lucide-react';

export const StudentLogin: React.FC = () => {
  const { login } = useApp();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);

  const handleQuickFill = () => {
    setIdentifier('2024CS01');
    setPassword('password123');
    setError(null);
  };

  const handleInstantDemoStudent = () => {
    setIsLoading(true);
    setTimeout(() => {
      const res = login('2024CS01', 'password123', true, 'student');
      setIsLoading(false);
      if (!res.success) {
        setError(res.message || 'Could not sign into demo student account.');
      }
    }, 200);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    setTimeout(() => {
      const res = login(identifier, password, rememberMe, 'student');
      setIsLoading(false);
      if (!res.success) {
        setError(res.message || 'This account is not a Student account.');
      }
    }, 300);
  };

  return (
    <div className="min-h-screen w-full max-w-full bg-slate-50 dark:bg-slate-950 flex flex-col justify-between selection:bg-emerald-100 selection:text-emerald-900 font-sans text-slate-900 dark:text-slate-100">
      {/* Top Brand Bar */}
      <header className="w-full bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-8 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-emerald-700 flex items-center justify-center text-white shadow-xs shrink-0">
            <GraduationCap className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <span className="font-bold text-[#162b78] dark:text-emerald-400 text-sm sm:text-[17px] font-[Verdana] tracking-tight italic truncate">
                Attendly AI
              </span>
              <span className="px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10px] uppercase font-semibold tracking-wider rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0 whitespace-nowrap">
                Student
                <span className="hidden sm:inline"> Portal</span>
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:block truncate">
              Enrolled Student Portal · Biometric & QR Attendance · National Institute of Computing & Engineering
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <a
            href="/"
            className="flex items-center gap-1 px-2.5 sm:px-3 py-2 sm:py-1.5 text-xs text-slate-600 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>← Gateway</span>
          </a>
          <button
            type="button"
            onClick={() => setShowHelpModal(true)}
            aria-label="Student Helpdesk"
            className="flex items-center justify-center gap-1.5 p-2 sm:px-3 sm:py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
          >
            <HelpCircle className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            <span className="hidden sm:inline">Student Helpdesk</span>
          </button>
        </div>
      </header>

      {/* Main Login Form Area */}
      <main className="flex-1 flex items-center justify-center p-3 sm:p-6 lg:p-8">
        <div className="w-full max-w-md min-w-0">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-5 sm:p-8 space-y-5 sm:space-y-6">
            <div className="text-center space-y-1.5">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-800 mb-2">
                <GraduationCap className="w-6 h-6" />
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                Student Portal
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Enter your Roll Number (e.g. 2024CS01) or institutional email
              </p>
            </div>

            {/* Quick Demo Fill Pills */}
            <div className="space-y-2.5">
              <div className="bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-xl p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="text-emerald-900 dark:text-emerald-300 font-semibold block">Top Performer</span>
                  <span className="text-slate-600 dark:text-slate-400 text-[11px] block truncate">Aarav Sharma (2024CS01)</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleQuickFill}
                    className="px-3 py-1.5 min-h-[34px] bg-white dark:bg-slate-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 rounded-lg text-[11px] font-medium cursor-pointer"
                  >
                    Fill
                  </button>
                  <button
                    type="button"
                    onClick={handleInstantDemoStudent}
                    className="flex items-center gap-1 px-3 py-1.5 min-h-[34px] bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Instant</span>
                  </button>
                </div>
              </div>

              <div className="bg-rose-50/80 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 rounded-xl p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="text-rose-900 dark:text-rose-300 font-semibold flex flex-wrap items-center gap-1">
                    <span>Critical Alert Student</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-200 dark:bg-rose-900 text-rose-900 dark:text-rose-200 font-bold font-mono">48.2%</span>
                  </span>
                  <span className="text-slate-600 dark:text-slate-400 text-[11px] block truncate">Priya Patel (2024CS02) · Below 60%</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setIdentifier('2024CS02');
                      setPassword('password123');
                      setError(null);
                    }}
                    className="px-3 py-1.5 min-h-[34px] bg-white dark:bg-slate-800 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-700 rounded-lg text-[11px] font-medium cursor-pointer"
                  >
                    Fill
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsLoading(true);
                      setTimeout(() => {
                        const res = login('2024CS02', 'password123', true, 'student');
                        setIsLoading(false);
                        if (!res.success) {
                          setError(res.message || 'Could not sign in.');
                        }
                      }, 200);
                    }}
                    className="flex items-center gap-1 px-3 py-1.5 min-h-[34px] bg-rose-700 hover:bg-rose-800 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Instant</span>
                  </button>
                </div>
              </div>
            </div>

            {error && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs rounded-xl">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="student-login-id" className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                  Roll Number / Student ID / Email
                </label>
                <input
                  id="student-login-id"
                  type="text"
                  value={identifier}
                  onChange={e => setIdentifier(e.target.value)}
                  placeholder="e.g. 2024CS01 or aarav.sharma@student.univ.edu"
                  className="w-full px-3.5 py-2.5 min-h-[44px] text-sm sm:text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="student-login-password" className="text-xs font-medium text-slate-700 dark:text-slate-300">Password</label>
                </div>
                <div className="relative">
                  <input
                    id="student-login-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 min-h-[44px] text-sm sm:text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-emerald-500 pr-11"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <label className="flex items-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={e => setRememberMe(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Remember this device</span>
                </label>
                <span className="text-[10px] text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded font-medium border border-emerald-200 dark:border-emerald-800 self-start sm:self-auto" title="Demo – not production biometric verification">
                  Demo – not production biometric verification
                </span>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 min-h-[46px] px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-sm sm:text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                {isLoading ? (
                  <span className="animate-pulse">Signing in...</span>
                ) : (
                  <span>Sign In to Student Portal &rarr;</span>
                )}
              </button>
            </form>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-center">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Need to access Admin or Faculty portal?{' '}
                <a href="/" className="text-emerald-700 dark:text-emerald-400 hover:underline font-semibold">
                  Portal Gateway
                </a>
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* Help Modal */}
      {showHelpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 sm:p-6 text-slate-900 dark:text-slate-100 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Student IT Helpdesk</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Student IDs and Roll Numbers are issued by Academic Administration. If you need assistance with your login or attendance scanning, contact your section advisor.
            </p>
            <button
              type="button"
              onClick={() => setShowHelpModal(false)}
              className="w-full py-2.5 min-h-[44px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-4 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
        <p>Student Portal · Attendly AI · Demo – not production biometric verification</p>
      </footer>
    </div>
  );
};
