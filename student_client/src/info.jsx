import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileSpreadsheet,
  Fingerprint,
  Hash,
  MapPin,
  Printer,
  QrCode,
  Search,
  ShieldCheck,
  User,
  Users,
  XCircle
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { DEFAULT_IMAGE } from './config/systemConfig';
import { toUiStudent } from './models/studentModel';
import { extractApiErrorMessage } from './services/axiosClient';
import { studentApi, studentAttendanceApi } from './services/studentApiService';

const INSTITUTE_NAME_EN = 'ABDUR RAZZAK DAKHIL MADRASAH';
const INSTITUTE_NAME_BN = 'আবদুর রাজ্জাক দাখিল মাদরাসা';
const INSTITUTE_ADDRESS_EN = 'Sarafvata, Rangunia, Chattogram, Bangladesh';
const INSTITUTE_ADDRESS_BN = 'সরফভাটা, রাঙ্গুনিয়া, চট্টগ্রাম';
const RESULT_PORTAL_URL = 'https://ardm-result.netlify.app/';
const RECENT_IDS_KEY = 'ardm_public_recent_student_ids';

const formatDate = (dateString) => {
  if (!dateString) return '—';
  try {
    const d = new Date(dateString);
    if (Number.isNaN(d.getTime())) return dateString;
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
  } catch {
    return dateString;
  }
};

const calculateAge = (dobStr) => {
  if (!dobStr) return null;
  const dob = new Date(dobStr);
  if (Number.isNaN(dob.getTime())) return null;
  const today = new Date();
  let years = today.getFullYear() - dob.getFullYear();
  let months = today.getMonth() - dob.getMonth();
  if (months < 0 || (months === 0 && today.getDate() < dob.getDate())) {
    years -= 1;
    months += 12;
  }
  if (years < 0) return null;
  return months > 0 ? `${years} বছর ${months} মাস` : `${years} বছর`;
};

const formatPunchTime = (iso) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('en-US', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  } catch {
    return '';
  }
};

