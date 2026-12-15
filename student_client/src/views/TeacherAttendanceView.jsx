import {
    Activity,
    Award,
    Briefcase,
    Calendar,
    CalendarDays,
    Check,
    CheckCheck,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock,
    Edit3,
    FileUp,
    Fingerprint,
    Phone,
    Printer,
    RefreshCw,
    Save,
    Search,
    ShieldCheck,
    Sparkles,
    Upload,
    UserCheck,
    UserX,
    Users,
    Wrench,
    X,
    XCircle
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { extractApiErrorMessage } from '../services/axiosClient';
import { teacherAttendanceApi, teacherPortalApi } from '../services/studentApiService';
import { shiftIsoDateByDays } from '../utils/dateUtils';
import TeacherAttendancePrintStudio from './attendance/TeacherAttendancePrintStudio';

const MONTHS_BN = [
  'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
  'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'
];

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

const isPresentGroup = (status) =>
  ['Present', 'Holiday Duty', 'Official Duty', 'Late (Excused)'].includes(status);

const getStatusLabelBn = (status) =>
  ({
    Present: 'উপস্থিত',
    'Holiday Duty': 'ছুটিতে দায়িত্ব',
    'Official Duty': 'অফিসিয়াল ডিউটি',
    'Late (Excused)': 'অনুমোদিত বিলম্ব',
    Late: 'বিলম্ব (Late)',
    Leave: 'ছুটি (Leave)',
    'Approved Sick Leave': 'অসুস্থতাজনিত ছুটি',
    'Approved Casual Leave': 'নৈমিত্তিক ছুটি',
    Absent: 'অনুপস্থিত (Absent)',
    Holiday: 'ছুটি'
  }[status] || 'অপেক্ষমাণ');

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

/* ================= MONTHLY TEACHER SUMMARY TAB ================= */
const TeacherMonthlyTab = ({ showToast, canViewCompensation }) => {
  const todayStr = getDhakaToday();
  const [month, setMonth] = useState(Number(todayStr.slice(5, 7)));
  const [year, setYear] = useState(Number(todayStr.slice(0, 4)));
  const [teachers, setTeachers] = useState([]);
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [loading, setLoading] = useState(false);
  const [summaryData, setSummaryData] = useState(null);

  useEffect(() => {
    let active = true;
    teacherPortalApi
      .listTeachers()
      .then((list) => {
        if (!active) return;
        const arr = Array.isArray(list) ? list : [];
        setTeachers(arr);
        if (arr.length > 0 && !selectedTeacherId) {
          setSelectedTeacherId(String(arr[0]._id));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const loadSummary = useCallback(async () => {
    if (!selectedTeacherId) return;
    setLoading(true);
    try {
      const res = await teacherAttendanceApi.getMonthlySummary({
        teacherId: selectedTeacherId,
        month,
        year
      });
      setSummaryData(res);
    } catch (err) {
      showToast?.(extractApiErrorMessage(err, 'মাসিক সামারি লোড করা যায়নি'), 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedTeacherId, month, year, showToast]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const s = summaryData?.summary || {};

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-[24px] p-4 lg:p-5 border border-slate-200/70 shadow-sm flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <select
            value={selectedTeacherId}
            onChange={(e) => setSelectedTeacherId(e.target.value)}
            className="min-w-[220px] flex-1 max-w-sm px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black text-slate-800 outline-none focus:border-[#060D1F]"
          >
            {teachers.map((t) => (
              <option key={t._id} value={t._id}>
                {t.fullNameBng || t.fullNameEng} ({t.designationBng || t.designation || 'শিক্ষক'})
              </option>
            ))}
          </select>

          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black text-slate-800 outline-none focus:border-[#060D1F]"
          >
            {MONTHS_BN.map((m, idx) => (
              <option key={m} value={idx + 1}>{m}</option>
            ))}
          </select>

          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black text-slate-800 outline-none focus:border-[#060D1F]"
          >
            {[year - 1, year, year + 1].map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={loadSummary}
          disabled={loading}
          className="px-4 py-2.5 rounded-xl bg-[#060D1F] text-[#F7E09A] text-xs font-black flex items-center justify-center gap-2"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          <span>রিফ্রেশ করুন</span>
        </button>
      </div>

      <div className={`grid grid-cols-2 ${canViewCompensation ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-3.5`}>
        <div className="bg-white rounded-2xl p-4 border border-emerald-200/80 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500">মোট উপস্থিত</p>
          <p className="text-2xl font-black text-emerald-700 mt-1">{s.totalPresent ?? 0} দিন</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-amber-200/80 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500">বিলম্ব (Late) / ছুটি (Leave)</p>
          <p className="text-2xl font-black text-amber-700 mt-1">
            {s.totalLateCount ?? 0} <span className="text-xs text-slate-400">/ {s.totalLeaveCount ?? 0}</span>
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-blue-200/80 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500">কোটা ব্যবহৃত / বাকি</p>
          <p className="text-2xl font-black text-blue-700 mt-1">
            {s.totalQuotaUsed ?? 0} <span className="text-xs text-slate-400">/ বাকি {s.quotaRemaining ?? 0}</span>
          </p>
        </div>
        {canViewCompensation && (
          <div className="bg-[#060D1F] rounded-2xl p-4 border border-[#D4A843]/40 shadow-sm text-white">
            <p className="text-[11px] font-bold text-slate-300">আনুমানিক কর্তন</p>
            <p className="text-2xl font-black text-[#F7E09A] mt-1">
              ৳{Number(s.estimatedSalaryDeduction || 0).toLocaleString('en-US')}
            </p>
            <p className="text-[10px] text-slate-400 mt-0.5">কর্তনযোগ্য দিন: {s.totalDaysForSalaryCut ?? 0}</p>
          </div>
        )}
      </div>

      <div className="bg-white rounded-[28px] border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-black text-slate-900">
            {summaryData?.teacherInfo?.fullNameBng || 'শিক্ষক'} — {MONTHS_BN[month - 1]} {year} দৈনিক লগ
          </h3>
          <span className="text-[11px] font-bold text-slate-400">
            {(summaryData?.dailyLogs || []).length} দিন
          </span>
        </div>
        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200/80 text-[10px] font-black uppercase text-slate-500">
              <tr>
                <th className="py-3 pl-5 pr-3">তারিখ</th>
                <th className="py-3 px-3">স্ট্যাটাস</th>
                <th className="py-3 px-3">পাঞ্চ সময়</th>
                <th className="py-3 pr-5 pl-3">মন্তব্য</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(summaryData?.dailyLogs || []).length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-12 text-center text-slate-400 font-bold">
                    এই মাসে কোনো হাজিরা রেকর্ড নেই
                  </td>
                </tr>
              ) : (
                (summaryData?.dailyLogs || []).map((log) => (
                  <tr key={log._id || log.date} className="hover:bg-slate-50/80">
                    <td className="py-2.5 pl-5 pr-3 font-mono font-bold text-slate-700">{log.date}</td>
                    <td className="py-2.5 px-3 font-black text-slate-800">{getStatusLabelBn(log.status)}</td>
                    <td className="py-2.5 px-3 font-bold text-slate-700">{formatPunchTime(log.punchTime)}</td>
                    <td className="py-2.5 pr-5 pl-3 text-slate-500">{log.remarks || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* ================= TEACHER OPERATIONS & USB TAB ================= */
const TeacherOperationsTab = ({ date, showToast, onActionComplete }) => {
  const [usbFile, setUsbFile] = useState(null);
  const [rawLogsText, setRawLogsText] = useState('');
  const [usbUploading, setUsbUploading] = useState(false);

  const [holDate, setHolDate] = useState(date);
  const [holTitle, setHolTitle] = useState('');
  const [holIsHoliday, setHolIsHoliday] = useState(true);
  const [holSaving, setHolSaving] = useState(false);

  const [auditDate, setAuditDate] = useState(date);
  const [auditing, setAuditing] = useState(false);

  useEffect(() => {
    setHolDate(date);
    setAuditDate(date);
  }, [date]);

  const handleUsbUpload = async () => {
    if (!usbFile && !rawLogsText.trim()) {
      showToast?.('পেনড্রাইভ ফাইল (.dat/.txt) বা লগ টেক্সট দিন', 'error');
      return;
    }
    setUsbUploading(true);
    try {
      const res = await teacherAttendanceApi.uploadUsb({ file: usbFile, rawLogsText });
      setUsbFile(null);
      setRawLogsText('');
      showToast?.(res.message || 'শিক্ষক লগ সফলভাবে ইমপোর্ট হয়েছে!', 'success');
      onActionComplete?.();
    } catch (err) {
      showToast?.(extractApiErrorMessage(err, 'USB আপলোড ব্যর্থ হয়েছে'), 'error');
    } finally {
      setUsbUploading(false);
    }
  };

  const handleSaveSpecialDate = async () => {
    if (!holTitle.trim()) {
      showToast?.('ছুটি বা বিশেষ দিনের শিরোনাম লিখুন', 'error');
      return;
    }
    setHolSaving(true);
    try {
      const res = await teacherAttendanceApi.setSpecialDate({
        date: holDate,
        title: holTitle.trim(),
        isHoliday: holIsHoliday
      });
      setHolTitle('');
      showToast?.(res.message || 'বিশেষ দিন সংরক্ষিত হয়েছে!', 'success');
      onActionComplete?.();
    } catch (err) {
      showToast?.(extractApiErrorMessage(err, 'বিশেষ দিন সংরক্ষণ করা যায়নি'), 'error');
    } finally {
      setHolSaving(false);
    }
  };

  const handleRunAudit = async () => {
    setAuditing(true);
    try {
      const res = await teacherAttendanceApi.runDailyAudit({ date: auditDate });
      showToast?.(res.message || 'দৈনিক অডিট সম্পন্ন হয়েছে', 'success');
      onActionComplete?.();
    } catch (err) {
      showToast?.(extractApiErrorMessage(err, 'অডিট চালানো যায়নি'), 'error');
    } finally {
      setAuditing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className="bg-white rounded-[28px] p-5 lg:p-6 border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#060D1F] to-indigo-900 text-[#F7E09A] flex items-center justify-center shadow-md">
            <FileUp size={20} />
          </div>
          <div>
            <h3 className="text-base font-black text-slate-900">ZKTeco USB লগ আপলোড (শিক্ষক)</h3>
            <p className="text-[11px] font-semibold text-slate-500">পেনড্রাইভের .dat / .txt ফাইল বা লগ টেক্সট আপলোড করুন</p>
          </div>
        </div>

        <label className="block border-2 border-dashed border-slate-200 hover:border-[#060D1F] rounded-2xl p-5 text-center cursor-pointer bg-slate-50/70 transition">
          <Upload size={24} className="mx-auto text-slate-400 mb-2" />
          <p className="text-xs font-black text-slate-700">
            {usbFile ? usbFile.name : 'ফাইল সিলেক্ট করুন (.dat, .txt, .csv)'}
          </p>
          <input
            type="file"
            accept=".dat,.txt,.csv"
            className="hidden"
            onChange={(e) => setUsbFile(e.target.files?.[0] || null)}
          />
        </label>

        <textarea
          rows={3}
          value={rawLogsText}
          onChange={(e) => setRawLogsText(e.target.value)}
          placeholder="অথবা সরাসরি ZKTeco লগ টেক্সট পেস্ট করুন..."
          className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono outline-none focus:bg-white focus:border-[#060D1F]"
        />

        <button
          type="button"
          onClick={handleUsbUpload}
          disabled={usbUploading}
          className="w-full py-3 rounded-xl bg-[#060D1F] hover:bg-[#0F1D3C] text-[#F7E09A] text-xs font-black flex items-center justify-center gap-2 shadow-md"
        >
          {usbUploading ? <RefreshCw size={15} className="animate-spin" /> : <Upload size={15} />}
          <span>{usbUploading ? 'প্রসেস হচ্ছে...' : 'লগ আপলোড ও সিঙ্ক করুন'}</span>
        </button>
      </div>

      <div className="space-y-5">
        <div className="bg-white rounded-[28px] p-5 lg:p-6 border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-rose-600 to-pink-800 text-white flex items-center justify-center shadow-md">
              <Calendar size={20} />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">জরুরি ছুটি / বিশেষ কর্মদিবস</h3>
              <p className="text-[11px] font-semibold text-slate-500">নির্দিষ্ট তারিখে ছুটি বা বিশেষ ইন-টাইম সেট করুন</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="date"
              value={holDate}
              onChange={(e) => setHolDate(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none"
            />
            <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setHolIsHoliday(true)}
                className={`py-1.5 rounded-lg text-[11px] font-black ${holIsHoliday ? 'bg-rose-600 text-white' : 'text-slate-600'}`}
              >
                ছুটি
              </button>
              <button
                type="button"
                onClick={() => setHolIsHoliday(false)}
                className={`py-1.5 rounded-lg text-[11px] font-black ${!holIsHoliday ? 'bg-emerald-600 text-white' : 'text-slate-600'}`}
              >
                খোলা দিন
              </button>
            </div>
          </div>

          <input
            type="text"
            value={holTitle}
            onChange={(e) => setHolTitle(e.target.value)}
            placeholder="শিরোনাম লিখুন (যেমন: সরকারি ছুটি / বিশেষ মিটিং)..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold outline-none focus:bg-white focus:border-[#060D1F]"
          />

          <button
            type="button"
            onClick={handleSaveSpecialDate}
            disabled={holSaving}
            className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black flex items-center justify-center gap-2 shadow-md"
          >
            {holSaving ? <RefreshCw size={15} className="animate-spin" /> : <ShieldCheck size={15} />}
            <span>বিশেষ দিন সংরক্ষণ করুন</span>
          </button>
        </div>

        <div className="bg-white rounded-[28px] p-5 lg:p-6 border border-slate-200/80 shadow-sm space-y-3">
          <div className="flex items-center gap-2.5">
            <Wrench size={18} className="text-emerald-700" />
            <h3 className="text-sm font-black text-slate-900">দৈনিক End-of-Day অডিট চালান</h3>
          </div>
          <div className="flex gap-2.5">
            <input
              type="date"
              value={auditDate}
              onChange={(e) => setAuditDate(e.target.value)}
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none"
            />
            <button
              type="button"
              onClick={handleRunAudit}
              disabled={auditing}
              className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black flex items-center gap-1.5"
            >
              {auditing ? <RefreshCw size={14} className="animate-spin" /> : <Award size={14} />}
              <span>অডিট</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ================= MAIN TEACHER ATTENDANCE VIEW ================= */
const TeacherAttendanceView = ({ currentUser, onBack, showToast }) => {
  const navigate = useNavigate();
  const isAdmin = ['Admin', 'SuperAdmin'].includes(currentUser?.role);

  const [activeTab, setActiveTab] = useState('daily');
  const [date, setDate] = useState(getDhakaToday());
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');

  const [dailyData, setDailyData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [liveEnabled, setLiveEnabled] = useState(true);
  const [isLiveRefreshing, setIsLiveRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  // Single Override / Excuse Modal
  const [editTarget, setEditTarget] = useState(null);
  const [editMode, setEditMode] = useState('OVERRIDE'); // 'OVERRIDE' | 'EXCUSE_LATE' | 'OFFICIAL_DUTY'
  const [editStatus, setEditStatus] = useState('Present');
  const [editTime, setEditTime] = useState('08:50');
  const [editRemarks, setEditRemarks] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  // Bulk Attendance state
  const [bulkMap, setBulkMap] = useState({});
  const [bulkSaving, setBulkSaving] = useState(false);

  const fetchDaily = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) setIsLiveRefreshing(true);
      else setLoading(true);

      try {
        const res = await teacherAttendanceApi.getDaily({ date });
        setDailyData(res);
        setLastSyncedAt(new Date());
      } catch (err) {
        if (!silent) {
          showToast?.(extractApiErrorMessage(err, 'দৈনিক শিক্ষক হাজিরা লোড করা যায়নি'), 'error');
        }
      } finally {
        if (silent) setIsLiveRefreshing(false);
        else setLoading(false);
      }
    },
    [date, showToast]
  );

  useEffect(() => {
    fetchDaily({ silent: false });
  }, [fetchDaily]);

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

  const records = useMemo(() => dailyData?.records || [], [dailyData]);

  useEffect(() => {
    if (activeTab === 'bulk') {
      const next = {};
      records.forEach((row) => {
        const tId = String(row.teacherId);
        next[tId] = row.status === 'Late' ? 'Late' : 'Present';
      });
      setBulkMap(next);
    }
  }, [activeTab, records]);

  const counts = useMemo(() => {
    let present = 0;
    let late = 0;
    let leaveOrAbsent = 0;
    let holiday = 0;
    records.forEach((r) => {
      if (r.status === 'Holiday') holiday += 1;
      else if (isPresentGroup(r.status)) present += 1;
      else if (r.status === 'Late') late += 1;
      else leaveOrAbsent += 1;
    });
    return { present, late, leaveOrAbsent, holiday, total: records.length };
  }, [records]);

  const presentPct = counts.total > 0 ? Math.round((counts.present / counts.total) * 100) : 0;

  const filteredRecords = useMemo(() => {
    let rows = records;
    if (statusFilter === 'Present') {
      rows = rows.filter((r) => isPresentGroup(r.status));
    } else if (statusFilter === 'Late') {
      rows = rows.filter((r) => r.status === 'Late');
    } else if (statusFilter === 'LeaveAbsent') {
      rows = rows.filter((r) => ['Leave', 'Absent', 'Approved Sick Leave', 'Approved Casual Leave'].includes(r.status));
    } else if (statusFilter === 'Holiday') {
      rows = rows.filter((r) => r.status === 'Holiday');
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      rows = rows.filter((r) => {
        const t = r.teacher || {};
        return (
          String(t.fullNameBng || '').toLowerCase().includes(q) ||
          String(t.fullNameEng || '').toLowerCase().includes(q) ||
          String(t.teacherCode || '').toLowerCase().includes(q) ||
          String(t.biometricDeviceId || '').includes(q) ||
          String(t.designation || '').toLowerCase().includes(q)
        );
      });
    }
    return rows;
  }, [records, statusFilter, search]);

  const openEditModal = (row) => {
    setEditTarget(row);
    setEditMode('OVERRIDE');
    setEditStatus(row.status && row.status !== 'Holiday' ? row.status : 'Present');
    setEditTime(row.inTime24 || '08:50');
    setEditRemarks(row.remarks || '');
  };

  const handleSaveModal = async () => {
    if (!editTarget || editSaving) return;
    setEditSaving(true);
    try {
      const tId = String(editTarget.teacherId);
      if (editMode === 'EXCUSE_LATE' || editMode === 'OFFICIAL_DUTY') {
        const res = await teacherAttendanceApi.excuseLateOrDuty({
          teacherId: tId,
          date,
          mode: editMode,
          reason: editRemarks.trim() || (editMode === 'OFFICIAL_DUTY' ? 'মাদ্রাসার কাজে নিয়োজিত' : 'অনুমোদিত বিলম্ব')
        });
        showToast?.(res.message || 'আপডেট সম্পন্ন হয়েছে!', 'success');
      } else {
        const payload = {
          teacherId: tId,
          date,
          status: editStatus,
          remarks: editRemarks
        };
        if (['Present', 'Late', 'Late (Excused)'].includes(editStatus) && editTime) {
          payload.punchTime = `${date}T${editTime}:00+06:00`;
        }
        const res = await teacherAttendanceApi.override(payload);
        showToast?.(res.message || 'হাজিরা আপডেট হয়েছে!', 'success');
      }
      setEditTarget(null);
      fetchDaily({ silent: false });
    } catch (err) {
      showToast?.(extractApiErrorMessage(err, 'হাজিরা আপডেট করা যায়নি'), 'error');
    } finally {
      setEditSaving(false);
    }
  };

  const handleSaveBulk = async () => {
    if (bulkSaving || records.length === 0) return;
    setBulkSaving(true);
    try {
      const payloadRecords = records.map((row) => {
        const tId = String(row.teacherId);
        const st = bulkMap[tId] === 'Late' ? 'Late' : 'Present';
        return {
          teacherId: tId,
          status: st,
          punchTime: `${date}T${st === 'Late' ? '09:30' : '08:55'}:00+06:00`
        };
      });
      const res = await teacherAttendanceApi.saveBulk({
        date,
        records: payloadRecords
      });
      showToast?.(
        `বাল্ক হাজিরা সেভ হয়েছে (উপস্থিত: ${res.data?.present ?? 0}, বিলম্ব: ${res.data?.late ?? 0})`,
        'success'
      );
      fetchDaily({ silent: false });
    } catch (err) {
      showToast?.(extractApiErrorMessage(err, 'বাল্ক হাজিরা সেভ করা যায়নি'), 'error');
    } finally {
      setBulkSaving(false);
    }
  };

  const markAllBulk = (status) => {
    const next = {};
    records.forEach((row) => {
      next[String(row.teacherId)] = status;
    });
    setBulkMap(next);
  };

  const tabs = [
    { id: 'daily', label: 'দৈনিক বোর্ড', icon: Activity },
    ...(isAdmin ? [{ id: 'bulk', label: 'বাল্ক এন্ট্রি', icon: CheckCheck }] : []),
    { id: 'monthly', label: 'মাসিক সামারি', icon: CalendarDays },
    { id: 'print', label: 'প্রিন্ট স্টুডিও (A4)', icon: Printer },
    ...(isAdmin ? [{ id: 'tools', label: 'USB ও কন্ট্রোল', icon: Wrench }] : [])
  ];

  const statusBadge = (status) => {
    if (isPresentGroup(status)) {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
          {getStatusLabelBn(status)}
        </span>
      );
    }
    if (status === 'Late') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-amber-50 text-amber-700 border border-amber-200">
          বিলম্ব (Late)
        </span>
      );
    }
    if (['Leave', 'Absent', 'Approved Sick Leave', 'Approved Casual Leave'].includes(status)) {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-red-50 text-red-700 border border-red-200">
          {getStatusLabelBn(status)}
        </span>
      );
    }
    if (status === 'Holiday') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-amber-50 text-amber-700 border border-amber-200">
          ছুটি
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-slate-100 text-slate-500 border border-slate-200">
        অপেক্ষমাণ
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-[#F0F4FF] font-bangla text-slate-800 pb-24">
      <style>{`
        @media print {
          .teacher-board-no-print { display: none !important; }
          .teacher-board-print { background: white !important; padding: 0 !important; }
        }
      `}</style>

      {/* ==================== STICKY TOP COMMAND HEADER ==================== */}
      <header className="teacher-board-no-print sticky top-0 z-40 bg-white/90 backdrop-blur-xl border-b border-slate-200/80 shadow-[0_4px_24px_rgba(6,13,31,0.05)]">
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
                  শিক্ষক হাজিরা কমান্ড সেন্টার
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-[#060D1F] text-[#D4A843] border border-[#D4A843]/40">
                  <Fingerprint size={11} /> ZKTeco LIVE
                </span>
              </div>
              <p className="text-[11px] font-semibold text-slate-400 truncate hidden sm:block">
                শিক্ষকদের দৈনিক বায়োমেট্রিক হাজিরা, বাল্ক এন্ট্রি, লেট মওকুফ ও মাসিক সামারি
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
              aria-label="আগের দিনের শিক্ষক হাজিরা"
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
              aria-label="পরের দিনের শিক্ষক হাজিরা"
              title="পরের দিন"
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 active:scale-95 transition"
            >
              <ChevronRight size={17} />
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              title="প্রিন্ট করুন"
              className="hidden sm:flex p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
            >
              <Printer size={17} />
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

      <div className="teacher-board-print max-w-7xl mx-auto px-4 lg:px-8 pt-6 space-y-6">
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
                  মোট {counts.total} জন শিক্ষকের লাইভ স্ট্যাটাস
                </h2>
                <p className="text-xs font-semibold text-slate-300 mt-1 flex items-center gap-2 flex-wrap">
                  <Clock size={13} className="text-[#D4A843]" />
                  <span>তারিখ: {date}</span>
                  <span className="text-white/30">·</span>
                  <span>অনুমোদিত শিক্ষক তালিকা</span>
                </p>
              </div>
            </div>

            {/* 4 KPI Glass Pills */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 lg:min-w-[430px]">
              <div className="bg-emerald-500/15 border border-emerald-400/25 rounded-2xl p-3.5">
                <p className="text-[10px] font-bold text-emerald-200 flex items-center gap-1">
                  <UserCheck size={12} /> উপস্থিত
                </p>
                <p className="text-2xl font-black text-white mt-0.5">{counts.present}</p>
              </div>
              <div className="bg-amber-500/15 border border-amber-400/25 rounded-2xl p-3.5">
                <p className="text-[10px] font-bold text-amber-200 flex items-center gap-1">
                  <Clock size={12} /> বিলম্ব
                </p>
                <p className="text-2xl font-black text-white mt-0.5">{counts.late}</p>
              </div>
              <div className="bg-red-500/15 border border-red-400/25 rounded-2xl p-3.5">
                <p className="text-[10px] font-bold text-red-200 flex items-center gap-1">
                  <UserX size={12} /> ছুটি / অনুপস্থিত
                </p>
                <p className="text-2xl font-black text-white mt-0.5">{counts.leaveOrAbsent}</p>
              </div>
              <div className="bg-white/10 border border-white/15 rounded-2xl p-3.5">
                <p className="text-[10px] font-bold text-slate-300 flex items-center gap-1">
                  <Calendar size={12} /> ছুটি
                </p>
                <p className="text-2xl font-black text-white mt-0.5">{counts.holiday}</p>
              </div>
            </div>
          </div>
        </div>

        {/* ==================== PRIMARY NAVIGATION TABS ==================== */}
        <div className="teacher-board-no-print flex gap-2 overflow-x-auto pb-1 no-scrollbar">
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
            <div className="teacher-board-no-print bg-white rounded-[24px] p-4 border border-slate-200/70 shadow-sm flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
              <div className="relative flex-1">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="শিক্ষকের নাম, কোড, বায়োমেট্রিক ID বা পদবি লিখে খুঁজুন..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold outline-none focus:bg-white focus:border-[#060D1F]"
                />
              </div>

              <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                {[
                  { id: 'All', label: 'সবাই' },
                  { id: 'Present', label: 'উপস্থিত' },
                  { id: 'Late', label: 'বিলম্ব' },
                  { id: 'LeaveAbsent', label: 'ছুটি/অনুপস্থিত' },
                  { id: 'Holiday', label: 'ছুটি' }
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

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="h-24 rounded-2xl bg-white/80 animate-pulse border border-slate-200/60" />
                ))}
              </div>
            ) : filteredRecords.length === 0 ? (
              <div className="bg-white rounded-[28px] p-16 text-center border border-slate-200/70">
                <Users size={34} className="mx-auto text-slate-300 mb-3" />
                <p className="text-sm font-black text-slate-600">কোনো শিক্ষকের হাজিরা পাওয়া যায়নি</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredRecords.map((row) => {
                  const t = row.teacher || {};
                  const displayName = t.fullNameBng || t.fullNameEng || 'শিক্ষক';
                  return (
                    <div
                      key={String(row.teacherId)}
                      onClick={() => navigate(`/teacher/${row.teacherId}/attendance`)}
                      className="bg-white rounded-2xl p-4 border border-slate-200/80 hover:border-[#060D1F]/40 hover:shadow-[0_8px_24px_rgba(6,13,31,0.08)] shadow-[0_2px_12px_rgba(6,13,31,0.04)] flex items-center justify-between gap-3 transition cursor-pointer group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-2xl bg-[#060D1F] text-[#F7E09A] border border-[#D4A843]/40 shrink-0 flex flex-col items-center justify-center">
                          <span className="text-[9px] font-bold text-slate-300 leading-none">ID</span>
                          <span className="text-sm font-black leading-tight">{t.biometricDeviceId ?? '—'}</span>
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-black text-slate-900 group-hover:text-blue-700 truncate transition-colors">
                              {displayName}
                            </p>
                            {row.isManuallyEdited && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-indigo-50 text-indigo-700 border border-indigo-200">
                                Manual
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-bold text-slate-500 mt-0.5 truncate">
                            সময়:{' '}
                            <span className="text-slate-700">{row.inTime24 || formatPunchTime(row.punchTime)}</span>
                          </p>
                          <p className="text-[10px] font-bold text-slate-400 mt-0.5">
                            কোটা ব্যবহৃত: {row.monthlyQuotaUsedBefore ?? 0} / {row.monthlyQuotaLimit ?? 2}
                          </p>
                        </div>
                      </div>

                      <div className="teacher-board-no-print flex items-center gap-2 shrink-0">
                        {statusBadge(row.status)}

                        {t.phone && (
                          <a
                            href={`tel:${t.phone}`}
                            onClick={(e) => e.stopPropagation()}
                            title={`কল করুন (${t.phone})`}
                            className="p-2 rounded-xl bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 border border-slate-200/80 transition"
                          >
                            <Phone size={15} />
                          </a>
                        )}

                        {isAdmin && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditModal(row);
                            }}
                            title="হাজিরা পরিবর্তন বা লেট মওকুফ করুন"
                            className="p-2 rounded-xl bg-slate-100 hover:bg-[#060D1F] hover:text-[#F7E09A] text-slate-600 transition"
                          >
                            <Edit3 size={15} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 2: BULK TEACHER ENTRY ==================== */}
        {activeTab === 'bulk' && isAdmin && (
          <div className="space-y-5">
            <div className="bg-white rounded-[24px] p-4 lg:p-5 border border-slate-200/70 shadow-sm flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => markAllBulk('Present')}
                  className="px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-black flex items-center gap-1.5"
                >
                  <CheckCircle2 size={14} /> সবাই উপস্থিত
                </button>
                <button
                  type="button"
                  onClick={() => markAllBulk('Late')}
                  className="px-3.5 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-xs font-black flex items-center gap-1.5"
                >
                  <XCircle size={14} /> সবাই বিলম্ব (Late)
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveBulk}
                disabled={bulkSaving || records.length === 0 || dailyData?.isHoliday}
                className="px-5 py-2.5 rounded-xl bg-[#060D1F] hover:bg-[#0F1D3C] text-[#F7E09A] border border-[#D4A843]/50 text-xs font-black flex items-center justify-center gap-2 shadow-md active:scale-95 transition disabled:opacity-50"
              >
                {bulkSaving ? <RefreshCw size={15} className="animate-spin" /> : <Save size={15} />}
                <span>{date} তারিখের বাল্ক হাজিরা সেভ করুন ({records.length} জন)</span>
              </button>
            </div>

            {dailyData?.isHoliday ? (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-center text-xs font-black text-amber-800">
                {date} তারিখ ছুটির দিন হিসেবে নির্ধারিত—ছুটির দিনে বাল্ক হাজিরা দেওয়া যাবে না।
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {records.map((row) => {
                  const tId = String(row.teacherId);
                  const t = row.teacher || {};
                  const isPresent = bulkMap[tId] !== 'Late';
                  return (
                    <button
                      key={tId}
                      type="button"
                      onClick={() =>
                        setBulkMap((prev) => ({
                          ...prev,
                          [tId]: isPresent ? 'Late' : 'Present'
                        }))
                      }
                      className={`p-4 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all active:scale-[0.98] ${
                        isPresent
                          ? 'bg-emerald-50/70 border-emerald-300 shadow-sm'
                          : 'bg-amber-50/70 border-amber-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-black text-slate-400">
                          Device ID #{t.biometricDeviceId ?? '—'} · {isPresent ? 'Present' : 'Late'}
                        </p>
                        <p className="text-sm font-black text-slate-900 truncate">
                          {t.fullNameBng || t.fullNameEng || 'শিক্ষক'}
                        </p>
                      </div>
                      <span
                        className={`w-10 h-10 rounded-xl flex items-center justify-center font-black shrink-0 ${
                          isPresent ? 'bg-emerald-600 text-white shadow-sm' : 'bg-amber-500 text-white'
                        }`}
                      >
                        {isPresent ? <Check size={18} strokeWidth={3} /> : <Clock size={18} strokeWidth={2.5} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 3: MONTHLY TEACHER SUMMARY ==================== */}
        {activeTab === 'monthly' && <TeacherMonthlyTab showToast={showToast} canViewCompensation={isAdmin} />}

        {/* ==================== TAB 4: ENTERPRISE A4 PRINT STUDIO ==================== */}
        {activeTab === 'print' && <TeacherAttendancePrintStudio showToast={showToast} canViewCompensation={isAdmin} />}

        {/* ==================== TAB 4: USB & OPERATIONS ==================== */}
        {activeTab === 'tools' && isAdmin && (
          <TeacherOperationsTab
            date={date}
            showToast={showToast}
            onActionComplete={() => fetchDaily({ silent: false })}
          />
        )}
      </div>

      {/* ==================== SINGLE OVERRIDE & EXCUSE MODAL ==================== */}
      {editTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-[28px] w-full max-w-md p-6 shadow-2xl border border-slate-200 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-[#D4A843]">
                  Teacher Attendance Action
                </p>
                <h3 className="text-base font-black text-slate-900">
                  {editTarget.teacher?.fullNameBng || editTarget.teacher?.fullNameEng || 'শিক্ষক'}
                </h3>
                <p className="text-xs font-bold text-slate-500">
                  Device ID: {editTarget.teacher?.biometricDeviceId ?? '—'} · তারিখ: {date}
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

            <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
              {[
                { id: 'OVERRIDE', label: 'ওভাররাইড' },
                { id: 'EXCUSE_LATE', label: 'লেট মওকুফ' },
                { id: 'OFFICIAL_DUTY', label: 'অফিশিয়াল ডিউটি' }
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setEditMode(m.id)}
                  className={`py-2 rounded-lg text-[11px] font-black transition ${
                    editMode === m.id ? 'bg-[#060D1F] text-[#F7E09A]' : 'text-slate-600'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {editMode === 'OVERRIDE' && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'Present', label: 'উপস্থিত' },
                    { id: 'Late', label: 'বিলম্ব (Late)' },
                    { id: 'Leave', label: 'ছুটি (Leave)' },
                    { id: 'Absent', label: 'অনুপস্থিত' },
                    { id: 'Late (Excused)', label: 'অনুমোদিত বিলম্ব' },
                    { id: 'Official Duty', label: 'অফিশিয়াল ডিউটি' }
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setEditStatus(opt.id)}
                      className={`py-2 px-2.5 rounded-xl text-[11px] font-black border transition ${
                        editStatus === opt.id
                          ? 'bg-[#060D1F] text-[#F7E09A] border-[#D4A843]/60'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {['Present', 'Late', 'Late (Excused)'].includes(editStatus) && (
                  <div>
                    <label className="block text-xs font-black text-slate-700 mb-1.5">
                      প্রবেশের সময় (24h)
                    </label>
                    <input
                      type="time"
                      value={editTime}
                      onChange={(e) => setEditTime(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-black outline-none focus:border-[#060D1F]"
                    />
                  </div>
                )}
              </>
            )}

            <div>
              <label className="block text-xs font-black text-slate-700 mb-1.5">
                {editMode === 'OVERRIDE' ? 'মন্তব্য (ঐচ্ছিক)' : 'কারণ লিখুন (বাধ্যতামূলক)'}
              </label>
              <input
                type="text"
                value={editRemarks}
                onChange={(e) => setEditRemarks(e.target.value)}
                placeholder={
                  editMode === 'OFFICIAL_DUTY'
                    ? 'যেমন: বোর্ড মিটিং বা শিক্ষা অফিসে কাজ'
                    : editMode === 'EXCUSE_LATE'
                      ? 'যেমন: ফোন করে বিলম্বের অনুমতি নেওয়া হয়েছে'
                      : 'যেমন: বায়োমেট্রিক ম্যানুয়াল সমন্বয়'
                }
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
                onClick={handleSaveModal}
                disabled={editSaving}
                className="flex-1 py-3 rounded-xl bg-[#060D1F] text-[#F7E09A] text-xs font-black flex items-center justify-center gap-2 shadow-md"
              >
                {editSaving ? <RefreshCw size={14} className="animate-spin" /> : <Briefcase size={14} />}
                <span>সংরক্ষণ করুন</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeacherAttendanceView;
