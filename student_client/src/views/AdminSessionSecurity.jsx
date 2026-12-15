import {
  Activity,
  Laptop,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Tablet,
  Users
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { extractApiErrorMessage } from '../services/axiosClient';
import { authApi, teacherPortalApi } from '../services/studentApiService';

const getDeviceIcon = (deviceType) => {
  if (deviceType === 'mobile') return Smartphone;
  if (deviceType === 'tablet') return Tablet;
  return Laptop;
};

const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('bn-BD', {
    timeZone: 'Asia/Dhaka',
    dateStyle: 'medium',
    timeStyle: 'short'
  });
};

const resultLabels = {
  success: 'সফল',
  failed: 'ব্যর্থ',
  locked: 'লক',
  inactive: 'নিষ্ক্রিয়'
};

export default function AdminSessionSecurity({ showToast }) {
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;
  const [teachers, setTeachers] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [sessionInfo, setSessionInfo] = useState({
    user: null,
    sessions: [],
    loginEvents: [],
    summary: {}
  });
  const [isLoadingTeachers, setIsLoadingTeachers] = useState(true);
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);
  const [busyAction, setBusyAction] = useState('');

  const loadTeachers = useCallback(async () => {
    setIsLoadingTeachers(true);
    try {
      const users = await teacherPortalApi.listTeachers();
      const list = Array.isArray(users) ? users : [];
      setTeachers(list);
      setSelectedTeacherId((current) => current || list[0]?._id || '');
    } catch (error) {
      setTeachers([]);
      showToastRef.current?.(extractApiErrorMessage(error, 'ইউজার তালিকা লোড করা যায়নি'), 'error');
    } finally {
      setIsLoadingTeachers(false);
    }
  }, []);

  const loadSessions = useCallback(async (teacherId) => {
    if (!teacherId) {
      setSessionInfo({ user: null, sessions: [], loginEvents: [], summary: {} });
      return;
    }

    setIsLoadingSessions(true);
    try {
      const data = await authApi.getUserSessions(teacherId);
      setSessionInfo({
        user: data.user || null,
        sessions: Array.isArray(data.sessions) ? data.sessions : [],
        loginEvents: Array.isArray(data.loginEvents) ? data.loginEvents : [],
        summary: data.summary || {}
      });
    } catch (error) {
      setSessionInfo({ user: null, sessions: [], loginEvents: [], summary: {} });
      showToastRef.current?.(extractApiErrorMessage(error, 'সেশন তথ্য লোড করা যায়নি'), 'error');
    } finally {
      setIsLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    loadTeachers();
  }, [loadTeachers]);

  useEffect(() => {
    loadSessions(selectedTeacherId);
  }, [selectedTeacherId, loadSessions]);

  const filteredTeachers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return teachers;
    return teachers.filter((teacher) => [
      teacher.fullNameBng,
      teacher.fullNameEng,
      teacher.teacherCode,
      teacher.phone,
      teacher.email,
      teacher.role
    ].some((value) => String(value || '').toLowerCase().includes(query)));
  }, [teachers, search]);

  const handleRevokeOne = async (session) => {
    if (!window.confirm(`${session.deviceName || 'এই ডিভাইস'}-এর লগইন বাতিল করবেন?`)) return;
    setBusyAction(session._id);
    try {
      await authApi.revokeSession(session._id);
      showToastRef.current?.('নির্বাচিত ডিভাইস লগআউট করা হয়েছে', 'success');
      await loadSessions(selectedTeacherId);
    } catch (error) {
      showToastRef.current?.(extractApiErrorMessage(error, 'সেশন বাতিল করা যায়নি'), 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleRevokeAll = async () => {
    if (!selectedTeacherId || !window.confirm('এই ইউজারের সব ডিভাইস থেকে লগআউট করাতে চান?')) return;
    setBusyAction('all');
    try {
      await authApi.revokeUserSessions(selectedTeacherId);
      showToastRef.current?.('ইউজারের সব সক্রিয় সেশন বাতিল করা হয়েছে', 'success');
      await loadSessions(selectedTeacherId);
    } catch (error) {
      showToastRef.current?.(extractApiErrorMessage(error, 'সেশন বাতিল করা যায়নি'), 'error');
    } finally {
      setBusyAction('');
    }
  };

  const summary = sessionInfo.summary || {};

  return (
    <div className="space-y-5">
      <div className="rounded-[28px] bg-gradient-to-br from-[#060D1F] via-[#0F1D3C] to-[#0E3B2E] p-5 lg:p-7 text-white border border-[#D4A843]/30 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/10 border border-[#D4A843]/40 flex items-center justify-center text-[#F7E09A] shrink-0">
              <ShieldCheck size={23} />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#F7E09A]">Admin Security Center</p>
              <h2 className="mt-1 text-lg sm:text-xl font-black">লগইন সেশন ও ডিভাইস নিয়ন্ত্রণ</h2>
              <p className="mt-1 text-xs text-slate-300">লগইন হিস্টরি দেখুন এবং সন্দেহজনক ডিভাইস রিমোট লগআউট করুন।</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              loadTeachers();
              loadSessions(selectedTeacherId);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-black text-white hover:bg-white/15"
          >
            <RefreshCw size={15} /> রিফ্রেশ
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[300px_minmax(0,1fr)] gap-5 items-start">
        <aside className="rounded-[24px] bg-white p-3.5 border border-slate-200/80 shadow-sm xl:sticky xl:top-24">
          <label className="relative block">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="নাম, আইডি বা মোবাইল খুঁজুন"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-9 pr-3 text-xs font-bold outline-none focus:border-[#D4A843] focus:bg-white"
            />
          </label>

          <div className="mt-3 max-h-[480px] space-y-1 overflow-y-auto">
            {isLoadingTeachers ? (
              <p className="py-8 text-center text-xs font-bold text-slate-400">ইউজার লোড হচ্ছে...</p>
            ) : filteredTeachers.length ? filteredTeachers.map((teacher) => {
              const active = selectedTeacherId === teacher._id;
              return (
                <button
                  type="button"
                  key={teacher._id}
                  onClick={() => setSelectedTeacherId(teacher._id)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    active ? 'bg-[#060D1F] border-[#D4A843]/50 text-white shadow-md' : 'bg-white border-transparent hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span className={`w-10 h-10 rounded-xl flex items-center justify-center font-black ${
                      active ? 'bg-white/10 text-[#F7E09A]' : 'bg-emerald-50 text-emerald-800'
                    }`}>
                      {(teacher.fullNameBng || teacher.fullNameEng || 'ই').charAt(0)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-xs font-black ${active ? 'text-white' : 'text-slate-800'}`}>
                        {teacher.fullNameBng || teacher.fullNameEng}
                      </span>
                      <span className={`block mt-1 text-[10px] font-bold ${active ? 'text-slate-300' : 'text-slate-400'}`}>
                        {teacher.teacherCode || '—'} · {teacher.role || '—'}
                      </span>
                    </span>
                    <span className={`h-2 w-2 rounded-full ${teacher.isActive === false ? 'bg-slate-300' : 'bg-emerald-500'}`} />
                  </span>
                </button>
              );
            }) : (
              <p className="py-8 text-center text-xs font-bold text-slate-400">কোনো ইউজার পাওয়া যায়নি</p>
            )}
          </div>
        </aside>

        <div className="min-w-0 space-y-4">
          {!selectedTeacherId ? (
            <div className="rounded-[24px] bg-white p-10 text-center border border-slate-200/80">
              <Users size={30} className="mx-auto text-slate-300" />
              <p className="mt-3 text-sm font-black text-slate-700">বাম পাশ থেকে একজন ইউজার নির্বাচন করুন</p>
            </div>
          ) : isLoadingSessions ? (
            <div className="rounded-[24px] bg-white p-10 text-center border border-slate-200/80 text-sm font-bold text-slate-400">
              সেশন তথ্য লোড হচ্ছে...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { label: 'সফল লগইন', value: summary.loginCount || 0, icon: Activity },
                  { label: 'ব্যবহৃত ডিভাইস', value: summary.deviceCount || 0, icon: Smartphone },
                  { label: 'সক্রিয় সেশন', value: summary.activeSessionCount || 0, icon: ShieldCheck }
                ].map((item) => (
                  <div key={item.label} className="rounded-2xl bg-white p-4 border border-slate-200/80 shadow-sm">
                    <div className="flex items-center justify-between">
                      <item.icon size={19} className="text-emerald-700" />
                      <span className="text-2xl font-black text-slate-900">{item.value}</span>
                    </div>
                    <p className="mt-2 text-[11px] font-bold text-slate-500">{item.label}</p>
                  </div>
                ))}
              </div>

              <section className="overflow-hidden rounded-[24px] bg-white border border-slate-200/80 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-black text-slate-900">{sessionInfo.user?.fullNameBng || 'ইউজার সেশন'}</h3>
                    <p className="mt-1 text-[10px] font-bold text-slate-400">
                      ID: {sessionInfo.user?.teacherCode || '—'} · {sessionInfo.user?.role || '—'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!summary.activeSessionCount || busyAction !== ''}
                    onClick={handleRevokeAll}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-50 px-4 py-2.5 text-xs font-black text-red-700 border border-red-100 hover:bg-red-600 hover:text-white disabled:opacity-40"
                  >
                    {busyAction === 'all' ? <RefreshCw size={14} className="animate-spin" /> : <LogOut size={14} />}
                    সব ডিভাইস লগআউট
                  </button>
                </div>

                <div className="divide-y divide-slate-100">
                  {sessionInfo.sessions.map((session) => {
                    const DeviceIcon = getDeviceIcon(session.deviceType);
                    return (
                      <div key={session._id} className="flex flex-col sm:flex-row sm:items-center gap-3 p-4">
                        <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center shrink-0">
                          <DeviceIcon size={20} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-xs font-black text-slate-800">{session.deviceName || 'অজানা ডিভাইস'}</p>
                            <span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${
                              session.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                            }`}>
                              {session.status === 'active' ? 'সক্রিয়' : session.status === 'expired' ? 'মেয়াদ শেষ' : 'বাতিল'}
                            </span>
                          </div>
                          <p className="mt-1 truncate text-[10px] font-semibold text-slate-500">
                            {session.browser || 'অজানা ব্রাউজার'} · IP {session.ipAddress || 'অজানা'}
                          </p>
                          <p className="mt-0.5 text-[10px] font-medium text-slate-400">
                            শুরু {formatDateTime(session.createdAt)} · সর্বশেষ {formatDateTime(session.lastSeenAt)}
                          </p>
                        </div>
                        {session.status === 'active' && (
                          <button
                            type="button"
                            disabled={busyAction !== ''}
                            onClick={() => handleRevokeOne(session)}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-[10px] font-black text-red-700 hover:bg-red-600 hover:text-white disabled:opacity-50"
                          >
                            {busyAction === session._id ? <RefreshCw size={13} className="animate-spin" /> : <LogOut size={13} />}
                            লগআউট
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {!sessionInfo.sessions.length && (
                    <p className="p-8 text-center text-xs font-bold text-slate-400">এই ইউজারের কোনো সেশন নেই।</p>
                  )}
                </div>
              </section>

              <section className="overflow-hidden rounded-[24px] bg-white border border-slate-200/80 shadow-sm">
                <div className="p-4 border-b border-slate-100">
                  <h3 className="text-sm font-black text-slate-900">সাম্প্রতিক লগইন হিস্টরি</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left">
                    <thead className="bg-slate-50 text-[10px] font-black text-slate-500">
                      <tr>
                        <th className="px-4 py-3">সময়</th>
                        <th className="px-4 py-3">ফলাফল</th>
                        <th className="px-4 py-3">ডিভাইস</th>
                        <th className="px-4 py-3">IP</th>
                        <th className="px-4 py-3">বিবরণ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sessionInfo.loginEvents.map((event) => (
                        <tr key={event._id} className="text-[10px] font-semibold text-slate-600">
                          <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(event.createdAt)}</td>
                          <td className="px-4 py-3">
                            <span className={`rounded-full px-2 py-1 font-black ${
                              event.result === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                            }`}>
                              {resultLabels[event.result] || event.result}
                            </span>
                          </td>
                          <td className="px-4 py-3">{event.deviceName || 'অজানা'} · {event.browser || '—'}</td>
                          <td className="px-4 py-3 font-mono">{event.ipAddress || '—'}</td>
                          <td className="px-4 py-3">{event.reason || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!sessionInfo.loginEvents.length && (
                    <p className="p-8 text-center text-xs font-bold text-slate-400">লগইন হিস্টরি নেই।</p>
                  )}
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
