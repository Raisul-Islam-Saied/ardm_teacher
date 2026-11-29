import {
    Activity,
    Award,
    Calendar,
    CalendarDays,
    CheckCircle2,
    ChevronLeft,
    Clock,
    Fingerprint,
    Globe,
    Loader2,
    Printer,
    RefreshCw,
    Search,
    Sparkles,
    UserCheck,
    UserX,
    XCircle
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { DEFAULT_IMAGE } from '../config/systemConfig';
import {
    extractApiErrorMessage,
    getStoredAuthToken,
    getStoredAuthUser
} from '../services/axiosClient';
import studentApi, { studentAttendanceApi } from '../services/studentApiService';
import {
    MONTHS_EN,
    buildStudentTranscriptHtml,
    getClassEnName,
    printHtmlDocument
} from './attendance/attendancePrintEngine';

const MONTHS_BN = [
  'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
  'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'
];

const WEEKDAY_HEADERS = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];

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

const normalizeStudent = (raw) => {
  if (!raw) return null;
  return {
    _id: raw._id || raw.mongoId || raw.studentId || null,
    studentCode: String(raw.studentCode || raw.ID || '').trim(),
    fullNameEng: raw.fullNameEng || raw.StudentNameEn || '',
    fullNameBng: raw.fullNameBng || raw.StudentNameBn || '',
    classBn: raw.classBn || raw.ClassBn || '',
    classEn: raw.classEn || raw.ClassEn || '',
    roll: raw.roll ?? raw.Roll ?? '',
    session: raw.session || raw.Session || '',
    phone: raw.phone || raw.WhatsApp || '',
    photoUrl: raw.photoUrl || raw.profilePicture?.url || raw.ImageURL || DEFAULT_IMAGE
  };
};

