import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { getStudentPhoto } from '../../services/photoService';
import {
  GraduationCap,
  Users,
  UserCheck,
  ShieldAlert,
  RotateCcw,
  ChevronDown,
  Sparkles,
  Info,
  LogOut,
  Bell,
  Menu,
} from 'lucide-react';

export const Navbar: React.FC = () => {
  const { currentUser, setCurrentUser, availableUsers, resetToDefaults, logout, notices, mobileNavOpen, setMobileNavOpen } = useApp();
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [showDemoInfo, setShowDemoInfo] = useState(false);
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
        .catch(err => {
          console.warn('Notice loading student avatar in Navbar:', err);
        });
    } else {
      setStudentPhoto(null);
    }
    return () => {
      isMounted = false;
    };
  }, [currentUser?.id, currentUser?.role]);

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'admin':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'faculty':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'student':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  const studentAlertCount = currentUser.role === 'student'
    ? notices.filter(
        n => (!n.targetSectionId || n.targetSectionId === currentUser.sectionId) &&
             (!n.targetStudentId || n.targetStudentId === currentUser.id) &&
             !n.isDismissed &&
             (n.type === 'participation_alert' || n.type === 'attendance_warning')
      ).length
    : 0;

  return (
    <>
      <header className="sticky top-0 z-40 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 w-full">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2">
          {/* Institution Brand */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {currentUser.role === 'student' && (
              <button
                type="button"
                onClick={() => setMobileNavOpen(prev => !prev)}
                aria-label="Open navigation menu"
                aria-expanded={mobileNavOpen}
                className="lg:hidden flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0 cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-indigo-900 flex items-center justify-center text-white shadow-sm shrink-0">
              <GraduationCap className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold text-[#162b78] dark:text-indigo-300 text-sm sm:text-[17px] font-[Verdana] tracking-tight italic truncate">
                  Attendly AI
                </span>
                <span className="hidden sm:inline-block px-2 py-0.5 text-[10px] uppercase font-semibold tracking-wider rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 shrink-0">
                  Institute System
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 hidden md:block truncate">
                National Institute of Computing & Engineering · Academic Session 2025–2026
              </p>
            </div>
          </div>

          {/* Right Action Bar */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            {/* Student Alert Notification Pill */}
            {studentAlertCount > 0 && (
              <div
                className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 rounded-lg animate-pulse"
                title="Critical participation or attendance alert active"
              >
                <Bell className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                <span>{studentAlertCount} Alert{studentAlertCount > 1 ? 's' : ''}</span>
              </div>
            )}

            {/* Demo Mode Pill */}
            <button
              type="button"
              onClick={() => setShowDemoInfo(true)}
              className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-950 border border-amber-200 dark:border-amber-800 rounded-md transition-colors cursor-pointer"
              title="Click to view Demo Verification details"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Demo Mode</span>
              <Info className="w-3 h-3 text-amber-500 ml-0.5" />
            </button>

            {/* Reset Data Button */}
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Reset all demo data back to clean factory defaults?')) {
                  resetToDefaults();
                }
              }}
              aria-label="Reset demo data"
              className="flex items-center justify-center gap-1 p-2 sm:px-2.5 sm:py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
              title="Reset records to default sample"
            >
              <RotateCcw className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>

            {/* Active User / Role Switcher Button */}
            <button
              type="button"
              onClick={() => setShowRoleModal(true)}
              aria-label={`Switch portal or account (${currentUser.name})`}
              className="flex items-center gap-2 pl-1.5 pr-2 sm:pl-2 sm:pr-3 py-1.5 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors cursor-pointer group"
            >
              <img
                src={(currentUser.role === 'student' && studentPhoto) || currentUser.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80'}
                alt={currentUser.name}
                className="w-7 h-7 rounded-full object-cover ring-1 ring-slate-300 dark:ring-slate-600 shrink-0"
              />
              <div className="text-left text-xs hidden sm:block">
                <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <span className="truncate max-w-[100px] md:max-w-[150px]">{currentUser.name}</span>
                  <span className={`text-[10px] font-semibold px-1.5 py-0.2 rounded border ${getRoleBadge(currentUser.role)}`}>
                    {currentUser.role.toUpperCase()}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <span>Switch Role</span>
                  <ChevronDown className="w-3 h-3 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200" />
                </div>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 sm:hidden" />
            </button>
          </div>
        </div>
      </header>

      {/* Role Switcher Modal */}
      {showRoleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-slate-900 text-base">Select Portal & Demo Account</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Switch between Admin, Faculty, and Student accounts to test role-specific workflows.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRoleModal(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-semibold p-1"
              >
                ✕
              </button>
            </div>

            <div className="p-4 max-h-[70vh] overflow-y-auto space-y-4">
              {/* Admin Accounts */}
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-purple-700 flex items-center gap-1.5 mb-2">
                  <ShieldAlert className="w-4 h-4" />
                  <span>Admin Portal</span>
                </div>
                <div className="space-y-1.5">
                  {availableUsers
                    .filter(u => u.role === 'admin')
                    .map(user => (
                      <button
                        key={user.id}
                        type="button"
                        onClick={() => {
                          setCurrentUser(user);
                          setShowRoleModal(false);
                        }}
                        className={`w-full flex items-center justify-between p-3 rounded-lg border text-left transition-all ${
                          currentUser.id === user.id
                            ? 'bg-purple-50 border-purple-300 ring-1 ring-purple-300'
                            : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <img
                            src={user.avatarUrl}
                            alt={user.name}
                            className="w-9 h-9 rounded-full object-cover"
                          />
                          <div>
                            <div className="font-semibold text-sm text-slate-900">{user.name}</div>
                            <div className="text-xs text-slate-500">{user.designation} · {user.department}</div>
                          </div>
                        </div>
                        {currentUser.id === user.id && (
                          <span className="text-xs font-semibold text-purple-700">Active</span>
                        )}
                      </button>
                    ))}
                </div>
              </div>

              {/* Faculty Accounts */}
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-blue-700 flex items-center gap-1.5 mb-2">
                  <UserCheck className="w-4 h-4" />
                  <span>Faculty Portal</span>
                </div>
                <div className="space-y-1.5">
                  {availableUsers
                    .filter(u => u.role === 'faculty')
                    .map(user => (
                      <button
                        key={user.id}
                        type="button"
                        onClick={() => {
                          setCurrentUser(user);
                          setShowRoleModal(false);
                        }}
                        className={`w-full flex items-center justify-between p-3 rounded-lg border text-left transition-all ${
                          currentUser.id === user.id
                            ? 'bg-blue-50 border-blue-300 ring-1 ring-blue-300'
                            : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <img
                            src={user.avatarUrl}
                            alt={user.name}
                            className="w-9 h-9 rounded-full object-cover"
                          />
                          <div>
                            <div className="font-semibold text-sm text-slate-900">{user.name}</div>
                            <div className="text-xs text-slate-500">
                              {user.id === 'fac-ramesh' && 'Java Programming & Data Mining (2nd Year – A)'}
                              {user.id === 'fac-anita' && 'Theory of Computation & Cryptography (2nd Year – A)'}
                              {user.id === 'fac-vikram' && 'Leadership & Soft Skills (1st Year – A & B)'}
                            </div>
                          </div>
                        </div>
                        {currentUser.id === user.id && (
                          <span className="text-xs font-semibold text-blue-700">Active</span>
                        )}
                      </button>
                    ))}
                </div>
              </div>

              {/* Student Accounts */}
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5 mb-2">
                  <Users className="w-4 h-4" />
                  <span>Student Portal</span>
                </div>
                <div className="space-y-1.5">
                  {availableUsers
                    .filter(u => u.role === 'student')
                    .slice(0, 3)
                    .map(user => (
                      <button
                        key={user.id}
                        type="button"
                        onClick={() => {
                          setCurrentUser(user);
                          setShowRoleModal(false);
                        }}
                        className={`w-full flex items-center justify-between p-3 rounded-lg border text-left transition-all ${
                          currentUser.id === user.id
                            ? 'bg-emerald-50 border-emerald-300 ring-1 ring-emerald-300'
                            : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <img
                            src={user.avatarUrl}
                            alt={user.name}
                            className="w-9 h-9 rounded-full object-cover"
                          />
                          <div>
                            <div className="font-semibold text-sm text-slate-900 flex items-center gap-2">
                              <span>{user.name}</span>
                              <span className="text-xs text-slate-500 font-mono">({user.rollNumber})</span>
                            </div>
                            <div className="text-xs text-slate-500">
                              {user.id === 'stud-aarav' && '2nd Year – A · 87.5% Attendance · High Engagement'}
                              {user.id === 'stud-priya' && '2nd Year – A · 62.5% Attendance (At Risk) · Active Recovery'}
                              {user.id === 'stud-rohan' && '2nd Year – A · 76.0% Attendance'}
                            </div>
                          </div>
                        </div>
                        {currentUser.id === user.id && (
                          <span className="text-xs font-semibold text-emerald-700">Active</span>
                        )}
                      </button>
                    ))}
                </div>
              </div>
            </div>

            <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setShowRoleModal(false);
                  logout();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-transparent hover:border-rose-200 rounded-md transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out of Account</span>
              </button>
              <button
                type="button"
                onClick={() => setShowRoleModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Demo Mode Notice Modal */}
      {showDemoInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-md p-5">
            <h3 className="font-semibold text-slate-900 text-base mb-2 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-500" />
              <span>Demo Verification & Compliance Notice</span>
            </h3>
            <div className="text-xs text-slate-600 space-y-2.5">
              <p>
                <strong>Face Liveness & 1:1 Matching:</strong> Runs in clearly labelled <em>Demo Verification Mode</em> using client-side video simulation and consented student institutional profile photo matching.
              </p>
              <p>
                <strong>Privacy Guarantee:</strong> Raw camera video is processed transiently and is <strong>never retained</strong> or uploaded to any external server.
              </p>
              <p>
                <strong>No Aadhaar Integration:</strong> The system does not claim or require Aadhaar or government biometric integration.
              </p>
              <p>
                <strong>Rotating QR Security:</strong> QR codes rotate dynamically every 5 seconds. Scans outside the scheduled 15-minute window or with stale tokens are automatically flagged or rejected.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setShowDemoInfo(false)}
                className="px-4 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md"
              >
                Understood
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
