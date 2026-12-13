import {
  Activity,
  Award,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Fingerprint,
  Loader2,
  Printer,
  RefreshCw,
  Shield,
  UserCheck,
  UserX,
  XCircle
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { DEFAULT_IMAGE } from '../config/systemConfig';
import { authApi, teacherPortalApi } from '../services/studentApiService';

const MONTHS_BN = [
  'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
  'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'
];
const WEEKDAYS_BN = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];

const getDhakaDate = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Asia/Dhaka'
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
};

const formatPunchTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('bn-BD', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Dhaka'
  }).format(date);
};

const getStatusType = (status) => {
  if (['Present', 'Holiday Duty', 'Official Duty', 'Late (Excused)'].includes(status)) return 'present';
  if (status === 'Absent') return 'absent';
  if (status === 'Late') return 'late';
  if (['Leave', 'Approved Sick Leave', 'Approved Casual Leave'].includes(status)) return 'leave';
  if (status === 'Holiday') return 'holiday';
  return 'unmarked';
};

const getStatusLabel = (status) => ({
  Present: 'উপস্থিত',
  'Holiday Duty': 'ছুটিতে দায়িত্ব',
  'Official Duty': 'অফিসিয়াল ডিউটি',
  'Late (Excused)': 'অনুমোদিত বিলম্ব',
  Late: 'দেরি',
  Leave: 'ছুটি',
  'Approved Sick Leave': 'অনুমোদিত অসুস্থতাজনিত ছুটি',
  'Approved Casual Leave': 'অনুমোদিত নৈমিত্তিক ছুটি',
  Absent: 'অনুপস্থিত',
  Holiday: 'ছুটি',
  Unmarked: 'রেকর্ড নেই'
}[status] || status || 'রেকর্ড নেই');

const getRequestError = (error) =>
  error?.response?.data?.message || error?.message || 'হাজিরার তথ্য লোড করা যায়নি।';

const getSummaryCounts = (summary = {}) => ({
  present: Number(summary.totalPresent || 0),
  absent: Number(summary.totalUnexcusedAbsentCount || 0),
  late: Number(summary.totalLateCount || 0),
  leave: Number(summary.totalLeaveCount || 0) + Number(summary.totalApprovedLeaveCount || 0)
});

