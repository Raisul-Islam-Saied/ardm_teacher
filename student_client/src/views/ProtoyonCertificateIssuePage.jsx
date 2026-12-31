import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  FileCheck2,
  Hash,
  Loader2,
  Save,
  Search,
  ShieldCheck,
  UserRound,
  Users
} from 'lucide-react';
import { protoyonCertificateApi, studentApi } from '../services/studentApiService';

const toDateInputValue = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const addMonthsClamped = (date, months) => {
  const targetMonth = date.getMonth() + months;
  const targetYear = date.getFullYear() + Math.floor(targetMonth / 12);
  const normalizedMonth = ((targetMonth % 12) + 12) % 12;
  const finalDay = new Date(targetYear, normalizedMonth + 1, 0).getDate();
  return new Date(targetYear, normalizedMonth, Math.min(date.getDate(), finalDay));
};

const readSelectedStudents = () => {
  try {
    const parsed = JSON.parse(sessionStorage.getItem('ardm_certificate_issue_students') || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const getCode = (student) => String(student.studentCode || student.ID || '').trim();
const getName = (student) => student.fullNameBng || student.StudentNameBn || 'নাম নেই';

const ProtoyonCertificateIssuePage = () => {
  const navigate = useNavigate();
  const [students, setStudents] = useState(readSelectedStudents);
  const [allStudents, setAllStudents] = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [search, setSearch] = useState('');
  const [expiresAt, setExpiresAt] = useState(() => toDateInputValue(addMonthsClamped(new Date(), 3)));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const today = toDateInputValue(new Date());

  useEffect(() => {
    let active = true;
    if (students.length > 0) return undefined;
    setLoadingStudents(true);
    studentApi.list({ status: 'Active', limit: 500 })
      .then((records) => {
        if (active) setAllStudents(Array.isArray(records) ? records : []);
      })
      .catch(() => {
        if (active) setAllStudents([]);
      })
      .finally(() => {
        if (active) setLoadingStudents(false);
      });
    return () => {
      active = false;
    };
  }, [students.length]);

  const filteredStudents = useMemo(() => {
    const source = students.length > 0 ? students : allStudents;
    const term = search.trim().toLowerCase();
    if (!term) return source;
    return source.filter((student) => (
      getName(student).toLowerCase().includes(term)
      || getCode(student).includes(term)
      || String(student.ClassBn || student.classBn || '').toLowerCase().includes(term)
    ));
  }, [search, students, allStudents]);

  const removeStudent = (studentCode) => {
    setStudents((current) => current.filter((student) => getCode(student) !== studentCode));
  };

  const addStudent = (student) => {
    setStudents((current) => {
      if (current.some((item) => getCode(item) === getCode(student))) return current;
      return [...current, {
        ID: student.studentCode || student.ID || '',
        studentCode: student.studentCode || student.ID || '',
        StudentNameBn: student.fullNameBng || student.StudentNameBn || '',
        StudentNameEn: student.fullNameEng || student.StudentNameEn || '',
        ClassBn: student.classBn || student.ClassBn || '',
        Roll: student.roll ?? student.Roll ?? '',
        Session: student.session || student.Session || '',
        ImageURL: student.profilePicture?.url || student.ImageURL || ''
      }];
    });
  };

  const handleSave = async () => {
    if (students.length === 0) {
      setError('কমপক্ষে একজন শিক্ষার্থী নির্বাচন করুন।');
      return;
    }
    if (!expiresAt) {
      setError('মেয়াদ শেষের তারিখ নির্বাচন করুন।');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await protoyonCertificateApi.create(students.map(getCode), expiresAt);
      sessionStorage.removeItem('ardm_certificate_issue_students');
      navigate('/certificates');
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message
        || requestError?.message
        || 'প্রত্যয়ন পত্র সংরক্ষণ করা যায়নি।'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F5F9] font-bangla text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex min-h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 transition hover:bg-slate-50"
            aria-label="পূর্ববর্তী পেজে ফিরুন"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-amber-700">Certificate Workspace</p>
            <h1 className="truncate text-lg font-black text-slate-900 sm:text-xl">নতুন প্রত্যয়ন পত্র তৈরি</h1>
          </div>
          <span className="hidden items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-black text-emerald-700 sm:flex">
            <ShieldCheck size={15} /> সার্ভার-ভেরিফাইড
          </span>
          <button
            type="button"
            onClick={() => navigate('/certificates')}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-black text-slate-700 shadow-sm hover:bg-slate-50"
          >
            সংরক্ষিত পত্র
          </button>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-4 py-6 sm:px-6 lg:grid-cols-12">
        <section className="space-y-5 lg:col-span-8">
          <div className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-[0_8px_30px_rgba(11,34,57,0.06)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B2239] text-white">
                  <Users size={18} />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">নির্বাচিত শিক্ষার্থী</h2>
                  <p className="mt-0.5 text-[11px] font-semibold text-slate-500">মোট {students.length} জন · প্রয়োজনে তালিকা থেকে বাদ দিন</p>
                </div>
              </div>
              <span className="rounded-full bg-amber-50 px-3 py-1.5 text-[11px] font-black text-amber-700">
                সর্বোচ্চ ৫০০ জন
              </span>
            </div>

            <div className="border-b border-slate-100 px-5 py-3 sm:px-6">
              <div className="relative">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="নাম, স্টুডেন্ট আইডি বা শ্রেণি দিয়ে তালিকা খুঁজুন"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm font-bold outline-none transition focus:border-[#0B2239] focus:bg-white focus:ring-4 focus:ring-[#0B2239]/10"
                />
              </div>
            </div>

            <div className="max-h-[520px] overflow-y-auto p-3 sm:p-4">
              {loadingStudents && students.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-16 text-sm font-bold text-slate-500">
                  <Loader2 size={18} className="animate-spin" /> শিক্ষার্থী লোড হচ্ছে…
                </div>
              ) : filteredStudents.length === 0 ? (
                <div className="py-16 text-center">
                  <UserRound size={38} className="mx-auto text-slate-300" />
                  <p className="mt-3 font-extrabold text-slate-700">কোনো শিক্ষার্থী পাওয়া যায়নি</p>
                  <p className="mt-1 text-xs text-slate-500">নাম বা স্টুডেন্ট আইডি দিয়ে খুঁজে নতুন পত্র তৈরি করুন।</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {filteredStudents.map((student) => (
                    <article
                      key={getCode(student)}
                      className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 transition hover:border-amber-300 hover:shadow-sm"
                    >
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100">
                        {(student.ImageURL || student.profilePicture?.url)
                          ? <img src={student.profilePicture?.url || student.ImageURL} alt="" className="h-full w-full object-cover" />
                          : <UserRound size={20} className="text-slate-400" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-extrabold text-slate-800">{getName(student)}</p>
                        <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                          <Hash size={12} /> {getCode(student)}
                          <span>·</span>
                          {student.ClassBn || student.classBn || '—'} শ্রেণি
                          <span>·</span>
                          রোল {student.Roll ?? student.roll ?? '—'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => students.length > 0
                          ? removeStudent(getCode(student))
                          : addStudent(student)}
                        className={`rounded-lg px-2 py-1.5 text-[11px] font-black ${students.length > 0 ? 'text-red-600 hover:bg-red-50' : 'text-emerald-700 hover:bg-emerald-50'}`}
                      >
                        {students.length > 0 ? 'বাদ দিন' : 'যোগ দিন'}
                      </button>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        <aside className="lg:col-span-4">
          <div className="sticky top-24 space-y-4">
            <section className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-[0_8px_30px_rgba(11,34,57,0.06)]">
              <div className="bg-[#0B2239] px-5 py-5 text-white">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-amber-300">
                    <CalendarDays size={19} />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300">Validity</p>
                    <h2 className="text-sm font-extrabold">মেয়াদ ও সার্টিফিকেট</h2>
                  </div>
                </div>
              </div>

              <div className="space-y-5 p-5">
                <label className="block">
                  <span className="mb-2 block text-xs font-black text-slate-700">মেয়াদ শেষের তারিখ</span>
                  <input
                    required
                    type="date"
                    min={today}
                    value={expiresAt}
                    onChange={(event) => setExpiresAt(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm font-bold text-slate-800 outline-none transition focus:border-amber-500 focus:bg-white focus:ring-4 focus:ring-amber-100"
                  />
                  <span className="mt-2 block text-[11px] font-semibold leading-relaxed text-slate-500">
                    ডিফল্ট ৩ মাস। তারিখ পরিবর্তন করলে নতুন মেয়াদ সংরক্ষিত রেকর্ডে ব্যবহার হবে।
                  </span>
                </label>

                <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-700" />
                    <div>
                      <p className="text-xs font-extrabold text-emerald-900">সংরক্ষণ প্রক্রিয়া</p>
                      <p className="mt-1 text-[11px] font-semibold leading-relaxed text-emerald-800/80">
                        তথ্য সার্ভারে সংরক্ষিত হবে। QR যাচাই নম্বর স্বয়ংক্রিয়ভাবে তৈরি হবে। এখনই প্রিন্ট হবে না।
                      </p>
                    </div>
                  </div>
                </div>

                {error && (
                  <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-bold text-red-700">
                    {error}
                  </p>
                )}

                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving || students.length === 0}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-3.5 text-sm font-black text-white shadow-lg shadow-amber-600/20 transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? <Loader2 size={17} className="animate-spin" /> : <Save size={17} />}
                  {saving ? 'সার্ভারে সংরক্ষণ হচ্ছে…' : `সংরক্ষণ করুন (${students.length})`}
                </button>
              </div>
            </section>

            <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
              <FileCheck2 size={20} className="shrink-0 text-sky-700" />
              <p className="text-[11px] font-semibold leading-relaxed text-slate-500">
                সংরক্ষণ শেষে প্রত্যয়ন পেজে Checkbox থেকে একক বা একাধিক পত্র প্রিন্ট করুন।
              </p>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
};

export default ProtoyonCertificateIssuePage;