export default function Info() {
  const { Id } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [searchId, setSearchId] = useState('');
  const [quickSwitchId, setQuickSwitchId] = useState('');
  const [student, setStudent] = useState(null);
  const [attendanceInfo, setAttendanceInfo] = useState(null);
  const [error, setError] = useState('');
  const [recentIds, setRecentIds] = useState([]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(RECENT_IDS_KEY) || '[]');
      if (Array.isArray(saved)) setRecentIds(saved.slice(0, 4));
    } catch {
      setRecentIds([]);
    }
  }, []);

  const saveRecentId = (id) => {
    try {
      const next = [id, ...recentIds.filter((item) => item !== id)].slice(0, 4);
      setRecentIds(next);
      localStorage.setItem(RECENT_IDS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const fetchStudentData = async (rawId, { pushRoute = true } = {}) => {
    const id = String(rawId || '').trim();
    if (!id) return;

    setLoading(true);
    setError('');
    setAttendanceInfo(null);

    try {
      const [doc, attData] = await Promise.all([
        studentApi.publicVerify(id),
        studentAttendanceApi.getPublicAttendance(id, { mode: 'monthly' }).catch(() => null)
      ]);

      if (doc) {
        const mapped = toUiStudent(doc);
        setStudent(mapped);
        setAttendanceInfo(attData);
        setSearchId(id);
        setQuickSwitchId('');
        saveRecentId(id);

        if (pushRoute && window.location.pathname !== `/${id}`) {
          navigate(`/${id}`, { replace: false });
        }
      } else {
        setStudent(null);
        setError('এই আইডিতে কোনো শিক্ষার্থীর তথ্য পাওয়া যায়নি।');
      }
    } catch (err) {
      setStudent(null);
      setError(extractApiErrorMessage(err, 'শিক্ষার্থীর তথ্য লোড করা যায়নি।'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const queryId = params.get('id');
    const urlId =
      (Id && /^\d{10}$/.test(Id) ? Id : null) ||
      (queryId && /^\d{10}$/.test(queryId) ? queryId : null);

    if (urlId) {
      setSearchId(urlId);
      fetchStudentData(urlId, { pushRoute: false });
    } else {
      setStudent(null);
      setAttendanceInfo(null);
    }
  }, [Id]);

  const handleSearch = (e) => {
    e.preventDefault();
    const cleaned = String(searchId || '').trim();
    if (!/^\d{10}$/.test(cleaned)) {
      setError('স্টুডেন্ট আইডি অবশ্যই ১০ ডিজিটের সংখ্যা হতে হবে।');
      return;
    }
    fetchStudentData(cleaned, { pushRoute: true });
  };

  const handleQuickSwitch = (e) => {
    e.preventDefault();
    const cleaned = String(quickSwitchId || '').trim();
    if (!/^\d{10}$/.test(cleaned)) {
      setError('সঠিক ১০ ডিজিটের স্টুডেন্ট আইডি দিন।');
      return;
    }
    fetchStudentData(cleaned, { pushRoute: true });
  };

  const handleReset = () => {
    setStudent(null);
    setAttendanceInfo(null);
    setSearchId('');
    setQuickSwitchId('');
    setError('');
    navigate('/student');
  };

  const currentUrl =
    typeof window !== 'undefined' && student?.ID
      ? `${window.location.origin}/${student.ID}`
      : typeof window !== 'undefined'
        ? window.location.href
        : '';

  /* ============================================================================
     LOADING STATE
  ============================================================================ */
  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] flex flex-col items-center justify-center font-bangla px-4">
        <div className="w-11 h-11 rounded-full border-[3px] border-slate-200 border-t-[#0B2239] animate-spin mb-4" />
        <p className="text-sm font-bold text-slate-700">শিক্ষার্থীর তথ্য যাচাই করা হচ্ছে...</p>
      </div>
    );
  }

  /* ============================================================================
     VIEW 1: STUDENT LOOKUP & VERIFICATION LANDING
  ============================================================================ */
  if (!student) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] text-slate-900 font-bangla flex flex-col">
        {/* Top Bar */}
        <header className="bg-white border-b border-slate-200/90">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/logo.png"
                alt="Logo"
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
                className="w-9 h-9 object-contain shrink-0"
              />
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-extrabold text-[#0B2239] leading-tight truncate">
                  {INSTITUTE_NAME_BN}
                </h1>
                <p className="text-[11px] text-slate-500 truncate">{INSTITUTE_ADDRESS_BN}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/')}
              className="px-3.5 py-1.5 rounded-lg border border-slate-200 hover:border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 transition shrink-0"
            >
              অফিস লগইন
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-16 flex flex-col justify-center">
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-[0_12px_40px_rgba(11,34,57,0.06)] overflow-hidden">
            {/* Institutional Top Strip */}
            <div className="bg-[#0B2239] px-6 sm:px-10 py-8 text-white">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-bold text-amber-200 mb-3">
                <ShieldCheck size={13} />
                <span>অফিসিয়াল শিক্ষার্থী ভেরিফিকেশন ও হাজিরা</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-snug">
                শিক্ষার্থীর তথ্য ও হাজিরা যাচাই করুন
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1.5 max-w-xl">
                আইডি কার্ডে থাকা ১০ ডিজিটের স্টুডেন্ট আইডি লিখে শিক্ষার্থীর পরিচিতি, আজকের উপস্থিতি এবং মাসিক হাজিরার রেকর্ড দেখুন।
              </p>
            </div>

            {/* Search Body */}
            <div className="p-6 sm:p-10 space-y-6">
              <form onSubmit={handleSearch} className="space-y-3">
                <label htmlFor="ardm-id-input" className="block text-xs font-bold text-slate-600">
                  স্টুডেন্ট আইডি নম্বর (১০ ডিজিট)
                </label>

                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      id="ardm-id-input"
                      type="text"
                      inputMode="numeric"
                      maxLength={10}
                      autoComplete="off"
                      value={searchId}
                      onChange={(e) => {
                        setSearchId(e.target.value.replace(/\D/g, ''));
                        if (error) setError('');
                      }}
                      placeholder="যেমন: 2026120709"
                      className="w-full pl-11 pr-4 py-3.5 rounded-xl bg-slate-50 border border-slate-300 text-base font-mono font-bold text-slate-900 placeholder:font-bangla placeholder:font-normal placeholder:text-slate-400 outline-none focus:bg-white focus:border-[#0B2239] focus:ring-4 focus:ring-[#0B2239]/10 transition"
                      autoFocus
                    />
                  </div>

                  <button
                    type="submit"
                    className="px-7 py-3.5 rounded-xl bg-[#0B2239] hover:bg-[#133252] active:scale-[0.99] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition shrink-0"
                  >
                    <span>যাচাই করুন</span>
                    <ArrowRight size={16} />
                  </button>
                </div>

                {error && (
                  <div className="px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
                    {error}
                  </div>
                )}
              </form>

              {/* Recent IDs */}
              {recentIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs font-semibold text-slate-400">সাম্প্রতিক আইডি:</span>
                  {recentIds.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => fetchStudentData(id, { pushRoute: true })}
                      className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-mono text-xs font-bold transition"
                    >
                      {id}
                    </button>
                  ))}
                </div>
              )}

              {/* Result Portal Link */}
              <div className="pt-5 border-t border-slate-100">
                <a
                  href={RESULT_PORTAL_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center justify-between gap-4 p-4 rounded-2xl bg-emerald-50/70 hover:bg-emerald-50 border border-emerald-200/80 transition"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
                      <FileSpreadsheet size={19} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-emerald-950">
                        অনলাইন পরীক্ষার ফলাফল (Result Portal)
                      </p>
                      <p className="text-xs text-emerald-800/80 truncate mt-0.5">
                        বার্ষিক ও সাময়িক পরীক্ষার ফলাফল এবং মার্কশিট দেখুন · ardm-result.netlify.app
                      </p>
                    </div>
                  </div>
                  <ArrowUpRight
                    size={18}
                    className="text-emerald-700 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition shrink-0"
                  />
                </a>
              </div>
            </div>
          </div>
        </main>

        <footer className="py-5 text-center text-xs text-slate-400">
          © {new Date().getFullYear()} {INSTITUTE_NAME_BN} · {INSTITUTE_ADDRESS_BN}
        </footer>
      </div>
    );
  }

  /* ============================================================================
     PREPARE STUDENT & ATTENDANCE DATA
  ============================================================================ */
  const todayAtt = attendanceInfo?.today || null;
  const monthRec = attendanceInfo?.record || null;
  const monthMarked = (monthRec?.present || 0) + (monthRec?.absent || 0);
  const monthPct = monthMarked > 0 ? Math.round((monthRec.present / monthMarked) * 100) : 0;
  const studentAge = calculateAge(student.DOB);
  const isActive = student.Status === 'Active';

  const presentAddressBn = [
    student.HouseNameBn,
    student.VillageBn,
    student.UnionBn,
    student.UpazilaBn,
    student.DistrictBn,
    student.DivisionBn
  ].filter(Boolean).join(', ');

  const presentAddressEn = [
    student.HouseNameEn,
    student.VillageEn,
    student.UnionEn,
    student.UpazilaEn,
    student.DistrictEn,
    student.DivisionEn
  ].filter(Boolean).join(', ');

  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=0&color=000000&data=${encodeURIComponent(currentUrl)}`;

  return (
    <div className="min-h-screen bg-[#F3F5F9] print:bg-white text-slate-900 font-bangla">
      {/* ==========================================================================
          SCREEN UI (HIDDEN IN PRINT)
      ========================================================================== */}
      <div className="print:hidden pb-14">
        {/* Sticky Top Bar */}
        <nav className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/90">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleReset}
                className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 transition"
              >
                <ArrowLeft size={15} />
                <span>সার্চ</span>
              </button>

              {/* Quick Switch Another ID (Works on Mobile & Desktop) */}
              <form onSubmit={handleQuickSwitch} className="flex items-center">
                <div className="relative">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    value={quickSwitchId}
                    onChange={(e) => {
                      setQuickSwitchId(e.target.value.replace(/\D/g, ''));
                      if (error) setError('');
                    }}
                    placeholder="অন্য আইডি..."
                    className="w-32 sm:w-44 pl-8 pr-2.5 py-2 rounded-l-xl bg-slate-50 border border-slate-200 text-xs font-mono font-bold text-slate-800 placeholder:font-bangla placeholder:font-normal outline-none focus:bg-white focus:border-[#0B2239]"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3 py-2 rounded-r-xl bg-[#0B2239] hover:bg-[#133252] text-white text-xs font-bold border border-[#0B2239] transition"
                >
                  দেখুন
                </button>
              </form>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate(`/students/${student.ID}/attendance`)}
                className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 transition"
              >
                <CalendarCheck2 size={14} />
                <span>হাজিরা</span>
              </button>

              <a
                href={RESULT_PORTAL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 transition"
              >
                <FileSpreadsheet size={14} />
                <span className="hidden sm:inline">ফলাফল</span>
              </a>

              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2 rounded-xl bg-[#0B2239] hover:bg-[#133252] text-white text-xs font-bold flex items-center gap-1.5 transition"
              >
                <Printer size={14} />
                <span className="hidden sm:inline">প্রিন্ট (A4)</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="bg-red-50 border-t border-red-200 px-4 py-1.5 text-center text-xs font-bold text-red-700">
              {error}
            </div>
          )}
        </nav>

        {/* Main 12-Col Workspace */}
        <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN (4 COLS): IDENTITY CARD + QR */}
            <aside className="lg:col-span-4 lg:sticky lg:top-20 space-y-4">
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-[0_8px_30px_rgba(11,34,57,0.06)] overflow-hidden">
                {/* Dark Institutional Banner */}
                <div className="bg-[#0B2239] px-5 pt-5 pb-14 text-center relative">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-300/90">
                    {INSTITUTE_NAME_EN}
                  </p>
                  <p className="text-[11px] text-slate-300 mt-0.5">{INSTITUTE_ADDRESS_BN}</p>
                </div>

                {/* Photo & Name */}
                <div className="px-6 pb-6 -mt-11 text-center">
                  <div className="relative inline-block">
                    <div className="w-28 h-32 rounded-2xl overflow-hidden border-4 border-white shadow-lg bg-slate-100 mx-auto">
                      <img
                        src={student.ImageURL || DEFAULT_IMAGE}
                        onError={(e) => { e.currentTarget.src = DEFAULT_IMAGE; }}
                        alt={student.StudentNameEn || student.StudentNameBn}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span
                      className={`absolute -bottom-2 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border shadow-sm whitespace-nowrap ${
                        isActive
                          ? 'bg-emerald-600 text-white border-emerald-700'
                          : 'bg-red-600 text-white border-red-700'
                      }`}
                    >
                      {student.Status || 'Active'}
                    </span>
                  </div>

                  <h1 className="text-xl font-extrabold text-slate-900 mt-5 leading-snug">
                    {student.StudentNameEn || student.StudentNameBn}
                  </h1>
                  {student.StudentNameBn && (
                    <p className="text-sm font-bold text-slate-500 mt-0.5">{student.StudentNameBn}</p>
                  )}

                  {/* Quick Key Pills */}
                  <div className="grid grid-cols-3 gap-2 mt-5 pt-5 border-t border-slate-100">
                    <div className="bg-slate-50 rounded-xl py-2.5 px-2 border border-slate-100">
                      <span className="block text-[10px] font-bold text-slate-400 uppercase">Class</span>
                      <span className="block text-xs font-extrabold text-slate-900 mt-0.5 truncate">
                        {student.ClassBn || student.ClassEn || '—'}
                      </span>
                    </div>
                    <div className="bg-slate-50 rounded-xl py-2.5 px-2 border border-slate-100">
                      <span className="block text-[10px] font-bold text-slate-400 uppercase">Roll</span>
                      <span className="block text-xs font-extrabold text-slate-900 mt-0.5">
                        {student.Roll || '—'}
                      </span>
                    </div>
                    <div className="bg-slate-50 rounded-xl py-2.5 px-2 border border-slate-100">
                      <span className="block text-[10px] font-bold text-slate-400 uppercase">Session</span>
                      <span className="block text-xs font-extrabold text-slate-900 mt-0.5">
                        {student.Session || '—'}
                      </span>
                    </div>
                  </div>

                  {/* Student ID Strip */}
                  <div className="mt-3 px-3.5 py-2.5 rounded-xl bg-[#0B2239]/5 border border-[#0B2239]/10 flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
                      <Hash size={13} /> Student ID
                    </span>
                    <span className="font-mono text-sm font-extrabold text-[#0B2239] tracking-wide">
                      {student.ID}
                    </span>
                  </div>
                </div>
              </div>

              {/* QR Verification Card */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-4 flex items-center gap-4">
                <div className="p-1.5 bg-white rounded-xl border border-slate-200 shrink-0">
                  <img src={qrUrl} alt="Student QR" className="w-16 h-16 block" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                    <QrCode size={14} className="text-emerald-700" /> Verified Digital Record
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                    মাদ্রাসার মূল ডাটাবেজ থেকে সরাসরি যাচাইকৃত শিক্ষার্থীর প্রোফাইল।
                  </p>
                </div>
              </div>
            </aside>

            {/* RIGHT COLUMN (8 COLS): LIVE ATTENDANCE + STRUCTURED DETAILS */}
            <div className="lg:col-span-8 space-y-5">
              {/* Live Attendance & Monthly Overview Card */}
              {todayAtt && (
                <section className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden">
                  <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100">
                    <div className="flex items-center gap-3.5">
                      <div
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${
                          todayAtt.status === 'Present'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : todayAtt.status === 'Absent'
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : todayAtt.status === 'Holiday'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {todayAtt.status === 'Present' ? (
                          <CheckCircle2 size={24} />
                        ) : todayAtt.status === 'Absent' ? (
                          <XCircle size={24} />
                        ) : (
                          <Clock size={24} />
                        )}
                      </div>

                      <div>
                        <p className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                          <Fingerprint size={12} /> আজকের হাজিরা ({todayAtt.date})
                        </p>
                        <p className="text-base sm:text-lg font-extrabold text-slate-900 mt-0.5">
                          {todayAtt.status === 'Present'
                            ? `আজ উপস্থিত (Present)${todayAtt.punchTime ? ` · ${formatPunchTime(todayAtt.punchTime)}` : ''}`
                            : todayAtt.status === 'Absent'
                              ? 'আজ অনুপস্থিত (Absent)'
                              : todayAtt.status === 'Holiday'
                                ? `আজ ছুটি (${todayAtt.holidayTitle || 'Holiday'})`
                                : 'এখনো পাঞ্চ হয়নি (Unmarked)'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate(`/students/${student.ID}/attendance`)}
                      className="px-4 py-2.5 rounded-xl bg-[#0B2239] hover:bg-[#133252] text-white text-xs font-bold flex items-center justify-center gap-2 transition shrink-0"
                    >
                      <CalendarCheck2 size={15} />
                      <span>সম্পূর্ণ হাজিরা দেখুন</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>

                  {monthRec && (
                    <div className="px-5 sm:px-6 py-3.5 bg-slate-50/70 grid grid-cols-3 gap-3 text-center">
                      <div>
                        <span className="block text-[10px] font-bold text-slate-400 uppercase">চলতি মাসে উপস্থিত</span>
                        <span className="block text-sm font-extrabold text-emerald-700 mt-0.5">{monthRec.present} দিন</span>
                      </div>
                      <div className="border-x border-slate-200">
                        <span className="block text-[10px] font-bold text-slate-400 uppercase">অনুপস্থিত</span>
                        <span className="block text-sm font-extrabold text-red-600 mt-0.5">{monthRec.absent} দিন</span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold text-slate-400 uppercase">উপস্থিতির হার</span>
                        <span className="block text-sm font-extrabold text-slate-900 mt-0.5">{monthPct}%</span>
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* 2-Col Information Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <DataCard title="একাডেমিক তথ্য" subtitle="Academic" icon={BookOpen}>
                  <DataRow label="Student ID" value={student.ID} mono />
                  <DataRow
                    label="শ্রেণি (Class)"
                    value={`${student.ClassEn || '—'}${student.ClassBn ? ` (${student.ClassBn})` : ''}`}
                  />
                  <DataRow label="রোল নম্বর (Roll)" value={student.Roll} />
                  <DataRow label="শিক্ষাবর্ষ (Session)" value={student.Session} />
                  {student.Group && <DataRow label="বিভাগ (Group)" value={student.Group} />}
                  {student.FourthSubject && <DataRow label="চতুর্থ বিষয়" value={student.FourthSubject} />}
                  {student.AdmissionDate && <DataRow label="ভর্তির তারিখ" value={formatDate(student.AdmissionDate)} />}
                  <DataRow label="অবস্থা (Status)" value={student.Status || 'Active'} />
                </DataCard>

                <DataCard title="ব্যক্তিগত তথ্য" subtitle="Personal" icon={User}>
                  <DataRow label="জন্ম তারিখ (DOB)" value={formatDate(student.DOB)} />
                  {studentAge && <DataRow label="বয়স (Age)" value={studentAge} />}
                  <DataRow
                    label="লিঙ্গ (Gender)"
                    value={
                      student.Gender === 'Male'
                        ? 'ছাত্র (Male)'
                        : student.Gender === 'Female'
                          ? 'ছাত্রী (Female)'
                          : student.Gender || '—'
                    }
                  />
                  <DataRow label="রক্তের গ্রুপ" value={student.BloodGroup || '—'} />
                  <DataRow label="ধর্ম (Religion)" value={student.Religion || 'Islam'} />
                </DataCard>

                <DataCard title="অভিভাবকের তথ্য" subtitle="Parents" icon={Users}>
                  <DataRow label="পিতার নাম (বাংলা)" value={student.FatherNameBn || '—'} />
                  <DataRow label="Father's Name (En)" value={student.FatherNameEn || '—'} />
                  <DataRow label="মাতার নাম (বাংলা)" value={student.MotherNameBn || '—'} />
                  <DataRow label="Mother's Name (En)" value={student.MotherNameEn || '—'} />
                </DataCard>

                <DataCard title="ঠিকানা" subtitle="Address" icon={MapPin}>
                  <DataRow label="বাংলা ঠিকানা" value={presentAddressBn || '—'} />
                  {presentAddressEn && <DataRow label="English Address" value={presentAddressEn} />}
                  {student.PostOffice && <DataRow label="ডাকঘর (Post Office)" value={student.PostOffice} />}
                  {student.PostCode && <DataRow label="পোস্ট কোড" value={student.PostCode} mono />}
                  {student.WardNo && <DataRow label="ওয়ার্ড নং" value={student.WardNo} />}
                </DataCard>
              </div>

              {/* Quick Result Link Bar */}
              <a
                href={RESULT_PORTAL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="group bg-white rounded-2xl border border-slate-200/90 hover:border-emerald-700/50 p-4 sm:p-5 flex items-center justify-between gap-4 transition"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                    <Award size={19} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-slate-900 group-hover:text-emerald-800 transition">
                      পরীক্ষার ফলাফল ও মার্কশিট দেখুন
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      অনলাইন রেজাল্ট পোর্টাল · ardm-result.netlify.app
                    </p>
                  </div>
                </div>
                <ExternalLink size={16} className="text-slate-400 group-hover:text-emerald-700 shrink-0 transition" />
              </a>
            </div>
          </div>
        </main>
      </div>

      {/* ==========================================================================
          DEDICATED OFFICIAL BLACK & WHITE A4 PORTRAIT PRINT SHEET
      ========================================================================== */}
      <div className="hidden print:flex print-sheet flex-col bg-white text-black">
        {/* Official Letterhead */}
        <div className="flex items-center justify-between border-b-2 border-black pb-3 mb-4">
          <div className="flex items-center gap-3">
            <img
              src="/logo.png"
              alt="Logo"
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
              className="w-12 h-12 object-contain grayscale"
            />
            <div>
              <h1 className="text-xl font-black tracking-wide uppercase leading-tight">{INSTITUTE_NAME_EN}</h1>
              <p className="text-xs font-bold">{INSTITUTE_NAME_BN} · {INSTITUTE_ADDRESS_EN}</p>
              <p className="text-[10px] font-bold uppercase tracking-wider mt-0.5">
                Official Student Information Sheet · Ref: ARDM-{student.ID}
              </p>
            </div>
          </div>
          <div className="text-center border border-black p-1">
            <img src={qrUrl} alt="QR" className="w-14 h-14 block" />
            <span className="block text-[8px] font-bold mt-0.5">VERIFY</span>
          </div>
        </div>

        {/* Identity Strip */}
        <div className="flex items-start gap-5 border-b border-black pb-4 mb-4">
          <div className="w-28 h-34 border border-black overflow-hidden shrink-0">
            <img
              src={student.ImageURL || DEFAULT_IMAGE}
              onError={(e) => { e.currentTarget.src = DEFAULT_IMAGE; }}
              alt={student.StudentNameEn}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1">
            <h2 className="text-xl font-black leading-tight">{student.StudentNameEn || student.StudentNameBn}</h2>
            {student.StudentNameBn && <p className="text-sm font-bold mt-0.5">{student.StudentNameBn}</p>}
            <table className="w-full mt-3 border-collapse text-xs">
              <tbody>
                <tr>
                  <td className="border border-black px-2 py-1 font-bold bg-gray-100 w-1/4">Student ID</td>
                  <td className="border border-black px-2 py-1 font-mono font-bold w-1/4">{student.ID}</td>
                  <td className="border border-black px-2 py-1 font-bold bg-gray-100 w-1/4">Status</td>
                  <td className="border border-black px-2 py-1 font-bold w-1/4">{student.Status || 'Active'}</td>
                </tr>
                <tr>
                  <td className="border border-black px-2 py-1 font-bold bg-gray-100">Class</td>
                  <td className="border border-black px-2 py-1 font-bold">
                    {student.ClassEn || '—'} {student.ClassBn ? `(${student.ClassBn})` : ''}
                  </td>
                  <td className="border border-black px-2 py-1 font-bold bg-gray-100">Roll / Session</td>
                  <td className="border border-black px-2 py-1 font-bold">
                    {student.Roll || '—'} / {student.Session || '—'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Official 2-Column Data Tables */}
        <div className="grid grid-cols-2 gap-4 text-xs flex-1">
          <PrintTable title="Academic Information">
            <PrintRow label="Student ID" value={student.ID} mono />
            <PrintRow label="Class" value={`${student.ClassEn || '—'} (${student.ClassBn || '—'})`} />
            <PrintRow label="Roll Number" value={student.Roll} />
            <PrintRow label="Session" value={student.Session} />
            {student.Group && <PrintRow label="Group" value={student.Group} />}
            {student.FourthSubject && <PrintRow label="4th Subject" value={student.FourthSubject} />}
            {student.AdmissionDate && <PrintRow label="Admission Date" value={formatDate(student.AdmissionDate)} />}
          </PrintTable>

          <PrintTable title="Personal Information">
            <PrintRow label="Date of Birth" value={formatDate(student.DOB)} />
            {studentAge && <PrintRow label="Age" value={studentAge} />}
            <PrintRow label="Gender" value={student.Gender || '—'} />
            <PrintRow label="Blood Group" value={student.BloodGroup || '—'} />
            <PrintRow label="Religion" value={student.Religion || 'Islam'} />
          </PrintTable>

          <PrintTable title="Guardian Information">
            <PrintRow label="Father's Name (En)" value={student.FatherNameEn || '—'} />
            <PrintRow label="পিতার নাম (বাংলা)" value={student.FatherNameBn || '—'} />
            <PrintRow label="Mother's Name (En)" value={student.MotherNameEn || '—'} />
            <PrintRow label="মাতার নাম (বাংলা)" value={student.MotherNameBn || '—'} />
          </PrintTable>

          <PrintTable title="Address Information">
            <PrintRow label="Address (Bn)" value={presentAddressBn || '—'} />
            {presentAddressEn && <PrintRow label="Address (En)" value={presentAddressEn} />}
            {student.PostOffice && <PrintRow label="Post Office" value={student.PostOffice} />}
            {student.PostCode && <PrintRow label="Post Code" value={student.PostCode} mono />}
            {student.WardNo && <PrintRow label="Ward No." value={student.WardNo} />}
          </PrintTable>
        </div>

        {/* Bottom Signatures & Footer */}
        <div className="mt-auto pt-12">
          <div className="flex justify-between items-end mb-4">
            <div className="w-48 text-center">
              <div className="border-t border-black pt-1 text-xs font-bold">Guardian&apos;s Signature</div>
            </div>
            <div className="w-52 text-center">
              <div className="border-t border-black pt-1 text-xs font-bold">Superintendent / Principal</div>
              <div className="text-[10px]">{INSTITUTE_NAME_EN}</div>
            </div>
          </div>
          <div className="border-t border-dashed border-black pt-2 flex justify-between text-[9px]">
            <span>Verify: {currentUrl}</span>
            <span>Printed: {new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
          </div>
        </div>
      </div>

      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm 12mm;
          }
          body {
            background: #ffffff !important;
            color: #000000 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .print-sheet {
            min-height: 274mm;
          }
        }
      `}</style>
    </div>
  );
}