const TeacherAttendanceDetailView = () => {
  const { id: teacherId } = useParams();
  const navigate = useNavigate();
  const today = getDhakaDate();
  const todayYear = Number(today.slice(0, 4));
  const todayMonth = Number(today.slice(5, 7));

  const [teacher, setTeacher] = useState(null);
  const [teacherLoading, setTeacherLoading] = useState(true);
  const [teacherError, setTeacherError] = useState('');
  const [activeTab, setActiveTab] = useState('monthly');
  const [month, setMonth] = useState(todayMonth);
  const [year, setYear] = useState(todayYear);
  const [monthlyData, setMonthlyData] = useState(null);
  const [monthlyLoading, setMonthlyLoading] = useState(true);
  const [monthlyError, setMonthlyError] = useState('');
  const [todayData, setTodayData] = useState(null);
  const [yearlyData, setYearlyData] = useState([]);
  const [yearlyLoading, setYearlyLoading] = useState(false);
  const [yearlyError, setYearlyError] = useState('');
  const [loadedYear, setLoadedYear] = useState(null);
  const monthlyRequestId = useRef(0);
  const yearlyRequestId = useRef(0);

  useEffect(() => {
    let active = true;
    setTeacherLoading(true);
    setTeacher(null);
    setTeacherError('');
    const loadTeacher = async () => {
      try {
        const viewer = await authApi.me();
        if (!active) return;

        if (viewer?.role === 'Teacher' && String(viewer._id) === String(teacherId)) {
          setTeacher(viewer);
          return;
        }

        const teacherRecord = await teacherPortalApi.getTeacherById(teacherId);
        if (active) setTeacher(teacherRecord);
      } catch (error) {
        if (active) setTeacherError(getRequestError(error));
      } finally {
        if (active) setTeacherLoading(false);
      }
    };

    loadTeacher();

    return () => { active = false; };
  }, [teacherId]);

  useEffect(() => {
    let active = true;
    teacherPortalApi
      .getMyMonthlyAttendance(todayMonth, todayYear, teacherId)
      .then((data) => {
        if (active) setTodayData(data);
      })
      .catch(() => {
        if (active) setTodayData(null);
      });
    return () => { active = false; };
  }, [teacherId, todayMonth, todayYear]);

  const fetchMonthly = useCallback(async () => {
    const requestId = monthlyRequestId.current + 1;
    monthlyRequestId.current = requestId;
    setMonthlyLoading(true);
    setMonthlyError('');
    try {
      const data = await teacherPortalApi.getMyMonthlyAttendance(month, year, teacherId);
      if (requestId === monthlyRequestId.current) setMonthlyData(data);
    } catch (error) {
      if (requestId === monthlyRequestId.current) {
        setMonthlyData(null);
        setMonthlyError(getRequestError(error));
      }
    } finally {
      if (requestId === monthlyRequestId.current) setMonthlyLoading(false);
    }
  }, [month, year, teacherId]);

  useEffect(() => {
    fetchMonthly();
  }, [fetchMonthly]);

  const fetchYearly = useCallback(async (targetYear = year) => {
    const requestId = yearlyRequestId.current + 1;
    yearlyRequestId.current = requestId;
    setYearlyLoading(true);
    setYearlyError('');
    try {
      const months = new Array(12).fill(null);
      for (const batchStart of [1, 5, 9]) {
        const batch = await Promise.all(
          Array.from({ length: 4 }, (_, index) => {
            const monthNumber = batchStart + index;
            return teacherPortalApi
              .getMyMonthlyAttendance(monthNumber, targetYear, teacherId)
              .then((data) => ({ monthNumber, data }));
          })
        );
        batch.forEach(({ monthNumber, data }) => {
          months[monthNumber - 1] = data;
        });
        if (requestId !== yearlyRequestId.current) return;
      }
      setYearlyData(months);
      setLoadedYear(targetYear);
    } catch (error) {
      if (requestId === yearlyRequestId.current) {
        setYearlyData([]);
        setYearlyError(getRequestError(error));
      }
    } finally {
      if (requestId === yearlyRequestId.current) setYearlyLoading(false);
    }
  }, [teacherId, year]);

  useEffect(() => {
    if (activeTab === 'yearly' && loadedYear !== year) fetchYearly(year);
  }, [activeTab, loadedYear, year, fetchYearly]);

  const monthLogs = monthlyData?.dailyLogs || [];
  const logsByDate = useMemo(
    () => new Map(monthLogs.map((log) => [log.date, log])),
    [monthLogs]
  );
  const daysInMonth = new Date(year, month, 0).getDate();
  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(year, month - 1, 1).getDay();
    const cells = Array.from({ length: firstWeekday }, (_, index) => ({
      key: `empty-${index}`,
      empty: true
    }));
    for (let day = 1; day <= daysInMonth; day += 1) {
      const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const record = logsByDate.get(date);
      cells.push({
        key: date,
        date,
        day,
        record,
        status: record?.isIgnored ? 'Unmarked' : record?.status || 'Unmarked',
        isToday: date === today
      });
    }
    return cells;
  }, [daysInMonth, logsByDate, month, today, year]);

  const counts = getSummaryCounts(monthlyData?.summary);
  const markedCount = counts.present + counts.absent + counts.late + counts.leave;
  const attendanceRate = markedCount
    ? Math.round((counts.present / markedCount) * 100)
    : 0;
  const todayRecord = (todayData?.dailyLogs || []).find((log) => log.date === today);
  const todayStatus = todayRecord?.status || 'Unmarked';
  const yearlySummary = yearlyData.reduce((total, data) => {
    const current = getSummaryCounts(data?.summary);
    total.present += current.present;
    total.absent += current.absent;
    total.late += current.late;
    total.leave += current.leave;
    return total;
  }, { present: 0, absent: 0, late: 0, leave: 0 });
  const yearlyMarked = yearlySummary.present + yearlySummary.absent + yearlySummary.late + yearlySummary.leave;

  const statusStyles = {
    present: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    absent: 'bg-red-50 border-red-200 text-red-900',
    late: 'bg-amber-50 border-amber-200 text-amber-900',
    leave: 'bg-blue-50 border-blue-200 text-blue-900',
    holiday: 'bg-amber-50 border-amber-200 text-amber-900',
    unmarked: 'bg-slate-50 border-slate-200 text-slate-500'
  };
  const statusCodes = {
    present: 'P',
    absent: 'A',
    late: 'L',
    leave: 'LV',
    holiday: 'H',
    unmarked: '—'
  };

  if (teacherLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F0F4FF] font-bangla">
        <Loader2 className="mb-3 animate-spin text-[#060D1F]" size={38} />
        <p className="text-xs font-black text-slate-500">শিক্ষকের তথ্য লোড হচ্ছে...</p>
      </div>
    );
  }

  if (!teacher) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F0F4FF] p-6 text-center font-bangla">
        <div className="w-full max-w-sm space-y-4 rounded-3xl border border-slate-200 bg-white p-7 shadow-lg">
          <p role="alert" className="text-sm font-black text-slate-800">
            {teacherError || monthlyError || 'শিক্ষকের তথ্য পাওয়া যায়নি।'}
          </p>
          <button
            type="button"
            onClick={() => navigate(`/teacher/${teacherId}`)}
            className="rounded-xl bg-[#060D1F] px-5 py-2.5 text-xs font-black text-[#F7E09A]"
          >
            শিক্ষকের প্রোফাইলে ফিরুন
          </button>
        </div>
      </div>
    );
  }

  const recordType = (record) => {
    if (!record) return '—';
    if (record.isManuallyEdited) return 'ম্যানুয়াল সংশোধন';
    if (record.source === 'ZKTeco_Device') return 'বায়োমেট্রিক';
    if (record.source === 'USB_Pendrive_Upload') return 'পেনড্রাইভ';
    if (record.source === 'Auto_Cron_Job') return 'স্বয়ংক্রিয়';
    return record.source || '—';
  };

  return (
    <div className="min-h-screen bg-[#F0F4FF] pb-20 font-bangla text-slate-800">
      <style>{`
        @media print {
          .teacher-attendance-no-print { display: none !important; }
          .teacher-attendance-print { background: white !important; padding: 0 !important; }
          .teacher-attendance-print-card { break-inside: avoid; box-shadow: none !important; }
        }
      `}</style>
      <header className="teacher-attendance-no-print sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => navigate(`/teacher/${teacherId}`)}
              className="shrink-0 rounded-xl bg-slate-100 p-2.5 text-slate-700 transition hover:bg-slate-200"
              aria-label="শিক্ষকের প্রোফাইলে ফিরুন"
            >
              <ChevronLeft size={20} />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-black text-slate-900 sm:text-base">
                {teacher.fullNameBng || teacher.fullNameEng} — হাজিরা বিবরণী
              </h1>
              <p className="truncate text-[11px] font-bold text-slate-400">
                {teacher.designationBng || teacher.designation || 'শিক্ষক'} · ID: {teacher.teacherCode || teacherId}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex shrink-0 items-center gap-1.5 rounded-xl bg-[#060D1F] px-3.5 py-2 text-xs font-black text-[#F7E09A]"
          >
            <Printer size={14} />
            <span className="hidden sm:inline">প্রিন্ট (A4)</span>
          </button>
        </div>
      </header>

      <main className="teacher-attendance-print mx-auto max-w-6xl space-y-6 px-4 pt-6 lg:px-8">
        <section className="teacher-attendance-print-card relative overflow-hidden rounded-[28px] border border-[#D4A843]/25 p-5 text-white shadow-xl lg:p-7"
          style={{ background: 'linear-gradient(135deg, #060D1F 0%, #0F1D3C 55%, #0E3B2E 100%)' }}>
          <div className="relative z-10 flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
            <div className="flex items-center gap-4">
              <img
                src={teacher.profilePicture?.url || DEFAULT_IMAGE}
                alt={teacher.fullNameEng || teacher.fullNameBng}
                className="h-16 w-16 shrink-0 rounded-2xl border-2 border-[#D4A843]/60 object-cover shadow-lg lg:h-20 lg:w-20"
              />
              <div>
                <span className="rounded-full border border-[#D4A843]/40 bg-[#D4A843]/20 px-2.5 py-0.5 text-[10px] font-black text-[#F7E09A]">
                  {teacher.designationBng || teacher.designation || 'শিক্ষক'}
                </span>
                <h2 className="mt-1 text-xl font-black text-white lg:text-2xl">
                  {teacher.fullNameBng || teacher.fullNameEng}
                </h2>
                {teacher.fullNameEng && (
                  <p className="text-xs font-bold text-slate-300">{teacher.fullNameEng}</p>
                )}
              </div>
            </div>
            <div className={`rounded-2xl border p-4 ${
              getStatusType(todayStatus) === 'present'
                ? 'border-emerald-400/40 bg-emerald-500/20'
                : todayStatus === 'Absent'
                  ? 'border-red-400/40 bg-red-500/20'
                  : 'border-white/20 bg-white/10'
            }`}>
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-300">আজকের হাজিরা ({today})</p>
              <p className="mt-1 text-base font-black text-white">{getStatusLabel(todayStatus)}</p>
              {todayRecord?.punchTime && (
                <p className="mt-0.5 flex items-center gap-1 text-[11px] font-bold text-emerald-200">
                  <Fingerprint size={12} /> পাঞ্চ: {formatPunchTime(todayRecord.punchTime)}
                </p>
              )}
            </div>
          </div>
        </section>

        <section className="teacher-attendance-no-print flex flex-col justify-between gap-3 rounded-[24px] border border-slate-200/80 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('monthly')}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black ${
                activeTab === 'monthly' ? 'bg-[#060D1F] text-[#F7E09A]' : 'bg-slate-100 text-slate-600'
              }`}
            >
              <CalendarDays size={15} /> মাসিক ক্যালেন্ডার ও লগ
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('yearly')}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black ${
                activeTab === 'yearly' ? 'bg-[#060D1F] text-[#F7E09A]' : 'bg-slate-100 text-slate-600'
              }`}
            >
              <Award size={15} /> বার্ষিক সারাংশ
            </button>
          </div>
          <div className="flex items-center gap-2">
            {activeTab === 'monthly' && (
              <select
                aria-label="হাজিরার মাস"
                value={month}
                onChange={(event) => setMonth(Number(event.target.value))}
                className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-black"
              >
                {MONTHS_BN.map((name, index) => (
                  <option key={name} value={index + 1}>{name}</option>
                ))}
              </select>
            )}
            <select
              aria-label="হাজিরার বছর"
              value={year}
              onChange={(event) => setYear(Number(event.target.value))}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-black"
            >
              {[todayYear - 2, todayYear - 1, todayYear, todayYear + 1].map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => activeTab === 'monthly' ? fetchMonthly() : fetchYearly(year)}
              className="rounded-xl bg-slate-100 p-2.5 text-slate-700 hover:bg-slate-200"
              aria-label="হাজিরা রিফ্রেশ করুন"
            >
              <RefreshCw size={16} className={monthlyLoading || yearlyLoading ? 'animate-spin' : ''} />
            </button>
          </div>
        </section>

        {activeTab === 'monthly' && (
          <section className="space-y-5">
            {monthlyError && (
              <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700">
                {monthlyError}
              </p>
            )}
            <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
              {[
                ['মোট উপস্থিত', counts.present, CheckCircle2, 'border-emerald-200/80'],
                ['মোট অনুপস্থিত', counts.absent, XCircle, 'border-red-200/80'],
                ['মোট দেরি', counts.late, Clock, 'border-amber-200/80'],
                ['মোট ছুটি', counts.leave, Shield, 'border-blue-200/80']
              ].map(([label, value, Icon, borderColor]) => (
                <div key={label} className={`rounded-2xl border bg-white p-4 shadow-sm ${borderColor}`}>
                  <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
                    <Icon size={14} /> {label}
                  </p>
                  <p className="mt-1 text-2xl font-black text-slate-800">
                    {monthlyLoading ? '…' : value} <span className="text-xs font-bold text-slate-400">দিন</span>
                  </p>
                </div>
              ))}
            </div>

            <div className="teacher-attendance-print-card rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-sm lg:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-black text-slate-900">{MONTHS_BN[month - 1]} {year} — দৈনিক হাজিরা ক্যালেন্ডার</h3>
                <div className="flex flex-wrap gap-3 text-[10px] font-black text-slate-500">
                  <span>● উপস্থিত</span><span className="text-red-600">● অনুপস্থিত</span>
                  <span className="text-amber-600">● দেরি</span><span className="text-blue-600">● ছুটি</span>
                </div>
              </div>
              {monthlyLoading ? (
                <div className="py-16 text-center text-xs font-black text-slate-400">
                  <Loader2 size={24} className="mx-auto mb-2 animate-spin" /> ক্যালেন্ডার লোড হচ্ছে...
                </div>
              ) : (
                <>
                  <div className="mb-2 grid grid-cols-7 gap-1.5 sm:gap-2">
                    {WEEKDAYS_BN.map((weekday) => (
                      <div key={weekday} className="py-1 text-center text-[11px] font-black text-slate-400">{weekday}</div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                    {calendarCells.map((cell) => {
                      if (cell.empty) return <div key={cell.key} className="h-16 rounded-2xl bg-slate-50/40 sm:h-20" />;
                      const type = getStatusType(cell.status);
                      return (
                        <div
                          key={cell.key}
                          className={`flex h-16 flex-col justify-between rounded-2xl border p-2 sm:h-20 ${statusStyles[type]} ${
                            cell.isToday ? 'ring-2 ring-[#060D1F] ring-offset-1' : ''
                          }`}
                          title={getStatusLabel(cell.status)}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black">{cell.day}</span>
                            <span className="rounded-md bg-white/70 px-1.5 py-0.5 text-[9px] font-black">{statusCodes[type]}</span>
                          </div>
                          <p className="truncate text-[9px] font-bold opacity-80">
                            {cell.record?.punchTime ? formatPunchTime(cell.record.punchTime) : getStatusLabel(cell.status)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            <div className="teacher-attendance-print-card overflow-hidden rounded-[28px] border border-slate-200/80 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <h3 className="text-sm font-black text-slate-900">বিস্তারিত দৈনিক হাজিরা লগ</h3>
                <span className="text-[11px] font-bold text-slate-400">{monthLogs.length} টি রেকর্ড</span>
              </div>
              <div className="max-h-96 overflow-x-auto overflow-y-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-[10px] font-black text-slate-500">
                    <tr>
                      <th className="py-3 pl-5 pr-3">তারিখ</th>
                      <th className="px-3 py-3">অবস্থা</th>
                      <th className="px-3 py-3">পাঞ্চ সময়</th>
                      <th className="py-3 pl-3 pr-5 text-right">উৎস</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {monthLogs.length === 0 ? (
                      <tr><td colSpan={4} className="py-10 text-center font-bold text-slate-400">এই মাসে কোনো হাজিরা রেকর্ড নেই</td></tr>
                    ) : [...monthLogs].sort((a, b) => b.date.localeCompare(a.date)).map((record) => (
                      <tr key={record._id || record.date} className="hover:bg-slate-50/80">
                        <td className="py-2.5 pl-5 pr-3 font-mono font-bold text-slate-700">{record.date}</td>
                        <td className="px-3 py-2.5">
                          <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black ${statusStyles[getStatusType(record.status)]}`}>
                            {getStatusLabel(record.status)}
                            {record.isIgnored ? ' (উপেক্ষিত)' : ''}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-bold text-slate-700">{formatPunchTime(record.punchTime)}</td>
                        <td className="py-2.5 pl-3 pr-5 text-right text-[10px] font-bold text-slate-400">
                          {recordType(record)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {activeTab === 'yearly' && (
          <section className="space-y-5">
            {yearlyError && (
              <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700">{yearlyError}</p>
            )}
            {yearlyLoading ? (
              <div className="rounded-[28px] border border-slate-200 bg-white p-16 text-center">
                <Loader2 size={28} className="mx-auto mb-2 animate-spin text-[#060D1F]" />
                <p className="text-xs font-black text-slate-500">{year} সালের ১২ মাসের হাজিরা লোড হচ্ছে...</p>
              </div>
            ) : yearlyData.length > 0 ? (
              <>
                <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
                  {[
                    ['বার্ষিক উপস্থিত', yearlySummary.present, UserCheck, 'text-emerald-700'],
                    ['বার্ষিক অনুপস্থিত', yearlySummary.absent, UserX, 'text-red-600'],
                    ['বার্ষিক দেরি', yearlySummary.late, Clock, 'text-amber-700'],
                    ['বার্ষিক ছুটি', yearlySummary.leave, Shield, 'text-blue-700']
                  ].map(([label, value, Icon, color]) => (
                    <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500"><Icon size={14} /> {label}</p>
                      <p className={`mt-1 text-2xl font-black ${color}`}>{value} দিন</p>
                    </div>
                  ))}
                </div>
                <div className="rounded-2xl border border-[#D4A843]/40 bg-[#060D1F] p-4 text-white">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
                    <Activity size={14} className="text-[#D4A843]" /> বার্ষিক উপস্থিতির হার
                  </p>
                  <p className="mt-1 text-2xl font-black text-[#F7E09A]">
                    {yearlyMarked ? Math.round((yearlySummary.present / yearlyMarked) * 100) : 0}%
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {yearlyData.map((data, index) => {
                    const monthCounts = getSummaryCounts(data?.summary);
                    const total = monthCounts.present + monthCounts.absent + monthCounts.late + monthCounts.leave;
                    const rate = total ? Math.round((monthCounts.present / total) * 100) : 0;
                    return (
                      <button
                        key={index}
                        type="button"
                        onClick={() => {
                          setMonth(index + 1);
                          setActiveTab('monthly');
                        }}
                        className="rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-sm transition hover:border-[#060D1F]"
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-sm font-black text-slate-900">{MONTHS_BN[index]}</span>
                          <span className={`text-xs font-black ${total ? 'text-emerald-700' : 'text-slate-400'}`}>
                            {total ? `${rate}%` : '—'}
                          </span>
                        </div>
                        <div className="mb-2.5 h-2 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400" style={{ width: `${rate}%` }} />
                        </div>
                        <div className="flex items-center justify-between text-[10px] font-bold">
                          <span className="text-emerald-700">উপস্থিত {monthCounts.present}</span>
                          <span className="text-red-600">অনুপস্থিত {monthCounts.absent}</span>
                          <span className="text-amber-700">দেরি {monthCounts.late}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : !yearlyError ? (
              <div className="rounded-[28px] border border-slate-200 bg-white p-12 text-center text-xs font-bold text-slate-400">
                এই বছরের হাজিরার তথ্য নেই।
              </div>
            ) : null}
          </section>
        )}
      </main>
    </div>
  );
};

export default TeacherAttendanceDetailView;
