import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Activity,
    ArrowRight,
    Award,
    Bell,
    BookOpen,
    CalendarDays,
    ChevronDown,
    ChevronRight,
    CircleUserRound,
    ClipboardCheck,
    Clock3,
    GraduationCap,
    LayoutDashboard,
    Loader2,
    LogOut,
    Menu,
    RefreshCw,
    Search,
    Settings,
    ShieldCheck,
    TrendingUp,
    UserPlus,
    Users,
    Wallet,
    X
} from 'lucide-react';
import useStudentController from '../controllers/useStudentController';
import LoginView from './LoginView';
import { systemSettingsApi, teacherPortalApi } from '../services/studentApiService';

const formatNumber = (value) => new Intl.NumberFormat('bn-BD').format(Number(value || 0));

const getName = (user) => (
    user?.nameBn ||
    user?.fullNameBng ||
    user?.name ||
    user?.fullNameEng ||
    'ব্যবহারকারী'
);

const getInitials = (name) => {
    const parts = String(name).trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'A';
    return parts.slice(0, 2).map((part) => part[0]).join('').toUpperCase();
};

export default function HomeLanding() {
    const navigate = useNavigate();
    const {
        currentUser,
        authLoading,
        login,
        handleLogout,
        students,
        loading,
        isSyncing,
        loadData
    } = useStudentController();
    const [overview, setOverview] = useState(null);
    const [teacherDashboard, setTeacherDashboard] = useState(null);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [profileOpen, setProfileOpen] = useState(false);
    const [loadingOverview, setLoadingOverview] = useState(true);

    const isAdmin = ['Admin', 'SuperAdmin'].includes(currentUser?.role);
    const isTeacher = currentUser?.role === 'Teacher';

    useEffect(() => {
        let active = true;
        if (!currentUser) {
            setLoadingOverview(false);
            return () => { active = false; };
        }

        setLoadingOverview(true);
        const load = isAdmin
            ? systemSettingsApi.getDashboard().catch(() => null)
            : isTeacher
                ? teacherPortalApi.getMyDashboard().catch(() => null)
                : Promise.resolve(null);

        load.then((data) => {
            if (!active) return;
            setOverview(isAdmin ? data : null);
            setTeacherDashboard(isTeacher ? data : null);
        }).finally(() => {
            if (active) setLoadingOverview(false);
        });

        return () => { active = false; };
    }, [currentUser?._id, currentUser?.role, isAdmin, isTeacher]);

    const activeStudents = useMemo(() => (
        students.filter((student) => student.status !== 'Inactive' && student.status !== 'Deleted')
    ), [students]);

    const recentStudents = useMemo(() => (
        [...activeStudents].slice(0, 5)
    ), [activeStudents]);

    const classDistribution = useMemo(() => {
        const map = new Map();
        activeStudents.forEach((student) => {
            const className = String(student.classBn || student.ClassBn || 'অনির্ধারিত');
            map.set(className, (map.get(className) || 0) + 1);
        });
        return [...map.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6);
    }, [activeStudents]);

    const maxClassCount = Math.max(1, ...classDistribution.map(([, count]) => count));

    const stats = useMemo(() => {
        if (isAdmin) {
            return [
                {
                    label: 'মোট শিক্ষক',
                    value: formatNumber(overview?.totalActiveTeachers || 0),
                    detail: 'সক্রিয় একাউন্ট',
                    icon: GraduationCap,
                    tone: 'navy'
                },
                {
                    label: 'নিবন্ধিত শিক্ষার্থী',
                    value: formatNumber(activeStudents.length),
                    detail: 'বর্তমান ডাটাবেস',
                    icon: Users,
                    tone: 'green'
                },
                {
                    label: 'চলতি মাসের বেতন',
                    value: `৳ ${formatNumber(overview?.payrollOverview?.totalMonthlyPayroll || 0)}`,
                    detail: `${overview?.payrollOverview?.generatedSheetsCount || 0} টি শিট`,
                    icon: Wallet,
                    tone: 'gold'
                },
                {
                    label: 'অপেক্ষমাণ অনুরোধ',
                    value: formatNumber(overview?.pendingApplicationsCount || 0),
                    detail: 'ছুটি ও অনুমোদন',
                    icon: ClipboardCheck,
                    tone: 'blue'
                }
            ];
        }

        if (isTeacher) {
            const dashboard = teacherDashboard || {};
            return [
                {
                    label: 'মোট হাজিরা',
                    value: formatNumber(dashboard.presentCount || 0),
                    detail: 'বর্তমান মাস',
                    icon: ClipboardCheck,
                    tone: 'green'
                },
                {
                    label: 'নির্ধারিত ক্লাস',
                    value: currentUser?.assignedClass || '—',
                    detail: 'শ্রেণি দায়িত্ব',
                    icon: BookOpen,
                    tone: 'navy'
                },
                {
                    label: 'হাজিরা হার',
                    value: `${formatNumber(dashboard.attendancePercentage || 0)}%`,
                    detail: 'কর্মদিবস অনুযায়ী',
                    icon: TrendingUp,
                    tone: 'gold'
                },
                {
                    label: 'অ্যাডমিন অনুমোদন',
                    value: dashboard.registrationStatus || 'Approved',
                    detail: 'একাউন্ট স্ট্যাটাস',
                    icon: ShieldCheck,
                    tone: 'blue'
                }
            ];
        }

        return [
            {
                label: 'নিবন্ধিত শিক্ষার্থী',
                value: formatNumber(activeStudents.length),
                detail: 'মাদ্রাসা ডাটাবেস',
                icon: Users,
                tone: 'navy'
            },
            {
                label: 'শ্রেণি',
                value: formatNumber(classDistribution.length),
                detail: 'সক্রিয় শ্রেণি',
                icon: BookOpen,
                tone: 'green'
            },
            {
                label: 'পোর্টাল',
                value: 'সক্রিয়',
                detail: 'ডিজিটাল সেবা',
                icon: Activity,
                tone: 'gold'
            },
            {
                label: 'আজ',
                value: new Intl.DateTimeFormat('bn-BD', { day: 'numeric', month: 'short', timeZone: 'Asia/Dhaka' }).format(new Date()),
                detail: 'বাংলাদেশ সময়',
                icon: CalendarDays,
                tone: 'blue'
            }
        ];
    }, [isAdmin, isTeacher, overview, activeStudents.length, teacherDashboard, currentUser, classDistribution.length]);

    if (authLoading) {
        return (
            <div className="dash-full-loader">
                <Loader2 size={38} className="animate-spin" />
                <span>পোর্টাল প্রস্তুত হচ্ছে...</span>
            </div>
        );
    }

    if (!currentUser) {
        return <LoginView onLogin={login} />;
    }

    const name = getName(currentUser);
    const initials = getInitials(name);
    const profileImageUrl = currentUser?.photoUrl
        || currentUser?.profilePicture?.url
        || (typeof currentUser?.profilePicture === 'string' ? currentUser.profilePicture : '')
        || currentUser?.imageUrl
        || currentUser?.ImageURL
        || '';

    const actions = isAdmin
        ? [
            { label: 'নতুন ভর্তি', note: 'শিক্ষার্থী নিবন্ধন', icon: UserPlus, route: '/admission/1', tone: 'green' },
            { label: 'শিক্ষার্থী', note: 'তালিকা ও সার্চ', icon: Users, route: '/search', tone: 'navy' },
            { label: 'শিক্ষক বেতন', note: 'মাসিক পেরোল', icon: Wallet, route: '/admin/payroll', tone: 'gold' },
            { label: 'হাজিরা', note: 'দৈনিক ও মাসিক', icon: ClipboardCheck, route: '/attendance', tone: 'blue' }
        ]
        : isTeacher
            ? [
                { label: 'আমার হাজিরা', note: 'মাসিক সারাংশ', icon: ClipboardCheck, route: `/teacher/${currentUser._id}/attendance`, tone: 'green' },
                { label: 'আমার বেতন', note: 'বেতন হিস্ট্রি', icon: Wallet, route: `/teacher/${currentUser._id}?tab=salary`, tone: 'gold' },
                { label: 'প্রোফাইল', note: 'তথ্য ও নিয়ন্ত্রণ', icon: CircleUserRound, route: `/teacher/${currentUser._id}`, tone: 'navy' },
                { label: 'শিক্ষকবৃন্দ', note: 'মাদ্রাসা ডিরেক্টরি', icon: Users, route: '/teacher', tone: 'blue' }
            ]
            : [
                { label: 'শিক্ষার্থী তালিকা', note: 'ডাটাবেস দেখুন', icon: Users, route: '/search', tone: 'navy' },
                { label: 'অনলাইন ভর্তি', note: 'নতুন আবেদন', icon: UserPlus, route: '/admission/1', tone: 'green' },
                { label: 'ফলাফল', note: 'পরীক্ষার ফলাফল', icon: Award, route: '/result', tone: 'gold' },
                { label: 'শিক্ষকবৃন্দ', note: 'প্রোফাইল দেখুন', icon: GraduationCap, route: '/teacher', tone: 'blue' }
            ];

    const refresh = async () => {
        await Promise.allSettled([loadData(true), isAdmin ? systemSettingsApi.getDashboard().then(setOverview) : Promise.resolve()]);
    };

    const openAction = (route) => {
        setMobileMenuOpen(false);
        navigate(route);
    };

    return (
        <div className="software-dashboard">
            <style>{`
                @import url('https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Manrope:wght@500;600;700;800&family=Noto+Serif+Bengali:wght@700;800&display=swap');

                :root {
                    --sd-navy: #111c35;
                    --sd-navy-2: #172744;
                    --sd-ink: #1d2a44;
                    --sd-muted: #718096;
                    --sd-border: #e7ebf2;
                    --sd-page: #f3f5f9;
                    --sd-green: #168c72;
                    --sd-gold: #c8a45a;
                    --sd-blue: #3b72b7;
                }

                .software-dashboard {
                    min-height: 100vh;
                    background:
                        radial-gradient(circle at 76% -10%, rgba(38, 92, 144, .09), transparent 28rem),
                        linear-gradient(180deg, #f8fafc 0, var(--sd-page) 460px);
                    color: var(--sd-ink);
                    font-family: 'Hind Siliguri', sans-serif;
                }

                .sd-topbar {
                    position: sticky;
                    top: 0;
                    z-index: 50;
                    height: 72px;
                    background: rgba(255,255,255,.92);
                    border-bottom: 1px solid var(--sd-border);
                    backdrop-filter: blur(18px);
                }

                .sd-topbar-inner {
                    max-width: 1440px;
                    height: 72px;
                    margin: 0 auto;
                    padding: 0 28px;
                    display: grid;
                    grid-template-columns: 260px minmax(300px, 1fr) auto;
                    align-items: center;
                    gap: 18px;
                }

                .sd-brand {
                    display: flex;
                    align-items: center;
                    gap: 11px;
                    border: 0;
                    background: transparent;
                    color: var(--sd-navy);
                    cursor: pointer;
                    padding: 0;
                    text-align: left;
                }

                .sd-brand-mark {
                    width: 42px;
                    height: 42px;
                    flex: 0 0 auto;
                    display: grid;
                    place-items: center;
                    border-radius: 12px;
                    background: var(--sd-navy);
                    color: #f1d596;
                    font-family: 'Noto Serif Bengali', serif;
                    font-size: 21px;
                    box-shadow: 0 8px 18px rgba(17,28,53,.14);
                }

                .sd-brand-copy strong {
                    display: block;
                    font-family: 'Noto Serif Bengali', serif;
                    font-size: 15px;
                    line-height: 1.2;
                }

                .sd-brand-copy span {
                    display: block;
                    margin-top: 2px;
                    color: #8b96a8;
                    font-family: 'Manrope', sans-serif;
                    font-size: 8.5px;
                    font-weight: 800;
                    letter-spacing: .16em;
                    text-transform: uppercase;
                }

                .sd-desktop-nav {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 3px;
                }

                .sd-desktop-nav button,
                .sd-profile-trigger {
                    height: 42px;
                    display: inline-flex;
                    align-items: center;
                    gap: 7px;
                    border: 0;
                    border-radius: 10px;
                    background: transparent;
                    color: #718096;
                    padding: 0 11px;
                    cursor: pointer;
                    font-family: 'Hind Siliguri', sans-serif;
                    font-size: 12.5px;
                    font-weight: 700;
                    transition: .2s ease;
                }

                .sd-desktop-nav button:hover,
                .sd-desktop-nav button.active {
                    background: #eef2f7;
                    color: var(--sd-navy);
                }

                .sd-top-actions {
                    position: relative;
                    display: flex;
                    align-items: center;
                    justify-content: flex-end;
                    gap: 7px;
                }

                .sd-icon-button {
                    width: 40px;
                    height: 40px;
                    display: grid;
                    place-items: center;
                    border: 1px solid var(--sd-border);
                    border-radius: 11px;
                    background: white;
                    color: #718096;
                    cursor: pointer;
                }

                .sd-profile-trigger {
                    height: 48px;
                    padding: 4px 7px 4px 4px;
                    background: #f7f8fb;
                    color: var(--sd-navy);
                }

                .sd-avatar {
                    width: 38px;
                    height: 38px;
                    display: grid;
                    place-items: center;
                    border-radius: 9px;
                    overflow: hidden;
                    background: var(--sd-navy);
                    color: white;
                    font-family: 'Manrope', sans-serif;
                    font-size: 11px;
                    font-weight: 800;
                }

                .sd-profile-copy {
                    min-width: 92px;
                    text-align: left;
                }

                .sd-profile-copy strong,
                .sd-profile-copy span {
                    display: block;
                    overflow: hidden;
                    white-space: nowrap;
                    text-overflow: ellipsis;
                }

                .sd-profile-copy strong { max-width: 120px; font-size: 11.5px; }
                .sd-profile-copy span { margin-top: 1px; color: #95a0b1; font-size: 9.5px; }

                .sd-profile-menu {
                    position: absolute;
                    right: 0;
                    top: 56px;
                    width: 210px;
                    border: 1px solid var(--sd-border);
                    border-radius: 14px;
                    background: white;
                    box-shadow: 0 18px 45px rgba(30,42,68,.14);
                    padding: 7px;
                }

                .sd-profile-menu button {
                    width: 100%;
                    height: 42px;
                    display: flex;
                    align-items: center;
                    gap: 9px;
                    border: 0;
                    border-radius: 9px;
                    background: transparent;
                    color: #59677d;
                    padding: 0 10px;
                    cursor: pointer;
                    font-family: 'Hind Siliguri', sans-serif;
                    font-size: 12px;
                    font-weight: 700;
                    text-align: left;
                }

                .sd-profile-menu button:hover { background: #f4f6fa; color: var(--sd-navy); }

                .sd-main {
                    max-width: 1380px;
                    margin: 0 auto;
                    padding: 30px 30px 52px;
                }

                .sd-welcome {
                    position: relative;
                    display: flex;
                    align-items: flex-end;
                    justify-content: space-between;
                    gap: 20px;
                    min-height: 112px;
                    margin-bottom: 16px;
                    overflow: hidden;
                    border: 1px solid rgba(225,230,238,.92);
                    border-radius: 18px;
                    background:
                        linear-gradient(112deg, rgba(255,255,255,.98) 0%, rgba(255,255,255,.94) 58%, rgba(237,244,248,.82) 100%);
                    padding: 22px 24px;
                    box-shadow: 0 14px 38px rgba(24,42,74,.055);
                }

                .sd-welcome::after {
                    content: '';
                    position: absolute;
                    right: -40px;
                    bottom: -82px;
                    width: 250px;
                    height: 180px;
                    border: 1px solid rgba(200,164,90,.22);
                    border-radius: 50%;
                    box-shadow:
                        0 0 0 22px rgba(200,164,90,.035),
                        0 0 0 44px rgba(200,164,90,.025);
                }

                .sd-welcome-kicker {
                    display: flex;
                    align-items: center;
                    gap: 7px;
                    margin-bottom: 5px;
                    color: #8b96a8;
                    font-size: 10.5px;
                    font-weight: 800;
                    letter-spacing: .08em;
                    text-transform: uppercase;
                }

                .sd-welcome h1 {
                    margin: 0;
                    color: var(--sd-navy);
                    font-family: 'Noto Serif Bengali', serif;
                    font-size: 30px;
                    line-height: 1.25;
                    letter-spacing: -.01em;
                }

                .sd-welcome h1 span { color: var(--sd-green); }

                .sd-date-card {
                    min-width: 205px;
                    height: 48px;
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    position: relative;
                    z-index: 2;
                    border: 1px solid rgba(214,221,231,.9);
                    border-radius: 12px;
                    background: white;
                    padding: 6px 12px;
                    box-shadow: 0 8px 20px rgba(31,48,82,.055);
                }

                .sd-date-card svg { color: var(--sd-green); }
                .sd-date-card strong { display: block; font-size: 11.5px; }
                .sd-date-card span { display: block; color: #95a0b1; font-size: 9.5px; }

                .sd-grid-stats {
                    display: grid;
                    grid-template-columns: repeat(4, minmax(0, 1fr));
                    gap: 12px;
                    margin-bottom: 12px;
                }

                .sd-stat-card {
                    position: relative;
                    min-height: 136px;
                    border: 1px solid var(--sd-border);
                    border-radius: 14px;
                    background: white;
                    padding: 18px;
                    display: grid;
                    grid-template-columns: 48px 1fr;
                    gap: 13px;
                    align-items: start;
                    box-shadow: 0 8px 26px rgba(38,52,82,.045);
                    transition: transform .22s ease, border-color .22s ease, box-shadow .22s ease;
                }

                .sd-stat-card::after {
                    content: '';
                    position: absolute;
                    inset: auto 14px 0;
                    height: 2px;
                    border-radius: 999px;
                    background: transparent;
                    transition: .22s ease;
                }

                .sd-stat-card:hover {
                    transform: translateY(-3px);
                    border-color: #d9e0eb;
                    box-shadow: 0 16px 34px rgba(38,52,82,.085);
                }

                .sd-stat-card:hover::after {
                    background: linear-gradient(90deg, var(--sd-navy), rgba(22,140,114,.85), transparent);
                }

                .sd-stat-icon {
                    width: 52px;
                    height: 52px;
                    display: grid;
                    place-items: center;
                    border-radius: 14px;
                    box-shadow: inset 0 0 0 1px rgba(255,255,255,.75);
                }

                .sd-tone-navy { background: #eef1f7; color: var(--sd-navy); }
                .sd-tone-green { background: #edf7f4; color: var(--sd-green); }
                .sd-tone-gold { background: #fbf5e7; color: #ad873a; }
                .sd-tone-blue { background: #edf4fb; color: var(--sd-blue); }

                .sd-stat-copy { min-width: 0; }
                .sd-stat-copy span { display: block; color: #8793a5; font-size: 11px; }
                .sd-stat-copy strong {
                    display: block;
                    margin: 4px 0 2px;
                    color: var(--sd-navy);
                    font-family: 'Manrope', 'Hind Siliguri', sans-serif;
                    font-size: 22px;
                    line-height: 1.15;
                }
                .sd-stat-copy small { color: #a1aaba; font-size: 9.5px; }

                .sd-grid-actions {
                    display: grid;
                    grid-template-columns: repeat(4, minmax(0, 1fr));
                    gap: 12px;
                    margin-bottom: 12px;
                }

                .sd-action-card {
                    min-height: 88px;
                    display: flex;
                    align-items: center;
                    gap: 11px;
                    border: 1px solid var(--sd-border);
                    border-radius: 13px;
                    background: white;
                    padding: 13px;
                    cursor: pointer;
                    text-align: left;
                    transition: .22s ease;
                }

                .sd-action-card:hover {
                    transform: translateY(-2px);
                    border-color: #d5dce8;
                    box-shadow: 0 12px 28px rgba(38,52,82,.08);
                }

                .sd-action-icon {
                    width: 44px;
                    height: 44px;
                    flex: 0 0 auto;
                    display: grid;
                    place-items: center;
                    border-radius: 12px;
                }

                .sd-action-copy { flex: 1; min-width: 0; }
                .sd-action-copy strong { display: block; color: var(--sd-navy); font-size: 12.5px; }
                .sd-action-copy span { display: block; margin-top: 2px; color: #98a3b4; font-size: 9.5px; }
                .sd-action-card > svg { color: #b1bac8; }

                .sd-content-grid {
                    display: grid;
                    grid-template-columns: minmax(0, 1.6fr) minmax(300px, .75fr);
                    gap: 12px;
                }

                .sd-panel {
                    border: 1px solid var(--sd-border);
                    border-radius: 14px;
                    background: white;
                    overflow: hidden;
                    box-shadow: 0 8px 26px rgba(38,52,82,.045);
                }

                .sd-panel-header {
                    min-height: 62px;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    border-bottom: 1px solid #edf0f5;
                    padding: 0 17px;
                }

                .sd-panel-header h2 {
                    margin: 0;
                    color: var(--sd-navy);
                    font-size: 13.5px;
                }

                .sd-panel-header button {
                    border: 0;
                    background: transparent;
                    color: var(--sd-green);
                    cursor: pointer;
                    font-family: 'Hind Siliguri', sans-serif;
                    font-size: 10.5px;
                    font-weight: 800;
                }

                .sd-table { width: 100%; border-collapse: collapse; }
                .sd-table th {
                    height: 38px;
                    background: #fafbfc;
                    color: #98a3b4;
                    font-size: 9.5px;
                    font-weight: 800;
                    text-align: left;
                }
                .sd-table th:first-child,
                .sd-table td:first-child { padding-left: 17px; }
                .sd-table th:last-child,
                .sd-table td:last-child { padding-right: 17px; }
                .sd-table td {
                    height: 58px;
                    border-top: 1px solid #f0f2f6;
                    color: #66758a;
                    font-size: 10.5px;
                }

                .sd-person {
                    display: flex;
                    align-items: center;
                    gap: 9px;
                    color: var(--sd-navy);
                    font-weight: 800;
                }

                .sd-person-avatar {
                    width: 34px;
                    height: 34px;
                    display: grid;
                    place-items: center;
                    border-radius: 9px;
                    background: #edf2f7;
                    color: var(--sd-navy);
                    font-family: 'Manrope', sans-serif;
                    font-size: 9.5px;
                }

                .sd-status {
                    display: inline-flex;
                    align-items: center;
                    border-radius: 999px;
                    background: #edf7f4;
                    color: var(--sd-green);
                    padding: 5px 8px;
                    font-size: 9px;
                    font-weight: 800;
                }

                .sd-class-chart {
                    padding: 16px 17px 18px;
                    display: grid;
                    gap: 14px;
                }

                .sd-chart-row {
                    display: grid;
                    grid-template-columns: 70px 1fr 34px;
                    align-items: center;
                    gap: 9px;
                    color: #718096;
                    font-size: 10.5px;
                }

                .sd-chart-track {
                    height: 8px;
                    overflow: hidden;
                    border-radius: 999px;
                    background: #eef1f5;
                }

                .sd-chart-bar {
                    height: 100%;
                    border-radius: 999px;
                    background: linear-gradient(90deg, var(--sd-navy), var(--sd-green));
                }

                .sd-chart-row strong {
                    color: var(--sd-navy);
                    text-align: right;
                    font-family: 'Manrope', sans-serif;
                    font-size: 10px;
                }

                .sd-empty-chart {
                    min-height: 180px;
                    display: grid;
                    place-items: center;
                    color: #98a3b4;
                    text-align: center;
                    font-size: 11px;
                }

                .sd-mobile-nav { display: none; }
                .sd-mobile-menu { display: none; }
                .sd-full-loader {
                    min-height: 100vh;
                    display: grid;
                    place-items: center;
                    background: var(--sd-page);
                    color: var(--sd-navy);
                }

                .animate-spin { animation: sd-spin 1s linear infinite; }
                @keyframes sd-spin { to { transform: rotate(360deg); } }

                @media (max-width: 1100px) {
                    .sd-topbar-inner {
                        grid-template-columns: 230px 1fr auto;
                    }
                    .sd-desktop-nav button:nth-child(n+5) { display: none; }
                    .sd-grid-stats { grid-template-columns: repeat(2, 1fr); }
                    .sd-grid-actions { grid-template-columns: repeat(2, 1fr); }
                }

                @media (max-width: 767px) {
                    .software-dashboard { padding-bottom: 82px; }
                    .sd-topbar {
                        height: 62px;
                    }
                    .sd-topbar-inner {
                        height: 62px;
                        grid-template-columns: 1fr auto;
                        padding: 0 16px;
                    }
                    .sd-brand-mark { width: 38px; height: 38px; border-radius: 10px; font-size: 18px; }
                    .sd-brand-copy strong { max-width: 220px; font-size: 13.5px; }
                    .sd-brand-copy span { font-size: 7.5px; }
                    .sd-desktop-nav { display: none; }
                    .sd-top-actions .sd-icon-button { display: none; }
                    .sd-profile-trigger { width: 42px; height: 42px; border: 0; background: transparent; padding: 2px; }
                    .sd-profile-copy,
                    .sd-profile-trigger > svg { display: none; }
                    .sd-avatar { width: 38px; height: 38px; border-radius: 10px; }
                    .sd-profile-menu { top: 50px; }

                    .sd-main { padding: 18px 14px 24px; }
                    .sd-welcome { align-items: center; margin-bottom: 14px; }
                    .sd-welcome-kicker { font-size: 9px; }
                    .sd-welcome h1 { font-size: 21px; }
                    .sd-date-card { min-width: 0; width: 44px; height: 44px; justify-content: center; padding: 0; }
                    .sd-date-card div { display: none; }

                    .sd-grid-stats {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                        gap: 8px;
                        margin-bottom: 8px;
                    }
                    .sd-stat-card {
                        min-height: 118px;
                        grid-template-columns: 40px 1fr;
                        gap: 8px;
                        border-radius: 13px;
                        padding: 12px 10px;
                    }
                    .sd-stat-icon { width: 40px; height: 40px; border-radius: 10px; }
                    .sd-stat-copy span { font-size: 9.5px; }
                    .sd-stat-copy strong { font-size: 17px; }
                    .sd-stat-copy small { font-size: 8.5px; }

                    .sd-grid-actions {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                        gap: 8px;
                        margin-bottom: 8px;
                    }
                    .sd-action-card {
                        min-height: 76px;
                        border-radius: 12px;
                        padding: 10px 8px;
                        gap: 8px;
                    }
                    .sd-action-icon { width: 38px; height: 38px; border-radius: 10px; }
                    .sd-action-copy strong { font-size: 11px; }
                    .sd-action-copy span { font-size: 8.5px; }
                    .sd-action-card > svg { display: none; }

                    .sd-content-grid { grid-template-columns: 1fr; gap: 8px; }
                    .sd-panel { border-radius: 13px; }
                    .sd-panel-header { min-height: 52px; padding: 0 12px; }
                    .sd-table th:nth-child(3),
                    .sd-table td:nth-child(3),
                    .sd-table th:nth-child(4),
                    .sd-table td:nth-child(4) { display: none; }
                    .sd-table td { height: 54px; }
                    .sd-table th:first-child,
                    .sd-table td:first-child { padding-left: 12px; }
                    .sd-table th:last-child,
                    .sd-table td:last-child { padding-right: 12px; }

                    .sd-mobile-nav {
                        position: fixed;
                        left: 10px;
                        right: 10px;
                        bottom: 9px;
                        z-index: 45;
                        height: 68px;
                        display: grid;
                        grid-template-columns: repeat(5, 1fr);
                        align-items: center;
                        border: 1px solid rgba(231,235,242,.95);
                        border-radius: 18px;
                        background: rgba(255,255,255,.96);
                        box-shadow: 0 12px 38px rgba(17,28,53,.16);
                        backdrop-filter: blur(18px);
                        padding: 5px;
                    }

                    .sd-mobile-nav button {
                        height: 58px;
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        justify-content: center;
                        gap: 3px;
                        border: 0;
                        border-radius: 13px;
                        background: transparent;
                        color: #98a3b4;
                        cursor: pointer;
                        font-family: 'Hind Siliguri', sans-serif;
                        font-size: 8.5px;
                        font-weight: 800;
                    }

                    .sd-mobile-nav button.active {
                        background: #edf2f7;
                        color: var(--sd-navy);
                    }

                    .sd-mobile-menu {
                        display: block;
                        position: fixed;
                        left: 10px;
                        right: 10px;
                        bottom: 82px;
                        z-index: 44;
                        border: 1px solid var(--sd-border);
                        border-radius: 16px;
                        background: white;
                        box-shadow: 0 18px 50px rgba(17,28,53,.18);
                        padding: 8px;
                        opacity: 0;
                        transform: translateY(10px);
                        pointer-events: none;
                        transition: .2s ease;
                    }
                    .sd-mobile-menu.open {
                        opacity: 1;
                        transform: translateY(0);
                        pointer-events: auto;
                    }
                    .sd-mobile-menu button {
                        width: 100%;
                        height: 46px;
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        border: 0;
                        border-radius: 10px;
                        background: transparent;
                        color: var(--sd-navy);
                        padding: 0 10px;
                        cursor: pointer;
                        font-family: 'Hind Siliguri', sans-serif;
                        font-size: 11.5px;
                        font-weight: 800;
                    }
                    .sd-mobile-menu button:hover { background: #f4f6fa; }
                }
            `}</style>

            <header className="sd-topbar">
                <div className="sd-topbar-inner">
                    <button className="sd-brand" type="button" onClick={() => navigate('/home')}>
                        <span className="sd-brand-mark">আ</span>
                        <span className="sd-brand-copy">
                            <strong>ARDM ERP</strong>
                            <span>Management Suite</span>
                        </span>
                    </button>

                    <nav className="sd-desktop-nav" aria-label="প্রধান নেভিগেশন">
                        <button className="active" type="button" onClick={() => navigate('/home')}><LayoutDashboard size={15} /> ড্যাশবোড</button>
                        <button type="button" onClick={() => navigate('/search')}><Users size={15} /> শিক্ষার্থী</button>
                        <button type="button" onClick={() => navigate('/attendance')}><ClipboardCheck size={15} /> হাজিরা</button>
                        <button type="button" onClick={() => navigate('/teacher')}><GraduationCap size={15} /> শিক্ষক</button>
                        {isAdmin && <button type="button" onClick={() => navigate('/admin/payroll')}><Wallet size={15} /> বেতন</button>}
                        <button type="button" onClick={() => navigate('/settings')}><Settings size={15} /> সেটিংস</button>
                    </nav>

                    <div className="sd-top-actions">
                        <button className="sd-icon-button" type="button" onClick={refresh} aria-label="ডাটা রিফ্রেশ">
                            <RefreshCw size={16} className={isSyncing ? 'animate-spin' : ''} />
                        </button>
                        <button className="sd-icon-button" type="button" aria-label="নোটিফিকেশন">
                            <Bell size={16} />
                        </button>
                        <button className="sd-profile-trigger" type="button" onClick={() => setProfileOpen((open) => !open)}>
                            <span className="sd-avatar">
                                {profileImageUrl
                                    ? <img src={profileImageUrl} alt={name} className="w-full h-full object-cover" />
                                    : initials}
                            </span>
                            <span className="sd-profile-copy">
                                <strong>{name}</strong>
                                <span>{currentUser?.role || 'ব্যবহারকারী'}</span>
                            </span>
                            <ChevronDown size={14} />
                        </button>
                        {profileOpen && (
                            <div className="sd-profile-menu">
                                <button type="button" onClick={() => openAction('/profile')}><CircleUserRound size={15} /> আমার প্রোফাইল</button>
                                {isAdmin && <button type="button" onClick={() => openAction('/settings')}><Settings size={15} /> সিস্টেম সেটিংস</button>}
                                <button type="button" onClick={handleLogout}><LogOut size={15} /> লগআউট</button>
                            </div>
                        )}
                    </div>
                </div>
            </header>

            <main className="sd-main">
                <section className="sd-welcome">
                    <div>
                        <div className="sd-welcome-kicker"><Activity size={12} /> Workspace overview</div>
                        <h1>আসসালামু আলাইকুম, <span>{name}</span></h1>
                    </div>
                    <div className="sd-date-card">
                        <CalendarDays size={20} />
                        <div>
                            <strong>{new Intl.DateTimeFormat('bn-BD', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Dhaka' }).format(new Date())}</strong>
                            <span>আর্থিক বছর ও কার্যক্রম</span>
                        </div>
                    </div>
                </section>

                {(loading || loadingOverview) ? (
                    <div className="sd-full-loader" style={{ minHeight: 280 }}>
                        <Loader2 size={32} className="animate-spin" />
                    </div>
                ) : (
                    <>
                        <section className="sd-grid-stats">
                            {stats.map((stat) => {
                                const Icon = stat.icon;
                                return (
                                    <article className="sd-stat-card" key={stat.label}>
                                        <div className={`sd-stat-icon sd-tone-${stat.tone}`}><Icon size={21} /></div>
                                        <div className="sd-stat-copy">
                                            <span>{stat.label}</span>
                                            <strong>{stat.value}</strong>
                                            <small>{stat.detail}</small>
                                        </div>
                                    </article>
                                );
                            })}
                        </section>

                        <section className="sd-grid-actions">
                            {actions.map((action) => {
                                const Icon = action.icon;
                                return (
                                    <button className="sd-action-card" type="button" key={action.label} onClick={() => openAction(action.route)}>
                                        <span className={`sd-action-icon sd-tone-${action.tone}`}><Icon size={20} /></span>
                                        <span className="sd-action-copy">
                                            <strong>{action.label}</strong>
                                            <span>{action.note}</span>
                                        </span>
                                        <ChevronRight size={16} />
                                    </button>
                                );
                            })}
                        </section>

                        <section className="sd-content-grid">
                            <article className="sd-panel">
                                <header className="sd-panel-header">
                                    <h2>সাম্প্রতিক শিক্ষার্থী</h2>
                                    <button type="button" onClick={() => navigate('/search')}>সব দেখুন <ArrowRight size={12} /></button>
                                </header>
                                {recentStudents.length ? (
                                    <table className="sd-table">
                                        <thead>
                                            <tr>
                                                <th>শিক্ষার্থী</th>
                                                <th>শ্রেণি</th>
                                                <th>রোল</th>
                                                <th>অবস্থা</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {recentStudents.map((student) => {
                                                const studentName = student.fullNameBng || student.StudentNameBn || student.fullNameEng || 'শিক্ষার্থী';
                                                return (
                                                    <tr key={student._id || student.ID}>
                                                        <td>
                                                            <div className="sd-person">
                                                                <span className="sd-person-avatar">{getInitials(studentName)}</span>
                                                                <span>{studentName}</span>
                                                            </div>
                                                        </td>
                                                        <td>{student.classBn || student.ClassBn || '—'}</td>
                                                        <td>{student.roll || student.Roll || '—'}</td>
                                                        <td><span className="sd-status">{student.status || 'Active'}</span></td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                ) : (
                                    <div className="sd-empty-chart">কোনো শিক্ষার্থী পাওয়া যায়নি</div>
                                )}
                            </article>

                            <article className="sd-panel">
                                <header className="sd-panel-header">
                                    <h2>শ্রেণিভিত্তিক শিক্ষার্থী</h2>
                                    <button type="button" onClick={() => navigate('/search')}>রিপোর্ট</button>
                                </header>
                                {classDistribution.length ? (
                                    <div className="sd-class-chart">
                                        {classDistribution.map(([className, count]) => (
                                            <div className="sd-chart-row" key={className}>
                                                <span>{className}</span>
                                                <div className="sd-chart-track">
                                                    <div className="sd-chart-bar" style={{ width: `${Math.max(8, (count / maxClassCount) * 100)}%` }} />
                                                </div>
                                                <strong>{formatNumber(count)}</strong>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="sd-empty-chart">শ্রেণিভিত্তিক ডাটা নেই</div>
                                )}
                            </article>
                        </section>
                    </>
                )}
            </main>

            <div className={`sd-mobile-menu ${mobileMenuOpen ? 'open' : ''}`}>
                <button type="button" onClick={() => openAction('/search')}>শিক্ষার্থী তালিকা <ChevronRight size={16} /></button>
                <button type="button" onClick={() => openAction('/attendance')}>হাজিরা <ChevronRight size={16} /></button>
                {isAdmin && <button type="button" onClick={() => openAction('/admin/payroll')}>মাসিক বেতন <ChevronRight size={16} /></button>}
                <button type="button" onClick={() => openAction('/teacher')}>শিক্ষকবৃন্দ <ChevronRight size={16} /></button>
            </div>

            <nav className="sd-mobile-nav" aria-label="মোবাইল নেভিগেশন">
                <button className="active" type="button" onClick={() => openAction('/home')}><LayoutDashboard size={18} /> হোম</button>
                <button type="button" onClick={() => openAction('/search')}><Users size={18} /> শিক্ষার্থী</button>
                <button type="button" onClick={() => setMobileMenuOpen((open) => !open)}><Menu size={18} /> মেনু</button>
                <button type="button" onClick={() => openAction('/attendance')}><ClipboardCheck size={18} /> হাজিরা</button>
                <button type="button" onClick={() => openAction('/profile')}><CircleUserRound size={18} /> প্রোফাইল</button>
            </nav>
        </div>
    );
}
