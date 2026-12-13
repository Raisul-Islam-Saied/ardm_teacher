import {
    Award,
    Calendar,
    CalendarOff,
    CheckCircle2,
    Crown,
    FileUp,
    Lock,
    Medal,
    RefreshCw,
    Search,
    ShieldCheck,
    Sparkles,
    Trophy,
    Upload,
    Wrench
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CLASS_ORDER } from '../../config/systemConfig';
import { extractApiErrorMessage } from '../../services/axiosClient';
import { studentAttendanceApi } from '../../services/studentApiService';

const MONTHS_BN = [
  'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
  'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'
];

const ALL_CLASSES = Object.keys(CLASS_ORDER);

const getDhakaToday = () => {
  const now = new Date();
  const dhaka = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Dhaka' }));
  const y = dhaka.getFullYear();
  const m = String(dhaka.getMonth() + 1).padStart(2, '0');
  const d = String(dhaka.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/* ============================================================================
   1. MONTHLY REGISTER TAB (31-DAY MATRIX)
============================================================================ */
export const MonthlyRegisterTab = ({ isAdmin, canViewAllClasses, defaultClass, showToast }) => {
  const today = new Date();
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [year, setYear] = useState(today.getFullYear());
  const [classBn, setClassBn] = useState(isAdmin || !defaultClass ? 'All' : defaultClass);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);

  const loadMonthly = async () => {
    setLoading(true);
    try {
      const params = { month, year };
      if (classBn && classBn !== 'All') params.classBn = classBn;
      const res = await studentAttendanceApi.getMonthly(params);
      setData(res);
    } catch (err) {
      showToast?.(extractApiErrorMessage(err, 'মাসিক হাজিরা লোড করা যায়নি'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMonthly();
  }, [month, year, classBn]);

  const filteredRecords = useMemo(() => {
    const rows = data?.records || [];
    if (!search.trim()) return rows;
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        String(r.fullNameBng || '').toLowerCase().includes(q) ||
        String(r.studentCode || '').toLowerCase().includes(q) ||
        String(r.roll || '').includes(q)
    );
  }, [data, search]);

  const days = useMemo(() => {
    const first = data?.records?.[0]?.daily || [];
    return first.map((d) => ({
      date: d.date,
      dayNum: Number(d.date.split('-')[2])
    }));
  }, [data]);

  const renderCell = (status) => {
    if (status === 'Present') {
      return (
        <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-emerald-100 text-emerald-800 text-[10px] font-black border border-emerald-200/80">
          P
        </span>
      );
    }
    if (status === 'Absent') {
      return (
        <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-red-100 text-red-700 text-[10px] font-black border border-red-200/80">
          A
        </span>
      );
    }
    if (status === 'Holiday') {
      return (
        <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-amber-50 text-amber-600 text-[10px] font-black border border-amber-200/60">
          H
        </span>
      );
    }
    return (
      <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-slate-50 text-slate-300 text-[10px] font-black">
        ·
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Controls Bar */}
      <div className="bg-white rounded-[24px] p-4 lg:p-5 border border-slate-200/70 shadow-sm flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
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

          {canViewAllClasses && (
            <select
              value={classBn}
              onChange={(e) => setClassBn(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black text-slate-800 outline-none focus:border-[#060D1F]"
            >
              <option value="All">সকল শ্রেণি</option>
              {ALL_CLASSES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 lg:w-64">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="নাম, রোল বা আইডি খুঁজুন..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold outline-none focus:bg-white focus:border-[#060D1F]"
            />
          </div>
          <button
            type="button"
            onClick={loadMonthly}
            disabled={loading}
            className="p-2.5 rounded-xl bg-[#060D1F] text-[#F7E09A] active:scale-95 transition"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Legend & Month Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-black">
          <span className="px-3 py-1 rounded-full bg-white border border-slate-200 text-slate-700">
            মোট শিক্ষার্থী: {filteredRecords.length}
          </span>
          <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700">
            কর্মদিবস: {data?.workingDays ?? 0} দিন
          </span>
          <span className="px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700">
            ছুটি: {data?.holidayDays ?? 0} দিন
          </span>
        </div>
        <div className="flex items-center gap-3 text-[10px] font-black text-slate-500">
          <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-emerald-500 inline-block" /> P = উপস্থিত</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-red-500 inline-block" /> A = অনুপস্থিত</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-amber-400 inline-block" /> H = ছুটি</span>
        </div>
      </div>

      {/* Matrix Table */}
      <div className="bg-white rounded-[28px] border border-slate-200/80 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-16 text-center text-slate-400 text-xs font-black">মাসিক খাতা লোড হচ্ছে...</div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-16 text-center text-slate-400 text-xs font-black">কোনো শিক্ষার্থীর তথ্য পাওয়া যায়নি</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#060D1F] text-white text-[10px] font-black">
                  <th className="sticky left-0 z-20 bg-[#060D1F] py-3.5 pl-4 pr-3 min-w-[180px] border-r border-white/10">
                    শিক্ষার্থী (রোল ও শ্রেণি)
                  </th>
                  {days.map((d) => (
                    <th key={d.date} className="py-3.5 px-1 text-center min-w-[30px] text-[#F7E09A]">
                      {d.dayNum}
                    </th>
                  ))}
                  <th className="py-3.5 px-2.5 text-center bg-emerald-950/80 text-emerald-300">P</th>
                  <th className="py-3.5 px-2.5 text-center bg-red-950/80 text-red-300">A</th>
                  <th className="py-3.5 px-3 text-center bg-[#0F1D3C] text-[#D4A843]">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredRecords.map((row) => {
                  const totalMarked = row.present + row.absent;
                  const pct = totalMarked > 0 ? Math.round((row.present / totalMarked) * 100) : 0;
                  return (
                    <tr key={row.studentId} className="hover:bg-slate-50/90 transition">
                      <td className="sticky left-0 z-10 bg-white py-2.5 pl-4 pr-3 border-r border-slate-100 shadow-[4px_0_8px_rgba(0,0,0,0.02)]">
                        <p className="font-black text-slate-800 truncate max-w-[170px]">{row.fullNameBng}</p>
                        <p className="text-[10px] font-bold text-slate-400">
                          {row.classBn} · রোল {row.roll}
                        </p>
                      </td>
                      {(row.daily || []).map((cell) => (
                        <td key={cell.date} className="py-2 px-0.5 text-center" title={`${cell.date}: ${cell.status}`}>
                          {renderCell(cell.status)}
                        </td>
                      ))}
                      <td className="py-2.5 px-2.5 text-center font-black text-emerald-700 bg-emerald-50/40">
                        {row.present}
                      </td>
                      <td className="py-2.5 px-2.5 text-center font-black text-red-600 bg-red-50/40">
                        {row.absent}
                      </td>
                      <td className="py-2.5 px-3 text-center font-black text-slate-800 bg-slate-50/60">
                        {pct}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
   2. RANGE REPORT & BEST ATTENDANCE AWARDS TAB
============================================================================ */
export const RangeReportAwardsTab = ({ isAdmin, canViewAllClasses, defaultClass, showToast }) => {
  const todayStr = getDhakaToday();
  const monthStartStr = `${todayStr.slice(0, 7)}-01`;

  const [startDate, setStartDate] = useState(monthStartStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [classBn, setClassBn] = useState(isAdmin || !defaultClass ? 'All' : defaultClass);
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState(null);

  const loadReport = async () => {
    if (!startDate || !endDate) return;
    setLoading(true);
    try {
      const params = { startDate, endDate, awardLimit: 10 };
      if (classBn && classBn !== 'All') params.classBn = classBn;
      const res = await studentAttendanceApi.getRangeReport(params);
      setReport(res);
    } catch (err) {
      showToast?.(extractApiErrorMessage(err, 'রেঞ্জ রিপোর্ট লোড করা যায়নি'), 'error');
      setReport(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, []);

  const topThree = (report?.awards || []).slice(0, 3);
  const allRows = report?.records || [];

  return (
    <div className="space-y-6">
      {/* Filter Card */}
      <div className="bg-white rounded-[24px] p-4 lg:p-5 border border-slate-200/70 shadow-sm flex flex-col lg:flex-row gap-3 items-stretch lg:items-end justify-between">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
          <div>
            <label className="block text-[10px] font-black text-slate-500 mb-1">শুরুর তারিখ</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none focus:border-[#060D1F]"
            />
          </div>
          <div>
            <label className="block text-[10px] font-black text-slate-500 mb-1">শেষ তারিখ</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none focus:border-[#060D1F]"
            />
          </div>
          {canViewAllClasses && (
            <div>
              <label className="block text-[10px] font-black text-slate-500 mb-1">শ্রেণি</label>
              <select
                value={classBn}
                onChange={(e) => setClassBn(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none focus:border-[#060D1F]"
              >
                <option value="All">সকল শ্রেণি</option>
                {ALL_CLASSES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={loadReport}
          disabled={loading}
          className="px-5 py-2.5 rounded-xl bg-[#060D1F] hover:bg-[#0F1D3C] text-[#F7E09A] border border-[#D4A843]/50 text-xs font-black flex items-center justify-center gap-2 shadow-md active:scale-95 transition"
        >
          {loading ? <RefreshCw size={15} className="animate-spin" /> : <Sparkles size={15} />}
          <span>রিপোর্ট তৈরি করুন</span>
        </button>
      </div>

      {/* Top 3 Attendance Awards Podium */}
      {topThree.length > 0 && (
        <div
          className="rounded-[28px] p-5 lg:p-7 text-white shadow-xl border border-[#D4A843]/30"
          style={{ background: 'linear-gradient(135deg, #060D1F 0%, #0F1D3C 60%, #1E293B 100%)' }}
        >
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#D4A843]/20 text-[#F7E09A] flex items-center justify-center border border-[#D4A843]/40">
                <Trophy size={20} />
              </div>
              <div>
                <h3 className="text-base lg:text-lg font-black text-white">সর্বোচ্চ উপস্থিতি সম্মাননা (Top Performers)</h3>
                <p className="text-[11px] font-semibold text-slate-300">
                  {startDate} থেকে {endDate} সময়কালের সেরা নিয়মিত শিক্ষার্থী
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {topThree.map((st, idx) => {
              const badgeColors = [
                'from-amber-400 to-yellow-600 text-[#060D1F]',
                'from-slate-200 to-slate-400 text-slate-900',
                'from-orange-400 to-amber-700 text-white'
              ];
              return (
                <div
                  key={st.studentId}
                  className={`rounded-2xl p-4 border backdrop-blur-md flex items-center gap-3.5 ${
                    idx === 0
                      ? 'bg-[#D4A843]/15 border-[#D4A843]/60 shadow-[0_10px_30px_rgba(212,168,67,0.18)]'
                      : 'bg-white/5 border-white/10'
                  }`}
                >
                  <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${badgeColors[idx]} flex items-center justify-center font-black text-base shrink-0 shadow-md`}>
                    {idx === 0 ? <Crown size={20} /> : <Medal size={20} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-black uppercase tracking-wider text-[#F7E09A]">
                      #{idx + 1} স্থান · {st.classBn} (রোল {st.roll})
                    </p>
                    <p className="text-sm font-black text-white truncate">{st.fullNameBng}</p>
                    <div className="flex items-center gap-2 mt-1 text-[11px] font-bold">
                      <span className="text-emerald-400">{st.attendancePercentage}%</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-300">{st.present}/{st.workingDays} দিন</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Class Summary Strip */}
      {(report?.classSummary || []).length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {report.classSummary.map((cls) => (
            <div key={cls.classBn} className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-black text-slate-800">{cls.classBn}</span>
                <span className="text-xs font-black text-emerald-700">{cls.averageAttendancePercentage}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden mb-2">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400"
                  style={{ width: `${Math.min(100, cls.averageAttendancePercentage)}%` }}
                />
              </div>
              <p className="text-[10px] font-bold text-slate-400">
                কর্মদিবস: {cls.workingDays} · বন্ধ: {cls.closedDays}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Full Ranked Table */}
      <div className="bg-white rounded-[28px] border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/80 text-[10px] font-black uppercase tracking-wider text-slate-500">
                <th className="py-3.5 pl-5 pr-3">র‍্যাংক</th>
                <th className="py-3.5 px-3">শিক্ষার্থী</th>
                <th className="py-3.5 px-3 text-center">কর্মদিবস</th>
                <th className="py-3.5 px-3 text-center">উপস্থিত</th>
                <th className="py-3.5 px-3 text-center">অনুপস্থিত</th>
                <th className="py-3.5 pr-5 pl-3 text-right">উপস্থিতির হার</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {allRows.map((row) => (
                <tr key={row.studentId} className="hover:bg-slate-50/80 transition">
                  <td className="py-3 pl-5 pr-3 font-black text-slate-500">#{row.rankOverall}</td>
                  <td className="py-3 px-3">
                    <p className="font-black text-slate-800">{row.fullNameBng}</p>
                    <p className="text-[10px] font-bold text-slate-400">
                      {row.classBn} · রোল {row.roll} · ID: {row.studentCode}
                    </p>
                  </td>
                  <td className="py-3 px-3 text-center font-black text-slate-700">{row.workingDays}</td>
                  <td className="py-3 px-3 text-center font-black text-emerald-700">{row.present}</td>
                  <td className="py-3 px-3 text-center font-black text-red-600">{row.absent}</td>
                  <td className="py-3 pr-5 pl-3 text-right">
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-black ${
                        row.attendancePercentage >= 80
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : row.attendancePercentage >= 60
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-red-50 text-red-700 border border-red-200'
                      }`}
                    >
                      {row.attendancePercentage}%
                    </span>
                  </td>
                </tr>
              ))}
              {!loading && allRows.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-14 text-center text-slate-400 font-bold">
                    এই তারিখ সীমার মধ্যে কোনো রিপোর্ট পাওয়া যায়নি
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

/* ============================================================================
   3. OPERATIONS CENTER (USB UPLOAD, WORKING DAY LOCK, HOLIDAY, RECONCILE)
============================================================================ */
export const OperationsToolsTab = ({ isAdmin, defaultClass, showToast, onActionComplete }) => {
  const todayStr = getDhakaToday();

  // USB Upload state
  const [usbFile, setUsbFile] = useState(null);
  const [rawLogsText, setRawLogsText] = useState('');
  const [usbUploading, setUsbUploading] = useState(false);
  const [usbResult, setUsbResult] = useState(null);

  // Class Working Day Override state
  const [wdDate, setWdDate] = useState(todayStr);
  const [wdClass, setWdClass] = useState(isAdmin ? ALL_CLASSES[0] : defaultClass);
  const [wdStatus, setWdStatus] = useState('CLOSED');
  const [wdReason, setWdReason] = useState('');
  const [wdSaving, setWdSaving] = useState(false);

  // Reconcile & Holiday state
  const [recDate, setRecDate] = useState(todayStr);
  const [recForce, setRecForce] = useState(false);
  const [reconciling, setReconciling] = useState(false);

  const [holDate, setHolDate] = useState(todayStr);
  const [holTitle, setHolTitle] = useState('');
  const [holIsHoliday, setHolIsHoliday] = useState(true);
  const [holSaving, setHolSaving] = useState(false);

  const handleUsbUpload = async () => {
    if (!usbFile && !rawLogsText.trim()) {
      showToast?.('পেনড্রাইভ ফাইল (.dat/.txt) বা লগ টেক্সট দিন', 'error');
      return;
    }
    setUsbUploading(true);
    try {
      const res = await studentAttendanceApi.uploadUsb({ file: usbFile, rawLogsText });
      setUsbResult(res.data);
      setUsbFile(null);
      setRawLogsText('');
      showToast?.(res.message || 'USB লগ সফলভাবে ইমপোর্ট হয়েছে!', 'success');
      onActionComplete?.();
    } catch (err) {
      showToast?.(extractApiErrorMessage(err, 'USB আপলোড ব্যর্থ হয়েছে'), 'error');
    } finally {
      setUsbUploading(false);
    }
  };

  const handleSaveWorkingDay = async () => {
    setWdSaving(true);
    try {
      const res = await studentAttendanceApi.setClassWorkingDay({
        date: wdDate,
        classBn: wdClass,
        status: wdStatus,
        reason: wdReason
      });
      showToast?.(res.message || 'ক্লাস স্ট্যাটাস আপডেট হয়েছে!', 'success');
      setWdReason('');
      onActionComplete?.();
    } catch (err) {
      showToast?.(extractApiErrorMessage(err, 'স্ট্যাটাস আপডেট ব্যর্থ হয়েছে'), 'error');
    } finally {
      setWdSaving(false);
    }
  };

  const handleReconcile = async () => {
    setReconciling(true);
    try {
      const res = await studentAttendanceApi.reconcile({ date: recDate, force: recForce });
      showToast?.(`রিকনসাইল সম্পন্ন (${res.data?.action || 'OK'} · ${res.data?.reconciled ?? 0} রেকর্ড)`, 'success');
      onActionComplete?.();
    } catch (err) {
      showToast?.(extractApiErrorMessage(err, 'রিকনসাইল ব্যর্থ হয়েছে'), 'error');
    } finally {
      setReconciling(false);
    }
  };

  const handleSaveHoliday = async () => {
    if (!holTitle.trim()) {
      showToast?.('ছুটি বা বিশেষ দিনের শিরোনাম লিখুন', 'error');
      return;
    }
    setHolSaving(true);
    try {
      const res = await studentAttendanceApi.setSpecialDate({
        date: holDate,
        title: holTitle.trim(),
        isHoliday: holIsHoliday
      });
      showToast?.(res.message || 'বিশেষ দিন সংরক্ষিত হয়েছে!', 'success');
      setHolTitle('');
      onActionComplete?.();
    } catch (err) {
      showToast?.(extractApiErrorMessage(err, 'বিশেষ দিন সেভ করা যায়নি'), 'error');
    } finally {
      setHolSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* 1. USB Pendrive Upload (Admin Only) */}
      {isAdmin && (
        <div className="bg-white rounded-[28px] p-5 lg:p-6 border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#060D1F] to-indigo-900 text-[#F7E09A] flex items-center justify-center shadow-md">
              <FileUp size={20} />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">ZKTeco USB পেনড্রাইভ লগ আপলোড</h3>
              <p className="text-[11px] font-semibold text-slate-500">নেট বন্ধ থাকলে মেশিনের .dat / .txt ফাইল সরাসরি আপলোড করুন</p>
            </div>
          </div>

          <label className="block border-2 border-dashed border-slate-200 hover:border-[#060D1F] rounded-2xl p-5 text-center cursor-pointer bg-slate-50/70 transition">
            <Upload size={24} className="mx-auto text-slate-400 mb-2" />
            <p className="text-xs font-black text-slate-700">
              {usbFile ? usbFile.name : 'ফাইল সিলেক্ট করুন (.dat, .txt, .csv)'}
            </p>
            <p className="text-[10px] font-semibold text-slate-400 mt-0.5">সর্বোচ্চ ১০ MB (১০+ দিনের লগ সাপোর্ট করে)</p>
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

          {usbResult && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 size={16} />
              <span>ইমপোর্ট: {usbResult.imported}টি · স্কিপ: {usbResult.skipped}টি · তারিখ: {(usbResult.affectedDates || []).length} দিন</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleUsbUpload}
            disabled={usbUploading}
            className="w-full py-3 rounded-xl bg-[#060D1F] hover:bg-[#0F1D3C] text-[#F7E09A] text-xs font-black flex items-center justify-center gap-2 shadow-md active:scale-95 transition disabled:opacity-60"
          >
            {usbUploading ? <RefreshCw size={15} className="animate-spin" /> : <Upload size={15} />}
            <span>{usbUploading ? 'প্রসেস হচ্ছে...' : 'লগ আপলোড ও সিঙ্ক করুন'}</span>
          </button>
        </div>
      )}

      {/* 2. Class Working Day Lock / Override */}
      <div className="bg-white rounded-[28px] p-5 lg:p-6 border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-700 text-white flex items-center justify-center shadow-md">
            <Lock size={20} />
          </div>
          <div>
            <h3 className="text-base font-black text-slate-900">ক্লাস Working Day লক / ওভাররাইড</h3>
            <p className="text-[11px] font-semibold text-slate-500">পরীক্ষা বা বিশেষ কারণে নির্দিষ্ট শ্রেণি WORKING বা CLOSED ঘোষণা করুন</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] font-black text-slate-500 mb-1">তারিখ</label>
            <input
              type="date"
              value={wdDate}
              onChange={(e) => setWdDate(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-black text-slate-500 mb-1">শ্রেণি</label>
            <select
              value={wdClass}
              disabled={!isAdmin}
              onChange={(e) => setWdClass(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none disabled:opacity-70"
            >
              {ALL_CLASSES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {[
            { id: 'WORKING', label: 'ক্লাস চালু (WORKING)' },
            { id: 'CLOSED', label: 'ক্লাস বন্ধ (CLOSED)' },
            { id: 'HOLIDAY', label: 'ছুটি (HOLIDAY)' }
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setWdStatus(opt.id)}
              className={`py-2.5 px-2 rounded-xl text-[11px] font-black border transition ${
                wdStatus === opt.id
                  ? 'bg-[#060D1F] text-[#F7E09A] border-[#D4A843]/60 shadow-sm'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={wdReason}
          onChange={(e) => setWdReason(e.target.value)}
          placeholder="কারণ লিখুন (যেমন: প্রবল বৃষ্টি বা অভ্যন্তরীণ পরীক্ষা)..."
          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold outline-none focus:bg-white focus:border-[#060D1F]"
        />

        <button
          type="button"
          onClick={handleSaveWorkingDay}
          disabled={wdSaving}
          className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black flex items-center justify-center gap-2 shadow-md active:scale-95 transition"
        >
          {wdSaving ? <RefreshCw size={15} className="animate-spin" /> : <ShieldCheck size={15} />}
          <span>ক্লাস স্ট্যাটাস সংরক্ষণ করুন</span>
        </button>
      </div>

      {/* 3. Special Holiday / Open Day Declaration (Admin Only) */}
      {isAdmin && (
        <div className="bg-white rounded-[28px] p-5 lg:p-6 border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-rose-600 to-pink-800 text-white flex items-center justify-center shadow-md">
              <CalendarOff size={20} />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">জরুরি ছুটি / বিশেষ খোলা দিন ঘোষণা</h3>
              <p className="text-[11px] font-semibold text-slate-500">শিক্ষার্থী ও শিক্ষক উভয়ের ক্যালেন্ডারে তাৎক্ষণিক কার্যকর হবে</p>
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
                className={`py-1.5 rounded-lg text-[11px] font-black transition ${holIsHoliday ? 'bg-rose-600 text-white shadow-sm' : 'text-slate-600'}`}
              >
                ঘোষিত ছুটি
              </button>
              <button
                type="button"
                onClick={() => setHolIsHoliday(false)}
                className={`py-1.5 rounded-lg text-[11px] font-black transition ${!holIsHoliday ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600'}`}
              >
                খোলা কর্মদিবস
              </button>
            </div>
          </div>

          <input
            type="text"
            value={holTitle}
            onChange={(e) => setHolTitle(e.target.value)}
            placeholder="শিরোনাম (যেমন: শবে বরাত / ঈদুল ফিতর / বিশেষ ক্লাস)..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold outline-none focus:bg-white focus:border-[#060D1F]"
          />

          <button
            type="button"
            onClick={handleSaveHoliday}
            disabled={holSaving}
            className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black flex items-center justify-center gap-2 shadow-md active:scale-95 transition"
          >
            {holSaving ? <RefreshCw size={15} className="animate-spin" /> : <Calendar size={15} />}
            <span>বিশেষ দিন সংরক্ষণ করুন</span>
          </button>
        </div>
      )}

      {/* 4. Manual Reconcile Engine (Admin Only) */}
      {isAdmin && (
        <div className="bg-white rounded-[28px] p-5 lg:p-6 border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-800 text-white flex items-center justify-center shadow-md">
              <Wrench size={20} />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">ম্যানুয়াল রিকনসাইল ইঞ্জিন (Auto-Heal)</h3>
              <p className="text-[11px] font-semibold text-slate-500">যেকোনো তারিখের Absent ও Working Day হিসাব পুনরায় মিলিয়ে নিন</p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <input
              type="date"
              value={recDate}
              onChange={(e) => setRecDate(e.target.value)}
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none"
            />
            <label className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={recForce}
                onChange={(e) => setRecForce(e.target.checked)}
                className="accent-[#060D1F]"
              />
              <span>Force Reconcile</span>
            </label>
          </div>

          <button
            type="button"
            onClick={handleReconcile}
            disabled={reconciling}
            className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black flex items-center justify-center gap-2 shadow-md active:scale-95 transition"
          >
            {reconciling ? <RefreshCw size={15} className="animate-spin" /> : <Award size={15} />}
            <span>{reconciling ? 'রিকনসাইল চলছে...' : 'রিকনসাইল চালান'}</span>
          </button>
        </div>
      )}
    </div>
  );
};