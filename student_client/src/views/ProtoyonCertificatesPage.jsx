import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ExternalLink, Loader2, Printer, RefreshCw, Search, Trash2 } from 'lucide-react';
import { protoyonCertificateApi } from '../services/studentApiService';
import { printSavedProtoyonCertificates } from '../utils/protoyonCertificatePrint';

const formatDate = (value) => {
  if (!value) return '—';
  return new Intl.DateTimeFormat('bn-BD', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'Asia/Dhaka'
  }).format(new Date(value));
};

const ProtoyonCertificatesPage = ({ onBack, onCreate, showToast }) => {
  const [certificates, setCertificates] = useState([]);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [deletingId, setDeletingId] = useState('');
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const showToastRef = useRef(showToast);
  const pageRef = useRef(1);
  showToastRef.current = showToast;

  const loadCertificates = useCallback(async (reset = true) => {
    setLoading(true);
    setError('');
    const page = reset ? 1 : pageRef.current + 1;
    try {
      const result = await protoyonCertificateApi.list(page);
      const records = result.certificates || [];
      const pagination = result.pagination || {};
      setCertificates((current) => reset ? records : [...current, ...records]);
      if (reset) setSelectedIds(new Set());
      pageRef.current = page;
      setTotal(Number(pagination.total) || 0);
      setHasMore(page < (Number(pagination.pages) || 0));
    } catch (requestError) {
      const message = requestError?.response?.data?.message
        || requestError?.message
        || 'প্রত্যয়ন পত্র লোড করা যায়নি।';
      setError(message);
      showToastRef.current(message, 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCertificates();
  }, [loadCertificates]);

  const selectedCertificates = useMemo(
    () => certificates.filter((certificate) => selectedIds.has(certificate._id)),
    [certificates, selectedIds]
  );
  const allSelected = certificates.length > 0
    && certificates.every((certificate) => selectedIds.has(certificate._id));
  const filteredCertificates = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return certificates;
    return certificates.filter((certificate) => {
      const snapshot = certificate.studentSnapshot || {};
      return String(snapshot.fullNameBng || '').toLowerCase().includes(term)
        || String(certificate.studentCode || '').includes(term)
        || String(certificate.certificateNumber || '').toLowerCase().includes(term)
        || String(certificate.classBn || '').includes(term);
    });
  }, [certificates, search]);

  const toggleCertificate = (id) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelectedIds(allSelected
      ? new Set()
      : new Set(certificates.map((certificate) => certificate._id)));
  };

  const handlePrint = () => {
    try {
      printSavedProtoyonCertificates(selectedCertificates);
    } catch (printError) {
      showToast(printError?.message || 'প্রত্যয়ন পত্র প্রিন্ট করা যায়নি।', 'error');
    }
  };

  const handleDelete = async (certificate) => {
    if (!window.confirm(`"${certificate.certificateNumber}" নম্বরের প্রত্যয়ন পত্র ডিলিট করবেন?`)) return;
    setDeletingId(certificate._id);
    try {
      await protoyonCertificateApi.remove(certificate._id);
      setCertificates((current) => current.filter((item) => item._id !== certificate._id));
      setSelectedIds((current) => {
        const next = new Set(current);
        next.delete(certificate._id);
        return next;
      });
      setTotal((current) => Math.max(0, current - 1));
      showToastRef.current('প্রত্যয়ন পত্র ডিলিট করা হয়েছে।', 'success');
    } catch (requestError) {
      showToastRef.current(
        requestError?.response?.data?.message || 'প্রত্যয়ন পত্র ডিলিট করা যায়নি।',
        'error'
      );
    } finally {
      setDeletingId('');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    if (!window.confirm(`নির্বাচিত ${selectedIds.size}টি প্রত্যয়ন পত্র ডিলিট করবেন?`)) return;
    setBulkDeleting(true);
    try {
      await protoyonCertificateApi.removeBulk([...selectedIds]);
      setCertificates((current) => current.filter((item) => !selectedIds.has(item._id)));
      setTotal((current) => Math.max(0, current - selectedIds.size));
      setSelectedIds(new Set());
      showToastRef.current('নির্বাচিত প্রত্যয়ন পত্র ডিলিট করা হয়েছে।', 'success');
    } catch (requestError) {
      showToastRef.current(
        requestError?.response?.data?.message || 'প্রত্যয়ন পত্র ডিলিট করা যায়নি।',
        'error'
      );
    } finally {
      setBulkDeleting(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 px-4 pb-24 pt-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 shadow-sm hover:bg-slate-100"
            aria-label="ফিরে যান"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-black text-slate-900 sm:text-2xl">সংরক্ষিত প্রত্যয়ন পত্র</h1>
            <p className="mt-1 text-xs font-semibold text-slate-500">
              সংরক্ষিত পত্র বেছে পরে প্রিন্ট করুন বা QR যাচাই লিংক খুলুন।
            </p>
          </div>
          <button
            type="button"
            onClick={() => loadCertificates(true)}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-black text-slate-700 shadow-sm hover:bg-slate-100 disabled:opacity-60"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            রিফ্রেশ
          </button>
          {onCreate && (
            <button
              type="button"
              onClick={onCreate}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-black text-amber-800 hover:bg-amber-100"
            >
              নতুন তৈরি
            </button>
          )}
          {selectedCertificates.length > 0 && (
            <button
              type="button"
              onClick={handleBulkDelete}
              disabled={bulkDeleting}
              className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-black text-red-700 hover:bg-red-100 disabled:opacity-60"
            >
              <Trash2 size={15} />
              {bulkDeleting ? 'ডিলিট হচ্ছে…' : `নির্বাচিত ডিলিট (${selectedCertificates.length})`}
            </button>
          )}
          <button
            type="button"
            onClick={handlePrint}
            disabled={selectedCertificates.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-black text-white shadow-lg shadow-amber-600/20 hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Printer size={15} />
            নির্বাচিত প্রিন্ট ({selectedCertificates.length})
          </button>
        </header>

        {error && !loading && (
          <div role="alert" className="mb-4 flex items-center justify-between rounded-2xl bg-red-50 p-4 text-sm font-bold text-red-700">
            <span>{error}</span>
            <button type="button" onClick={loadCertificates} className="underline">আবার চেষ্টা</button>
          </div>
        )}

        <div className="mb-4 flex items-center rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="নাম, স্টুডেন্ট আইডি, শ্রেণি বা প্রত্যয়ন নম্বর খুঁজুন"
              className="w-full rounded-xl border-0 bg-slate-50 py-3 pl-10 pr-4 text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-amber-500/30"
            />
          </div>
        </div>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
            <input
              type="checkbox"
              aria-label="সব প্রত্যয়ন পত্র নির্বাচন করুন"
              checked={allSelected}
              onChange={toggleAll}
              disabled={certificates.length === 0 || loading}
              className="h-4 w-4 accent-amber-600"
            />
            <span className="text-xs font-black text-slate-600">
              {loading ? 'লোড হচ্ছে…' : `মোট ${total}টি পত্র`}
            </span>
            <span className="ml-auto text-[11px] font-semibold text-slate-400">
              {certificates.length}টি দেখানো হয়েছে · লোড করা সব নির্বাচন
            </span>
          </div>

          {loading ? (
            <div className="flex min-h-48 items-center justify-center gap-2 text-sm font-bold text-slate-500">
              <Loader2 size={18} className="animate-spin" /> পত্রগুলো লোড হচ্ছে…
            </div>
          ) : filteredCertificates.length === 0 ? (
            <div className="px-5 py-16 text-center">
              <p className="font-black text-slate-700">
                {search ? 'খোঁজার সাথে মিল পাওয়া যায়নি' : 'এখনো কোনো প্রত্যয়ন পত্র সংরক্ষণ করা হয়নি'}
              </p>
              <p className="mt-2 text-xs font-semibold text-slate-500">
                {search ? 'অন্যান্য শব্দ দিয়ে আবার খোঁজার চেষ্টা করুন।' : 'Export অথবা শিক্ষার্থীর প্রোফাইল থেকে পত্র সংরক্ষণ করুন।'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredCertificates.map((certificate) => {
                const snapshot = certificate.studentSnapshot || {};
                const expired = new Date(certificate.expiresAt) < new Date();
                const verifyUrl = `${window.location.origin}/certificate/verify/${encodeURIComponent(certificate.certificateNumber || certificate.publicId)}`;
                return (
                  <div key={certificate._id} className="flex items-center gap-3 px-4 py-4 hover:bg-slate-50/70 sm:px-5">
                    <input
                      type="checkbox"
                      aria-label={`${snapshot.fullNameBng || certificate.studentCode} নির্বাচন করুন`}
                      checked={selectedIds.has(certificate._id)}
                      onChange={() => toggleCertificate(certificate._id)}
                      className="h-4 w-4 shrink-0 accent-amber-600"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-black text-slate-800">
                          {snapshot.fullNameBng || 'নাম নেই'}
                        </p>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${expired ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-700'}`}>
                          {expired ? 'মেয়াদ শেষ' : 'বৈধ'}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] font-medium text-slate-500">
                        আইডি: {certificate.studentCode} · শ্রেণি: {certificate.classBn || '—'} · রোল: {snapshot.roll || '—'}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        নম্বর: <span className="font-mono font-bold">{certificate.certificateNumber}</span>
                        {' · '}ইস্যু: {formatDate(certificate.issuedAt)}
                        {' · '}মেয়াদ: {formatDate(certificate.expiresAt)}
                      </p>
                    </div>
                    <a
                      href={verifyUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-2 text-[11px] font-black text-sky-700 hover:bg-sky-50"
                    >
                      <ExternalLink size={14} />
                      <span className="hidden sm:inline">যাচাই</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDelete(certificate)}
                      disabled={deletingId === certificate._id || bulkDeleting}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-2 text-[11px] font-black text-red-600 hover:bg-red-50 disabled:opacity-50"
                      aria-label={`${certificate.certificateNumber} ডিলিট করুন`}
                    >
                      <Trash2 size={14} />
                      <span className="hidden sm:inline">
                        {deletingId === certificate._id ? 'ডিলিট হচ্ছে' : 'ডিলিট'}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          {!loading && hasMore && (
            <div className="border-t border-slate-100 p-4 text-center">
              <button
                type="button"
                onClick={() => loadCertificates(false)}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-black text-slate-700 hover:bg-slate-50"
              >
                আরও পত্র দেখুন
              </button>
            </div>
          )}
        </section>
      </div>
    </main>
  );
};

export default ProtoyonCertificatesPage;
