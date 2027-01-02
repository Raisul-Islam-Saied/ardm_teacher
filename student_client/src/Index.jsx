/**
- ARDM Student Portal — Main entry (VIEW wiring with React Router · Desktop & Mobile Responsive)
 */
import {
  AlertCircle,
  Award,
  BarChart3,
  Check,
  ChevronDown,
  ChevronLeft,
  Clock,
  Contact,
  Copy,
  FileSpreadsheet,
  FileText,
  Filter,
  Fingerprint,
  GraduationCap,
  Home,
  IdCard,
  Layers,
  Loader2,
  Menu,
  Printer,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  User,
  UserPlus,
  Users,
  Wallet,
  X
} from 'lucide-react';
import { lazy, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from "react-router-dom";
import { CLASS_ORDER, CONFIG } from "./config/systemConfig";
import useStudentController from "./controllers/useStudentController";
import { canCreateStudent, canEditStudent, canExportStudents } from './models/studentModel';
import { systemSettingsApi } from './services/studentApiService';
import IdCardDesignModal from './views/IdCardDesignModal';
import {
  AnimatedCount,
  GenderBar,
  Header,
  NavTab,
  PremiumStudentCard,
  PremiumStyles,
  SkeletonCard
} from "./views/UIComponents";

const AdvancedFilter = lazy(() => import('./AdvancedFilter'));
const ImageViewer = lazy(() => import('./ImageViewer'));
const PdfExportModal = lazy(() => import('./PdfExportModal'));
const BulkPromotionView = lazy(() => import('./views/BulkPromotionView'));
const DetailView = lazy(() => import('./views/DetailView'));
const FullForm = lazy(() => import('./views/FullForm'));
const LoginView = lazy(() => import('./views/LoginView'));
const SettingsView = lazy(() => import('./views/SettingsView'));
const StudentAttendanceView = lazy(() => import('./views/StudentAttendanceView'));
const TeacherAttendanceView = lazy(() => import('./views/TeacherAttendanceView'));
const TeacherProfileView = lazy(() => import('./views/TeacherProfileView'));
const VisitorAnalyticsView = lazy(() => import('./views/VisitorAnalyticsView'));
const ProtoyonCertificatesPage = lazy(() => import('./views/ProtoyonCertificatesPage'));

const Index = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isSettingsRoute = location.pathname === '/settings';
  const isAnalyticsRoute = location.pathname === '/analytics';
  const isAttendanceRoute = location.pathname === '/attendance';
  const isTeacherAttendanceRoute = location.pathname === '/teacher/attendance';
  const isCertificatesRoute = location.pathname === '/certificates';
  const [isQuickMenuOpen, setIsQuickMenuOpen] = useState(false);
  const [openDesktopMenu, setOpenDesktopMenu] = useState(null);
  const [isIdCardModalOpen, setIsIdCardModalOpen] = useState(false);
  const [isExcelMenuOpen, setIsExcelMenuOpen] = useState(false);
  const excelMenuRef = useRef(null);
  const excelTriggerRef = useRef(null);

  useEffect(() => {
    if (!isQuickMenuOpen) return undefined;
    const scrollTop = window.scrollY;
    const previousOverflow = document.body.style.overflow;
    const previousPosition = document.body.style.position;
    const previousTop = document.body.style.top;
    const previousWidth = document.body.style.width;
    document.body.style.position = 'fixed';
    document.body.style.top = `-${scrollTop}px`;
    document.body.style.width = '100%';
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.position = previousPosition;
      document.body.style.top = previousTop;
      document.body.style.width = previousWidth;
      window.scrollTo(0, scrollTop);
    };
  }, [isQuickMenuOpen]);

  useEffect(() => {
    if (!isExcelMenuOpen) return undefined;

    const handlePointerDown = (event) => {
      if (!(event.target instanceof Node)) return;
      if (
        !excelMenuRef.current?.contains(event.target)
        && !excelTriggerRef.current?.contains(event.target)
      ) {
        setIsExcelMenuOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setIsExcelMenuOpen(false);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isExcelMenuOpen]);

  const {
    currentUser, authLoading, portalSettings, login, handleLogout,
    loading, processing, isSyncing, loadData,
    tab, detailData, isEdit, studentId,
    searchText, setSearchText, classFilter, setClassFilter, sortConfig, setSortConfig,
    isFilterOpen, setIsFilterOpen, advancedFilteredData, setAdvancedFilteredData,
    isPdfModalOpen, setIsPdfModalOpen, showAllExports, setShowAllExports,
    viewerImg, setViewerImg, setScrollPos,
    toast, setToast, showToast, contactProgress,
    filteredList, siblingsOfDetail,
    students,
    handleSave, handleDelete,
    handleExportTablePDF, handleExportExcel, handleExportExcelBijoy, handleExportBiometricCSV, handleCopyAllIds,
    handleExportContacts, handleExportPDF, handleExportAllIDCards, handleExportAllAdmissionSlips,
    checkExportPermission
  } = useStudentController();

  const canAddStudent = canCreateStudent(currentUser, null, portalSettings);
  const canAccessCertificates = canExportStudents(currentUser, null, portalSettings)
    || Object.keys(CLASS_ORDER).some((classBn) => canExportStudents(currentUser, classBn, portalSettings));
  const canAccessAttendance = ['Admin', 'SuperAdmin'].includes(currentUser?.role)
    || currentUser?.erpRole === 'Teacher'
    || currentUser?.role === 'Teacher'
    || Boolean(currentUser?.assignedClass || currentUser?.classBn);
  const canAccessFormRoute = isEdit
    ? (!detailData || canEditStudent(currentUser, detailData, portalSettings))
    : canAddStudent;
  const roleFilteredStudents = students;

  const openCertificateIssue = (records) => {
    const studentRecords = Array.isArray(records) ? records : records ? [records] : [];
    if (studentRecords.length === 0) {
      showToast('প্রত্যয়ন পত্র সংরক্ষণের জন্য কোনো শিক্ষার্থী নেই।', 'error');
      return;
    }
    if (studentRecords.length > 500) {
      showToast('একবারে সর্বোচ্চ ৫০০ জনের পত্র সংরক্ষণ করা যাবে। শ্রেণি বা ফিল্টার দিয়ে তালিকা ছোট করে আবার চেষ্টা করুন।', 'error');
      return;
    }
    const unauthorized = studentRecords.some((student) => !canExportStudents(
      currentUser,
      student.ClassBn || student.classBn,
      portalSettings
    ));
    if (unauthorized) {
      showToast('নির্বাচিত শিক্ষার্থীদের প্রত্যয়ন পত্র সংরক্ষণের অনুমতি নেই।', 'error');
      return;
    }
    sessionStorage.setItem('ardm_certificate_issue_students', JSON.stringify(
      studentRecords.map((student) => ({
        ID: student.ID || student.studentCode || '',
        studentCode: student.studentCode || student.ID || '',
        StudentNameBn: student.fullNameBng || student.StudentNameBn || '',
        StudentNameEn: student.fullNameEng || student.StudentNameEn || '',
        ClassBn: student.classBn || student.ClassBn || '',
        Roll: student.roll ?? student.Roll ?? '',
        Session: student.session || student.Session || '',
        ImageURL: student.profilePicture?.url || student.ImageURL || ''
      }))
    ));
    navigate('/certificates/issue');
  };

  // সিঙ্ক বাটন হ্যান্ডলার (ডাটা + সিস্টেম সেটিংস রিফ্রেশ)
  const handleManualSync = async () => {
    if (isSyncing) return;
    try {
      await Promise.allSettled([
        loadData(true),
        systemSettingsApi.getSettings()
      ]);
      showToast("ডাটা ও সেটিংস সফলভাবে সিঙ্ক হয়েছে", "success");
    } catch {
      showToast("সিঙ্ক করতে সমস্যা হয়েছে", "error");
    }
  };

  // নিচের ৩-বার মেনুর ভাসমান আইটেমসমূহ (ভবিষ্যতে এখানে আরও যোগ করা যাবে)
  const floatingMenuItems = [
    ...(canAccessAttendance
      ? [
          {
            id: 'attendance',
            label: 'হাজিরা (Attendance)',
            subLabel: 'দৈনিক, বাল্ক, মাসিক ও রিপোর্ট',
            icon: Fingerprint,
            iconBg: 'bg-teal-500/15 text-teal-300 border-teal-400/30',
            path: '/attendance'
          }
        ]
      : []),
    ...(canAccessCertificates
      ? [{
          id: 'certificates',
          label: 'প্রত্যয়ন পত্র',
          subLabel: 'সংরক্ষিত পত্র, মেয়াদ ও প্রিন্ট',
          icon: FileText,
          iconBg: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
          path: '/certificates'
        }]
      : []),
    {
      id: 'result',
      label: 'ফলাফল (Result)',
      subLabel: 'পরীক্ষার ফলাফল ও মার্কশিট',
      icon: Award,
      iconBg: 'bg-amber-500/15 text-amber-400 border-amber-400/30',
      path: '/result'
    },
    {
      id: 'teacher',
      label: 'শিক্ষক (Teacher)',
      subLabel: 'শিক্ষক তালিকা ও তথ্যভাণ্ডার',
      icon: GraduationCap,
      iconBg: 'bg-emerald-500/15 text-emerald-400 border-emerald-400/30',
      path: '/teacher'
    },
    ...(['Admin', 'SuperAdmin'].includes(currentUser?.role)
      ? [{
          id: 'payroll',
          label: 'মাসিক বেতন শিট',
          subLabel: 'মাসিক বেতন, বোনাস ও প্রিন্ট',
          icon: Wallet,
          iconBg: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
          path: '/admin/payroll'
        }]
      : []),
    ...(['Admin', 'SuperAdmin'].includes(currentUser?.role)
      ? [{
          id: 'analytics',
          label: 'ভিজিটর অ্যানালিটিক্স',
          subLabel: 'লাইভ ও সময়ভিত্তিক ওয়েবসাইট ভিজিটর',
          icon: BarChart3,
          iconBg: 'bg-violet-500/15 text-violet-300 border-violet-400/30',
          path: '/analytics'
        }]
      : []),
    ...(['Admin', 'SuperAdmin'].includes(currentUser?.role)
      ? [{
          id: 'teacher-approvals',
          label: 'শিক্ষক অনুমোদন',
          subLabel: 'নতুন নিবন্ধন যাচাই ও অনুমোদন',
          icon: Clock,
          iconBg: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
          path: '/teacher/approvals'
        }]
      : []),
    {
      id: 'teacher-attendance',
      label: 'শিক্ষক হাজিরা',
      subLabel: 'শিক্ষকদের দৈনিক, বাল্ক, সামারি ও প্রিন্ট',
      icon: Fingerprint,
      iconBg: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30',
      path: '/teacher/attendance'
    },
    ...(currentUser?.role === 'Admin'
      ? [
          {
            id: 'promote',
            label: 'প্রমোশন (Promotion)',
            subLabel: 'বাল্ক ক্লাস, রোল ও সেশন আপডেট',
            icon: Layers,
            iconBg: 'bg-indigo-500/15 text-indigo-300 border-indigo-400/30',
            path: '/promote'
          },
          {
            id: 'settings',
            label: 'সেটিংস (Settings)',
            subLabel: 'হাজিরা, বেতন, SMS ও পোর্টাল পলিসি',
            icon: Settings,
            iconBg: 'bg-amber-500/15 text-[#F7E09A] border-[#D4A843]/40',
            path: '/settings'
          }
        ]
      : [])
  ];

  if (authLoading) {
    return (
      <div className="h-screen w-full flex flex-col items-center justify-center bg-[#F0F4FF]">
        <Loader2 className="animate-spin text-[#060D1F] mb-3" size={40} />
        <p className="text-xs font-black text-slate-500 tracking-wider">পোর্টাল লোড হচ্ছে...</p>
      </div>
    );
  }

  if (!currentUser) {
    return <LoginView onLogin={login} />;
  }

  const teacherName = currentUser?.nameBn || currentUser?.fullNameBng || currentUser?.name || 'শিক্ষক';
  const profileImageUrl = currentUser?.photoUrl
    || currentUser?.profilePicture?.url
    || (typeof currentUser?.profilePicture === 'string' ? currentUser.profilePicture : '')
    || currentUser?.imageUrl
    || currentUser?.ImageURL
    || '';

  return (
    <div className="bg-[#F0F4FF] min-h-screen font-bangla text-slate-800 pb-24 lg:pb-12">
      {/* Processing Overlay */}
      {processing && (
        <div className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm z-[200] flex flex-col items-center justify-center text-white">
          <div className="bg-white/10 border border-white/15 backdrop-blur-md px-8 py-6 rounded-3xl flex flex-col items-center">
            <Loader2 size={42} className="animate-spin text-[#D4A843] mb-3" />
            <p className="font-black text-sm tracking-wide">কাজ চলছে, অপেক্ষা করুন...</p>
          </div>
        </div>
      )}

      {/* Contact Export Progress Modal */}
      {contactProgress.show && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-md z-[200] flex items-center justify-center px-6">
          <div className="bg-white rounded-3xl p-7 w-full max-w-xs text-center shadow-2xl border border-slate-100">
            <div
              className="w-14 h-14 mx-auto mb-4 rounded-2xl flex items-center justify-center shadow-lg"
              style={{ background: 'linear-gradient(135deg,#0E7490,#22D3EE)' }}
            >
              <Contact size={26} color="white" strokeWidth={2.2} />
            </div>
            <h3 className="font-black text-slate-800 text-sm mb-1">কন্টাক কার্ড তৈরি হচ্ছে</h3>
            <p className="text-[11px] font-bold text-slate-400 mb-4 truncate">
              {contactProgress.current < contactProgress.total
                ? contactProgress.name || 'শুরু হচ্ছে...'
                : 'ফাইল প্রস্তুত হচ্ছে...'}
            </p>
            <div className="h-2 rounded-full bg-slate-100 overflow-hidden mb-2">
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{
                  width: `${contactProgress.total ? Math.round((contactProgress.current / contactProgress.total) * 100) : 0}%`,
                  background: 'linear-gradient(90deg,#0E7490,#22D3EE)',
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] font-black text-slate-400">
              <span>{contactProgress.current} / {contactProgress.total}</span>
              <span>{contactProgress.total ? Math.round((contactProgress.current / contactProgress.total) * 100) : 0}%</span>
            </div>
          </div>
        </div>
      )}

      {/* ==================== ROUTE: / (HOME DASHBOARD) ==================== */}
      {tab === 'home' && !studentId && !isSettingsRoute && !isAnalyticsRoute && !isAttendanceRoute && !isTeacherAttendanceRoute && !isCertificatesRoute && (
        <>
          <PremiumStyles />

          {/* TOP HEADER BAR (Responsive Desktop + Mobile) */}
          <header className="fixed top-0 left-0 right-0 z-40 bg-white/90 backdrop-blur-xl border-b border-slate-200/70 shadow-[0_4px_20px_rgba(6,13,31,0.04)]">
            <div className="max-w-7xl mx-auto px-4 lg:px-8 h-16 lg:h-[72px] flex items-center justify-between gap-3">
              {/* Brand Logo & Title */}
              <div
                onClick={() => navigate('/')}
                className="flex items-center gap-2.5 cursor-pointer select-none"
              >
                <div className="w-9 h-9 lg:w-10 lg:h-10 rounded-xl bg-gradient-to-br from-[#060D1F] to-[#0E3B2E] border border-[#D4A843]/40 flex items-center justify-center text-[#D4A843] font-black text-sm shadow-sm">
                  A
                </div>
                <div>
                  <h1 className="text-base lg:text-lg font-black tracking-tight text-slate-900 leading-none">
                    ARDM <span className="text-xs font-extrabold text-emerald-700 hidden sm:inline">· Student Portal</span>
                  </h1>
                  <p className="text-[10px] font-bold text-slate-400 mt-0.5 hidden sm:block">
                    আবদুর রাজ্জাক দাখিল মাদ্রাসা
                  </p>
                </div>
              </div>

              {/* Desktop Center Navigation with Clean Sub-Menus */}
              <nav
                onMouseLeave={() => setOpenDesktopMenu(null)}
                className="hidden lg:flex items-center gap-1.5 bg-slate-100/90 p-1.5 rounded-2xl border border-slate-200/70"
              >
                <button
                  type="button"
                  onClick={() => { setOpenDesktopMenu(null); navigate('/'); }}
                  className="px-3.5 py-2 rounded-xl bg-[#060D1F] text-[#D4A843] text-xs font-black flex items-center gap-1.5 shadow-sm"
                >
                  <Home size={14} /> ড্যাশবোর্ড
                </button>

                {canAddStudent && (
                  <button
                    type="button"
                    onClick={() => { setOpenDesktopMenu(null); navigate('/admission/1'); }}
                    className="px-3.5 py-2 rounded-xl text-emerald-700 hover:bg-white text-xs font-black flex items-center gap-1.5 transition"
                  >
                    <UserPlus size={14} /> নতুন ভর্তি
                  </button>
                )}

                {/* Sub-Menu: হাজিরা */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setOpenDesktopMenu((prev) => (prev === 'attendance' ? null : 'attendance'))}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition ${
                      openDesktopMenu === 'attendance'
                        ? 'bg-white text-[#060D1F] shadow-sm'
                        : 'text-teal-700 hover:bg-white'
                    }`}
                  >
                    <Fingerprint size={14} /> হাজিরা
                    <ChevronDown size={13} className={`transition-transform ${openDesktopMenu === 'attendance' ? 'rotate-180' : ''}`} />
                  </button>

                  {openDesktopMenu === 'attendance' && (
                    <div className="absolute left-0 top-full mt-2 w-60 rounded-2xl bg-[#060D1F] text-white border border-[#D4A843]/35 shadow-2xl p-1.5 z-50 space-y-1">
                      {canAccessAttendance && (
                        <button
                          type="button"
                          onClick={() => { setOpenDesktopMenu(null); navigate('/attendance'); }}
                          className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 text-left flex items-center gap-2.5 transition"
                        >
                          <Fingerprint size={15} className="text-teal-300 shrink-0" />
                          <div>
                            <p className="text-xs font-black text-white">শিক্ষার্থী হাজিরা</p>
                            <p className="text-[10px] text-slate-400">দৈনিক, বাল্ক, মাসিক ও প্রিন্ট</p>
                          </div>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => { setOpenDesktopMenu(null); navigate('/teacher/attendance'); }}
                        className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 text-left flex items-center gap-2.5 transition"
                      >
                        <Fingerprint size={15} className="text-[#F7E09A] shrink-0" />
                        <div>
                          <p className="text-xs font-black text-[#F7E09A]">শিক্ষক হাজিরা</p>
                          <p className="text-[10px] text-slate-400">দৈনিক, বাল্ক, সামারি ও প্রিন্ট</p>
                        </div>
                      </button>
                    </div>
                  )}
                </div>

                {/* Sub-Menu: শিক্ষক */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setOpenDesktopMenu((prev) => (prev === 'teacher' ? null : 'teacher'))}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition ${
                      openDesktopMenu === 'teacher'
                        ? 'bg-white text-[#060D1F] shadow-sm'
                        : 'text-blue-700 hover:bg-white'
                    }`}
                  >
                    <GraduationCap size={14} /> শিক্ষক
                    <ChevronDown size={13} className={`transition-transform ${openDesktopMenu === 'teacher' ? 'rotate-180' : ''}`} />
                  </button>

                  {openDesktopMenu === 'teacher' && (
                    <div className="absolute left-0 top-full mt-2 w-56 rounded-2xl bg-[#060D1F] text-white border border-[#D4A843]/35 shadow-2xl p-1.5 z-50 space-y-1">
                      <button
                        type="button"
                        onClick={() => { setOpenDesktopMenu(null); navigate('/teacher'); }}
                        className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 text-left flex items-center gap-2.5 transition"
                      >
                        <GraduationCap size={15} className="text-emerald-300 shrink-0" />
                        <div>
                          <p className="text-xs font-black text-white">শিক্ষক তালিকা</p>
                          <p className="text-[10px] text-slate-400">প্রোফাইল ও তথ্যভাণ্ডার</p>
                        </div>
                      </button>
                      {['Admin', 'SuperAdmin'].includes(currentUser?.role) && (
                        <button
                          type="button"
                          onClick={() => { setOpenDesktopMenu(null); navigate('/teacher/approvals'); }}
                          className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 text-left flex items-center gap-2.5 transition"
                        >
                          <Clock size={15} className="text-amber-300 shrink-0" />
                          <div>
                            <p className="text-xs font-black text-amber-200">শিক্ষক অনুমোদন</p>
                            <p className="text-[10px] text-slate-400">অপেক্ষমাণ নিবন্ধন যাচাই</p>
                          </div>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => { setOpenDesktopMenu(null); navigate('/teacher/attendance'); }}
                        className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 text-left flex items-center gap-2.5 transition"
                      >
                        <Fingerprint size={15} className="text-[#F7E09A] shrink-0" />
                        <div>
                          <p className="text-xs font-black text-[#F7E09A]">শিক্ষক হাজিরা</p>
                          <p className="text-[10px] text-slate-400">দৈনিক ও মাসিক হাজিরা</p>
                        </div>
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => { setOpenDesktopMenu(null); navigate('/result'); }}
                  className="px-3.5 py-2 rounded-xl text-amber-700 hover:bg-white text-xs font-black flex items-center gap-1.5 transition"
                >
                  <Award size={14} /> ফলাফল
                </button>

                {canAccessCertificates && (
                  <button
                    type="button"
                    onClick={() => { setOpenDesktopMenu(null); navigate('/certificates'); }}
                    className="px-3.5 py-2 rounded-xl text-orange-700 hover:bg-white text-xs font-black flex items-center gap-1.5 transition"
                  >
                    <FileText size={14} /> প্রত্যয়ন
                  </button>
                )}

                {['Admin', 'SuperAdmin'].includes(currentUser?.role) && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenDesktopMenu((prev) => (prev === 'admin' ? null : 'admin'))}
                      className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition ${
                        openDesktopMenu === 'admin'
                          ? 'bg-white text-[#060D1F] shadow-sm'
                          : 'text-indigo-700 hover:bg-white'
                      }`}
                    >
                      <Settings size={14} /> অ্যাডমিন
                      <ChevronDown size={13} className={`transition-transform ${openDesktopMenu === 'admin' ? 'rotate-180' : ''}`} />
                    </button>

                    {openDesktopMenu === 'admin' && (
                      <div className="absolute right-0 top-full mt-2 w-56 rounded-2xl bg-[#060D1F] text-white border border-[#D4A843]/35 shadow-2xl p-1.5 z-50 space-y-1">
                        <button
                          type="button"
                          onClick={() => { setOpenDesktopMenu(null); navigate('/admin/payroll'); }}
                          className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 text-left flex items-center gap-2.5 transition"
                        >
                          <Wallet size={15} className="text-emerald-300 shrink-0" />
                          <div>
                            <p className="text-xs font-black text-emerald-200">মাসিক বেতন শিট</p>
                            <p className="text-[10px] text-slate-400">বেতন, বোনাস, সমন্বয় ও প্রিন্ট</p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => { setOpenDesktopMenu(null); navigate('/promote'); }}
                          className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 text-left flex items-center gap-2.5 transition"
                        >
                          <Layers size={15} className="text-indigo-300 shrink-0" />
                          <div>
                            <p className="text-xs font-black text-white">প্রমোশন</p>
                            <p className="text-[10px] text-slate-400">বাল্ক ক্লাস ও রোল আপডেট</p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => { setOpenDesktopMenu(null); navigate('/settings'); }}
                          className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 text-left flex items-center gap-2.5 transition"
                        >
                          <Settings size={15} className="text-[#F7E09A] shrink-0" />
                          <div>
                            <p className="text-xs font-black text-[#F7E09A]">সেটিংস</p>
                            <p className="text-[10px] text-slate-400">পোর্টাল ও হাজিরা পলিসি</p>
                          </div>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </nav>

              {/* Right Actions: Sync & Profile Pill */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleManualSync}
                  disabled={isSyncing}
                  title="ডাটা ও সেটিংস সিঙ্ক করুন"
                  className="p-2.5 bg-slate-100 hover:bg-slate-200/80 active:scale-95 rounded-xl transition flex items-center gap-1.5 cursor-pointer disabled:opacity-70"
                >
                  <RefreshCw size={18} className={`transition-all duration-300 ${isSyncing ? 'animate-spin text-blue-600' : 'text-slate-600'}`} />
                  <span className="hidden xl:inline text-[11px] font-black text-slate-600">সিঙ্ক</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/profile')}
                  title="আমার প্রোফাইল ও হাজিরা"
                  className="flex items-center gap-2.5 pl-1.5 pr-3 py-1.5 rounded-2xl bg-[#060D1F] hover:bg-slate-800 border border-[#D4A843]/40 text-white shadow-sm active:scale-95 transition"
                >
                  <div className="w-7 h-7 lg:w-8 lg:h-8 rounded-xl overflow-hidden bg-white/10 border border-[#D4A843] text-[#F7E09A] flex items-center justify-center shrink-0">
                    {profileImageUrl ? (
                      <img src={profileImageUrl} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                      <User size={15} />
                    )}
                  </div>
                  <div className="hidden sm:block text-left max-w-[120px]">
                    <p className="text-[11px] font-black text-[#F7E09A] leading-tight truncate">{teacherName}</p>
                    <p className="text-[9px] font-bold text-slate-400 leading-tight truncate">প্রোফাইল দেখুন</p>
                  </div>
                </button>
              </div>
            </div>
          </header>

          {/* MAIN WORKSPACE (Responsive 12-Col Grid on Desktop) */}
          <div className="max-w-7xl mx-auto px-4 lg:px-8 pt-20 lg:pt-24 pb-28 lg:pb-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-start">

              {/* ================= LEFT SIDEBAR (4 COLS ON DESKTOP): STATS + EXPORT ================= */}
              <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-4 lg:space-y-5">
                {/* HERO STATS CARD */}
                <div className="ardm-hero-bg relative rounded-[28px] overflow-hidden shadow-xl" style={{ padding: '26px 22px 22px' }}>
                  <div className="absolute inset-0 pointer-events-none overflow-hidden">
                    <svg className="ardm-pattern-spin absolute -right-20 -top-20 w-72 h-72 opacity-[0.04]" viewBox="0 0 200 200" fill="none">
                      {[0, 22.5, 45, 67.5, 90, 112.5, 135, 157.5].map((a, i) => (
                        <rect key={i} x="97" y="5" width="6" height="190" rx="3" fill="white" transform={`rotate(${a} 100 100)`} />
                      ))}
                      <circle cx="100" cy="100" r="30" stroke="white" strokeWidth="2" />
                      <circle cx="100" cy="100" r="58" stroke="white" strokeWidth="1" />
                      <circle cx="100" cy="100" r="86" stroke="white" strokeWidth="0.5" strokeDasharray="5 9" />
                    </svg>
                    <div className="absolute -left-10 -bottom-10 w-48 h-48 rounded-full" style={{ background: 'radial-gradient(circle, #D4A84340 0%, transparent 70%)' }} />
                    <div className="absolute right-8 top-6 w-24 h-24 rounded-full" style={{ background: 'radial-gradient(circle, #60A5FA18 0%, transparent 70%)' }} />
                  </div>

                  <div className="relative z-10">
                    <div className="flex items-center justify-between mb-5">
                      <div className="flex items-center gap-2">
                        <div className="w-1.5 h-4 rounded-full bg-amber-400" />
                        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-300">
                          {currentUser?.role === 'Admin' ? 'Admin Dashboard' : `Class ${currentUser?.classEn || ''} Dashboard`}
                        </span>
                      </div>
                      <Sparkles size={14} className="text-[#D4A843]/70" />
                    </div>

                    <div className="flex items-end justify-between mb-6">
                      <div>
                        <AnimatedCount target={filteredList.length} />
                        <p className="text-slate-400 text-xs font-bold mt-1.5 tracking-wide">মোট শিক্ষার্থী</p>
                      </div>
                      <div className="ardm-float ardm-glass rounded-2xl px-4 py-3 text-center">
                        <div className="text-white text-xl font-black leading-none">
                          {[...new Set(filteredList.map(s => s.ClassBn))].length}
                        </div>
                        <div className="text-slate-400 text-[9px] font-bold mt-0.5 uppercase tracking-widest">Classes</div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <GenderBar label="Male" count={filteredList.filter(s => s.Gender === 'Male').length} total={filteredList.length} color="#60A5FA" delay="0.5s" />
                      <GenderBar label="Female" count={filteredList.filter(s => s.Gender === 'Female').length} total={filteredList.length} color="#F472B6" delay="0.65s" />
                    </div>

                    <div className="mt-5 pt-4 border-t border-white/10 flex items-center gap-3">
                      <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Session</span>
                      <span className="text-[11px] font-black text-white">
                        {[...new Set(filteredList.map(s => s.Session))].sort().join(', ') || '—'}
                      </span>
                      <span className="ml-auto text-[9px] font-black text-slate-400">
                        Active <span className="text-emerald-400">{filteredList.filter(s => s.Status === 'Active').length}</span>
                        {' / '}Inactive <span className="text-red-400">{filteredList.filter(s => s.Status !== 'Active').length}</span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* EXPORT & PRINT CARD */}
                <div className="relative bg-white rounded-[24px] p-5" style={{ boxShadow: '0 4px 20px rgba(6,13,31,0.055)', border: '1px solid rgba(6,13,31,0.06)' }}>
                  <div className="flex items-center gap-3 mb-4">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.18em]">Export & Print</span>
                    <div className="h-px flex-1 bg-slate-100" />
                  </div>
                  {isExcelMenuOpen && (
                    <div
                      ref={excelMenuRef}
                      className="absolute left-4 top-[48px] z-50 w-[190px] rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setIsExcelMenuOpen(false);
                          handleExportExcel();
                        }}
                        className="w-full rounded-xl px-3 py-3 text-left transition hover:bg-emerald-50"
                      >
                        <p className="text-xs font-black text-slate-800">Unicode Excel</p>
                        <p className="mt-0.5 text-[10px] font-semibold text-slate-500">বাংলা ও ইংরেজি Unicode</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsExcelMenuOpen(false);
                          handleExportExcelBijoy();
                        }}
                        className="mt-1 w-full rounded-xl px-3 py-3 text-left transition hover:bg-emerald-50"
                      >
                        <p className="text-xs font-black text-slate-800">Bijoy Excel</p>
                        <p className="mt-0.5 text-[10px] font-semibold text-slate-500">Bijoy encoding format</p>
                      </button>
                    </div>
                  )}

                  {(() => {
                    const exportButtons = [
                      { icon: FileText, label: 'Excel', gradient: 'linear-gradient(135deg,#047857,#10B981)', glow: '#10B981', onClick: () => setIsExcelMenuOpen((open) => !open) },
                      { icon: Printer, label: 'PDF Info', gradient: 'linear-gradient(135deg,#C2410C,#F97316)', glow: '#F97316', onClick: handleExportPDF },
                      { icon: Layers, label: 'Table', gradient: 'linear-gradient(135deg,#1E3A8A,#3B82F6)', glow: '#3B82F6', onClick: handleExportTablePDF },
                      { icon: IdCard, label: 'ID Card', gradient: 'linear-gradient(135deg,#5B21B6,#8B5CF6)', glow: '#8B5CF6', onClick: () => setIsIdCardModalOpen(true) },
                      { icon: FileSpreadsheet, label: 'Bio CSV', gradient: 'linear-gradient(135deg,#0F766E,#14B8A6)', glow: '#14B8A6', onClick: handleExportBiometricCSV },
                      { icon: Printer, label: 'Smart PDF', gradient: 'linear-gradient(135deg,#4F46E5,#818CF8)', glow: '#818CF8', onClick: () => { if (checkExportPermission()) setIsPdfModalOpen(true); } },
                      { icon: Contact, label: 'Contact', gradient: 'linear-gradient(135deg,#0E7490,#22D3EE)', glow: '#22D3EE', onClick: handleExportContacts },
                      { icon: FileText, label: 'স্লিপ', gradient: 'linear-gradient(135deg,#0369A1,#38BDF8)', glow: '#38BDF8', onClick: handleExportAllAdmissionSlips },
                      { icon: FileText, label: 'প্রত্যয়ন', gradient: 'linear-gradient(135deg,#7C2D12,#EA580C)', glow: '#EA580C', onClick: () => openCertificateIssue(filteredList) },
                    ];
                    const mainButtons = exportButtons.slice(0, 4);
                    const extraButtons = exportButtons.slice(4);

                    const renderBtn = ({ icon: Icon, label, gradient, glow, onClick }, i) => (
                      <button
                        key={label}
                        onClick={onClick}
                        ref={label === 'Excel' ? excelTriggerRef : undefined}
                        aria-haspopup={label === 'Excel' ? 'menu' : undefined}
                        aria-expanded={label === 'Excel' ? isExcelMenuOpen : undefined}
                        className="ardm-export-btn ardm-export-pop flex flex-col items-center gap-2 group"
                        style={{ transition: 'transform 0.15s ease', animationDelay: `${i * 0.05}s` }}
                      >
                        <div
                          className="w-13 h-13 lg:w-12 lg:h-12 rounded-2xl flex items-center justify-center group-hover:scale-105 transition-transform"
                          style={{ background: gradient, boxShadow: `0 6px 18px ${glow}40` }}
                        >
                          <Icon size={20} color="white" strokeWidth={2.2} />
                        </div>
                        <span className="text-[9.5px] font-black text-slate-500 uppercase tracking-wide text-center">{label}</span>
                      </button>
                    );

                    return (
                      <>
                        <div className="grid grid-cols-4 gap-2">
                          {mainButtons.map((btn, i) => renderBtn(btn, i))}
                        </div>

                        <div
                          className="grid transition-all duration-350 ease-out"
                          style={{
                            gridTemplateRows: showAllExports ? '1fr' : '0fr',
                            opacity: showAllExports ? 1 : 0,
                            marginTop: showAllExports ? 12 : 0,
                            transitionProperty: 'grid-template-rows, opacity, margin-top',
                          }}
                        >
                          <div className="overflow-hidden">
                            <div className="grid grid-cols-4 gap-2">
                              {showAllExports && extraButtons.map((btn, i) => renderBtn(btn, i))}
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={() => setShowAllExports(v => !v)}
                          className="w-full mt-3 py-2 rounded-xl text-[11px] font-black text-slate-500 hover:text-slate-800 flex items-center justify-center gap-1 active:scale-95 transition"
                          style={{ background: 'rgba(6,13,31,0.04)' }}
                        >
                          {showAllExports ? 'Show Less' : 'See More'}
                          <ChevronLeft
                            size={12}
                            className="transition-transform duration-300"
                            style={{ transform: showAllExports ? 'rotate(90deg)' : 'rotate(-90deg)' }}
                          />
                        </button>
                      </>
                    );
                  })()}
                </div>
              </div>

              {/* ================= RIGHT WORKSPACE (8 COLS ON DESKTOP): FILTERS + STUDENT GRID ================= */}
              <div className="lg:col-span-8 space-y-4">
                {/* FILTER & TOOLBAR CARD */}
                <div className="bg-white rounded-[24px] p-4 lg:p-5 shadow-sm border border-slate-200/70 space-y-3.5">
                  {/* Class Filter Pills */}
                  <div className="flex gap-2 overflow-x-auto lg:flex-wrap ardm-no-scrollbar pb-0.5">
                    {['All', ...Object.keys(CLASS_ORDER)].map(cls => {
                      const active = classFilter === cls;
                      return (
                        <button
                          key={cls}
                          onClick={() => setClassFilter(cls)}
                          className="shrink-0 px-4 py-1.5 rounded-full text-[11px] font-black transition-all"
                          style={{
                            ...(active
                              ? { background: '#060D1F', color: '#D4A843', boxShadow: '0 4px 14px rgba(6,13,31,0.28)', border: '1px solid rgba(212,168,67,0.3)' }
                              : { background: 'rgba(6,13,31,0.06)', color: '#64748B', border: '1px solid transparent' }
                            ),
                          }}
                        >
                          {cls === 'All' ? 'সকল শ্রেণি' : cls}
                        </button>
                      );
                    })}
                  </div>

                  {/* Quick Desktop Inline Search + Sort + Filter + Copy */}
                  <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                    <div className="relative flex-1">
                      <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                        placeholder="নাম, আইডি বা রোল লিখে দ্রুত খুঁজুন..."
                        className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 focus:bg-white focus:border-[#060D1F] text-xs font-bold text-slate-700 outline-none transition"
                      />
                      {searchText && (
                        <button
                          onClick={() => setSearchText('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>

                    <div className="flex gap-2 items-center">
                      <div className="relative flex-1 sm:w-44">
                        <select
                          value={`${sortConfig.field}_${sortConfig.order}`}
                          onChange={e => { const [field, order] = e.target.value.split('_'); setSortConfig({ field, order }); }}
                          className="w-full py-2.5 pl-3 pr-8 rounded-xl text-[11px] font-black text-slate-600 outline-none appearance-none bg-slate-50 border border-slate-200/80"
                        >
                          <option value="_">Sort: Default</option>
                          <option value="name_asc">Name A → Z</option>
                          <option value="name_desc">Name Z → A</option>
                          <option value="roll_asc">Roll ↑</option>
                          <option value="roll_desc">Roll ↓</option>
                          <option value="class_asc">Class ↑</option>
                          <option value="class_desc">Class ↓</option>
                          <option value="time_desc">Newest First</option>
                          <option value="time_asc">Oldest First</option>
                          <option value="dob_asc">Birthday</option>
                          {currentUser?.role === 'Admin' && <option value="family_asc">Siblings Group</option>}
                        </select>
                        <ChevronLeft size={12} className="-rotate-90 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                      </div>

                      <button
                        onClick={() => { window.history.pushState({ page: 'filter' }, ''); setIsFilterOpen(true); }}
                        className="px-4 py-2.5 rounded-xl text-[11px] font-black flex items-center gap-1.5 shrink-0 transition"
                        style={{
                          ...(advancedFilteredData !== null
                            ? { background: '#060D1F', color: '#D4A843', boxShadow: '0 4px 14px rgba(6,13,31,0.28)' }
                            : { background: 'rgba(6,13,31,0.06)', color: '#475569' }
                          ),
                        }}
                      >
                        <Filter size={14} />
                        {advancedFilteredData !== null ? `(${advancedFilteredData.length})` : 'Filter'}
                      </button>

                      <button
                        onClick={handleCopyAllIds}
                        title="সব আইডি কপি করুন"
                        className="px-3.5 py-2.5 rounded-xl text-[11px] font-black flex items-center gap-1.5 shrink-0 bg-slate-100 hover:bg-slate-200/70 text-slate-600 transition"
                      >
                        <Copy size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Result Counter Bar */}
                  <div className="pt-1 flex items-center gap-2">
                    <span className="text-[11px] font-black text-slate-500">
                      মোট <span className="text-slate-900">{filteredList.length}</span> জন শিক্ষার্থী প্রদর্শিত হচ্ছে
                    </span>
                    <div className="h-px flex-1 bg-slate-100" />
                    {advancedFilteredData !== null && (
                      <button onClick={() => setAdvancedFilteredData(null)} className="text-[10px] font-black text-red-500 flex items-center gap-1">
                        <X size={11} /> Clear Filter
                      </button>
                    )}
                  </div>
                </div>

                {/* STUDENT LIST (1 Col Mobile, 2 Cols Desktop) */}
                {loading ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} index={i} />)}
                  </div>
                ) : filteredList.length === 0 ? (
                  <div className="bg-white rounded-[28px] border border-slate-200/70 flex flex-col items-center justify-center py-20 text-center">
                    <div className="w-20 h-20 rounded-3xl flex items-center justify-center mb-5 bg-slate-100">
                      <Users size={32} className="text-slate-400" />
                    </div>
                    <h3 className="font-black text-slate-600 text-sm">কোনো তথ্য পাওয়া যায়নি</h3>
                    <p className="text-slate-400 text-xs mt-1 font-semibold">ফিল্টার বা সার্চ পরিবর্তন করে আবার চেষ্টা করুন</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {filteredList.map((s, i) => (
                      <PremiumStudentCard
                        key={s.ID || i}
                        data={s}
                        index={i}
                        showBirthdayCount={sortConfig.field === 'dob'}
                        onImageClick={(img) => setViewerImg(img)}
                        onClick={(data) => {
                          setScrollPos(window.scrollY);
                          navigate(`/students/${data.ID}`);
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* ==================== ROUTE: /profile ==================== */}
      {tab === 'profile' && (
        <TeacherProfileView
          currentUser={currentUser}
          onBack={() => navigate('/')}
          onLogout={handleLogout}
        />
      )}

      {/* ==================== ROUTE: /attendance ==================== */}
      {isAttendanceRoute && (
        <StudentAttendanceView
          currentUser={currentUser}
          showToast={showToast}
          onBack={() => navigate('/')}
        />
      )}

      {/* ==================== ROUTE: /teacher/attendance ==================== */}
      {isTeacherAttendanceRoute && (
        <TeacherAttendanceView
          currentUser={currentUser}
          showToast={showToast}
          onBack={() => navigate('/teacher')}
        />
      )}

      {/* ==================== ROUTE: /settings ==================== */}
      {isSettingsRoute && (
        <SettingsView
          currentUser={currentUser}
          showToast={showToast}
          onBack={() => navigate('/')}
        />
      )}

      {/* ==================== ROUTE: /analytics ==================== */}
      {isAnalyticsRoute && (
        <VisitorAnalyticsView
          currentUser={currentUser}
          showToast={showToast}
          onBack={() => navigate('/')}
        />
      )}

      {isCertificatesRoute && (
        <ProtoyonCertificatesPage
          showToast={showToast}
          onBack={() => navigate('/')}
          onCreate={() => navigate('/certificates/issue')}
        />
      )}

      {/* ==================== ROUTE: /promote ==================== */}
      {tab === 'promote' && !isSettingsRoute && !isAnalyticsRoute && (
        <BulkPromotionView
          students={students}
          currentUser={currentUser}
          showToast={showToast}
          onBack={() => navigate('/')}
          onComplete={async () => {
            await loadData(false);
            navigate('/');
          }}
        />
      )}

      {/* ==================== ROUTE: /search ==================== */}
      {tab === 'search' && !studentId && (
        <div className="max-w-4xl mx-auto pt-6 px-4 lg:px-6 min-h-screen flex flex-col">
          <div className="flex items-center gap-3 mb-5">
            <button
              onClick={() => navigate('/')}
              className="p-3.5 rounded-2xl bg-white shadow-sm border border-slate-200/80 text-slate-700 hover:bg-slate-50 active:scale-95 transition"
            >
              <ChevronLeft size={20} />
            </button>
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
              <input
                autoFocus
                className="w-full bg-white pl-12 pr-10 py-4 rounded-2xl border border-slate-200/80 shadow-sm outline-none focus:ring-2 focus:ring-[#060D1F] font-bold text-base lg:text-lg placeholder:font-medium placeholder:text-slate-300"
                placeholder="নাম, আইডি, রোল বা মোবাইল নম্বর দিয়ে খুঁজুন..."
                value={searchText}
                onChange={e => setSearchText(e.target.value)}
              />
              {searchText && (
                <button
                  onClick={() => setSearchText('')}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X size={18} />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 pb-24">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredList.map((s, i) => (
                <PremiumStudentCard
                  key={s.ID || i}
                  data={s}
                  index={i}
                  showBirthdayCount={sortConfig.field === 'dob'}
                  onImageClick={(img) => setViewerImg(img)}
                  onClick={(data) => {
                    setScrollPos(window.scrollY);
                    navigate(`/students/${data.ID}`);
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== ROUTE: /admission & /students/:id/edit ==================== */}
      {tab === 'add' && (
        !canAccessFormRoute
          ? null
          : (
            <div className="pt-20 px-4 sm:px-6 pb-12 max-w-2xl mx-auto">
              <Header
                title={isEdit ? "Update Info" : "New Admission"}
                onBack={() => document.getElementById("formBackBtn")?.click()}
                action={<div />}
              />

              {isEdit && !detailData ? (
                <div className="py-20 flex flex-col items-center justify-center text-slate-500">
                  <Loader2 className="animate-spin text-blue-600 mb-3" size={36} />
                  <p className="font-bold text-sm">শিক্ষার্থীর তথ্য লোড হচ্ছে...</p>
                </div>
              ) : (
                <FullForm
                  initialData={isEdit ? detailData : null}
                  currentUser={currentUser}
                  portalSettings={portalSettings}
                  onSave={handleSave}
                  onCancel={() => {
                    if (isEdit && studentId) {
                      navigate(`/students/${studentId}`);
                    } else {
                      navigate('/');
                    }
                  }}
                  showToast={showToast}
                  isAdmin={currentUser.role === 'Admin'}
                />
              )}
            </div>
          )
      )}

      {/* ==================== ROUTE: /students/:id (DETAIL VIEW) ==================== */}
      {studentId && !isEdit && (
        detailData ? (
          <div className="max-w-4xl mx-auto">
            <DetailView
              data={detailData}
              onImageClick={(img) => setViewerImg(img)}
              currentUser={currentUser}
              portalSettings={portalSettings}
              onIssueCertificate={openCertificateIssue}
              siblings={siblingsOfDetail}
              onSelectSibling={(sib) => {
                navigate(`/students/${sib.ID}`);
              }}
              onBack={() => navigate('/')}
              onEdit={() => navigate(`/students/${detailData.ID}/edit/1`)}
              onDelete={() => handleDelete(detailData.ID)}
            />
          </div>
        ) : (
          <div className="h-screen w-full flex flex-col items-center justify-center bg-[#F0F4FF]">
            {loading ? (
              <>
                <Loader2 className="animate-spin text-blue-600 mb-3" size={40} />
                <p className="font-bold text-sm text-slate-500">প্রোফাইল লোড হচ্ছে...</p>
              </>
            ) : (
              <>
                <p className="font-black text-slate-600 mb-4">শিক্ষার্থীর তথ্য পাওয়া যায়নি</p>
                <button
                  onClick={() => navigate('/')}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 text-white font-bold text-xs"
                >
                  হোম পেজে ফিরে যান
                </button>
              </>
            )}
          </div>
        )
      )}

      {/* ==================== FLOATING QUICK MENU (Triggered by Bottom 3-Bar Menu) ==================== */}
      {isQuickMenuOpen && (
        <>
          <div
            onClick={() => setIsQuickMenuOpen(false)}
            className="lg:hidden fixed inset-0 bg-slate-950/35 backdrop-blur-[2px] z-40 transition-opacity"
          />
          <div
            className="lg:hidden ardm-mobile-quick-menu fixed bottom-24 right-4 z-50 w-[min(16rem,calc(100vw-2rem))] max-h-[calc(100dvh-7.5rem)] overflow-y-auto overscroll-contain ardm-no-scrollbar rounded-3xl bg-[#060D1F]/95 backdrop-blur-xl border border-[#D4A843]/35 p-3 shadow-[0_20px_50px_rgba(6,13,31,0.55)] text-white"
            style={{
              WebkitOverflowScrolling: 'touch',
              touchAction: 'pan-y',
              willChange: 'transform, opacity'
            }}
          >
            <div className="sticky top-[-12px] z-10 flex items-center justify-between -mx-1 px-3 py-2 mb-2 border-b border-white/10 bg-[#060D1F]/95 backdrop-blur-md">
              <span className="text-[10px] font-black uppercase tracking-widest text-[#D4A843]">
                Quick Menu
              </span>
              <button
                type="button"
                onClick={() => setIsQuickMenuOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
              >
                <X size={14} />
              </button>
            </div>

            <div className="space-y-1.5">
              {floatingMenuItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setIsQuickMenuOpen(false);
                      navigate(item.path);
                    }}
                    className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-white/5 hover:bg-white/15 active:scale-95 transition text-left"
                  >
                    <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${item.iconBg}`}>
                      <Icon size={18} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-black text-white truncate">{item.label}</p>
                      <p className="text-[10px] font-semibold text-slate-400 truncate">{item.subLabel}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* ==================== MOBILE BOTTOM NAV (Hidden on Desktop) ==================== */}
      {!studentId && tab !== 'add' && tab !== 'profile' && tab !== 'promote' && !isSettingsRoute && !isAnalyticsRoute && !isAttendanceRoute && !isTeacherAttendanceRoute && !isCertificatesRoute && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-slate-200/70 h-20 px-6 flex justify-between items-end pb-3 z-40 shadow-[0_-10px_40px_rgba(0,0,0,0.05)]">
          <NavTab
            icon={Home}
            label="Home"
            active={tab === 'home' && !isQuickMenuOpen}
            onClick={() => {
              setIsQuickMenuOpen(false);
              navigate('/');
            }}
          />
          {canAddStudent && (
            <NavTab
              icon={UserPlus}
              label="Add"
              main
              onClick={() => {
                setIsQuickMenuOpen(false);
                navigate('/admission/1');
              }}
            />
          )}
          <NavTab
            icon={Menu}
            label="Menu"
            active={isQuickMenuOpen}
            onClick={() => setIsQuickMenuOpen((v) => !v)}
          />
        </div>
      )}

      <ImageViewer src={viewerImg} onClose={() => setViewerImg(null)} />

      {/* ============ PROFESSIONAL TOAST NOTIFICATION ============ */}
      {toast.show && (
        <>
          <style>{`
            @keyframes slideDown {
              0% { transform: translateY(-100%) scale(0.8); opacity: 0; }
              60% { transform: translateY(10px) scale(1.02); opacity: 1; }
              100% { transform: translateY(0) scale(1); opacity: 1; }
            }
            @keyframes shrinkWidth {
              from { width: 100%; }
              to { width: 0%; }
            }
            .animate-toast-entry {
              animation: slideDown 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards;
            }
            .animate-progress {
              animation: shrinkWidth 3s linear forwards;
            }
          `}</style>

          <div className="fixed top-0 left-0 right-0 z-[1000] flex justify-center pt-6 pointer-events-none">
            <div className="animate-toast-entry pointer-events-auto relative overflow-hidden bg-white/95 backdrop-blur-xl border border-white/20 shadow-[0_8px_30px_rgb(0,0,0,0.12)] rounded-2xl w-[90%] max-w-sm">
              <div className="flex items-center gap-4 p-4">
                <div className={`shrink-0 w-12 h-12 rounded-xl flex items-center justify-center shadow-sm ${
                  toast.type === 'success'
                    ? 'bg-gradient-to-br from-emerald-400 to-green-600 text-white shadow-green-200'
                    : 'bg-gradient-to-br from-red-400 to-pink-600 text-white shadow-red-200'
                }`}>
                  {toast.type === 'success' ? <Check size={24} strokeWidth={3} /> : <AlertCircle size={24} strokeWidth={3} />}
                </div>

                <div className="flex-1 min-w-0">
                  <h4 className={`text-sm font-black uppercase tracking-wider mb-0.5 ${
                    toast.type === 'success' ? 'text-emerald-600' : 'text-red-600'
                  }`}>
                    {toast.type === 'success' ? 'Success' : 'Attention'}
                  </h4>
                  <p className="text-slate-600 text-xs font-bold leading-relaxed">
                    {toast.msg}
                  </p>
                </div>

                <button
                  onClick={() => setToast(prev => ({ ...prev, show: false }))}
                  className="p-1 rounded-full hover:bg-gray-100 text-gray-400 transition"
                >
                  <X size={18} />
                </button>
              </div>

              <div className={`h-1 w-full ${
                toast.type === 'success' ? 'bg-emerald-100' : 'bg-red-100'
              }`}>
                <div className={`h-full animate-progress ${
                  toast.type === 'success' ? 'bg-emerald-500' : 'bg-red-500'
                }`}></div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ============ ADVANCED FILTER MODAL ============ */}
      <AdvancedFilter
        isOpen={isFilterOpen}
        onClose={() => {
          if (window.history.state && window.history.state.page === "filter") {
            window.history.back();
          } else {
            setIsFilterOpen(false);
          }
        }}
        originalData={roleFilteredStudents}
        onApplyFilter={(result) => {
          if (result.length === roleFilteredStudents.length) {
            setAdvancedFilteredData(null);
          } else {
            setAdvancedFilteredData(result);
          }
        }}
      />

      {/* ============ ADVANCED PDF EXPORT MODAL ============ */}
      <PdfExportModal
        isOpen={isPdfModalOpen}
        onClose={() => setIsPdfModalOpen(false)}
        data={filteredList}
        appName={CONFIG.APP_NAME}
      />

      <IdCardDesignModal
        isOpen={isIdCardModalOpen}
        onClose={() => setIsIdCardModalOpen(false)}
        student={filteredList?.[0] || detailData}
        onPrint={(designId, curveEnabled) => {
          setIsIdCardModalOpen(false);
          handleExportAllIDCards(designId, curveEnabled);
        }}
      />
    </div>
  );
};

export default Index;