/* ==================== SCREEN SUB-COMPONENTS ==================== */

const DataCard = ({ title, subtitle, icon: Icon, children }) => (
  <section className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_2px_10px_rgba(11,34,57,0.03)] overflow-hidden">
    <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-slate-100 text-[#0B2239] flex items-center justify-center">
          <Icon size={15} />
        </div>
        <h3 className="text-sm font-extrabold text-slate-900">{title}</h3>
      </div>
      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{subtitle}</span>
    </div>
    <div className="divide-y divide-slate-100 px-5 py-1">{children}</div>
  </section>
);

const DataRow = ({ label, value, mono = false }) => (
  <div className="py-2.5 flex items-start justify-between gap-4">
    <span className="text-xs font-semibold text-slate-500 shrink-0 max-w-[46%]">{label}</span>
    <span className={`text-xs sm:text-[13px] font-bold text-slate-900 text-right break-words ${mono ? 'font-mono' : ''}`}>
      {value || '—'}
    </span>
  </div>
);

/* ==================== PRINT SUB-COMPONENTS ==================== */

const PrintTable = ({ title, children }) => (
  <div className="border border-black">
    <div className="bg-gray-100 border-b border-black px-2.5 py-1 font-black uppercase text-[10px] tracking-wider">
      {title}
    </div>
    <table className="w-full border-collapse">
      <tbody>{children}</tbody>
    </table>
  </div>
);

const PrintRow = ({ label, value, mono = false }) => (
  <tr className="border-b border-gray-300 last:border-b-0">
    <td className="px-2.5 py-1.5 font-bold text-[10px] w-2/5 align-top">{label}</td>
    <td className={`px-2.5 py-1.5 text-[11px] text-right align-top ${mono ? 'font-mono font-bold' : ''}`}>
      {value || '—'}
    </td>
  </tr>
);