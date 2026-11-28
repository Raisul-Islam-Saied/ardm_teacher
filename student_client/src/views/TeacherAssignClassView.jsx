import {
    AlertCircle,
    Award,
    BookOpen,
    Check,
    CheckCircle2,
    ChevronLeft,
    Loader2,
    Lock,
    RefreshCw,
    RotateCcw,
    Save,
    Search,
    Shield,
    Users,
    X
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CONFIG, DEFAULT_IMAGE } from '../config/systemConfig';
import { toUiUser } from '../models/studentModel';
import axiosClient, { extractApiErrorMessage } from '../services/axiosClient';
import { authApi, teacherPortalApi } from '../services/studentApiService';

const RAW_CLASSES = [
  'প্লে', 'নার্সারি', 'কেজি',
  '১ম', '২য়', '৩য়', '৪র্থ', '৫ম',
  '৬ষ্ঠ', '৭ম', '৮ম', '৯ম', '১০ম'
];

const normalizeAssignedClass = (val = '') =>
  String(val || '').trim().replace(/\u09AF\u09BC/g, '\u09DF');

const toServerAssignedClass = (val = '') =>
  normalizeAssignedClass(val).replace(/\u09DF/g, '\u09AF\u09BC');

const CLASS_LIST = RAW_CLASSES.map(normalizeAssignedClass);