const StudentAttendanceDetailView = () => {
  const { studentId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const isLoggedIn = Boolean(getStoredAuthToken() && getStoredAuthUser());
  const isPublicMode = !isLoggedIn;

  const todayStr = getDhakaToday();
  const nowYear = Number(todayStr.slice(0, 4));
  const nowMonth = Number(todayStr.slice(5, 7));

  const [student, setStudent] = useState(() => normalizeStudent(location.state?.student));
  const [studentLoading, setStudentLoading] = useState(!location.state?.student);
  const [lookupInput, setLookupInput] = useState('');

  const [activeTab, setActiveTab] = useState('monthly'); // 'monthly' | 'yearly'
  const [month, setMonth] = useState(nowMonth);
  const [year, setYear] = useState(nowYear);

  const [todayRecord, setTodayRecord] = useState(null);
  const [todayMeta, setTodayMeta] = useState({ isHoliday: false, holidayTitle: '' });

  const [monthlyLoading, setMonthlyLoading] = useState(true);
  const [monthlyRecord, setMonthlyRecord] = useState(null);
  const [monthlyMeta, setMonthlyMeta] = useState({ workingDays: 0, holidayDays: 0 });

  const [yearlyLoading, setYearlyLoading] = useState(false);
  const [yearlyDatasets, setYearlyDatasets] = useState([]);
  const [yearlyLoadedYear, setYearlyLoadedYear] = useState(null);

  const [errorMsg, setErrorMsg] = useState('');
  const [printing, setPrinting] = useState(false);

  // URL-এ আইডি বদলালে আগের ক্যাশ রিসেট
  useEffect(() => {
    setYearlyDatasets([]);
    setYearlyLoadedYear(null);
    setErrorMsg('');
  }, [studentId]);

  /* ==================== PRIVATE MODE: LOAD STUDENT + TODAY ==================== */
  useEffect(() => {
    if (isPublicMode) return;
    let active = true;
    const loadStudent = async () => {
      if (student && student._id && student.studentCode === String(studentId)) {
        setStudentLoading(false);
        return;
      }
      setStudentLoading(true);
      try {
        const res = await studentApi.getById(studentId);
        if (!active) return;
        const normalized = normalizeStudent(res);
        if (normalized) setStudent(normalized);
        else setErrorMsg('শিক্ষার্থীর তথ্য পাওয়া যায়নি।');
      } catch (err) {
        if (active) setErrorMsg(extractApiErrorMessage(err, 'শিক্ষার্থীর তথ্য লোড করা যায়নি।'));
      } finally {
        if (active) setStudentLoading(false);
      }
    };
    loadStudent();
    return () => { active = false; };
  }, [studentId, isPublicMode]);

  useEffect(() => {
    if (isPublicMode || (!student?.classBn && !student?._id)) return;
    let active = true;
    const params = { date: todayStr };
    if (student.classBn) params.classBn = student.classBn;

    studentAttendanceApi
      .getDaily(params)
      .then((res) => {
        if (!active) return;
        setTodayMeta({ isHoliday: Boolean(res?.isHoliday), holidayTitle: res?.holidayTitle || '' });
        const found = (res?.records || []).find(
          (r) =>
            (student._id && String(r.studentId) === String(student._id)) ||
            String(r.studentCode) === String(student.studentCode)
        );
        setTodayRecord(found || null);
      })
      .catch(() => {});

    return () => { active = false; };
  }, [isPublicMode, student?._id, student?.studentCode, student?.classBn, todayStr]);

  /* ==================== MONTHLY FETCH (PUBLIC OR PRIVATE) ==================== */
  const fetchMonthly = async () => {
    setMonthlyLoading(true);
    setErrorMsg('');

    try {
      if (isPublicMode) {
        const res = await studentAttendanceApi.getPublicAttendance(studentId, {
          month,
          year,
          mode: 'monthly'
        });
        const norm = normalizeStudent(res?.student);
        if (!norm) {
          setStudent(null);
          setErrorMsg('এই আইডিতে কোনো শিক্ষার্থী পাওয়া যায়নি।');
          return;
        }
        setStudent(norm);
        setStudentLoading(false);
        setTodayRecord(res?.today || null);
        setTodayMeta({
          isHoliday: Boolean(res?.today?.isHoliday),
          holidayTitle: res?.today?.holidayTitle || ''
        });
        setMonthlyMeta({
          workingDays: res?.workingDays ?? 0,
          holidayDays: res?.holidayDays ?? 0
        });
        setMonthlyRecord(res?.record || { daily: [], present: 0, absent: 0, holiday: 0, unmarked: 0 });
      } else {
        if (!student) return;
        const params = { month, year };
        if (student._id) params.studentId = student._id;
        else if (student.classBn) params.classBn = student.classBn;

        const res = await studentAttendanceApi.getMonthly(params);
        setMonthlyMeta({
          workingDays: res?.workingDays ?? 0,
          holidayDays: res?.holidayDays ?? 0
        });
        const found = (res?.records || []).find(
          (r) =>
            (student._id && String(r.studentId) === String(student._id)) ||
            String(r.studentCode) === String(student.studentCode)
        );
        setMonthlyRecord(found || { daily: [], present: 0, absent: 0, holiday: 0, unmarked: 0 });
      }
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err, 'মাসিক হাজিরা লোড করা যায়নি।'));
      if (isPublicMode) {
        setStudent(null);
        setStudentLoading(false);
      }
    } finally {
      setMonthlyLoading(false);
    }
  };

  useEffect(() => {
    if (isPublicMode || student) {
      fetchMonthly();
    }
  }, [isPublicMode, studentId, student?._id, month, year]);

  /* ==================== YEARLY FETCH (PUBLIC 1-CALL / PRIVATE BATCH) ==================== */
  const fetchFullYear = async (targetYear = year) => {
    setYearlyLoading(true);
    try {
      if (isPublicMode) {
        const res = await studentAttendanceApi.getPublicAttendance(studentId, {
          year: targetYear,
          mode: 'yearly'
        });
        const datasets = (res?.months || []).map((m) => ({
          workingDays: m.workingDays,
          holidayDays: m.holidayDays,
          records: [m.record]
        }));
        setYearlyDatasets(datasets);
        setYearlyLoadedYear(targetYear);
        return datasets;
      }

      if (!student) return [];
      const results = new Array(12).fill(null);
      const batches = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]];
      for (const batch of batches) {
        const batchRes = await Promise.all(
          batch.map(async (m) => {
            const params = { month: m, year: targetYear };
            if (student._id) params.studentId = student._id;
            else if (student.classBn) params.classBn = student.classBn;
            try {
              const data = await studentAttendanceApi.getMonthly(params);
              const matched = (data?.records || []).find(
                (r) =>
                  (student._id && String(r.studentId) === String(student._id)) ||
                  String(r.studentCode) === String(student.studentCode)
              );
              return { m, data: { ...data, records: matched ? [matched] : [] } };
            } catch {
              return { m, data: { records: [], workingDays: 0, holidayDays: 0 } };
            }
          })
        );
        batchRes.forEach(({ m, data }) => {
          results[m - 1] = data;
        });
      }
      setYearlyDatasets(results);
      setYearlyLoadedYear(targetYear);
      return results;
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err, 'বার্ষিক হাজিরা লোড করা যায়নি।'));
      return [];
    } finally {
      setYearlyLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'yearly' && (isPublicMode || student) && yearlyLoadedYear !== year) {
      fetchFullYear(year);
    }
  }, [activeTab, year, isPublicMode, student?._id, studentId]);

  const calendarCells = useMemo(() => {
    const daysInMonth = new Date(year, month, 0).getDate();
    const firstWeekday = new Date(year, month - 1, 1).getDay();
    const dayMap = new Map(
      (monthlyRecord?.daily || []).map((d) => [Number(d.date.split('-')[2]), d])
    );

    const cells = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ empty: true, key: `empty-${i}` });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateIso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const info = dayMap.get(d);
      cells.push({
        empty: false,
        key: dateIso,
        day: d,
        dateIso,
        isToday: dateIso === todayStr,
        status: info?.status || 'Unmarked',
        punchTime: info?.punchTime || null,
        isManuallyEdited: Boolean(info?.isManuallyEdited)
      });
    }
    return cells;
  }, [monthlyRecord, month, year, todayStr]);

  const mPresent = monthlyRecord?.present || 0;
  const mAbsent = monthlyRecord?.absent || 0;
  const mHoliday = monthlyRecord?.holiday || 0;
  const mMarked = mPresent + mAbsent;
  const mPct = mMarked > 0 ? Math.round((mPresent / mMarked) * 100) : 0;

  const yearlyStats = useMemo(() => {
    let p = 0;
    let a = 0;
    let h = 0;
    const months = MONTHS_BN.map((bnName, idx) => {
      const rec = yearlyDatasets[idx]?.records?.[0];
      const mp = Number(rec?.present || 0);
      const ma = Number(rec?.absent || 0);
      const mh = Number(rec?.holiday || 0);
      p += mp;
      a += ma;
      h += mh;
      const marked = mp + ma;
      return {
        monthNum: idx + 1,
        bnName,
        enName: MONTHS_EN[idx],
        present: mp,
        absent: ma,
        holiday: mh,
        pct: marked > 0 ? Math.round((mp / marked) * 100) : 0,
        hasData: marked > 0
      };
    });
    const totalMarked = p + a;
    const rate = totalMarked > 0 ? ((p / totalMarked) * 100).toFixed(1) : '0.0';
    return { p, a, h, totalMarked, rate, months };
  }, [yearlyDatasets]);

  const handlePrint = async (mode) => {
    if (!student || printing) return;
    setPrinting(true);
    try {
      let datasets = [];
      if (mode === 'monthly') {
        datasets = [{ records: [monthlyRecord || { daily: [], present: 0, absent: 0, holiday: 0 }] }];
      } else {
        datasets = yearlyLoadedYear === year && yearlyDatasets.length === 12
          ? yearlyDatasets
          : await fetchFullYear(year);
      }
      const html = buildStudentTranscriptHtml({
        student,
        mode,
        month,
        year,
        monthlyDatasets: datasets,
        options: { showSignatures: true }
      });
      printHtmlDocument(html);
    } finally {
      setPrinting(false);
    }
  };

  const handlePublicLookup = (e) => {
    e.preventDefault();
    const cleaned = lookupInput.trim();
    if (!cleaned) return;
    setLookupInput('');
    navigate(`/students/${encodeURIComponent(cleaned)}/attendance`);
  };

  if (studentLoading) {
    return (
      <div className="min-h-screen bg-[#F0F4FF] flex flex-col items-center justify-center font-bangla">
        <Loader2 size={38} className="animate-spin text-[#060D1F] mb-3" />
        <p className="text-xs font-black text-slate-500">শিক্ষার্থীর হাজিরা লোড হচ্ছে...</p>
      </div>
    );
  }

  if (!student) {
    return (
      <div className="min-h-screen bg-[#F0F4FF] flex flex-col items-center justify-center p-6 font-bangla text-center">
        <div className="bg-white rounded-3xl p-7 max-w-sm w-full border border-slate-200/80 shadow-lg space-y-4">
          <p className="text-sm font-black text-slate-800">{errorMsg || 'শিক্ষার্থী খুঁজে পাওয়া যায়নি'}</p>
          {isPublicMode ? (
            <form onSubmit={handlePublicLookup} className="space-y-2.5">
              <input
                type="text"
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value)}
                placeholder="সঠিক স্টুডেন্ট আইডি লিখুন..."
                className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold outline-none focus:border-[#060D1F]"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#060D1F] text-[#F7E09A] text-xs font-black"
              >
                হাজিরা খুঁজুন
              </button>
            </form>
          ) : (
            <button
              onClick={() => navigate(-1)}
              className="px-5 py-2.5 rounded-xl bg-[#060D1F] text-[#F7E09A] text-xs font-black"
            >
              ফিরে যান
            </button>
          )}
        </div>
      </div>
    );
  }

  const todayStatus = todayRecord?.status || (todayMeta.isHoliday ? 'Holiday' : 'Unmarked');

  return (
    <div className="min-h-screen bg-[#F0F4FF] font-bangla text-slate-800 pb-20">
      {/* ==================== TOP STICKY HEADER ==================== */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-xl border-b border-slate-200/80 shadow-[0_4px_20px_rgba(6,13,31,0.05)]">
        <div className="max-w-6xl mx-auto px-4 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {isPublicMode ? (
              <div className="w-9 h-9 rounded-xl bg-[#060D1F] text-[#D4A843] flex items-center justify-center font-black text-sm shrink-0">
                A
              </div>
            ) : (
              <button
                type="button"
                onClick={() => navigate(`/students/${student.studentCode}`)}
                className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 active:scale-95 transition shrink-0"
              >
                <ChevronLeft size={20} />
              </button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-black text-slate-900 truncate">
                  {student.fullNameBng || student.fullNameEng} — হাজিরা বিবরণী
                </h1>
                {isPublicMode && (
                  <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                    <Globe size={10} /> অভিভাবক ভিউ
                  </span>
                )}
              </div>
              <p className="text-[11px] font-bold text-slate-400 truncate">
                {student.classBn} ({getClassEnName(student.classBn, student.classEn)}) · রোল {student.roll} · ID: {student.studentCode}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isPublicMode && (
              <form onSubmit={handlePublicLookup} className="hidden sm:flex items-center gap-1.5">
                <div className="relative">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={lookupInput}
                    onChange={(e) => setLookupInput(e.target.value)}
                    placeholder="অন্য আইডি..."
                    className="w-36 pl-8 pr-2.5 py-2 rounded-xl bg-slate-100 border border-slate-200 text-xs font-bold outline-none focus:bg-white focus:border-[#060D1F]"
                  />
                </div>
              </form>
            )}

            <button
              type="button"
              onClick={() => handlePrint(activeTab === 'yearly' ? 'yearly' : 'monthly')}
              disabled={printing}
              className="px-3.5 py-2 rounded-xl bg-[#060D1F] hover:bg-[#0F1D3C] text-[#F7E09A] border border-[#D4A843]/50 text-xs font-black flex items-center gap-1.5 shadow-sm active:scale-95 transition disabled:opacity-60"
            >
              {printing ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />}
              <span className="hidden sm:inline">
                {activeTab === 'yearly' ? 'বার্ষিক প্রিন্ট (A4)' : 'মাসিক প্রিন্ট (A4)'}
              </span>
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 lg:px-8 pt-6 space-y-6">
        {/* ==================== HERO STUDENT & TODAY LIVE STATUS CARD ==================== */}
        <div
          className="relative rounded-[28px] overflow-hidden p-5 lg:p-7 text-white shadow-xl border border-[#D4A843]/25"
          style={{ background: 'linear-gradient(135deg, #060D1F 0%, #0F1D3C 55%, #0E3B2E 100%)' }}
        >
          <div
            className="absolute -right-14 -top-14 w-64 h-64 rounded-full pointer-events-none"
            style={{ background: 'radial-gradient(circle, rgba(212,168,67,0.22) 0%, transparent 70%)' }}
          />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <img
                src={student.photoUrl || DEFAULT_IMAGE}
                alt={student.fullNameEng}
                className="w-16 h-16 lg:w-20 lg:h-20 rounded-2xl object-cover border-2 border-[#D4A843]/60 shadow-lg shrink-0"
              />
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#D4A843]/20 text-[#F7E09A] border border-[#D4A843]/40">
                    {student.classBn} · রোল {student.roll}
                  </span>
                  <span className="text-[11px] font-mono text-slate-300">ID: {student.studentCode}</span>
                </div>
                <h2 className="text-xl lg:text-2xl font-black text-white mt-1 leading-tight">
                  {student.fullNameBng || student.fullNameEng}
                </h2>
                {student.fullNameEng && (
                  <p className="text-xs font-bold text-slate-300">{student.fullNameEng}</p>
                )}
              </div>
            </div>

            <div
              className={`rounded-2xl p-4 border backdrop-blur-md flex items-center gap-3.5 min-w-[260px] ${
                todayStatus === 'Present'
                  ? 'bg-emerald-500/20 border-emerald-400/40'
                  : todayStatus === 'Absent'
                    ? 'bg-red-500/20 border-red-400/40'
                    : todayStatus === 'Holiday'
                      ? 'bg-amber-500/20 border-amber-400/40'
                      : 'bg-white/10 border-white/20'
              }`}
            >
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                  todayStatus === 'Present'
                    ? 'bg-emerald-500 text-white'
                    : todayStatus === 'Absent'
                      ? 'bg-red-500 text-white'
                      : todayStatus === 'Holiday'
                        ? 'bg-amber-500 text-white'
                        : 'bg-white/15 text-slate-200'
                }`}
              >
                {todayStatus === 'Present' ? (
                  <CheckCircle2 size={22} />
                ) : todayStatus === 'Absent' ? (
                  <XCircle size={22} />
                ) : (
                  <Clock size={22} />
                )}
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-300">
                  আজকের হাজিরা ({todayStr})
                </p>
                <p className="text-base font-black text-white">
                  {todayStatus === 'Present'
                    ? 'আজ উপস্থিত (Present)'
                    : todayStatus === 'Absent'
                      ? 'আজ অনুপস্থিত (Absent)'
                      : todayStatus === 'Holiday'
                        ? `ছুটি (${todayMeta.holidayTitle || 'Holiday'})`
                        : 'এখনো পাঞ্চ হয়নি (Unmarked)'}
                </p>
                {todayRecord?.punchTime && (
                  <p className="text-[11px] font-bold text-emerald-200 flex items-center gap-1 mt-0.5">
                    <Fingerprint size={12} /> প্রবেশের সময়: {formatPunchTime(todayRecord.punchTime)}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ==================== TABS & PERIOD PICKER ==================== */}
        <div className="bg-white rounded-[24px] p-4 border border-slate-200/80 shadow-sm flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('monthly')}
              className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 transition ${
                activeTab === 'monthly'
                  ? 'bg-[#060D1F] text-[#F7E09A] shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              <CalendarDays size={15} /> মাসিক ক্যালেন্ডার ও লগ
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('yearly')}
              className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 transition ${
                activeTab === 'yearly'
                  ? 'bg-[#060D1F] text-[#F7E09A] shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              <Award size={15} /> পুরো বছরের সামারি ({year})
            </button>
          </div>

          <div className="flex items-center gap-2">
            {activeTab === 'monthly' && (
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black text-slate-800 outline-none focus:border-[#060D1F]"
              >
                {MONTHS_BN.map((mName, idx) => (
                  <option key={mName} value={idx + 1}>{mName}</option>
                ))}
              </select>
            )}
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black text-slate-800 outline-none focus:border-[#060D1F]"
            >
              {[nowYear - 2, nowYear - 1, nowYear, nowYear + 1].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => (activeTab === 'yearly' ? fetchFullYear(year) : fetchMonthly())}
              className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
            >
              <RefreshCw size={16} className={monthlyLoading || yearlyLoading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {/* ==================== TAB 1: MONTHLY CALENDAR & PUNCH LOGS ==================== */}
        {activeTab === 'monthly' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-white rounded-2xl p-4 border border-emerald-200/80 shadow-sm">
                <p className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
                  <UserCheck size={14} className="text-emerald-600" /> মোট উপস্থিত (P)
                </p>
                <p className="text-2xl font-black text-emerald-700 mt-1">{mPresent} দিন</p>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-red-200/80 shadow-sm">
                <p className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
                  <UserX size={14} className="text-red-600" /> মোট অনুপস্থিত (A)
                </p>
                <p className="text-2xl font-black text-red-600 mt-1">{mAbsent} দিন</p>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-amber-200/80 shadow-sm">
                <p className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
                  <Calendar size={14} className="text-amber-600" /> ছুটি / কর্মদিবস
                </p>
                <p className="text-2xl font-black text-amber-700 mt-1">
                  {mHoliday} <span className="text-xs font-bold text-slate-400">/ {monthlyMeta.workingDays} কর্মদিবস</span>
                </p>
              </div>
              <div className="bg-[#060D1F] rounded-2xl p-4 border border-[#D4A843]/40 shadow-sm text-white">
                <p className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                  <Activity size={14} className="text-[#D4A843]" /> উপস্থিতির হার
                </p>
                <p className="text-2xl font-black text-[#F7E09A] mt-1">{mPct}%</p>
              </div>
            </div>

            <div className="bg-white rounded-[28px] p-5 lg:p-6 border border-slate-200/80 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h3 className="text-sm font-black text-slate-900">
                  {MONTHS_BN[month - 1]} {year} — দৈনিক হাজিরা ক্যালেন্ডার
                </h3>
                <div className="flex flex-wrap items-center gap-3 text-[10px] font-black text-slate-500">
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> উপস্থিত (P)</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-500" /> অনুপস্থিত (A)</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> ছুটি (H)</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-slate-300" /> অপেক্ষমাণ</span>
                </div>
              </div>

              {monthlyLoading ? (
                <div className="py-16 text-center text-xs font-black text-slate-400">ক্যালেন্ডার লোড হচ্ছে...</div>
              ) : (
                <>
                  <div className="grid grid-cols-7 gap-1.5 sm:gap-2 mb-2">
                    {WEEKDAY_HEADERS.map((wd) => (
                      <div key={wd} className="text-center text-[11px] font-black text-slate-400 py-1">
                        {wd}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                    {calendarCells.map((cell) => {
                      if (cell.empty) return <div key={cell.key} className="h-16 sm:h-20 rounded-2xl bg-slate-50/40" />;
                      const styleMap = {
                        Present: 'bg-emerald-50 border-emerald-200 text-emerald-900',
                        Absent: 'bg-red-50 border-red-200 text-red-900',
                        Holiday: 'bg-amber-50 border-amber-200 text-amber-900',
                        Unmarked: 'bg-slate-50 border-slate-200/70 text-slate-500'
                      };
                      const codeMap = { Present: 'P', Absent: 'A', Holiday: 'H', Unmarked: '-' };
                      return (
                        <div
                          key={cell.key}
                          className={`h-16 sm:h-20 rounded-2xl border p-2 flex flex-col justify-between transition ${styleMap[cell.status] || styleMap.Unmarked} ${
                            cell.isToday ? 'ring-2 ring-[#060D1F] ring-offset-1' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black">{cell.day}</span>
                            <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-white/70">
                              {codeMap[cell.status] || '-'}
                            </span>
                          </div>
                          <p className="text-[9px] sm:text-[10px] font-bold truncate opacity-80">
                            {cell.punchTime ? formatPunchTime(cell.punchTime) : cell.status === 'Holiday' ? 'ছুটি' : cell.status === 'Absent' ? 'অনুপস্থিত' : '—'}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            <div className="bg-white rounded-[28px] border border-slate-200/80 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900">বিস্তারিত দৈনিক পাঞ্চ লগ</h3>
                <span className="text-[11px] font-bold text-slate-400">{(monthlyRecord?.daily || []).length} দিন</span>
              </div>
              <div className="overflow-x-auto max-h-96">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200/80 text-[10px] font-black uppercase text-slate-500">
                    <tr>
                      <th className="py-3 pl-5 pr-3">তারিখ</th>
                      <th className="py-3 px-3">স্ট্যাটাস</th>
                      <th className="py-3 px-3">পাঞ্চ সময়</th>
                      <th className="py-3 pr-5 pl-3 text-right">ধরন</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(monthlyRecord?.daily || []).map((d) => (
                      <tr key={d.date} className="hover:bg-slate-50/80">
                        <td className="py-2.5 pl-5 pr-3 font-mono font-bold text-slate-700">{d.date}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                              d.status === 'Present'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : d.status === 'Absent'
                                  ? 'bg-red-50 text-red-700 border border-red-200'
                                  : d.status === 'Holiday'
                                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                    : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {d.status === 'Present' ? 'উপস্থিত (P)' : d.status === 'Absent' ? 'অনুপস্থিত (A)' : d.status === 'Holiday' ? 'ছুটি (H)' : 'অপেক্ষমাণ'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-700">{formatPunchTime(d.punchTime)}</td>
                        <td className="py-2.5 pr-5 pl-3 text-right text-[10px] font-bold text-slate-400">
                          {d.isManuallyEdited ? 'Manual Edit' : d.punchTime ? 'Biometric' : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: FULL YEAR 12-MONTH SUMMARY ==================== */}
        {activeTab === 'yearly' && (
          <div className="space-y-5">
            {yearlyLoading ? (
              <div className="bg-white rounded-[28px] p-16 text-center border border-slate-200/80">
                <Loader2 size={28} className="animate-spin mx-auto text-[#060D1F] mb-2" />
                <p className="text-xs font-black text-slate-500">{year} সালের ১২ মাসের তথ্য সংগ্রহ করা হচ্ছে...</p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div className="bg-white rounded-2xl p-4 border border-emerald-200/80 shadow-sm">
                    <p className="text-[11px] font-bold text-slate-500">বার্ষিক উপস্থিত (P)</p>
                    <p className="text-2xl font-black text-emerald-700 mt-1">{yearlyStats.p} দিন</p>
                  </div>
                  <div className="bg-white rounded-2xl p-4 border border-red-200/80 shadow-sm">
                    <p className="text-[11px] font-bold text-slate-500">বার্ষিক অনুপস্থিত (A)</p>
                    <p className="text-2xl font-black text-red-600 mt-1">{yearlyStats.a} দিন</p>
                  </div>
                  <div className="bg-white rounded-2xl p-4 border border-amber-200/80 shadow-sm">
                    <p className="text-[11px] font-bold text-slate-500">মোট ছুটি (H)</p>
                    <p className="text-2xl font-black text-amber-700 mt-1">{yearlyStats.h} দিন</p>
                  </div>
                  <div className="bg-[#060D1F] rounded-2xl p-4 border border-[#D4A843]/40 shadow-sm text-white">
                    <p className="text-[11px] font-bold text-slate-300 flex items-center gap-1">
                      <Sparkles size={13} className="text-[#D4A843]" /> বার্ষিক গড় হার
                    </p>
                    <p className="text-2xl font-black text-[#F7E09A] mt-1">{yearlyStats.rate}%</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {yearlyStats.months.map((m) => (
                    <button
                      key={m.monthNum}
                      type="button"
                      onClick={() => {
                        setMonth(m.monthNum);
                        setActiveTab('monthly');
                      }}
                      className="bg-white hover:border-[#060D1F] rounded-2xl p-4 border border-slate-200/80 shadow-sm text-left transition"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-black text-slate-900">{m.bnName}</span>
                        <span className={`text-xs font-black ${m.hasData ? 'text-emerald-700' : 'text-slate-400'}`}>
                          {m.hasData ? `${m.pct}%` : '—'}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden mb-2.5">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400"
                          style={{ width: `${m.pct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                        <span className="text-emerald-700">উপস্থিত: {m.present}</span>
                        <span className="text-red-600">অনুপস্থিত: {m.absent}</span>
                        <span className="text-amber-700">ছুটি: {m.holiday}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default StudentAttendanceDetailView;