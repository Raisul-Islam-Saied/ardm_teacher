import {
    Activity,
    Award,
    Calendar,
    CalendarDays,
    Check,
    CheckCheck,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock,
    Edit3,
    Fingerprint,
    Phone,
    Printer,
    RefreshCw,
    Save,
    Search,
    Sparkles,
    UserCheck,
    UserX,
    Users,
    Wrench,
    X,
    XCircle
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CLASS_ORDER } from '../config/systemConfig';
import { extractApiErrorMessage } from '../services/axiosClient';
import { studentAttendanceApi } from '../services/studentApiService';
import { shiftIsoDateByDays } from '../utils/dateUtils';
import AttendancePrintStudio from './attendance/AttendancePrintStudio';
import {
    MonthlyRegisterTab,
    OperationsToolsTab,
    RangeReportAwardsTab
} from './attendance/AttendanceSecondaryTabs';

const ALL_CLASSES = Object.keys(CLASS_ORDER);

const getDhakaToday = () => {
  const now = new Date();
  const dhaka = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Dhaka' }));
  const y = dhaka.getFullYear();
  const m = String(dhaka.getMonth() + 1).padStart(2, '0');
  const d = String(dhaka.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatPunchTime = (iso) => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString('en-US', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  } catch {
    return '—';
  }
};

/* ================= SVG PROGRESS RING ================= */
const AttendanceRing = ({ percentage = 0 }) => {
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percentage));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative w-24 h-24 flex items-center justify-center shrink-0">
      <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96">
        <circle cx="48" cy="48" r={radius} stroke="rgba(255,255,255,0.12)" strokeWidth="8" fill="none" />
        <circle
          cx="48"
          cy="48"
          r={radius}
          stroke="#D4A843"
          strokeWidth="8"
          strokeLinecap="round"
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-lg font-black text-white leading-none">{clamped}%</span>
        <span className="text-[9px] font-bold text-[#F7E09A] mt-0.5">উপস্থিত</span>
      </div>
    </div>
  );
};