const TeacherAssignClassView = () => {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState(null);
  const [authLoaded, setAuthLoaded] = useState(false);

  const [teachers, setTeachers] = useState([]);
  const [drafts, setDrafts] = useState({}); // { [teacherId]: { assignedClass, canEditAssignedClass } }
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [savingId, setSavingId] = useState(''); // single row save or 'ALL'
  const [toast, setToast] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState('All'); // All | Assigned | Unassigned

  const isAdmin = Boolean(
    ['Admin', 'SuperAdmin'].includes(currentUser?.role) ||
    ['Admin', 'SuperAdmin'].includes(currentUser?.erpRole) ||
    currentUser?.isSuperAdmin
  );
  const isSuperAdmin = Boolean(
    currentUser?.role === 'SuperAdmin' ||
    currentUser?.erpRole === 'SuperAdmin' ||
    currentUser?.isSuperAdmin
  );

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    let active = true;
    authApi
      .me()
      .then((user) => {
        if (active && user) setCurrentUser(toUiUser(user));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setAuthLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const buildDraftMap = (list) => {
    const map = {};
    list.forEach((t) => {
      const cls = normalizeAssignedClass(t.assignedClass);
      map[t._id] = {
        assignedClass: cls,
        canEditAssignedClass: Boolean(cls && t.canEditAssignedClass)
      };
    });
    return map;
  };

  const loadTeachers = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setSyncing(true);
      try {
        const list = await teacherPortalApi.listTeachers();
        const activeTeachers = list
          .filter(
            (t) =>
              t.isActive !== false &&
              t.registrationStatus !== 'Pending' &&
              t.registrationStatus !== 'Rejected'
          )
          .sort((a, b) => {
            const ra = a.rankingMetrics?.overallMadrasahRank ?? 9999;
            const rb = b.rankingMetrics?.overallMadrasahRank ?? 9999;
            if (ra !== rb) return ra - rb;
            const pa = a.rankingMetrics?.designationPriority ?? 99;
            const pb = b.rankingMetrics?.designationPriority ?? 99;
            return pa - pb;
          });

        setTeachers(activeTeachers);
        setDrafts(buildDraftMap(activeTeachers));
      } catch (err) {
        showToast(extractApiErrorMessage(err, 'শিক্ষকদের তালিকা লোড করা যায়নি'), 'error');
      } finally {
        setLoading(false);
        setSyncing(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    loadTeachers(false);
  }, [loadTeachers]);

  // প্রতিটি শ্রেণি বর্তমানে কোন শিক্ষকের কাছে অ্যাসাইন আছে (ড্রাফট অনুযায়ী)
  const classOwnerMap = useMemo(() => {
    const map = {};
    teachers.forEach((t) => {
      const cls = drafts[t._id]?.assignedClass;
      if (cls) map[cls] = t;
    });
    return map;
  }, [teachers, drafts]);

  // কোন কোন শিক্ষকের তথ্য পরিবর্তন করা হয়েছে (Unsaved)
  const dirtyTeacherIds = useMemo(() => {
    return teachers
      .filter((t) => {
        const d = drafts[t._id];
        if (!d) return false;
        const origCls = normalizeAssignedClass(t.assignedClass);
        const origEdit = Boolean(origCls && t.canEditAssignedClass);
        return d.assignedClass !== origCls || d.canEditAssignedClass !== origEdit;
      })
      .map((t) => t._id);
  }, [teachers, drafts]);

  const dirtySet = useMemo(() => new Set(dirtyTeacherIds), [dirtyTeacherIds]);

  const assignedClassCount = useMemo(
    () => CLASS_LIST.filter((c) => Boolean(classOwnerMap[c])).length,
    [classOwnerMap]
  );

  // ফিল্টারকৃত শিক্ষক তালিকা
  const filteredTeachers = useMemo(() => {
    return teachers.filter((t) => {
      const assigned = Boolean(drafts[t._id]?.assignedClass);
      if (filterMode === 'Assigned' && !assigned) return false;
      if (filterMode === 'Unassigned' && assigned) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          (t.fullNameBng || '').toLowerCase().includes(q) ||
          (t.fullNameEng || '').toLowerCase().includes(q) ||
          (t.teacherCode || '').toLowerCase().includes(q) ||
          (t.designationBng || '').toLowerCase().includes(q) ||
          (t.designation || '').toLowerCase().includes(q) ||
          (drafts[t._id]?.assignedClass || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [teachers, drafts, filterMode, searchQuery]);

  // ক্লাস সিলেক্ট হ্যান্ডলার (ক্লাস সিলেক্ট করলে এডিট অ্যাক্সেস ডিফল্টভাবে চেকড হবে)
  const handleClassChange = (teacherId, nextClass) => {
    const normalized = normalizeAssignedClass(nextClass);
    setDrafts((prev) => {
      const cur = prev[teacherId] || { assignedClass: '', canEditAssignedClass: false };
      return {
        ...prev,
        [teacherId]: {
          assignedClass: normalized,
          canEditAssignedClass: normalized
            ? cur.assignedClass
              ? cur.canEditAssignedClass
              : true // প্রথমবার ক্লাস অ্যাসাইন করলে ডিফল্টভাবে চেকড থাকবে
            : false
        }
      };
    });
  };

  // এডিট অ্যাক্সেস চেকবক্স হ্যান্ডলার
  const handleAccessToggle = (teacherId, checked) => {
    setDrafts((prev) => {
      const cur = prev[teacherId] || { assignedClass: '', canEditAssignedClass: false };
      if (!cur.assignedClass) return prev;
      return {
        ...prev,
        [teacherId]: {
          ...cur,
          canEditAssignedClass: Boolean(checked)
        }
      };
    });
  };

  const handleResetRow = (teacher) => {
    const origCls = normalizeAssignedClass(teacher.assignedClass);
    setDrafts((prev) => ({
      ...prev,
      [teacher._id]: {
        assignedClass: origCls,
        canEditAssignedClass: Boolean(origCls && teacher.canEditAssignedClass)
      }
    }));
  };

  const handleDiscardAll = () => {
    setDrafts(buildDraftMap(teachers));
    showToast('অসংরক্ষিত পরিবর্তন বাতিল করা হয়েছে', 'success');
  };

  // একক শিক্ষক সেভ
  const handleSaveSingle = async (teacher) => {
    const draft = drafts[teacher._id];
    if (!draft) return;
    setSavingId(teacher._id);
    try {
      await axiosClient.patch(`/teachers/${teacher._id}`, {
        assignedClass: toServerAssignedClass(draft.assignedClass),
        canEditAssignedClass: Boolean(draft.assignedClass && draft.canEditAssignedClass)
      });

      setTeachers((prev) =>
        prev.map((item) =>
          item._id === teacher._id
            ? {
                ...item,
                assignedClass: draft.assignedClass,
                canEditAssignedClass: Boolean(draft.assignedClass && draft.canEditAssignedClass)
              }
            : item
        )
      );
      showToast(`${teacher.fullNameBng}-এর শ্রেণি অ্যাসাইনমেন্ট সংরক্ষিত হয়েছে!`);
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'সংরক্ষণ করা যায়নি'), 'error');
    } finally {
      setSavingId('');
    }
  };

  // সব পরিবর্তন একসাথে সেভ (আগে খালি করাগুলো, তারপর নতুন অ্যাসাইন)
  const handleSaveAll = async () => {
    if (dirtyTeacherIds.length === 0) return;
    setSavingId('ALL');
    try {
      const changedTeachers = teachers.filter((t) => dirtySet.has(t._id));

      // ধাপ ১: যাদের শ্রেণি সরানো বা পরিবর্তন করা হয়েছে, প্রথমে তাদের খালি/আপডেট করা
      const unassignFirst = changedTeachers.filter((t) => !drafts[t._id]?.assignedClass);
      const assignNext = changedTeachers.filter((t) => Boolean(drafts[t._id]?.assignedClass));

      for (const t of [...unassignFirst, ...assignNext]) {
        const d = drafts[t._id];
        await axiosClient.patch(`/teachers/${t._id}`, {
          assignedClass: toServerAssignedClass(d.assignedClass),
          canEditAssignedClass: Boolean(d.assignedClass && d.canEditAssignedClass)
        });
      }

      setTeachers((prev) =>
        prev.map((item) => {
          if (!dirtySet.has(item._id)) return item;
          const d = drafts[item._id];
          return {
            ...item,
            assignedClass: d.assignedClass,
            canEditAssignedClass: Boolean(d.assignedClass && d.canEditAssignedClass)
          };
        })
      );

      showToast(`${changedTeachers.length} জন শিক্ষকের শ্রেণি অ্যাসাইনমেন্ট সফলভাবে সংরক্ষিত হয়েছে!`);
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'কিছু পরিবর্তন সংরক্ষণ করা যায়নি, আবার চেষ্টা করুন'), 'error');
      await loadTeachers(true);
    } finally {
      setSavingId('');
    }
  };

  // অ্যাডমিন না হলে অ্যাক্সেস ব্লক
  if (authLoaded && !isAdmin) {
    return (
      <div className="min-h-screen bg-[#F0F4FF] flex flex-col items-center justify-center p-6 text-center font-bangla">
        <div className="w-16 h-16 rounded-3xl bg-red-50 border border-red-200 text-red-500 flex items-center justify-center mb-4">
          <Lock size={28} />
        </div>
        <h2 className="text-lg font-black text-slate-900">অ্যাডমিন অনুমতি আবশ্যক</h2>
        <p className="text-xs font-semibold text-slate-500 mt-1 mb-6 max-w-sm">
          শ্রেণি শিক্ষক অ্যাসাইনমেন্ট শুধুমাত্র অ্যাডমিন এবং সুপার অ্যাডমিন পরিচালনা করতে পারবেন।
        </p>
        <button
          type="button"
          onClick={() => navigate('/teacher')}
          className="px-5 py-2.5 rounded-xl bg-[#060D1F] text-[#F7E09A] text-xs font-black flex items-center gap-1.5"
        >
          <ChevronLeft size={16} /> শিক্ষক তালিকায় ফিরুন
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F0F4FF] pb-28 font-bangla">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-5 right-5 z-[200] px-4 py-3 rounded-2xl shadow-2xl border text-xs font-black flex items-center gap-2 ${
            toast.type === 'error'
              ? 'bg-red-600 text-white border-red-400'
              : 'bg-[#060D1F] text-[#F7E09A] border-[#D4A843]/40'
          }`}
        >
          {toast.type === 'error' ? <AlertCircle size={15} /> : <CheckCircle2 size={15} className="text-emerald-400" />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* ==================== ROYAL EXECUTIVE HEADER ==================== */}
      <header className="sticky top-0 z-40 bg-[#060D1F]/95 backdrop-blur-xl border-b border-[#D4A843]/25 text-white shadow-lg">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 h-16 lg:h-[74px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/teacher')}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-white text-xs font-black flex items-center gap-1.5 shrink-0 transition"
            >
              <ChevronLeft size={16} />
              <span className="hidden sm:inline">শিক্ষক তালিকা</span>
            </button>
            <div className="h-5 w-px bg-white/15 hidden sm:block" />
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[0.22em] text-[#D4A843] truncate">
                {CONFIG.APP_NAME}
              </p>
              <h1 className="text-sm sm:text-base lg:text-lg font-black text-white truncate">
                শ্রেণি শিক্ষক অ্যাসাইনমেন্ট (Assign Class)
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => loadTeachers(true)}
              disabled={syncing || Boolean(savingId)}
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 flex items-center justify-center text-white transition"
              title="রিফ্রেশ করুন"
            >
              <RefreshCw size={16} className={syncing ? 'animate-spin text-[#D4A843]' : ''} />
            </button>

            {dirtyTeacherIds.length > 0 && (
              <button
                type="button"
                disabled={Boolean(savingId)}
                onClick={handleSaveAll}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#D4A843] to-amber-500 text-[#060D1F] text-xs font-black flex items-center gap-1.5 shadow-lg hover:brightness-105 disabled:opacity-60 transition"
              >
                {savingId === 'ALL' ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                <span>সব সেভ করুন ({dirtyTeacherIds.length})</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 lg:px-8 pt-6 space-y-5">
        {/* ==================== HERO KPI & 13-CLASS COVERAGE BOARD ==================== */}
        <div className="bg-gradient-to-br from-[#060D1F] via-[#0D1E40] to-[#0D382B] rounded-[28px] p-5 lg:p-6 text-white shadow-xl border border-[#D4A843]/25 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.2em] text-[#F7E09A] bg-[#D4A843]/15 border border-[#D4A843]/30 px-3 py-1 rounded-full">
                <BookOpen size={12} /> Exclusive Class Assignment Matrix
              </span>
              <h2 className="text-xl lg:text-2xl font-black mt-2.5">
                এক ক্লিকে শ্রেণি শিক্ষক ও সম্পাদনা অনুমতি নির্ধারণ করুন
              </h2>
              <p className="text-xs text-slate-300 font-medium mt-1">
                কোনো শ্রেণি একবার অ্যাসাইন হয়ে গেলে অন্য শিক্ষকদের ড্রপডাউন থেকে স্বয়ংক্রিয়ভাবে বাদ পড়বে এবং এডিট অ্যাক্সেস ডিফল্টভাবে চালু থাকবে।
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 shrink-0">
              <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-2xl px-4 py-3 text-center">
                <p className="text-[10px] font-black text-slate-300 uppercase">মোট শ্রেণি</p>
                <p className="text-xl font-black text-[#F7E09A] mt-0.5">{CLASS_LIST.length}</p>
              </div>
              <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-2xl px-4 py-3 text-center">
                <p className="text-[10px] font-black text-slate-300 uppercase">অ্যাসাইনকৃত</p>
                <p className="text-xl font-black text-emerald-300 mt-0.5">{assignedClassCount}</p>
              </div>
              <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-2xl px-4 py-3 text-center">
                <p className="text-[10px] font-black text-slate-300 uppercase">ফাঁকা শ্রেণি</p>
                <p className="text-xl font-black text-amber-300 mt-0.5">{CLASS_LIST.length - assignedClassCount}</p>
              </div>
            </div>
          </div>

          {/* 13-Class Live Status Strip */}
          <div className="pt-4 border-t border-white/10">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-300 mb-2.5">
              সকল শ্রেণির বর্তমান অবস্থা (সবুজ = অ্যাসাইনকৃত · অ্যাম্বার = ফাঁকা)
            </p>
            <div className="flex flex-wrap gap-2">
              {CLASS_LIST.map((cls) => {
                const owner = classOwnerMap[cls];
                return (
                  <div
                    key={cls}
                    title={owner ? `${cls}: ${owner.fullNameBng}` : `${cls}: কোনো শ্রেণি শিক্ষক নেই`}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 border transition ${
                      owner
                        ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                        : 'bg-amber-500/10 border-amber-400/35 text-amber-200 border-dashed'
                    }`}
                  >
                    {owner ? <Check size={12} strokeWidth={3} /> : <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
                    <span>{cls}</span>
                    {owner && (
                      <span className="text-[10px] font-semibold text-white/80 max-w-[95px] truncate border-l border-white/20 pl-1.5">
                        {owner.fullNameBng}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* ==================== SEARCH & FILTER BAR ==================== */}
        <div className="bg-white rounded-[24px] p-4 shadow-sm border border-slate-200/80 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="শিক্ষকের নাম, পদবি, টিচার আইডি বা শ্রেণি দিয়ে খুঁজুন..."
              className="w-full pl-11 pr-9 py-3 rounded-2xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#060D1F] text-xs sm:text-sm font-bold text-slate-800 outline-none transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div className="flex bg-slate-100 p-1 rounded-xl shrink-0">
            {[
              { key: 'All', label: `সবাই (${teachers.length})` },
              { key: 'Assigned', label: `অ্যাসাইনকৃত (${assignedClassCount})` },
              { key: 'Unassigned', label: `শ্রেণি নেই (${Math.max(0, teachers.length - assignedClassCount)})` }
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterMode(tab.key)}
                className={`px-3.5 py-2 rounded-lg text-[11px] font-black transition ${
                  filterMode === tab.key
                    ? 'bg-[#060D1F] text-[#F7E09A] shadow-sm'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* ==================== TEACHER ASSIGNMENT LIST ==================== */}
        {loading ? (
          <div className="space-y-3">
            {[...Array(6)].map((_, idx) => (
              <div key={idx} className="h-20 rounded-2xl bg-white border border-slate-200/70 animate-pulse" />
            ))}
          </div>
        ) : filteredTeachers.length === 0 ? (
          <div className="bg-white rounded-[28px] border border-slate-200/80 py-16 text-center">
            <div className="w-16 h-16 rounded-3xl bg-slate-100 mx-auto mb-4 flex items-center justify-center text-slate-400">
              <Users size={28} />
            </div>
            <h3 className="text-sm font-black text-slate-700">কোনো শিক্ষক পাওয়া যায়নি</h3>
            <p className="text-xs font-semibold text-slate-400 mt-1">সার্চ বা ফিল্টার পরিবর্তন করে দেখুন</p>
          </div>
        ) : (
          <div className="bg-white rounded-[26px] shadow-sm border border-slate-200/80 overflow-hidden">
            {/* Desktop Table Header */}
            <div className="hidden lg:grid lg:grid-cols-12 gap-4 items-center bg-[#060D1F] text-[#F7E09A] px-6 py-3.5 text-[11px] font-black uppercase tracking-wider">
              <div className="col-span-4">শিক্ষক / কর্মচারী</div>
              <div className="col-span-3">শ্রেণি নির্বাচন (Assign Class)</div>
              <div className="col-span-3">শিক্ষার্থী সম্পাদনা অনুমতি (Access)</div>
              <div className="col-span-2 text-right">স্ট্যাটাস / অ্যাকশন</div>
            </div>

            <div className="divide-y divide-slate-100">
              {filteredTeachers.map((t, index) => {
                const rank = t.rankingMetrics?.overallMadrasahRank ?? index + 1;
                const draft = drafts[t._id] || { assignedClass: '', canEditAssignedClass: false };
                const isDirty = dirtySet.has(t._id);
                const isLockedSuperAdmin = t.role === 'SuperAdmin' && !isSuperAdmin;
                const isRowSaving = savingId === t._id || savingId === 'ALL';

                // অন্য শিক্ষকের অ্যাসাইন করা শ্রেণিগুলো ড্রপডাউন থেকে বাদ দেওয়া
                const availableClasses = CLASS_LIST.filter(
                  (cls) => !classOwnerMap[cls] || classOwnerMap[cls]._id === t._id
                );

                return (
                  <div
                    key={t._id}
                    className={`p-4 lg:px-6 lg:py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center transition ${
                      isDirty ? 'bg-amber-50/60' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    {/* 1. Teacher Identity */}
                    <div className="lg:col-span-4 flex items-center gap-3.5 min-w-0">
                      <div className="relative shrink-0">
                        <img
                          src={t.profilePicture?.url || DEFAULT_IMAGE}
                          alt={t.fullNameEng}
                          className="w-12 h-12 rounded-2xl object-cover border-2 border-slate-200"
                        />
                        <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-md bg-[#060D1F] text-[#F7E09A] text-[9px] font-black">
                          #{rank}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-black text-slate-900 truncate">{t.fullNameBng}</p>
                          {isDirty && (
                            <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-amber-200 text-amber-900 shrink-0">
                              পরিবর্তিত
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-bold text-slate-500 truncate">
                          {t.designationBng || t.designation} · <span className="font-mono text-slate-400">{t.teacherCode}</span>
                        </p>
                      </div>
                    </div>

                    {/* 2. Exclusive Class Select Dropdown */}
                    <div className="lg:col-span-3">
                      <label className="lg:hidden text-[10px] font-black text-slate-400 uppercase block mb-1">
                        শ্রেণি নির্বাচন করুন
                      </label>
                      <select
                        value={draft.assignedClass}
                        disabled={isLockedSuperAdmin || isRowSaving}
                        onChange={(e) => handleClassChange(t._id, e.target.value)}
                        className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-black outline-none border transition ${
                          isLockedSuperAdmin
                            ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                            : draft.assignedClass
                            ? 'bg-emerald-50/70 border-emerald-300 text-emerald-900 focus:border-[#060D1F]'
                            : 'bg-slate-50 border-slate-200 text-slate-600 focus:bg-white focus:border-[#060D1F]'
                        }`}
                      >
                        <option value="">কোনো শ্রেণি নেই (সাধারণ শিক্ষক)</option>
                        {availableClasses.map((cls) => (
                          <option key={cls} value={cls}>
                            {cls} শ্রেণি
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* 3. Edit Access Checkbox (Checked by Default on Assign) */}
                    <div className="lg:col-span-3">
                      <label
                        className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border transition select-none ${
                          !draft.assignedClass || isLockedSuperAdmin
                            ? 'bg-slate-50 border-slate-200/70 text-slate-400 cursor-not-allowed opacity-70'
                            : draft.canEditAssignedClass
                            ? 'bg-indigo-50/70 border-indigo-200 text-indigo-900 cursor-pointer'
                            : 'bg-white border-slate-200 text-slate-600 cursor-pointer hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(draft.assignedClass && draft.canEditAssignedClass)}
                          disabled={!draft.assignedClass || isLockedSuperAdmin || isRowSaving}
                          onChange={(e) => handleAccessToggle(t._id, e.target.checked)}
                          className="w-4 h-4 rounded accent-[#060D1F] shrink-0 cursor-pointer disabled:cursor-not-allowed"
                        />
                        <div className="min-w-0">
                          <span className="text-xs font-black block leading-tight">
                            এডিট অ্যাক্সেস অনুমতি
                          </span>
                          <span className="text-[10px] font-semibold opacity-75 block truncate">
                            {draft.assignedClass
                              ? draft.canEditAssignedClass
                                ? `${draft.assignedClass} শ্রেণির তথ্য যোগ/এডিট করতে পারবেন`
                                : 'শুধু দেখতে পারবেন (এডিট বন্ধ)'
                              : 'আগে শ্রেণি নির্বাচন করুন'}
                          </span>
                        </div>
                      </label>
                    </div>

                    {/* 4. Action / Status */}
                    <div className="lg:col-span-2 flex items-center justify-end gap-2">
                      {isLockedSuperAdmin ? (
                        <span className="text-[10px] font-black px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-500 flex items-center gap-1">
                          <Lock size={11} /> সুপার অ্যাডমিন
                        </span>
                      ) : isDirty ? (
                        <>
                          <button
                            type="button"
                            disabled={isRowSaving}
                            onClick={() => handleResetRow(t)}
                            title="আগের অবস্থায় ফিরুন"
                            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition disabled:opacity-50"
                          >
                            <RotateCcw size={14} />
                          </button>
                          <button
                            type="button"
                            disabled={isRowSaving}
                            onClick={() => handleSaveSingle(t)}
                            className="px-3.5 py-2 rounded-xl bg-[#060D1F] hover:bg-slate-800 text-[#F7E09A] text-xs font-black flex items-center gap-1.5 shadow-sm disabled:opacity-50 transition"
                          >
                            {isRowSaving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                            <span>সেভ</span>
                          </button>
                        </>
                      ) : draft.assignedClass ? (
                        <span className="text-[11px] font-black px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                          <Award size={12} /> {draft.assignedClass}
                        </span>
                      ) : (
                        <span className="text-[11px] font-bold text-slate-400">অ্যাসাইন নেই</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ==================== STICKY FLOATING SAVE BAR ==================== */}
      {dirtyTeacherIds.length > 0 && (
        <div className="fixed bottom-4 inset-x-4 z-50 max-w-3xl mx-auto">
          <div className="bg-[#060D1F] text-white rounded-2xl px-4 py-3.5 shadow-2xl border border-[#D4A843]/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#D4A843]/20 text-[#F7E09A] flex items-center justify-center shrink-0">
                <Shield size={17} />
              </div>
              <div>
                <p className="text-xs sm:text-sm font-black text-[#F7E09A]">
                  {dirtyTeacherIds.length} জন শিক্ষকের অ্যাসাইনমেন্ট পরিবর্তিত হয়েছে
                </p>
                <p className="text-[10px] font-semibold text-slate-300">
                  পরিবর্তনগুলো ডাটাবেসে কার্যকর করতে সংরক্ষণ করুন
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                disabled={Boolean(savingId)}
                onClick={handleDiscardAll}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-black text-slate-200 transition"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={Boolean(savingId)}
                onClick={handleSaveAll}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#D4A843] to-amber-500 hover:brightness-105 text-[#060D1F] text-xs font-black flex items-center gap-1.5 shadow-lg disabled:opacity-60 transition"
              >
                {savingId === 'ALL' ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                <span>সব পরিবর্তন সংরক্ষণ করুন</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeacherAssignClassView;