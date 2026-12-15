import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Activity,
    Laptop,
    LogOut,
    MonitorSmartphone,
    RefreshCw,
    Search,
    ShieldCheck,
    Smartphone,
    Tablet,
    Trash2,
    Users
} from 'lucide-react';
import axiosClient, { extractApiErrorMessage } from '@api/axiosClient';
import { Badge, Button, Modal } from '@components/ui';
import { useToast } from '@context/ToastContext';
import { formatDisplayDate, toBengaliDigits } from '@utils/formatters';
import { cn } from '@utils/cn';

const statusLabel = (status) => ({
    active: 'সক্রিয়',
    revoked: 'বাতিল',
    expired: 'মেয়াদোত্তীর্ণ'
}[status] || status);

const resultLabel = (result) => ({
    success: 'সফল',
    failed: 'ব্যর্থ',
    locked: 'লক',
    inactive: 'নিষ্ক্রিয়'
}[result] || result);

const DeviceIcon = ({ type }) => {
    if (type === 'mobile') return Smartphone;
    if (type === 'tablet') return Tablet;
    return Laptop;
};

export default function SessionManagement() {
    const toast = useToast();
    const [teachers, setTeachers] = useState([]);
    const [search, setSearch] = useState('');
    const [selectedId, setSelectedId] = useState('');
    const [sessionData, setSessionData] = useState({
        user: null,
        sessions: [],
        loginEvents: [],
        summary: {}
    });
    const [isLoadingUsers, setIsLoadingUsers] = useState(true);
    const [isLoadingSessions, setIsLoadingSessions] = useState(false);
    const [isRevokingAll, setIsRevokingAll] = useState(false);
    const [pendingSession, setPendingSession] = useState(null);
    const [isRevokingSession, setIsRevokingSession] = useState(false);

    const fetchTeachers = useCallback(async () => {
        setIsLoadingUsers(true);
        try {
            const response = await axiosClient.get('/teachers');
            const list = response?.data?.data?.teachers || response?.data?.data;
            setTeachers(Array.isArray(list) ? list : []);
        } catch (error) {
            setTeachers([]);
            toast.error(extractApiErrorMessage(error, 'ইউজার তালিকা লোড করা যায়নি।'));
        } finally {
            setIsLoadingUsers(false);
        }
    }, [toast]);

    const fetchUserSessions = useCallback(async (userId) => {
        if (!userId) return;
        setIsLoadingSessions(true);
        try {
            const response = await axiosClient.get(`/auth/users/${userId}/sessions`);
            setSessionData(response?.data?.data || {
                user: null,
                sessions: [],
                loginEvents: [],
                summary: {}
            });
        } catch (error) {
            setSessionData({ user: null, sessions: [], loginEvents: [], summary: {} });
            toast.error(extractApiErrorMessage(error, 'সেশন তথ্য লোড করা যায়নি।'));
        } finally {
            setIsLoadingSessions(false);
        }
    }, [toast]);

    useEffect(() => {
        fetchTeachers();
    }, [fetchTeachers]);

    useEffect(() => {
        fetchUserSessions(selectedId);
    }, [selectedId, fetchUserSessions]);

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

    const revokeAllSessions = async () => {
        if (!selectedId) return;
        setIsRevokingAll(true);
        try {
            await axiosClient.post(`/auth/users/${selectedId}/sessions/revoke-all`);
            toast.success('ইউজারের সব সক্রিয় সেশন বাতিল করা হয়েছে।');
            await fetchUserSessions(selectedId);
        } catch (error) {
            toast.error(extractApiErrorMessage(error, 'সব সেশন বাতিল করা যায়নি।'));
        } finally {
            setIsRevokingAll(false);
        }
    };

    const revokeSelectedSession = async () => {
        if (!pendingSession) return;
        setIsRevokingSession(true);
        try {
            await axiosClient.delete(`/auth/admin/sessions/${pendingSession._id}`);
            toast.success('নির্বাচিত ডিভাইসের সেশন বাতিল করা হয়েছে।');
            setPendingSession(null);
            await fetchUserSessions(selectedId);
        } catch (error) {
            toast.error(extractApiErrorMessage(error, 'সেশন বাতিল করা যায়নি।'));
        } finally {
            setIsRevokingSession(false);
        }
    };

    const summary = sessionData.summary || {};

    return (
        <main className="space-y-5 animate-fade-up">
            <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <div className="mb-1 flex items-center gap-2 text-emerald-deep">
                        <ShieldCheck className="h-5 w-5 text-gold-deep" />
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-widest">
                            Security Command
                        </span>
                    </div>
                    <h1 className="font-bengali text-xl font-bold text-emerald-deep sm:text-2xl">
                        লগইন সেশন ও ডিভাইস নিয়ন্ত্রণ
                    </h1>
                    <p className="font-bengali text-xs text-ink-soft">
                        কে কখন লগইন করেছে, কোন ডিভাইস ব্যবহার করেছে এবং সেশন নিয়ন্ত্রণ করুন
                    </p>
                </div>
                <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    leftIcon={RefreshCw}
                    onClick={() => {
                        fetchTeachers();
                        fetchUserSessions(selectedId);
                    }}
                >
                    <span className="font-bengali">রিফ্রেশ</span>
                </Button>
            </header>

            <section className="grid grid-cols-1 gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
                <aside className="ledger-surface h-fit bg-paper-panel p-3 xl:sticky xl:top-24">
                    <label className="relative block">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                        <input
                            type="search"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="নাম, আইডি বা মোবাইল খুঁজুন"
                            className="erp-input pl-9 font-bengali text-sm"
                        />
                    </label>

                    <div className="mt-3 max-h-[520px] space-y-1 overflow-y-auto pr-1">
                        {isLoadingUsers ? (
                            <p className="py-8 text-center font-bengali text-xs text-ink-muted">ইউজার লোড হচ্ছে...</p>
                        ) : filteredTeachers.length === 0 ? (
                            <p className="py-8 text-center font-bengali text-xs text-ink-muted">কোনো ইউজার পাওয়া যায়নি</p>
                        ) : filteredTeachers.map((teacher) => (
                            <button
                                key={teacher._id}
                                type="button"
                                onClick={() => setSelectedId(teacher._id)}
                                className={cn(
                                    'flex w-full items-center gap-3 rounded-xl border p-3 text-left transition',
                                    selectedId === teacher._id
                                        ? 'border-gold/60 bg-emerald text-white shadow-xs'
                                        : 'border-transparent hover:border-ink-faint hover:bg-paper'
                                )}
                            >
                                <span className={cn(
                                    'flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border',
                                    selectedId === teacher._id ? 'border-gold bg-emerald-deep' : 'border-gold/40 bg-emerald text-gold-soft'
                                )}>
                                    {teacher.profilePicture?.url ? (
                                        <img src={teacher.profilePicture.url} alt="" className="h-full w-full object-cover" />
                                    ) : (
                                        <span className="font-bengali text-sm font-bold">
                                            {teacher.fullNameBng?.charAt(0) || 'ই'}
                                        </span>
                                    )}
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className={cn('block truncate font-bengali text-sm font-bold', selectedId === teacher._id ? 'text-white' : 'text-emerald-deep')}>
                                        {teacher.fullNameBng || teacher.fullNameEng}
                                    </span>
                                    <span className={cn('block font-mono text-[10px]', selectedId === teacher._id ? 'text-gold-soft' : 'text-ink-muted')}>
                                        {teacher.teacherCode} · {teacher.role}
                                    </span>
                                </span>
                                <Badge variant={teacher.isActive === false ? 'neutral' : 'success'} size="sm">
                                    {teacher.isActive === false ? 'বন্ধ' : 'সক্রিয়'}
                                </Badge>
                            </button>
                        ))}
                    </div>
                </aside>

                <div className="min-w-0 space-y-4">
                    {!selectedId ? (
                        <div className="ledger-surface flex min-h-[420px] flex-col items-center justify-center bg-paper-panel px-6 text-center">
                            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-gold/40 bg-emerald/5">
                                <Users className="h-8 w-8 text-emerald" />
                            </div>
                            <h2 className="font-bengali text-lg font-bold text-emerald-deep">ইউজার নির্বাচন করুন</h2>
                            <p className="mt-1 max-w-md font-bengali text-xs text-ink-soft">
                                বাম পাশ থেকে একজন ইউজার নির্বাচন করলে তার লগইন হিস্টরি, ডিভাইস ও সেশন তালিকা দেখাবে।
                            </p>
                        </div>
                    ) : isLoadingSessions ? (
                        <div className="ledger-surface min-h-[420px] bg-paper-panel p-8 text-center font-bengali text-sm text-ink-soft">
                            সেশন তথ্য লোড হচ্ছে...
                        </div>
                    ) : (
                        <>
                            <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                {[
                                    { label: 'সফল লগইন', value: summary.loginCount || 0, icon: Activity, color: 'text-emerald' },
                                    { label: 'ব্যবহৃত ডিভাইস', value: summary.deviceCount || 0, icon: MonitorSmartphone, color: 'text-gold-deep' },
                                    { label: 'সক্রিয় সেশন', value: summary.activeSessionCount || 0, icon: ShieldCheck, color: 'text-success' }
                                ].map((item) => (
                                    <div key={item.label} className="ledger-surface bg-paper-panel p-4">
                                        <div className="flex items-center justify-between">
                                            <item.icon className={cn('h-5 w-5', item.color)} />
                                            <p className="font-mono text-2xl font-bold text-emerald-deep">
                                                {toBengaliDigits(item.value)}
                                            </p>
                                        </div>
                                        <p className="mt-2 font-bengali text-xs text-ink-muted">{item.label}</p>
                                    </div>
                                ))}
                            </section>

                            <section className="ledger-surface bg-paper-panel">
                                <div className="flex flex-col gap-3 border-b border-ink-faint p-4 sm:flex-row sm:items-center sm:justify-between">
                                    <div>
                                        <h2 className="font-bengali text-sm font-bold text-emerald-deep">
                                            {sessionData.user?.fullNameBng || 'ইউজার'}
                                        </h2>
                                        <p className="font-mono text-[10px] text-ink-muted">
                                            ID: {sessionData.user?.teacherCode || '—'} · {sessionData.user?.role || '—'}
                                        </p>
                                    </div>
                                    <Button
                                        type="button"
                                        variant="danger"
                                        size="sm"
                                        leftIcon={LogOut}
                                        isLoading={isRevokingAll}
                                        disabled={!summary.activeSessionCount}
                                        onClick={revokeAllSessions}
                                    >
                                        <span className="font-bengali">সব ডিভাইস লগআউট</span>
                                    </Button>
                                </div>

                                <div className="divide-y divide-ink-faint">
                                    {sessionData.sessions.map((session) => {
                                        const Icon = DeviceIcon(session.deviceType);
                                        return (
                                            <article key={session._id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                                                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-gold/30 bg-emerald/5">
                                                    <Icon className="h-5 w-5 text-emerald" />
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <p className="font-bengali text-sm font-bold text-emerald-deep">
                                                            {session.deviceName || 'অজানা ডিভাইস'}
                                                        </p>
                                                        <Badge variant={session.status === 'active' ? 'success' : 'neutral'} size="sm">
                                                            {statusLabel(session.status)}
                                                        </Badge>
                                                    </div>
                                                    <p className="mt-1 font-bengali text-[11px] text-ink-muted">
                                                        {session.browser || 'অজানা ব্রাউজার'} · IP: {session.ipAddress || 'অজানা'}
                                                    </p>
                                                    <p className="mt-0.5 font-mono text-[10px] text-ink-muted">
                                                        শুরু: {formatDisplayDate(session.createdAt)} · শেষ দেখা: {formatDisplayDate(session.lastSeenAt)}
                                                    </p>
                                                </div>
                                                {session.status === 'active' && (
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="sm"
                                                        leftIcon={Trash2}
                                                        onClick={() => setPendingSession(session)}
                                                    >
                                                        <span className="font-bengali">লগআউট</span>
                                                    </Button>
                                                )}
                                            </article>
                                        );
                                    })}
                                    {sessionData.sessions.length === 0 && (
                                        <p className="p-8 text-center font-bengali text-xs text-ink-muted">
                                            এই ইউজারের কোনো সেশন রেকর্ড নেই
                                        </p>
                                    )}
                                </div>
                            </section>

                            <section className="ledger-surface overflow-hidden bg-paper-panel">
                                <div className="border-b border-ink-faint px-4 py-3">
                                    <h2 className="font-bengali text-sm font-bold text-emerald-deep">সাম্প্রতিক লগইন হিস্টরি</h2>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full min-w-[700px] text-left">
                                        <thead className="bg-paper-deep text-[10px] uppercase tracking-wider text-ink-muted">
                                            <tr>
                                                <th className="px-4 py-3">সময়</th>
                                                <th className="px-4 py-3">ফলাফল</th>
                                                <th className="px-4 py-3">ডিভাইস</th>
                                                <th className="px-4 py-3">IP Address</th>
                                                <th className="px-4 py-3">কারণ</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-ink-faint">
                                            {sessionData.loginEvents.map((event) => (
                                                <tr key={event._id} className="text-xs">
                                                    <td className="px-4 py-3 font-mono text-ink-soft">{formatDisplayDate(event.createdAt)}</td>
                                                    <td className="px-4 py-3">
                                                        <Badge variant={event.result === 'success' ? 'success' : event.result === 'failed' ? 'danger' : 'warning'} size="sm">
                                                            {resultLabel(event.result)}
                                                        </Badge>
                                                    </td>
                                                    <td className="px-4 py-3 font-bengali text-ink-soft">{event.deviceName} · {event.browser}</td>
                                                    <td className="px-4 py-3 font-mono text-ink-soft">{event.ipAddress || '—'}</td>
                                                    <td className="px-4 py-3 font-bengali text-ink-muted">{event.reason || '—'}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                    {sessionData.loginEvents.length === 0 && (
                                        <p className="p-8 text-center font-bengali text-xs text-ink-muted">কোনো লগইন হিস্টরি নেই</p>
                                    )}
                                </div>
                            </section>
                        </>
                    )}
                </div>
            </section>

            <Modal
                isOpen={Boolean(pendingSession)}
                onClose={() => setPendingSession(null)}
                size="sm"
                titleEng="Remote Logout"
                titleBng="রিমোট ডিভাইস লগআউট"
                subtitleBng={
                    pendingSession
                        ? `${pendingSession.deviceName} · ${pendingSession.browser} (${pendingSession.ipAddress || 'IP অজানা'})`
                        : ''
                }
                footer={
                    <>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setPendingSession(null)}
                            disabled={isRevokingSession}
                        >
                            <span className="font-bengali">বাতিল</span>
                        </Button>
                        <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            leftIcon={LogOut}
                            isLoading={isRevokingSession}
                            onClick={revokeSelectedSession}
                        >
                            <span className="font-bengali">লগআউট করুন</span>
                        </Button>
                    </>
                }
            >
                <p className="font-bengali text-sm text-ink-soft">
                    এই ডিভাইসটি এখনই লগআউট হবে। পরবর্তীতে আবার নতুন করে লগইন করতে হবে।
                </p>
            </Modal>
        </main>
    );
}