/* ================= MAIN STUDENT ATTENDANCE VIEW ================= */
const StudentAttendanceView = ({ currentUser, onBack, showToast }) => {
  const navigate = useNavigate();
  const isAdmin = ['Admin', 'SuperAdmin'].includes(currentUser?.role);
  const isTeacher = currentUser?.erpRole === 'Teacher' || currentUser?.role === 'Teacher';
  const canViewAllClasses = isAdmin || isTeacher;
  const assignedClass = currentUser?.assignedClass || currentUser?.classBn || '';
  const canWrite = isAdmin || Boolean(currentUser?.canEditAssignedClass);

  const [activeTab, setActiveTab] = useState('daily');
  const [date, setDate] = useState(getDhakaToday());
  const [classFilter, setClassFilter] = useState(isAdmin ? 'All' : assignedClass);
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');

  const [dailyData, setDailyData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [liveEnabled, setLiveEnabled] = useState(true);
  const [isLiveRefreshing, setIsLiveRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  // Single Override Modal
  const [editTarget, setEditTarget] = useState(null);
  const [editStatus, setEditStatus] = useState('Present');
  const [editTime, setEditTime] = useState('08:15');
  const [editRemarks, setEditRemarks] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  // Bulk Roll-Call state
  const [bulkClass, setBulkClass] = useState(isAdmin ? ALL_CLASSES[0] : assignedClass);
  const [bulkMap, setBulkMap] = useState({});
  const [bulkSaving, setBulkSaving] = useState(false);

  const fetchDaily = useCallback(async ({ silent = false } = {}) => {
    if (silent) setIsLiveRefreshing(true);
    else setLoading(true);

    try {
      const params = { date };
      if (classFilter && classFilter !== 'All') params.classBn = classFilter;
      const res = await studentAttendanceApi.getDaily(params);
      setDailyData(res);
      setLastSyncedAt(new Date());
    } catch (err) {
      if (!silent) {
        showToast?.(extractApiErrorMessage(err, 'দৈনিক হাজিরা লোড করা যায়নি'), 'error');
      }
    } finally {
      if (silent) setIsLiveRefreshing(false);
      else setLoading(false);
    }
  }, [date, classFilter, showToast]);

  useEffect(() => {
    fetchDaily({ silent: false });
  }, [fetchDaily]);

  // লাইভ অটো-রিফ্রেশ (প্রতি ১৫ সেকেন্ডে, শুধু দৈনিক ট্যাবে এবং ট্যাব দৃশ্যমান থাকলে)
  useEffect(() => {
    if (!liveEnabled || activeTab !== 'daily' || Boolean(editTarget)) return;

    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchDaily({ silent: true });
      }
    }, 15000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchDaily({ silent: true });
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [liveEnabled, activeTab, editTarget, fetchDaily]);

  // Initialize bulk map whenever switching to bulk tab or changing bulkClass/date
  const bulkStudents = useMemo(() => {
    const all = dailyData?.records || [];
    return all.filter((r) => r.classBn === bulkClass);
  }, [dailyData, bulkClass]);

  useEffect(() => {
    if (activeTab === 'bulk') {
      if (isAdmin && classFilter !== 'All' && classFilter !== bulkClass) {
        setClassFilter('All');
      }
      const nextMap = {};
      bulkStudents.forEach((st) => {
        nextMap[st.studentId] = st.status === 'Present' ? 'Present' : 'Absent';
      });
      setBulkMap(nextMap);
    }
  }, [activeTab, bulkStudents]);

  const summary = dailyData?.summary || { Present: 0, Absent: 0, Holiday: 0, Unmarked: 0 };
  const totalStudents = summary.Present + summary.Absent + summary.Holiday + summary.Unmarked;
  const presentPct = totalStudents > 0 ? Math.round((summary.Present / totalStudents) * 100) : 0;

  const filteredRecords = useMemo(() => {
    let rows = dailyData?.records || [];
    if (statusFilter !== 'All') {
      rows = rows.filter((r) => r.status === statusFilter);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      rows = rows.filter(
        (r) =>
          String(r.fullNameBng || '').toLowerCase().includes(q) ||
          String(r.fullNameEng || '').toLowerCase().includes(q) ||
          String(r.studentCode || '').toLowerCase().includes(q) ||
          String(r.roll || '').includes(q)
      );
    }
    return rows;
  }, [dailyData, statusFilter, search]);

  const openEditModal = (row) => {
    setEditTarget(row);
    setEditStatus(row.status === 'Present' ? 'Present' : 'Present');
    setEditTime(dailyData?.policy?.defaultInTime || '08:00');
    setEditRemarks(row.remarks || '');
  };

  const handleSaveOverride = async () => {
    if (!editTarget || editSaving) return;
    setEditSaving(true);
    try {
      const payload = {
        studentId: editTarget.studentId,
        date,
        status: editStatus,
        remarks: editRemarks
      };
      if (editStatus === 'Present') {
        payload.punchTime = `${date}T${editTime || '08:00'}:00+06:00`;
      }
      const res = await studentAttendanceApi.override(payload);
      showToast?.(res.message || 'হাজিরা আপডেট হয়েছে!', 'success');
      setEditTarget(null);
      fetchDaily();
    } catch (err) {
      showToast?.(extractApiErrorMessage(err, 'হাজিরা আপডেট করা যায়নি'), 'error');
    } finally {
      setEditSaving(false);
    }
  };

  const handleSaveBulk = async () => {
    if (bulkSaving || bulkStudents.length === 0) return;
    setBulkSaving(true);
    try {
      const records = bulkStudents.map((st) => ({
        studentId: st.studentId,
        status: bulkMap[st.studentId] === 'Present' ? 'Present' : 'Absent'
      }));
      const res = await studentAttendanceApi.saveBulk({
        date,
        classBn: bulkClass,
        records
      });
      showToast?.(
        `বাল্ক হাজিরা সেভ হয়েছে (উপস্থিত: ${res.data?.present ?? 0}, অনুপস্থিত: ${res.data?.absent ?? 0})`,
        'success'
      );
      fetchDaily();
    } catch (err) {
      showToast?.(extractApiErrorMessage(err, 'বাল্ক হাজিরা সেভ করা যায়নি'), 'error');
    } finally {
      setBulkSaving(false);
    }
  };

  const markAllBulk = (status) => {
    const next = {};
    bulkStudents.forEach((st) => {
      next[st.studentId] = status;
    });
    setBulkMap(next);
  };

  const tabs = [
    { id: 'daily', label: 'দৈনিক বোর্ড', icon: Activity },
    ...(canWrite ? [{ id: 'bulk', label: 'বাল্ক রোল-কল', icon: CheckCheck }] : []),
    { id: 'monthly', label: 'মাসিক খাতা', icon: CalendarDays },
    { id: 'report', label: 'রিপোর্ট ও অ্যাওয়ার্ড', icon: Award },
    { id: 'print', label: 'প্রিন্ট স্টুডিও (A4)', icon: Printer },
    ...(canWrite ? [{ id: 'tools', label: 'USB ও কন্ট্রোল', icon: Wrench }] : [])
  ];

  const statusBadge = (status) => {
    if (status === 'Present') {
      return <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">উপস্থিত</span>;
    }
    if (status === 'Absent') {
      return <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-red-50 text-red-700 border border-red-200">অনুপস্থিত</span>;
    }
    if (status === 'Holiday') {
      return <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-amber-50 text-amber-700 border border-amber-200">ছুটি</span>;
    }
    return <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-slate-100 text-slate-500 border border-slate-200">অপেক্ষমাণ</span>;
  };

  return (
    <div className="min-h-screen bg-[#F0F4FF] font-bangla text-slate-800 pb-24">
      {/* ==================== STICKY TOP COMMAND HEADER ==================== */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-xl border-b border-slate-200/80 shadow-[0_4px_24px_rgba(6,13,31,0.05)]">
        <div className="max-w-7xl mx-auto px-4 py-2 lg:px-8 min-h-16 lg:h-[74px] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 active:scale-95 transition shrink-0"
            >
              <ChevronLeft size={20} />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base lg:text-lg font-black text-slate-900 truncate">
                  শিক্ষার্থী হাজিরা কমান্ড সেন্টার
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-[#060D1F] text-[#D4A843] border border-[#D4A843]/40">
                  <Fingerprint size={11} /> ZKTeco LIVE
                </span>
              </div>
              <p className="text-[11px] font-semibold text-slate-400 truncate hidden sm:block">
                {canViewAllClasses ? 'সকল শ্রেণির লাইভ হাজিরা ও রিপোর্ট' : `নির্ধারিত শ্রেণি: ${assignedClass}`}
              </p>
            </div>
          </div>

          <div className="w-full sm:w-auto flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLiveEnabled((v) => !v)}
              title={
                lastSyncedAt
                  ? `সর্বশেষ সিঙ্ক: ${lastSyncedAt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
                  : 'লাইভ অটো-রিফ্রেশ চালু/বন্ধ করুন'
              }
              className={`px-3 py-2 rounded-xl text-[11px] font-black flex items-center gap-1.5 border transition active:scale-95 ${
                liveEnabled
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-500 border-slate-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  liveEnabled ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                }`}
              />
              <span className="hidden sm:inline">{liveEnabled ? 'LIVE' : 'PAUSED'}</span>
            </button>

            <button
              type="button"
              onClick={() => setDate((currentDate) => shiftIsoDateByDays(currentDate, -1))}
              aria-label="আগের দিনের হাজিরা"
              title="আগের দিন"
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 active:scale-95 transition"
            >
              <ChevronLeft size={17} />
            </button>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-[132px] sm:w-auto px-2 sm:px-3 py-2 rounded-xl bg-slate-100 border border-slate-200/80 text-xs font-black text-slate-800 outline-none focus:bg-white focus:border-[#060D1F]"
            />
            <button
              type="button"
              onClick={() => setDate((currentDate) => shiftIsoDateByDays(currentDate, 1))}
              aria-label="পরের দিনের হাজিরা"
              title="পরের দিন"
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 active:scale-95 transition"
            >
              <ChevronRight size={17} />
            </button>
            <button
              type="button"
              onClick={() => fetchDaily({ silent: false })}
              disabled={loading || isLiveRefreshing}
              className="p-2.5 rounded-xl bg-[#060D1F] text-[#F7E09A] active:scale-95 transition"
            >
              <RefreshCw size={17} className={loading || isLiveRefreshing ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 lg:px-8 pt-6 space-y-6">
        {/* ==================== HERO ANALYTICS BANNER ==================== */}
        <div
          className="relative rounded-[28px] overflow-hidden p-5 lg:p-7 text-white shadow-xl border border-[#D4A843]/25"
          style={{ background: 'linear-gradient(135deg, #060D1F 0%, #0F1D3C 55%, #0E3B2E 100%)' }}
        >
          <div
            className="absolute -right-16 -top-16 w-72 h-72 rounded-full pointer-events-none"
            style={{ background: 'radial-gradient(circle, rgba(212,168,67,0.22) 0%, transparent 70%)' }}
          />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <AttendanceRing percentage={presentPct} />
              <div>
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-[#F7E09A]">
                    <Sparkles size={12} /> {date}
                  </span>
                  {dailyData?.isHoliday && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-400/40">
                      ছুটি: {dailyData.holidayTitle || 'সাপ্তাহিক ছুটি'}
                    </span>
                  )}
                </div>
                <h2 className="text-xl lg:text-2xl font-black text-white">
                  মোট {totalStudents} জন শিক্ষার্থীর লাইভ স্ট্যাটাস
                </h2>
                <p className="text-xs font-semibold text-slate-300 mt-1 flex items-center gap-2 flex-wrap">
                  <Clock size={13} className="text-[#D4A843]" />
                  <span>কাটঅফ সময়: {dailyData?.policy?.absentAfterTime || '09:30'}</span>
                  <span className="text-white/30">·</span>
                  <span>ন্যূনতম উপস্থিতি: {dailyData?.policy?.defaultWorkingDayMinimumPresent || 3} জন/শ্রেণি</span>
                </p>
              </div>
            </div>

            {/* 4 KPI Glass Pills */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 lg:min-w-[430px]">
              <div className="bg-emerald-500/15 border border-emerald-400/25 rounded-2xl p-3.5">
                <p className="text-[10px] font-bold text-emerald-200 flex items-center gap-1"><UserCheck size={12} /> উপস্থিত</p>
                <p className="text-2xl font-black text-white mt-0.5">{summary.Present}</p>
              </div>
              <div className="bg-red-500/15 border border-red-400/25 rounded-2xl p-3.5">
                <p className="text-[10px] font-bold text-red-200 flex items-center gap-1"><UserX size={12} /> অনুপস্থিত</p>
                <p className="text-2xl font-black text-white mt-0.5">{summary.Absent}</p>
              </div>
              <div className="bg-white/10 border border-white/15 rounded-2xl p-3.5">
                <p className="text-[10px] font-bold text-slate-300 flex items-center gap-1"><Clock size={12} /> অপেক্ষমাণ</p>
                <p className="text-2xl font-black text-white mt-0.5">{summary.Unmarked}</p>
              </div>
              <div className="bg-amber-500/15 border border-amber-400/25 rounded-2xl p-3.5">
                <p className="text-[10px] font-bold text-amber-200 flex items-center gap-1"><Calendar size={12} /> ছুটি</p>
                <p className="text-2xl font-black text-white mt-0.5">{summary.Holiday}</p>
              </div>
            </div>
          </div>
        </div>

        {/* ==================== PRIMARY NAVIGATION TABS ==================== */}
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`shrink-0 px-4 lg:px-5 py-3 rounded-2xl text-xs font-black flex items-center gap-2 transition-all border ${
                  active
                    ? 'bg-[#060D1F] text-[#F7E09A] border-[#D4A843]/50 shadow-[0_8px_20px_rgba(6,13,31,0.22)]'
                    : 'bg-white text-slate-600 border-slate-200/80 hover:border-slate-300'
                }`}
              >
                <Icon size={16} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* ==================== TAB 1: DAILY LIVE BOARD ==================== */}
        {activeTab === 'daily' && (
          <div className="space-y-5">
            {/* Class-wise Visual Progress Strip */}
            {(dailyData?.classSummary || []).length > 0 && (
              <div className="bg-white rounded-[24px] p-4 lg:p-5 border border-slate-200/70 shadow-sm">
                <div className="flex items-center justify-between mb-3.5">
                  <span className="text-xs font-black text-slate-700 flex items-center gap-1.5">
                    <Users size={15} className="text-[#060D1F]" /> শ্রেণিভিত্তিক উপস্থিতির চিত্র
                  </span>
                  {canViewAllClasses && classFilter !== 'All' && (
                    <button
                      type="button"
                      onClick={() => setClassFilter('All')}
                      className="text-[11px] font-black text-blue-600 hover:underline"
                    >
                      সকল শ্রেণি দেখুন
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  {dailyData.classSummary.map((cls) => {
                    const pct = cls.totalStudents > 0 ? Math.round((cls.Present / cls.totalStudents) * 100) : 0;
                    const selected = classFilter === cls.classBn;
                    return (
                      <button
                        key={cls.classBn}
                        type="button"
                        onClick={() => canViewAllClasses && setClassFilter(selected ? 'All' : cls.classBn)}
                        className={`p-3.5 rounded-2xl border text-left transition-all ${
                          selected
                            ? 'bg-[#060D1F] text-white border-[#D4A843]/60 shadow-md'
                            : 'bg-slate-50/80 hover:bg-white border-slate-200/80'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span className={`text-xs font-black ${selected ? 'text-[#F7E09A]' : 'text-slate-800'}`}>
                            {cls.classBn}
                          </span>
                          <span className={`text-xs font-black ${selected ? 'text-emerald-300' : 'text-emerald-700'}`}>
                            {pct}%
                          </span>
                        </div>
                        <div className={`h-1.5 rounded-full overflow-hidden mb-2 ${selected ? 'bg-white/15' : 'bg-slate-200'}`}>
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className={`text-[10px] font-bold flex items-center justify-between ${selected ? 'text-slate-300' : 'text-slate-500'}`}>
                          <span>P: {cls.Present}</span>
                          <span>A: {cls.Absent}</span>
                          <span>মোট: {cls.totalStudents}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Search & Status Filter Toolbar */}
            <div className="bg-white rounded-[24px] p-4 border border-slate-200/70 shadow-sm flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
              <div className="relative flex-1">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="শিক্ষার্থীর নাম, রোল বা ১০ ডিজিটের আইডি লিখে খুঁজুন..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold outline-none focus:bg-white focus:border-[#060D1F]"
                />
              </div>

              <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                {[
                  { id: 'All', label: 'সবাই' },
                  { id: 'Present', label: 'উপস্থিত' },
                  { id: 'Absent', label: 'অনুপস্থিত' },
                  { id: 'Unmarked', label: 'অপেক্ষমাণ' }
                ].map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStatusFilter(st.id)}
                    className={`px-3.5 py-2 rounded-xl text-[11px] font-black transition shrink-0 ${
                      statusFilter === st.id
                        ? 'bg-[#060D1F] text-[#F7E09A]'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Live Student List */}
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="h-24 rounded-2xl bg-white/80 animate-pulse border border-slate-200/60" />
                ))}
              </div>
            ) : filteredRecords.length === 0 ? (
              <div className="bg-white rounded-[28px] p-16 text-center border border-slate-200/70">
                <Users size={34} className="mx-auto text-slate-300 mb-3" />
                <p className="text-sm font-black text-slate-600">কোনো শিক্ষার্থী পাওয়া যায়নি</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredRecords.map((row) => (
                  <div
                    key={row.studentId}
                    onClick={() =>
                      row.studentCode &&
                      navigate(`/students/${row.studentCode}/attendance`, { state: { student: row } })
                    }
                    className="bg-white rounded-2xl p-4 border border-slate-200/80 hover:border-[#060D1F]/40 hover:shadow-[0_8px_24px_rgba(6,13,31,0.08)] shadow-[0_2px_12px_rgba(6,13,31,0.04)] flex items-center justify-between gap-3 transition cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0 flex items-center justify-center">
                        {row.profilePicture?.url ? (
                          <img src={row.profilePicture.url} alt={row.fullNameBng} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-sm font-black text-slate-500">{row.roll}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-black text-slate-900 group-hover:text-blue-700 truncate transition-colors">
                            {row.fullNameBng}
                          </p>
                          {row.isManuallyEdited && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-indigo-50 text-indigo-700 border border-indigo-200">
                              Manual
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-bold text-slate-500 mt-0.5">
                          {row.classBn} · রোল {row.roll} · পাঞ্চ: <span className="text-slate-700">{formatPunchTime(row.punchTime)}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {statusBadge(row.status)}

                      {row.status === 'Absent' && row.phone && (
                        <a
                          href={`tel:${row.phone}`}
                          onClick={(e) => e.stopPropagation()}
                          title={`অভিভাবককে কল করুন (${row.phone})`}
                          className="p-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200/80 transition"
                        >
                          <Phone size={15} />
                        </a>
                      )}

                      {canWrite && (isAdmin || row.classBn === assignedClass) && !dailyData?.isHoliday && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditModal(row);
                          }}
                          title="হাজিরা পরিবর্তন করুন"
                          className="p-2 rounded-xl bg-slate-100 hover:bg-[#060D1F] hover:text-[#F7E09A] text-slate-600 transition"
                        >
                          <Edit3 size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 2: QUICK BULK ROLL-CALL ==================== */}
        {activeTab === 'bulk' && canWrite && (
          <div className="space-y-5">
            <div className="bg-white rounded-[24px] p-4 lg:p-5 border border-slate-200/70 shadow-sm flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={bulkClass}
                  disabled={!isAdmin}
                  onChange={(e) => setBulkClass(e.target.value)}
                  className="px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black text-slate-800 outline-none"
                >
                  {ALL_CLASSES.map((c) => (
                    <option key={c} value={c}>{c} শ্রেণি</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => markAllBulk('Present')}
                  className="px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-black flex items-center gap-1.5"
                >
                  <CheckCircle2 size={14} /> সবাই Present
                </button>
                <button
                  type="button"
                  onClick={() => markAllBulk('Absent')}
                  className="px-3.5 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-black flex items-center gap-1.5"
                >
                  <XCircle size={14} /> সবাই Absent
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveBulk}
                disabled={bulkSaving || bulkStudents.length === 0 || dailyData?.isHoliday}
                className="px-5 py-2.5 rounded-xl bg-[#060D1F] hover:bg-[#0F1D3C] text-[#F7E09A] border border-[#D4A843]/50 text-xs font-black flex items-center justify-center gap-2 shadow-md active:scale-95 transition disabled:opacity-50"
              >
                {bulkSaving ? <RefreshCw size={15} className="animate-spin" /> : <Save size={15} />}
                <span>{bulkClass} শ্রেণির হাজিরা সেভ করুন ({bulkStudents.length} জন)</span>
              </button>
            </div>

            {dailyData?.isHoliday ? (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-center text-xs font-black text-amber-800">
                {date} তারিখ ছুটির দিন হিসেবে নির্ধারিত—ছুটির দিনে বাল্ক হাজিরা দেওয়া যাবে না।
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {bulkStudents.map((st) => {
                  const isPresent = bulkMap[st.studentId] === 'Present';
                  return (
                    <button
                      key={st.studentId}
                      type="button"
                      onClick={() =>
                        setBulkMap((prev) => ({
                          ...prev,
                          [st.studentId]: isPresent ? 'Absent' : 'Present'
                        }))
                      }
                      className={`p-4 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all active:scale-[0.98] ${
                        isPresent
                          ? 'bg-emerald-50/70 border-emerald-300 shadow-sm'
                          : 'bg-white border-red-200/80 hover:border-red-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-black text-slate-400">রোল #{st.roll}</p>
                        <p className="text-sm font-black text-slate-900 truncate">{st.fullNameBng}</p>
                      </div>
                      <span
                        className={`w-10 h-10 rounded-xl flex items-center justify-center font-black shrink-0 ${
                          isPresent ? 'bg-emerald-600 text-white shadow-sm' : 'bg-red-100 text-red-600'
                        }`}
                      >
                        {isPresent ? <Check size={18} strokeWidth={3} /> : <X size={18} strokeWidth={3} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 3: MONTHLY REGISTER ==================== */}
        {activeTab === 'monthly' && (
          <MonthlyRegisterTab
            isAdmin={isAdmin}
            canViewAllClasses={canViewAllClasses}
            defaultClass={assignedClass}
            showToast={showToast}
          />
        )}

        {/* ==================== TAB 4: RANGE REPORT & AWARDS ==================== */}
        {activeTab === 'report' && (
          <RangeReportAwardsTab
            isAdmin={isAdmin}
            canViewAllClasses={canViewAllClasses}
            defaultClass={assignedClass}
            showToast={showToast}
          />
        )}

        {/* ==================== TAB 5: ENTERPRISE A4 PRINT STUDIO ==================== */}
        {activeTab === 'print' && (
          <AttendancePrintStudio
            isAdmin={isAdmin}
            canViewAllClasses={canViewAllClasses}
            defaultClass={assignedClass}
            showToast={showToast}
          />
        )}

        {/* ==================== TAB 6: OPERATIONS & USB TOOLS ==================== */}
        {activeTab === 'tools' && canWrite && (
          <OperationsToolsTab
            isAdmin={isAdmin}
            defaultClass={assignedClass}
            showToast={showToast}
            onActionComplete={fetchDaily}
          />
        )}
      </div>

      {/* ==================== SINGLE OVERRIDE MODAL ==================== */}
      {editTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-[28px] w-full max-w-md p-6 shadow-2xl border border-slate-200 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-[#D4A843]">Manual Override</p>
                <h3 className="text-base font-black text-slate-900">{editTarget.fullNameBng}</h3>
                <p className="text-xs font-bold text-slate-500">
                  {editTarget.classBn} · রোল {editTarget.roll} · তারিখ: {date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="p-2 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'Present', label: 'উপস্থিত' },
                { id: 'Absent', label: 'অনুপস্থিত' },
                { id: 'Unmarked', label: 'অপেক্ষমাণ' }
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setEditStatus(opt.id)}
                  className={`py-2.5 rounded-xl text-xs font-black border transition ${
                    editStatus === opt.id
                      ? 'bg-[#060D1F] text-[#F7E09A] border-[#D4A843]/60'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {editStatus === 'Present' && (
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  প্রবেশের সময় (কাটঅফ: {dailyData?.policy?.absentAfterTime || '09:30'}-এর আগে)
                </label>
                <input
                  type="time"
                  value={editTime}
                  onChange={(e) => setEditTime(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-black outline-none focus:border-[#060D1F]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-black text-slate-700 mb-1.5">মন্তব্য (ঐচ্ছিক)</label>
              <input
                type="text"
                value={editRemarks}
                onChange={(e) => setEditRemarks(e.target.value)}
                placeholder="যেমন: ফিঙ্গারপ্রিন্ট কাজ করেনি / ম্যানুয়ালি উপস্থিত"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold outline-none focus:bg-white focus:border-[#060D1F]"
              />
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="flex-1 py-3 rounded-xl bg-slate-100 text-slate-600 text-xs font-black"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={handleSaveOverride}
                disabled={editSaving}
                className="flex-1 py-3 rounded-xl bg-[#060D1F] text-[#F7E09A] text-xs font-black flex items-center justify-center gap-2 shadow-md"
              >
                {editSaving ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
                <span>আপডেট করুন</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentAttendanceView;