import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  Hash,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  UserRound,
  XCircle
} from 'lucide-react';
import { protoyonCertificateApi } from '../services/studentApiService';
import { DEFAULT_IMAGE } from '../config/systemConfig';

const formatDate = (value) => {
  if (!value) return '—';
  return new Intl.DateTimeFormat('bn-BD', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'Asia/Dhaka'
  }).format(new Date(value));
};

const ProtoyonCertificateVerificationPage = () => {
  const { publicId } = useParams();
  const navigate = useNavigate();
  const [certificate, setCertificate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchNumber, setSearchNumber] = useState('');

  useEffect(() => {
    let active = true;
    setSearchNumber(publicId || '');
    if (!publicId) {
      setCertificate(null);
      setError('');
      setLoading(false);
      return () => { active = false; };
    }
    setLoading(true);
    setError('');
    protoyonCertificateApi.publicVerify(publicId)
      .then((result) => {
        if (active) setCertificate(result);
      })
      .catch((requestError) => {
        if (!active) return;
        setError(requestError?.response?.data?.message || requestError?.message || 'যাচাই করা যায়নি।');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [publicId]);

  const isValid = certificate?.verificationStatus === 'VALID';
  const address = certificate?.student?.permanentAddress || {};
  const permanentAddress = [
    address.houseNameBn,
    address.villageBn,
    address.unionBn,
    address.upazilaBn ? `${address.upazilaBn}-${address.postCode || ''}` : '',
    address.districtBn
  ].filter(Boolean).join(', ');
  const handleSearch = (event) => {
    event.preventDefault();
    const identifier = searchNumber.trim();
    if (!identifier) {
      setError('প্রত্যয়ন নম্বর দিন।');
      return;
    }
    navigate(`/certificate/verify/${encodeURIComponent(identifier)}`);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] flex flex-col items-center justify-center font-bangla px-4">
        <Loader2 size={38} className="animate-spin text-[#0B2239] mb-4" />
        <p className="text-sm font-bold text-slate-700">প্রত্যয়ন পত্রের তথ্য যাচাই করা হচ্ছে...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F3F5F9] text-slate-900 font-bangla">
      <header className="bg-white border-b border-slate-200/90">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/logo.png"
              alt="Logo"
              onError={(event) => { event.currentTarget.style.display = 'none'; }}
              className="w-9 h-9 object-contain shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-[#0B2239] leading-tight truncate">
                আবদুর রাজ্জাক দাখিল মাদরাসা
              </h1>
              <p className="text-[11px] text-slate-500 truncate">সরফভাটা, রাঙ্গুনিয়া, চট্টগ্রাম</p>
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

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-14">
        <section className="mb-6 overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-[0_8px_30px_rgba(11,34,57,0.06)]">
          <div className="grid gap-5 px-5 py-5 sm:px-7 lg:grid-cols-[1fr_auto] lg:items-center">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-[#0B2239]/5 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[#0B2239]">
                <ShieldCheck size={12} /> Official Certificate Verification
              </div>
              <h2 className="mt-2 text-xl font-extrabold text-slate-900 sm:text-2xl">প্রত্যয়ন পত্র যাচাই করুন</h2>
              <p className="mt-1 text-xs font-semibold text-slate-500">প্রত্যয়ন পত্রে বা QR কোডে থাকা নম্বরটি দিন।</p>
            </div>
            <form onSubmit={handleSearch} className="flex gap-2 lg:min-w-[420px]">
              <div className="relative flex-1">
                <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={searchNumber}
                  onChange={(event) => setSearchNumber(event.target.value)}
                  inputMode="numeric"
                  placeholder="প্রত্যয়ন নম্বর"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-3 font-mono text-sm font-bold text-slate-800 outline-none focus:border-[#0B2239] focus:bg-white focus:ring-4 focus:ring-[#0B2239]/10"
                />
              </div>
              <button
                type="submit"
                className="shrink-0 rounded-xl bg-[#0B2239] px-5 py-3 text-xs font-black text-white transition hover:bg-[#133252]"
              >
                যাচাই
              </button>
            </form>
          </div>
        </section>

        {!publicId && !error ? (
          <section className="rounded-3xl border border-dashed border-slate-300 bg-white/70 px-5 py-16 text-center">
            <ShieldCheck size={42} className="mx-auto text-slate-300" />
            <p className="mt-4 text-sm font-extrabold text-slate-700">প্রত্যয়ন নম্বর প্রদান করুন</p>
            <p className="mt-1 text-xs font-semibold text-slate-500">উপরের ফর্মে নম্বর লিখে যাচাই করুন।</p>
          </section>
        ) : error ? (
          <section className="max-w-2xl mx-auto overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-[0_8px_30px_rgba(11,34,57,0.06)]">
            <div className="bg-[#0B2239] px-6 py-7 text-white">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-bold text-amber-200">
                <ShieldCheck size={13} />
                অফিসিয়াল প্রত্যয়ন ভেরিফিকেশন
              </div>
              <h2 className="mt-3 text-2xl font-extrabold">প্রত্যয়ন পত্র যাচাই</h2>
            </div>
            <div className="px-6 py-10 text-center">
              <XCircle size={48} className="mx-auto text-red-500" />
              <p className="mt-4 text-base font-extrabold text-red-700">প্রত্যয়ন পত্র পাওয়া যায়নি</p>
              <p className="mt-2 text-sm font-medium text-slate-600">{error}</p>
              <p className="mt-5 text-xs text-slate-400">প্রত্যয়ন নম্বর বা QR কোডটি সঠিক কিনা যাচাই করুন।</p>
            </div>
          </section>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <aside className="lg:col-span-4 lg:sticky lg:top-6 space-y-4">
              <section className="bg-white rounded-3xl border border-slate-200/90 shadow-[0_8px_30px_rgba(11,34,57,0.06)] overflow-hidden">
                <div className="bg-[#0B2239] px-5 py-6 text-center text-white">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-300/90">
                    ABDUR RAZZAQ DAKHIL MADRASAH
                  </p>
                  <p className="text-[11px] text-slate-300 mt-1">প্রত্যয়ন পত্র যাচাই</p>
                </div>
                <div className="px-6 pb-6 pt-5 text-center">
                  <div className="relative mx-auto w-28">
                    <div className="h-32 w-28 overflow-hidden rounded-2xl border-4 border-white bg-slate-100 shadow-lg">
                      <img
                        src={certificate.student?.profilePicture?.url || DEFAULT_IMAGE}
                        alt={certificate.student?.fullNameBng || 'শিক্ষার্থী'}
                        onError={(event) => { event.currentTarget.src = DEFAULT_IMAGE; }}
                        className="h-full w-full object-cover grayscale-[15%]"
                      />
                    </div>
                    <span className={`absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-wider text-white shadow-sm ${isValid ? 'border-emerald-700 bg-emerald-600' : 'border-red-700 bg-red-600'}`}>
                      {isValid ? 'বৈধ পত্র' : 'মেয়াদ শেষ'}
                    </span>
                  </div>
                  <h1 className="mt-5 text-xl font-extrabold text-slate-900">
                    {certificate.student?.fullNameBng || 'শিক্ষার্থীর নাম নেই'}
                  </h1>
                  <p className="mt-1 text-sm font-bold text-slate-500">
                    {certificate.student?.fullNameEng || '—'}
                  </p>

                  <div className="mt-5 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">প্রত্যয়ন নম্বর</p>
                    <p className="mt-1 font-mono text-sm font-extrabold text-[#0B2239] break-all">
                      {certificate.certificateNumber}
                    </p>
                  </div>
                </div>
              </section>

              <section className="bg-white rounded-2xl border border-slate-200/90 p-4 flex items-center gap-4">
                <div className="w-11 h-11 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
                  <BadgeCheck size={21} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900">Verified Digital Record</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                    মাদ্রাসার মূল ডাটাবেজ থেকে সরাসরি যাচাইকৃত প্রত্যয়ন পত্র।
                  </p>
                </div>
              </section>
            </aside>

            <section className="lg:col-span-8 space-y-5">
              <div className={`rounded-3xl border p-5 sm:p-6 ${isValid ? 'border-emerald-200 bg-emerald-50/70' : 'border-red-200 bg-red-50/70'}`}>
                <div className="flex items-start gap-3">
                  {isValid
                    ? <CheckCircle2 size={25} className="shrink-0 text-emerald-700" />
                    : <XCircle size={25} className="shrink-0 text-red-700" />}
                  <div>
                    <p className={`text-sm font-extrabold ${isValid ? 'text-emerald-900' : 'text-red-900'}`}>
                      {isValid ? 'প্রত্যয়ন পত্রটি বৈধ ও কার্যকর' : 'প্রত্যয়ন পত্রের মেয়াদ শেষ'}
                    </p>
                    <p className={`mt-1 text-xs font-semibold ${isValid ? 'text-emerald-800/80' : 'text-red-800/80'}`}>
                      {isValid
                        ? 'এই রেকর্ডটি মাদ্রাসার সার্ভারে সংরক্ষিত এবং সর্বশেষ যাচাই সফল হয়েছে।'
                        : 'নির্ধারিত মেয়াদ অতিক্রান্ত হওয়ায় এই প্রত্যয়ন পত্রটি এখন কার্যকর নয়।'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-[0_8px_30px_rgba(11,34,57,0.06)] overflow-hidden">
                <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center gap-2">
                  <UserRound size={16} className="text-[#0B2239]" />
                  <h2 className="text-sm font-extrabold text-slate-900">শিক্ষার্থীর তথ্য</h2>
                </div>
                <div className="p-5 sm:p-6">
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1">
                    <DetailRow icon={<UserRound size={14} />} label="শিক্ষার্থীর নাম" value={certificate.student?.fullNameBng || '—'} />
                    <DetailRow icon={<UserRound size={14} />} label="Student's Name" value={certificate.student?.fullNameEng || '—'} />
                    <DetailRow icon={<Hash size={14} />} label="স্টুডেন্ট আইডি" value={certificate.student?.studentCode || '—'} />
                    <DetailRow icon={<MapPin size={14} />} label="শ্রেণি" value={certificate.student?.classBn || '—'} />
                    <DetailRow icon={<Hash size={14} />} label="রোল" value={certificate.student?.roll || '—'} />
                    <DetailRow icon={<Hash size={14} />} label="শিক্ষাবর্ষ" value={certificate.student?.session || '—'} />
                    <DetailRow icon={<CalendarDays size={14} />} label="জন্ম তারিখ" value={formatDate(certificate.student?.dateOfBirth)} />
                    <DetailRow icon={<Hash size={14} />} label="জন্ম নিবন্ধন নম্বর" value={certificate.student?.brnNumber || '—'} />
                    <DetailRow icon={<UserRound size={14} />} label="পিতার নাম" value={certificate.student?.fathersNameBng || '—'} />
                    <DetailRow icon={<UserRound size={14} />} label="মাতার নাম" value={certificate.student?.mothersNameBng || '—'} />
                    <DetailRow icon={<MapPin size={14} />} label="স্থায়ী ঠিকানা" value={permanentAddress || '—'} />
                    <DetailRow icon={<CalendarDays size={14} />} label="ইস্যুর তারিখ" value={formatDate(certificate.issuedAt)} />
                    <DetailRow icon={<CalendarDays size={14} />} label="মেয়াদ শেষ" value={formatDate(certificate.expiresAt)} />
                  </dl>
                </div>
              </div>

              <p className="text-center text-[11px] font-medium text-slate-400">
                এই যাচাই তথ্য প্রত্যয়ন পত্রের সার্ভার-সংরক্ষিত রেকর্ড থেকে দেখানো হয়েছে।
              </p>
              {certificate.authority && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                  <p className="text-[10px] font-black uppercase tracking-wider text-amber-800">প্রত্যয়ন প্রদানকারী</p>
                  <p className="mt-1 text-sm font-extrabold text-slate-900">{certificate.authority.name}</p>
                  <p className="mt-0.5 text-xs font-semibold text-slate-600">
                    {certificate.authority.title} · {certificate.authority.phone}
                  </p>
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <footer className="py-5 text-center text-xs text-slate-400">
        © {new Date().getFullYear()} আবদুর রাজ্জাক দাখিল মাদরাসা · সরফভাটা, রাঙ্গুনিয়া, চট্টগ্রাম
      </footer>
    </div>
  );
};

const DetailRow = ({ icon, label, value }) => (
  <div className="flex items-start gap-3 border-b border-slate-100 py-3.5">
    <span className="mt-0.5 text-slate-400">{icon}</span>
    <div className="min-w-0">
      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</dt>
      <dd className="mt-1 text-sm font-extrabold text-slate-800 break-words">{value}</dd>
    </div>
  </div>
);

export default ProtoyonCertificateVerificationPage;
