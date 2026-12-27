import {
  AlertTriangle,
  Bell,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock,
  DollarSign,
  GraduationCap,
  Lock,
  Mail,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
  Wallet,
  Zap
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import axiosClient, { extractApiErrorMessage } from '../services/axiosClient';
import { studentApi, systemSettingsApi } from '../services/studentApiService';
import AdminSessionSecurity from './AdminSessionSecurity';

const WEEKDAYS = [
  { day: 6, short: 'শনি', full: 'শনিবার' },
  { day: 0, short: 'রবি', full: 'রবিবার' },
  { day: 1, short: 'সোম', full: 'সোমবার' },
  { day: 2, short: 'মঙ্গল', full: 'মঙ্গলবার' },
  { day: 3, short: 'বুধ', full: 'বুধবার' },
  { day: 4, short: 'বৃহঃ', full: 'বৃহস্পতিবার' },
  { day: 5, short: 'শুক্র', full: 'শুক্রবার' }
];

const DEFAULT_SETTINGS = {
  madrasahNameBng: 'আবদুর রাজ্জাক দাখিল মাদ্রাসা',
  madrasahNameEng: 'Abdur Razzaq Dakhil Madrasah',
  addressBng: 'সরফভাটা, রাঙ্গুনিয়া, চট্টগ্রাম',
  studentAttendancePolicy: {
    defaultInTime: '08:00',
    absentAfterTime: '09:30',
    weekendDays: [5],
    autoAbsentEnabled: true,
    defaultWorkingDayMinimumPresent: 3,
    classWorkingDayMinimumPresent: {}
  },
  attendancePolicy: {
    defaultInTime: '09:00',
    defaultLateLimit: '10:00',
    lateDeductionWeight: 0.5,
    leaveDeductionWeight: 1.0,
    absentPenaltyDays: 1.0,
    monthlyPaidLeaveQuota: 2.0,
    autoIgnoreThresholdPercent: 30,
    weekendDays: [5]
  },
  payrollPolicy: {
    defaultBonusPercent: 50,
    useExactCalendarDays: true,
    daysInSalaryMonth: 30,
    enableProRataForMidMonthJoin: true,
    autoDeductLoanInstallment: true
  },
  notificationPolicy: {
    smsEnabled: false,
    emailEnabled: true,
    student: {
      onRegisterSms: false,
      onEditSms: false,
      onPromoteSms: false,
      onPresentSms: false,
      onAbsentSms: false,
      absentSmsTime: '10:05'
    },
    teacher: {
      onRegisterSms: false,
      onRegisterEmail: true,
      onEditSms: false,
      onEditEmail: false,
      onApprovalSms: false,
      onApprovalEmail: true,
      onLeaveStatusSms: false,
      onLeaveStatusEmail: true
    },
    payroll: {
      onSalarySlipEmail: true,
      onSalaryPaidSms: false,
      onLoanCreatedSms: false
    }
  },
  studentPortal: {
    onlyAdminResults: true,
    maintenanceMode: false,
    resultPublishTime: '2026-08-17T19:30:00+06:00',
    activeSession: 'All',
    includeInactiveStudents: true,
    classTeacherPermissions: {
      ownClass: { add: true, edit: true, delete: true, export: true },
      otherClass: { add: false, edit: false, delete: false, export: false }
    },
    nonClassTeacherPermissions: { add: false, edit: false, delete: false, export: false }
  }
};

const mergeWithDefaults = (raw = {}) => {
  const sp = raw.studentPortal || {};
  const np = raw.notificationPolicy || {};
  return {
    madrasahNameBng: raw.madrasahNameBng ?? DEFAULT_SETTINGS.madrasahNameBng,
    madrasahNameEng: raw.madrasahNameEng ?? DEFAULT_SETTINGS.madrasahNameEng,
    addressBng: raw.addressBng ?? DEFAULT_SETTINGS.addressBng,
    studentAttendancePolicy: {
      ...DEFAULT_SETTINGS.studentAttendancePolicy,
      ...(raw.studentAttendancePolicy || {}),
      weekendDays: Array.isArray(raw.studentAttendancePolicy?.weekendDays)
        ? raw.studentAttendancePolicy.weekendDays.map(Number)
        : DEFAULT_SETTINGS.studentAttendancePolicy.weekendDays
    },
    attendancePolicy: {
      ...DEFAULT_SETTINGS.attendancePolicy,
      ...(raw.attendancePolicy || {}),
      weekendDays: Array.isArray(raw.attendancePolicy?.weekendDays)
        ? raw.attendancePolicy.weekendDays.map(Number)
        : DEFAULT_SETTINGS.attendancePolicy.weekendDays
    },
    payrollPolicy: {
      ...DEFAULT_SETTINGS.payrollPolicy,
      ...(raw.payrollPolicy || {})
    },
    notificationPolicy: {
      smsEnabled: np.smsEnabled ?? DEFAULT_SETTINGS.notificationPolicy.smsEnabled,
      emailEnabled: np.emailEnabled ?? DEFAULT_SETTINGS.notificationPolicy.emailEnabled,
      student: { ...DEFAULT_SETTINGS.notificationPolicy.student, ...(np.student || {}) },
      teacher: { ...DEFAULT_SETTINGS.notificationPolicy.teacher, ...(np.teacher || {}) },
      payroll: { ...DEFAULT_SETTINGS.notificationPolicy.payroll, ...(np.payroll || {}) }
    },
    studentPortal: {
      onlyAdminResults: sp.onlyAdminResults ?? DEFAULT_SETTINGS.studentPortal.onlyAdminResults,
      maintenanceMode: sp.maintenanceMode ?? DEFAULT_SETTINGS.studentPortal.maintenanceMode,
      resultPublishTime: sp.resultPublishTime || DEFAULT_SETTINGS.studentPortal.resultPublishTime,
      activeSession: sp.activeSession ?? DEFAULT_SETTINGS.studentPortal.activeSession,
      includeInactiveStudents: sp.includeInactiveStudents ?? DEFAULT_SETTINGS.studentPortal.includeInactiveStudents,
      classTeacherPermissions: {
        ownClass: {
          ...DEFAULT_SETTINGS.studentPortal.classTeacherPermissions.ownClass,
          ...(sp.classTeacherPermissions?.ownClass || {})
        },
        otherClass: {
          ...DEFAULT_SETTINGS.studentPortal.classTeacherPermissions.otherClass,
          ...(sp.classTeacherPermissions?.otherClass || {})
        }
      },
      nonClassTeacherPermissions: {
        ...DEFAULT_SETTINGS.studentPortal.nonClassTeacherPermissions,
        ...(sp.nonClassTeacherPermissions || {})
      }
    }
  };
};

const toDatetimeLocal = (isoStr) => {
  if (!isoStr) return '';
  const match = String(isoStr).match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/);
  return match ? match[1] : '';
};

const fromDatetimeLocal = (localStr) => {
  if (!localStr) return '';
  return `${localStr}:00+06:00`;
};

const formatTime12h = (time24) => {
  if (!time24 || !/^\d{2}:\d{2}$/.test(time24)) return time24 || '--:--';
  const [hStr, mStr] = time24.split(':');
  let h = Number(hStr);
  const period = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${mStr} ${period}`;
};

/* ================= REUSABLE PREMIUM UI PRIMITIVES ================= */

const PremiumToggle = ({ checked, onChange, disabled = false, tone = 'navy', size = 'md' }) => {
  const tones = {
    navy: checked ? 'bg-[#060D1F] border-[#D4A843]/50 shadow-[0_4px_14px_rgba(6,13,31,0.3)]' : 'bg-slate-200 border-slate-300/80',
    emerald: checked ? 'bg-emerald-600 border-emerald-500 shadow-[0_4px_14px_rgba(16,185,129,0.35)]' : 'bg-slate-200 border-slate-300/80',
    amber: checked ? 'bg-amber-500 border-amber-400 shadow-[0_4px_14px_rgba(245,158,11,0.35)]' : 'bg-slate-200 border-slate-300/80',
    danger: checked ? 'bg-red-600 border-red-500 shadow-[0_4px_14px_rgba(220,38,38,0.35)]' : 'bg-slate-200 border-slate-300/80',
    indigo: checked ? 'bg-indigo-600 border-indigo-500 shadow-[0_4px_14px_rgba(79,70,229,0.35)]' : 'bg-slate-200 border-slate-300/80'
  };
  const sizes = size === 'sm'
    ? { track: 'w-10 h-5.5 p-0.5', thumb: 'w-4 h-4', translate: checked ? 'translate-x-[18px]' : 'translate-x-0' }
    : { track: 'w-12 h-7 p-1', thumb: 'w-5 h-5', translate: checked ? 'translate-x-5' : 'translate-x-0' };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`relative inline-flex items-center rounded-full border transition-all duration-250 shrink-0 ${sizes.track} ${tones[tone]} ${
        disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer active:scale-95'
      }`}
    >
      <span
        className={`inline-block rounded-full bg-white shadow-sm transform transition-transform duration-250 ${sizes.thumb} ${sizes.translate} ${
          checked && tone === 'navy' ? 'ring-2 ring-[#D4A843]/70' : ''
        }`}
      />
    </button>
  );
};

const SectionHeader = ({ icon: Icon, badge, title, subtitle, accent = 'from-[#060D1F] to-[#16284B]' }) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-slate-100">
    <div className="flex items-start gap-3.5">
      <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${accent} text-[#F7E09A] flex items-center justify-center shadow-md shrink-0 border border-[#D4A843]/30`}>
        <Icon size={22} />
      </div>
      <div>
        {badge && (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-amber-50 text-amber-700 border border-amber-200/80 mb-1">
            {badge}
          </span>
        )}
        <h2 className="text-lg lg:text-xl font-black text-slate-900 tracking-tight leading-snug">{title}</h2>
        <p className="text-xs font-semibold text-slate-500 mt-0.5">{subtitle}</p>
      </div>
    </div>
  </div>
);

const SettingToggleRow = ({ icon: Icon, title, description, checked, onChange, tone = 'navy', disabled = false, badge }) => (
  <div
    className={`group flex items-center justify-between gap-4 p-4 rounded-2xl border transition-all ${
      disabled
        ? 'bg-slate-50/60 border-slate-100 opacity-60'
        : checked
          ? 'bg-gradient-to-r from-white to-slate-50/90 border-slate-200/90 shadow-[0_2px_12px_rgba(6,13,31,0.04)]'
          : 'bg-white border-slate-200/60 hover:border-slate-300/80'
    }`}
  >
    <div className="flex items-start gap-3.5 min-w-0">
      {Icon && (
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
            checked ? 'bg-[#060D1F] text-[#D4A843]' : 'bg-slate-100 text-slate-500'
          }`}
        >
          <Icon size={18} />
        </div>
      )}
      <div className="min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm font-black text-slate-800">{title}</p>
          {badge}
        </div>
        {description && <p className="text-[11px] font-semibold text-slate-500 mt-0.5 leading-relaxed">{description}</p>}
      </div>
    </div>
    <PremiumToggle checked={checked} onChange={onChange} disabled={disabled} tone={tone} />
  </div>
);

const WeekdayPicker = ({ selected = [], onChange }) => {
  const toggleDay = (day) => {
    const exists = selected.includes(day);
    const next = exists ? selected.filter((d) => d !== day) : [...selected, day];
    onChange(next);
  };
  return (
    <div className="grid grid-cols-7 gap-2">
      {WEEKDAYS.map(({ day, short, full }) => {
        const active = selected.includes(day);
        return (
          <button
            key={day}
            type="button"
            title={full}
            onClick={() => toggleDay(day)}
            className={`py-2.5 px-1 rounded-xl text-xs font-black transition-all active:scale-95 border flex flex-col items-center justify-center gap-0.5 ${
              active
                ? 'bg-[#060D1F] text-[#F7E09A] border-[#D4A843]/60 shadow-[0_6px_16px_rgba(6,13,31,0.25)]'
                : 'bg-slate-50 text-slate-600 border-slate-200/80 hover:bg-white hover:border-slate-300'
            }`}
          >
            <span>{short}</span>
            <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-[#D4A843]' : 'bg-transparent'}`} />
          </button>
        );
      })}
    </div>
  );
};

/* ================= MAIN SETTINGS VIEW ================= */

const SettingsView = ({ currentUser, onBack, showToast }) => {
  const [activeSection, setActiveSection] = useState('student_attendance');
  const [form, setForm] = useState(DEFAULT_SETTINGS);
  const [savedSnapshot, setSavedSnapshot] = useState(JSON.stringify(DEFAULT_SETTINGS));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [smsBalance, setSmsBalance] = useState(null);
  const [smsBalanceLoading, setSmsBalanceLoading] = useState(false);
  const [smsBalanceError, setSmsBalanceError] = useState('');
  const [testSmsPhone, setTestSmsPhone] = useState('');
  const [testSmsMessage, setTestSmsMessage] = useState('ARDM Test SMS');
  const [testSmsSending, setTestSmsSending] = useState(false);

  const isAdmin = ['Admin', 'SuperAdmin'].includes(currentUser?.role);
  const isSuperAdmin = currentUser?.role === 'SuperAdmin';

  // রিসাইকেল বিন (Deleted Students) স্টেট
  const [deletedStudents, setDeletedStudents] = useState([]);
  const [deletedLoading, setDeletedLoading] = useState(false);
  const [deletedSearch, setDeletedSearch] = useState('');
  const [actionStudentId, setActionStudentId] = useState(null);

  const fetchDeletedStudents = async () => {
    setDeletedLoading(true);
    try {
      const list = await studentApi.listDeleted();
      setDeletedStudents(list);
    } catch (err) {
      showToast?.(extractApiErrorMessage(err, 'ডিলিটকৃত শিক্ষার্থীর তালিকা লোড করা যায়নি'), 'error');
    } finally {
      setDeletedLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin && activeSection === 'recycle_bin') {
      fetchDeletedStudents();
    }
  }, [isAdmin, activeSection]);

  const filteredDeletedStudents = useMemo(() => {
    if (!deletedSearch.trim()) return deletedStudents;
    const q = deletedSearch.trim().toLowerCase();
    return deletedStudents.filter((st) =>
      String(st.fullNameBng || '').toLowerCase().includes(q) ||
      String(st.fullNameEng || '').toLowerCase().includes(q) ||
      String(st.studentCode || '').toLowerCase().includes(q) ||
      String(st.classBn || '').toLowerCase().includes(q) ||
      String(st.roll || '').includes(q)
    );
  }, [deletedStudents, deletedSearch]);

  const handleRestoreStudent = async (st) => {
    if (actionStudentId) return;
    setActionStudentId(st._id);
    try {
      const res = await studentApi.restore(st._id);
      setDeletedStudents((prev) => prev.filter((item) => item._id !== st._id));
      showToast?.(res?.message || `${st.fullNameBng} সফলভাবে রিস্টোর হয়েছে!`, 'success');
    } catch (err) {
      const msg = extractApiErrorMessage(err, 'রিস্টোর করা যায়নি');
      // রোল সংঘর্ষ হলে নতুন রোল দিয়ে রিস্টোর করার সুযোগ
      if (err?.response?.status === 409 && msg.includes('রোল')) {
        const nextRoll = window.prompt(`${msg}\n\nনতুন রোল নম্বর লিখুন (যেমন: ${Number(st.roll || 1) + 1}):`);
        if (nextRoll && /^\d+$/.test(nextRoll.trim())) {
          try {
            const retryRes = await studentApi.restore(st._id, { roll: Number(nextRoll.trim()) });
            setDeletedStudents((prev) => prev.filter((item) => item._id !== st._id));
            showToast?.(retryRes?.message || `${st.fullNameBng} নতুন রোলে রিস্টোর হয়েছে!`, 'success');
          } catch (retryErr) {
            showToast?.(extractApiErrorMessage(retryErr, 'নতুন রোলে রিস্টোর করা যায়নি'), 'error');
          }
        }
      } else {
        showToast?.(msg, 'error');
      }
    } finally {
      setActionStudentId(null);
    }
  };

  const handlePermanentDeleteStudent = async (st) => {
    if (!isAdmin || actionStudentId) return;
    const ok = window.confirm(
      `সতর্কতা! "${st.fullNameBng}" (ID: ${st.studentCode})-কে ডাটাবেজ থেকে স্থায়ীভাবে মুছে ফেলতে চান?\nএটি আর কখনোই পুনরুদ্ধার করা যাবে না।`
    );
    if (!ok) return;

    setActionStudentId(st._id);
    try {
      const res = await studentApi.permanentDelete(st._id);
      setDeletedStudents((prev) => prev.filter((item) => item._id !== st._id));
      showToast?.(res?.message || 'স্থায়ীভাবে মুছে ফেলা হয়েছে', 'success');
    } catch (err) {
      showToast?.(extractApiErrorMessage(err, 'স্থায়ীভাবে মুছে ফেলা যায়নি'), 'error');
    } finally {
      setActionStudentId(null);
    }
  };

  const fetchSettings = async () => {
    setLoading(true);
    try {
      const data = await systemSettingsApi.getSettings();
      const merged = mergeWithDefaults(data);
      setForm(merged);
      setSavedSnapshot(JSON.stringify(merged));
      setLastUpdatedAt(data?.updatedAt || null);
    } catch (err) {
      showToast?.(extractApiErrorMessage(err, 'সেটিংস লোড করা যায়নি'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) fetchSettings();
    else setLoading(false);
  }, [isAdmin]);

  const fetchSmsBalance = async () => {
    if (!isAdmin || smsBalanceLoading) return;
    setSmsBalanceLoading(true);
    setSmsBalanceError('');
    try {
      const response = await axiosClient.get('/payroll/sms/balance');
      setSmsBalance(response.data?.data?.balance ?? null);
    } catch (err) {
      setSmsBalanceError(extractApiErrorMessage(err, 'SMS ব্যালেন্স লোড করা যায়নি'));
    } finally {
      setSmsBalanceLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin && activeSection === 'notifications') {
      fetchSmsBalance();
    }
  }, [isAdmin, activeSection]);

  const sendTestSms = async () => {
    const cleanPhone = String(testSmsPhone || '').replace(/\D/g, '');
    if (!(cleanPhone.length === 11 && cleanPhone.startsWith('0')) && !(cleanPhone.length === 13 && cleanPhone.startsWith('880'))) {
      showToast?.('সঠিক বাংলাদেশ মোবাইল নম্বর দিন', 'error');
      return;
    }
    if (!String(testSmsMessage || '').trim()) {
      showToast?.('টেস্ট SMS মেসেজ লিখুন', 'error');
      return;
    }
    setTestSmsSending(true);
    try {
      const response = await axiosClient.post('/payroll/sms/test', {
        phone: cleanPhone,
        message: String(testSmsMessage).trim()
      });
      showToast?.(response.data?.message || 'টেস্ট SMS সফলভাবে পাঠানো হয়েছে', 'success');
      fetchSmsBalance();
    } catch (err) {
      showToast?.(extractApiErrorMessage(err, 'টেস্ট SMS পাঠানো যায়নি'), 'error');
    } finally {
      setTestSmsSending(false);
    }
  };

  const hasChanges = useMemo(() => JSON.stringify(form) !== savedSnapshot, [form, savedSnapshot]);

  const dirtySections = useMemo(() => {
    let orig = DEFAULT_SETTINGS;
    try {
      orig = JSON.parse(savedSnapshot);
    } catch {
      /* ignore */
    }
    return {
      general:
        form.madrasahNameBng !== orig.madrasahNameBng ||
        form.madrasahNameEng !== orig.madrasahNameEng ||
        form.addressBng !== orig.addressBng,
      student_attendance: JSON.stringify(form.studentAttendancePolicy) !== JSON.stringify(orig.studentAttendancePolicy),
      teacher_attendance: JSON.stringify(form.attendancePolicy) !== JSON.stringify(orig.attendancePolicy),
      payroll: JSON.stringify(form.payrollPolicy) !== JSON.stringify(orig.payrollPolicy),
      notifications: JSON.stringify(form.notificationPolicy) !== JSON.stringify(orig.notificationPolicy),
      portal: JSON.stringify(form.studentPortal) !== JSON.stringify(orig.studentPortal)
    };
  }, [form, savedSnapshot]);

  const dirtyCount = Object.values(dirtySections).filter(Boolean).length;

  const handleReset = () => {
    try {
      setForm(JSON.parse(savedSnapshot));
      showToast?.('অসংরক্ষিত পরিবর্তন বাতিল করা হয়েছে', 'success');
    } catch {
      /* ignore */
    }
  };

  const handleSave = async () => {
    if (saving || !hasChanges) return;
    setSaving(true);
    try {
      const res = await systemSettingsApi.updateSettings(form);
      const merged = mergeWithDefaults(res?.data || form);
      setForm(merged);
      setSavedSnapshot(JSON.stringify(merged));
      setLastUpdatedAt(res?.data?.updatedAt || new Date().toISOString());
      showToast?.(res?.message || 'সকল সেটিংস সফলভাবে সংরক্ষিত হয়েছে!', 'success');
    } catch (err) {
      showToast?.(extractApiErrorMessage(err, 'সেটিংস সংরক্ষণ করা যায়নি'), 'error');
    } finally {
      setSaving(false);
    }
  };

  // Updaters
  const setStudentAtt = (key, val) =>
    setForm((p) => ({ ...p, studentAttendancePolicy: { ...p.studentAttendancePolicy, [key]: val } }));

  const setTeacherAtt = (key, val) =>
    setForm((p) => ({ ...p, attendancePolicy: { ...p.attendancePolicy, [key]: val } }));

  const setPayroll = (key, val) =>
    setForm((p) => ({ ...p, payrollPolicy: { ...p.payrollPolicy, [key]: val } }));

  const setNotifRoot = (key, val) =>
    setForm((p) => ({ ...p, notificationPolicy: { ...p.notificationPolicy, [key]: val } }));

  const setNotifGroup = (group, key, val) =>
    setForm((p) => ({
      ...p,
      notificationPolicy: {
        ...p.notificationPolicy,
        [group]: { ...p.notificationPolicy[group], [key]: val }
      }
    }));

  const setPortal = (key, val) =>
    setForm((p) => ({ ...p, studentPortal: { ...p.studentPortal, [key]: val } }));

  const setClassTeacherPerm = (scope, action, val) =>
    setForm((p) => ({
      ...p,
      studentPortal: {
        ...p.studentPortal,
        classTeacherPermissions: {
          ...p.studentPortal.classTeacherPermissions,
          [scope]: {
            ...p.studentPortal.classTeacherPermissions[scope],
            [action]: val
          }
        }
      }
    }));

  const setNonClassTeacherPerm = (action, val) =>
    setForm((p) => ({
      ...p,
      studentPortal: {
        ...p.studentPortal,
        nonClassTeacherPermissions: {
          ...p.studentPortal.nonClassTeacherPermissions,
          [action]: val
        }
      }
    }));

  const navItems = [
    {
      id: 'general',
      label: 'প্রতিষ্ঠান ও ব্র্যান্ডিং',
      sub: 'নাম, ঠিকানা ও প্রিভিউ',
      icon: Building2,
      color: 'text-amber-500'
    },
    {
      id: 'student_attendance',
      label: 'শিক্ষার্থী হাজিরা',
      sub: 'ইন-টাইম, কাটঅফ ও থ্রেশহোল্ড',
      icon: Users,
      color: 'text-emerald-500'
    },
    {
      id: 'teacher_attendance',
      label: 'শিক্ষক হাজিরা',
      sub: 'লেট লিমিট, কোটা ও পেনাল্টি',
      icon: GraduationCap,
      color: 'text-blue-500'
    },
    {
      id: 'payroll',
      label: 'বেতন ও লোন পলিসি',
      sub: 'বোনাস, ক্যালেন্ডার ও কিস্তি',
      icon: Wallet,
      color: 'text-violet-500'
    },
    {
      id: 'notifications',
      label: 'SMS ও Email অ্যালার্ট',
      sub: 'মাস্টার সুইচ ও ইভেন্ট টগল',
      icon: Bell,
      color: 'text-rose-500'
    },
    {
      id: 'portal',
      label: 'পোর্টাল ও পারমিশন',
      sub: 'মেইনটেন্যান্স ও রোল ম্যাট্রিক্স',
      icon: Shield,
      color: 'text-indigo-500'
    },
    {
      id: 'sessions',
      label: 'লগইন সেশন ও ডিভাইস',
      sub: 'লগইন হিস্টরি ও রিমোট লগআউট',
      icon: ShieldCheck,
      color: 'text-rose-500'
    },
    {
      id: 'recycle_bin',
      label: 'ডিলিটকৃত শিক্ষার্থী',
      sub: 'রিসাইকেল বিন ও রিস্টোর',
      icon: Trash2,
      color: 'text-red-500'
    }
  ];

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#F0F4FF] flex items-center justify-center p-6 font-bangla">
        <div className="bg-white rounded-[32px] p-8 max-w-md w-full text-center shadow-xl border border-slate-200/70">
          <div className="w-16 h-16 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-4 border border-red-100">
            <Lock size={28} />
          </div>
          <h2 className="text-lg font-black text-slate-900">প্রশাসনিক অ্যাক্সেস সংরক্ষিত</h2>
          <p className="text-xs font-semibold text-slate-500 mt-1.5 leading-relaxed">
            সিস্টেম সেটিংস পরিবর্তন করার অনুমতি শুধুমাত্র অ্যাডমিন ও সুপার অ্যাডমিনের জন্য সংরক্ষিত।
          </p>
          <button
            onClick={onBack}
            className="mt-6 w-full py-3 rounded-2xl bg-[#060D1F] text-[#F7E09A] text-xs font-black shadow-lg active:scale-95 transition"
          >
            ড্যাশবোর্ডে ফিরে যান
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F0F4FF] font-bangla text-slate-800 pb-32">
      {/* ==================== TOP STICKY HEADER ==================== */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-xl border-b border-slate-200/80 shadow-[0_4px_24px_rgba(6,13,31,0.05)]">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 h-16 lg:h-[74px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 active:scale-95 transition shrink-0"
            >
              <ChevronLeft size={20} />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base lg:text-lg font-black text-slate-900 truncate">
                  সিস্টেম সেটিংস কন্ট্রোল সেন্টার
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-[#060D1F] text-[#D4A843] border border-[#D4A843]/40">
                  <Sparkles size={10} /> ENTERPRISE
                </span>
              </div>
              <p className="text-[11px] font-semibold text-slate-400 truncate hidden sm:block">
                শিক্ষার্থী, শিক্ষক, বেতন, SMS/Email ও পোর্টাল পলিসি এক জায়গা থেকে পরিচালনা করুন
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={fetchSettings}
              disabled={loading}
              title="সার্ভার থেকে পুনরায় লোড করুন"
              className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-600 active:scale-95 transition"
            >
              <RefreshCw size={17} className={loading ? 'animate-spin text-blue-600' : ''} />
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={!hasChanges || saving}
              className={`px-4 lg:px-5 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 transition-all ${
                hasChanges
                  ? 'bg-[#060D1F] hover:bg-[#0F1D3C] text-[#F7E09A] border border-[#D4A843]/50 shadow-[0_8px_20px_rgba(6,13,31,0.28)] active:scale-95 cursor-pointer'
                  : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
              }`}
            >
              {saving ? <RefreshCw size={15} className="animate-spin" /> : <Save size={15} />}
              <span>{saving ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* ==================== HERO STATUS OVERVIEW STRIP ==================== */}
      <div className="max-w-7xl mx-auto px-4 lg:px-8 pt-6">
        <div
          className="relative rounded-[28px] overflow-hidden p-5 lg:p-7 text-white shadow-xl border border-[#D4A843]/25"
          style={{ background: 'linear-gradient(135deg, #060D1F 0%, #0F1D3C 58%, #0E3B2E 100%)' }}
        >
          <div
            className="absolute -right-14 -top-14 w-64 h-64 rounded-full pointer-events-none"
            style={{ background: 'radial-gradient(circle, rgba(212,168,67,0.22) 0%, transparent 70%)' }}
          />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[#F7E09A]">
                  Global Policy Live Configuration
                </span>
              </div>
              <h2 className="text-xl lg:text-2xl font-black tracking-tight text-white">
                {form.madrasahNameBng}
              </h2>
              <p className="text-xs font-semibold text-slate-300 mt-0.5">
                {form.addressBng}
                {lastUpdatedAt && (
                  <span className="text-slate-400 ml-2">
                    · সর্বশেষ আপডেট: {new Date(lastUpdatedAt).toLocaleString('bn-BD')}
                  </span>
                )}
              </p>
            </div>

            {/* Live Policy Status Chips */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-2xl px-3.5 py-2.5">
                <p className="text-[10px] font-bold text-slate-300">শিক্ষার্থী কাটঅফ</p>
                <p className="text-sm font-black text-[#F7E09A] mt-0.5">
                  {formatTime12h(form.studentAttendancePolicy.absentAfterTime)}
                </p>
              </div>
              <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-2xl px-3.5 py-2.5">
                <p className="text-[10px] font-bold text-slate-300">শিক্ষক লেট লিমিট</p>
                <p className="text-sm font-black text-sky-300 mt-0.5">
                  {formatTime12h(form.attendancePolicy.defaultLateLimit)}
                </p>
              </div>
              <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-2xl px-3.5 py-2.5">
                <p className="text-[10px] font-bold text-slate-300">SMS / Email</p>
                <p className="text-xs font-black mt-1 flex items-center gap-1.5">
                  <span className={form.notificationPolicy.smsEnabled ? 'text-emerald-400' : 'text-slate-400'}>
                    SMS {form.notificationPolicy.smsEnabled ? 'ON' : 'OFF'}
                  </span>
                  <span className="text-white/30">·</span>
                  <span className={form.notificationPolicy.emailEnabled ? 'text-emerald-400' : 'text-slate-400'}>
                    Mail {form.notificationPolicy.emailEnabled ? 'ON' : 'OFF'}
                  </span>
                </p>
              </div>
              <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-2xl px-3.5 py-2.5">
                <p className="text-[10px] font-bold text-slate-300">পোর্টাল স্ট্যাটাস</p>
                <p className={`text-xs font-black mt-1 ${form.studentPortal.maintenanceMode ? 'text-red-400' : 'text-emerald-400'}`}>
                  {form.studentPortal.maintenanceMode ? 'মেইনটেন্যান্স চালু' : 'সচল (Live)'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ==================== MAIN 12-COL SETTINGS WORKSPACE ==================== */}
      <div className="max-w-7xl mx-auto px-4 lg:px-8 pt-6">
        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="h-16 rounded-2xl bg-white/80 animate-pulse border border-slate-200/60" />
              ))}
            </div>
            <div className="lg:col-span-8 h-[460px] rounded-[28px] bg-white/80 animate-pulse border border-slate-200/60" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT SIDEBAR NAVIGATION (Desktop Sticky / Mobile Scrollable) */}
            <aside className="lg:col-span-4 lg:sticky lg:top-24">
              {/* Mobile Pill Tabs */}
              <div className="flex lg:hidden gap-2 overflow-x-auto pb-2 no-scrollbar">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  const isDirty = dirtySections[item.id];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveSection(item.id)}
                      className={`shrink-0 px-4 py-2.5 rounded-2xl text-xs font-black flex items-center gap-2 transition border ${
                        active
                          ? 'bg-[#060D1F] text-[#F7E09A] border-[#D4A843]/50 shadow-md'
                          : 'bg-white text-slate-600 border-slate-200/80'
                      }`}
                    >
                      <Icon size={15} />
                      <span>{item.label}</span>
                      {isDirty && <span className="w-2 h-2 rounded-full bg-amber-400" />}
                    </button>
                  );
                })}
              </div>

              {/* Desktop Vertical Sidebar Cards */}
              <div className="hidden lg:block bg-white rounded-[28px] p-3.5 shadow-[0_8px_30px_rgba(6,13,31,0.06)] border border-slate-200/70 space-y-1.5">
                <div className="px-3 pt-1.5 pb-2.5 flex items-center justify-between border-b border-slate-100 mb-1">
                  <span className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
                    ক্যাটাগরি নির্বাচন করুন
                  </span>
                  <Settings size={14} className="text-slate-400" />
                </div>

                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  const isDirty = dirtySections[item.id];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveSection(item.id)}
                      className={`w-full flex items-center gap-3.5 p-3.5 rounded-2xl text-left transition-all relative overflow-hidden ${
                        active
                          ? 'bg-[#060D1F] text-white shadow-[0_10px_24px_rgba(6,13,31,0.22)]'
                          : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      {active && <span className="absolute left-0 top-3 bottom-3 w-1 rounded-r-full bg-[#D4A843]" />}
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition ${
                          active
                            ? 'bg-white/10 text-[#F7E09A] border border-[#D4A843]/40'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        <Icon size={19} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className={`text-sm font-black truncate ${active ? 'text-white' : 'text-slate-800'}`}>
                            {item.label}
                          </p>
                          {isDirty && (
                            <span
                              title="পরিবর্তন করা হয়েছে"
                              className="w-2 h-2 rounded-full bg-amber-400 shrink-0 animate-pulse"
                            />
                          )}
                        </div>
                        <p className={`text-[11px] font-semibold truncate mt-0.5 ${active ? 'text-slate-300' : 'text-slate-400'}`}>
                          {item.sub}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* RIGHT CONTENT PANEL (8 COLS) */}
            <main className="lg:col-span-8 space-y-6">
              {/* ==================== 1. GENERAL & BRANDING ==================== */}
              {activeSection === 'general' && (
                <div className="bg-white rounded-[28px] p-5 lg:p-7 shadow-[0_8px_30px_rgba(6,13,31,0.055)] border border-slate-200/70 space-y-6">
                  <SectionHeader
                    icon={Building2}
                    badge="Institution Identity"
                    title="প্রতিষ্ঠানের তথ্য ও ব্র্যান্ডিং"
                    subtitle="রিপোর্ট, আইডি কার্ড, বেতন শিট এবং পোর্টালের হেডারে এই তথ্যগুলো প্রদর্শিত হবে"
                  />

                  {/* Live Document Header Preview */}
                  <div className="rounded-2xl p-5 border border-[#D4A843]/35 bg-gradient-to-br from-[#060D1F] via-[#0F1D3C] to-[#16284B] text-center text-white shadow-inner">
                    <p className="text-[10px] font-black uppercase tracking-[0.22em] text-[#D4A843] mb-1">
                      Live Header Preview
                    </p>
                    <h3 className="text-lg lg:text-xl font-black text-white">
                      {form.madrasahNameBng || 'প্রতিষ্ঠানের বাংলা নাম'}
                    </h3>
                    <p className="text-xs font-bold text-[#F7E09A]/90 tracking-wide mt-0.5">
                      {form.madrasahNameEng || 'Institution English Name'}
                    </p>
                    <p className="text-[11px] font-semibold text-slate-300 mt-1">
                      {form.addressBng || 'প্রতিষ্ঠানের ঠিকানা'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4">
                    <div>
                      <label className="block text-xs font-black text-slate-700 mb-1.5">
                        মাদ্রাসার নাম (বাংলা)
                      </label>
                      <input
                        type="text"
                        value={form.madrasahNameBng}
                        onChange={(e) => setForm((p) => ({ ...p, madrasahNameBng: e.target.value }))}
                        className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#060D1F] focus:ring-2 focus:ring-[#D4A843]/25 text-sm font-bold text-slate-800 outline-none transition"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-black text-slate-700 mb-1.5">
                        মাদ্রাসার নাম (English)
                      </label>
                      <input
                        type="text"
                        value={form.madrasahNameEng}
                        onChange={(e) => setForm((p) => ({ ...p, madrasahNameEng: e.target.value }))}
                        className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#060D1F] focus:ring-2 focus:ring-[#D4A843]/25 text-sm font-bold text-slate-800 outline-none transition"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-black text-slate-700 mb-1.5">
                        প্রতিষ্ঠানের পূর্ণ ঠিকানা (বাংলা)
                      </label>
                      <input
                        type="text"
                        value={form.addressBng}
                        onChange={(e) => setForm((p) => ({ ...p, addressBng: e.target.value }))}
                        className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#060D1F] focus:ring-2 focus:ring-[#D4A843]/25 text-sm font-bold text-slate-800 outline-none transition"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ==================== 2. STUDENT ATTENDANCE ==================== */}
              {activeSection === 'student_attendance' && (
                <div className="bg-white rounded-[28px] p-5 lg:p-7 shadow-[0_8px_30px_rgba(6,13,31,0.055)] border border-slate-200/70 space-y-6">
                  <SectionHeader
                    icon={Users}
                    badge="Student Policy · Binary Present/Absent"
                    title="শিক্ষার্থী হাজিরা পলিসি"
                    subtitle="সকল শ্রেণির শিক্ষার্থীদের জন্য অভিন্ন ইন-টাইম, কাটঅফ সময় ও ক্লাস চালু থাকার নিয়ম"
                    accent="from-emerald-700 to-teal-900"
                  />

                  {/* Visual Attendance Window Timeline */}
                  <div className="rounded-2xl p-4 lg:p-5 bg-slate-50 border border-slate-200/80">
                    <div className="flex items-center justify-between text-[11px] font-black text-slate-500 mb-3">
                      <span className="flex items-center gap-1.5">
                        <Clock size={14} className="text-emerald-600" />
                        রিয়েল-টাইম হাজিরা নিয়ম প্রিভিউ (কোনো Late নেই)
                      </span>
                      <span className="text-emerald-700">সবার জন্য একই নিয়ম</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center gap-3">
                        <CheckCircle2 size={22} className="text-emerald-600 shrink-0" />
                        <div>
                          <p className="text-xs font-black text-emerald-900">
                            {formatTime12h(form.studentAttendancePolicy.absentAfterTime)} বা তার আগে পাঞ্চ
                          </p>
                          <p className="text-[11px] font-semibold text-emerald-700">
                            সরাসরি <strong>Present</strong> হিসেবে গণ্য হবে
                          </p>
                        </div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-red-50 border border-red-200/80 flex items-center gap-3">
                        <AlertTriangle size={22} className="text-red-600 shrink-0" />
                        <div>
                          <p className="text-xs font-black text-red-900">
                            {formatTime12h(form.studentAttendancePolicy.absentAfterTime)}-এর পর বা পাঞ্চ না করলে
                          </p>
                          <p className="text-[11px] font-semibold text-red-700">
                            সরাসরি <strong>Absent</strong> হিসেবে গণ্য হবে
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Time Inputs */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80">
                      <label className="block text-xs font-black text-slate-700 mb-1">
                        মাদ্রাসা শুরুর সময় (In-Time)
                      </label>
                      <p className="text-[11px] font-semibold text-slate-400 mb-2.5">
                        সাধারণ ক্লাস শুরুর নির্ধারিত সময়
                      </p>
                      <input
                        type="time"
                        value={form.studentAttendancePolicy.defaultInTime}
                        onChange={(e) => setStudentAtt('defaultInTime', e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 focus:border-[#060D1F] text-sm font-black text-slate-800 outline-none"
                      />
                    </div>

                    <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/80">
                      <label className="block text-xs font-black text-amber-950 mb-1">
                        অনুপস্থিতি কাটঅফ সময় (Absent Cutoff)
                      </label>
                      <p className="text-[11px] font-semibold text-amber-700/80 mb-2.5">
                        এই সময়ের পর পাঞ্চ করলে Absent ধরা হবে
                      </p>
                      <input
                        type="time"
                        value={form.studentAttendancePolicy.absentAfterTime}
                        onChange={(e) => setStudentAtt('absentAfterTime', e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-amber-300 focus:border-[#060D1F] text-sm font-black text-slate-900 outline-none"
                      />
                    </div>
                  </div>

                  {/* Working Day Threshold */}
                  <div className="p-4 lg:p-5 rounded-2xl bg-white border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-black text-slate-800">
                        ক্লাস চালু থাকার ন্যূনতম উপস্থিতি (Working Day Threshold)
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                        কোনো শ্রেণিতে অন্তত এতজন শিক্ষার্থী Present থাকলে দিনটি কর্মদিবস, নাহলে ক্লাস বন্ধ (CLOSED) ধরা হবে
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setStudentAtt(
                            'defaultWorkingDayMinimumPresent',
                            Math.max(1, Number(form.studentAttendancePolicy.defaultWorkingDayMinimumPresent || 3) - 1)
                          )
                        }
                        className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 font-black text-lg text-slate-700 active:scale-95 transition"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={form.studentAttendancePolicy.defaultWorkingDayMinimumPresent}
                        onChange={(e) => setStudentAtt('defaultWorkingDayMinimumPresent', Math.max(1, Number(e.target.value) || 1))}
                        className="w-16 h-10 text-center rounded-xl bg-slate-50 border border-slate-200 font-black text-base text-slate-900 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setStudentAtt(
                            'defaultWorkingDayMinimumPresent',
                            Number(form.studentAttendancePolicy.defaultWorkingDayMinimumPresent || 3) + 1
                          )
                        }
                        className="w-10 h-10 rounded-xl bg-[#060D1F] hover:bg-slate-800 font-black text-lg text-[#F7E09A] active:scale-95 transition"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Auto Absent Toggle */}
                  <SettingToggleRow
                    icon={Zap}
                    title="স্বয়ংক্রিয় অনুপস্থিতি মার্কিং (Auto-Absent Cron)"
                    description="কাটঅফ সময় পার হলে যেসব শিক্ষার্থী পাঞ্চ করেনি, সিস্টেম নিজেই তাদের Absent মার্ক করবে (যদি ক্লাস WORKING থাকে)"
                    checked={form.studentAttendancePolicy.autoAbsentEnabled}
                    onChange={(v) => setStudentAtt('autoAbsentEnabled', v)}
                    tone="emerald"
                  />

                  {/* Weekend Picker */}
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <Calendar size={15} className="text-slate-500" />
                      <label className="text-xs font-black text-slate-700">
                        শিক্ষার্থীদের সাপ্তাহিক ছুটির দিন
                      </label>
                    </div>
                    <WeekdayPicker
                      selected={form.studentAttendancePolicy.weekendDays}
                      onChange={(days) => setStudentAtt('weekendDays', days)}
                    />
                  </div>
                </div>
              )}

              {/* ==================== 3. TEACHER ATTENDANCE ==================== */}
              {activeSection === 'teacher_attendance' && (
                <div className="bg-white rounded-[28px] p-5 lg:p-7 shadow-[0_8px_30px_rgba(6,13,31,0.055)] border border-slate-200/70 space-y-6">
                  <SectionHeader
                    icon={GraduationCap}
                    badge="Teacher Policy · Separate from Students"
                    title="শিক্ষক হাজিরা ও ছুটি পলিসি"
                    subtitle="শিক্ষকদের ইন-টাইম, লেট লিমিট, মাসিক পেইড লিভ কোটা এবং বেতন কর্তনের নিয়মাবলি"
                    accent="from-blue-700 to-indigo-950"
                  />

                  {/* Teacher In-Time & Late Limit */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80">
                      <label className="block text-xs font-black text-slate-700 mb-1">
                        শিক্ষকদের নির্ধারিত ইন-টাইম
                      </label>
                      <p className="text-[11px] font-semibold text-slate-400 mb-2.5">
                        এই সময়ের মধ্যে পাঞ্চ করলে Present
                      </p>
                      <input
                        type="time"
                        value={form.attendancePolicy.defaultInTime}
                        onChange={(e) => setTeacherAtt('defaultInTime', e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 focus:border-[#060D1F] text-sm font-black text-slate-800 outline-none"
                      />
                    </div>
                    <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200/80">
                      <label className="block text-xs font-black text-blue-950 mb-1">
                        লেট লিমিট (Late Limit)
                      </label>
                      <p className="text-[11px] font-semibold text-blue-700/80 mb-2.5">
                        ইন-টাইম থেকে এই সময় পর্যন্ত Late ধরা হবে
                      </p>
                      <input
                        type="time"
                        value={form.attendancePolicy.defaultLateLimit}
                        onChange={(e) => setTeacherAtt('defaultLateLimit', e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-blue-300 focus:border-[#060D1F] text-sm font-black text-slate-900 outline-none"
                      />
                    </div>
                  </div>

                  {/* Numeric Rules Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {[
                      { key: 'monthlyPaidLeaveQuota', label: 'মাসিক পেইড লিভ কোটা (দিন)', step: '0.5', min: 0 },
                      { key: 'lateDeductionWeight', label: 'লেট কর্তন ওজন (দিন)', step: '0.25', min: 0 },
                      { key: 'leaveDeductionWeight', label: 'ছুটি কর্তন ওজন (দিন)', step: '0.5', min: 0 },
                      { key: 'absentPenaltyDays', label: 'বিনা অনুমতিতে Absent পেনাল্টি', step: '0.5', min: 0 },
                      { key: 'autoIgnoreThresholdPercent', label: 'অটো-ইগনোর থ্রেশহোল্ড (%)', step: '5', min: 0, max: 100 }
                    ].map((field) => (
                      <div key={field.key} className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/80">
                        <label className="block text-[11px] font-black text-slate-700 mb-2">
                          {field.label}
                        </label>
                        <input
                          type="number"
                          step={field.step}
                          min={field.min}
                          max={field.max}
                          value={form.attendancePolicy[field.key]}
                          onChange={(e) => setTeacherAtt(field.key, Number(e.target.value))}
                          className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 focus:border-[#060D1F] text-sm font-black text-slate-900 outline-none"
                        />
                      </div>
                    ))}
                  </div>

                  {/* Teacher Weekend Picker */}
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <Calendar size={15} className="text-slate-500" />
                      <label className="text-xs font-black text-slate-700">
                        শিক্ষকদের সাপ্তাহিক ছুটির দিন
                      </label>
                    </div>
                    <WeekdayPicker
                      selected={form.attendancePolicy.weekendDays}
                      onChange={(days) => setTeacherAtt('weekendDays', days)}
                    />
                  </div>
                </div>
              )}

              {/* ==================== 4. PAYROLL & LOAN ==================== */}
              {activeSection === 'payroll' && (
                <div className="bg-white rounded-[28px] p-5 lg:p-7 shadow-[0_8px_30px_rgba(6,13,31,0.055)] border border-slate-200/70 space-y-6">
                  <SectionHeader
                    icon={Wallet}
                    badge="Financial Engine"
                    title="বেতন, বোনাস ও লোন পলিসি"
                    subtitle="শিক্ষকদের মাসিক স্যালারি শিট গণনা, ঈদ/উৎসব বোনাস এবং অগ্রিম কিস্তির নিয়ম"
                    accent="from-violet-700 to-purple-950"
                  />

                  {/* Calendar Mode Segmented Cards */}
                  <div className="space-y-2.5">
                    <label className="block text-xs font-black text-slate-700">
                      দৈনিক বেতন হিসাবের পদ্ধতি (Salary Day Basis)
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setPayroll('useExactCalendarDays', true)}
                        className={`p-4 rounded-2xl border text-left transition-all ${
                          form.payrollPolicy.useExactCalendarDays
                            ? 'bg-[#060D1F] text-white border-[#D4A843]/60 shadow-lg'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-black">প্রকৃত ক্যালেন্ডার দিন</span>
                          {form.payrollPolicy.useExactCalendarDays && <Check size={16} className="text-[#D4A843]" />}
                        </div>
                        <p className={`text-[11px] font-semibold ${form.payrollPolicy.useExactCalendarDays ? 'text-slate-300' : 'text-slate-500'}`}>
                          মাসে যত দিন (২৮/২৯/৩০/৩১) ঠিক তত দিয়ে ভাগ হবে
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPayroll('useExactCalendarDays', false)}
                        className={`p-4 rounded-2xl border text-left transition-all ${
                          !form.payrollPolicy.useExactCalendarDays
                            ? 'bg-[#060D1F] text-white border-[#D4A843]/60 shadow-lg'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-black">ফিক্সড দিন ({form.payrollPolicy.daysInSalaryMonth} দিন)</span>
                          {!form.payrollPolicy.useExactCalendarDays && <Check size={16} className="text-[#D4A843]" />}
                        </div>
                        <p className={`text-[11px] font-semibold ${!form.payrollPolicy.useExactCalendarDays ? 'text-slate-300' : 'text-slate-500'}`}>
                          প্রতি মাসেই নির্দিষ্ট সংখ্যক দিন ধরে হিসাব হবে
                        </p>
                      </button>
                    </div>
                  </div>

                  {/* Bonus & Fixed Days Inputs */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80">
                      <label className="block text-xs font-black text-slate-700 mb-1">
                        ডিফল্ট উৎসব বোনাস (%)
                      </label>
                      <p className="text-[11px] font-semibold text-slate-400 mb-2.5">
                        মূল বেতনের শতকরা হার (যেমন ৫০%)
                      </p>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          max={200}
                          value={form.payrollPolicy.defaultBonusPercent}
                          onChange={(e) => setPayroll('defaultBonusPercent', Number(e.target.value))}
                          className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-white border border-slate-200 focus:border-[#060D1F] text-sm font-black text-slate-900 outline-none"
                        />
                        <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-black text-slate-400">%</span>
                      </div>
                    </div>

                    {!form.payrollPolicy.useExactCalendarDays && (
                      <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/80">
                        <label className="block text-xs font-black text-amber-950 mb-1">
                          ফিক্সড স্যালারি মাস (দিন)
                        </label>
                        <p className="text-[11px] font-semibold text-amber-700/80 mb-2.5">
                          সাধারণত ৩০ দিন রাখা হয়
                        </p>
                        <input
                          type="number"
                          min={28}
                          max={31}
                          value={form.payrollPolicy.daysInSalaryMonth}
                          onChange={(e) => setPayroll('daysInSalaryMonth', Number(e.target.value))}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-amber-300 focus:border-[#060D1F] text-sm font-black text-slate-900 outline-none"
                        />
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    <SettingToggleRow
                      icon={DollarSign}
                      title="মিড-মান্থ জয়েনিং প্রো-রাটা (Pro-Rata Salary)"
                      description="কোনো শিক্ষক মাসের মাঝামাঝি যোগদান করলে যত দিন কর্মরত ছিলেন শুধু তত দিনের বেতন হিসাব হবে"
                      checked={form.payrollPolicy.enableProRataForMidMonthJoin}
                      onChange={(v) => setPayroll('enableProRataForMidMonthJoin', v)}
                    />
                    <SettingToggleRow
                      icon={Wallet}
                      title="লোন/অগ্রিম বেতনের কিস্তি অটো-কর্তন"
                      description="সক্রিয় লোন থাকলে মাসিক স্যালারি শিট তৈরির সময় নির্ধারিত কিস্তি স্বয়ংক্রিয়ভাবে সমন্বয় হবে"
                      checked={form.payrollPolicy.autoDeductLoanInstallment}
                      onChange={(v) => setPayroll('autoDeductLoanInstallment', v)}
                    />
                  </div>
                </div>
              )}

              {/* ==================== 5. SMS & EMAIL NOTIFICATIONS ==================== */}
              {activeSection === 'notifications' && (
                <div className="space-y-5">
                  {/* Master Kill Switches */}
                  <div className="bg-white rounded-[28px] p-5 lg:p-7 shadow-[0_8px_30px_rgba(6,13,31,0.055)] border border-slate-200/70 space-y-5">
                    <SectionHeader
                      icon={Bell}
                      badge="Communication Hub"
                      title="SMS ও Email নোটিফিকেশন কন্ট্রোল"
                      subtitle="মাস্টার সুইচ দিয়ে পুরো সিস্টেমের SMS বা Email এক ক্লিকে চালু/বন্ধ করুন, নিচে ইভেন্ট অনুযায়ী নিয়ন্ত্রণ করুন"
                      accent="from-rose-600 to-pink-900"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* SMS Master Switch */}
                      <div
                        className={`p-4 rounded-2xl border transition-all ${
                          form.notificationPolicy.smsEnabled
                            ? 'bg-gradient-to-br from-emerald-50 to-teal-50/50 border-emerald-300 shadow-sm'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                                form.notificationPolicy.smsEnabled ? 'bg-emerald-600 text-white shadow-md' : 'bg-slate-200 text-slate-500'
                              }`}
                            >
                              <MessageSquare size={20} />
                            </div>
                            <div>
                              <p className="text-sm font-black text-slate-900">SMS মাস্টার সুইচ</p>
                              <p className="text-[11px] font-bold text-slate-500">
                                {form.notificationPolicy.smsEnabled ? 'সার্ভিস চালু আছে' : 'সকল SMS বন্ধ আছে'}
                              </p>
                            </div>
                          </div>
                          <PremiumToggle
                            checked={form.notificationPolicy.smsEnabled}
                            onChange={(v) => setNotifRoot('smsEnabled', v)}
                            tone="emerald"
                          />
                        </div>
                      </div>

                      {/* Email Master Switch */}
                      <div
                        className={`p-4 rounded-2xl border transition-all ${
                          form.notificationPolicy.emailEnabled
                            ? 'bg-gradient-to-br from-indigo-50 to-blue-50/50 border-indigo-300 shadow-sm'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                                form.notificationPolicy.emailEnabled ? 'bg-indigo-600 text-white shadow-md' : 'bg-slate-200 text-slate-500'
                              }`}
                            >
                              <Mail size={20} />
                            </div>
                            <div>
                              <p className="text-sm font-black text-slate-900">Email মাস্টার সুইচ</p>
                              <p className="text-[11px] font-bold text-slate-500">
                                {form.notificationPolicy.emailEnabled ? 'সার্ভিস চালু আছে' : 'সকল Email বন্ধ আছে'}
                              </p>
                            </div>
                          </div>
                          <PremiumToggle
                            checked={form.notificationPolicy.emailEnabled}
                            onChange={(v) => setNotifRoot('emailEnabled', v)}
                            tone="indigo"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Test SMS Card */}
                  <div className="bg-white rounded-[28px] p-5 lg:p-7 shadow-[0_8px_30px_rgba(6,13,31,0.055)] border border-slate-200/70">
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                          <MessageSquare size={18} />
                        </div>
                        <div>
                          <h3 className="text-base font-black text-slate-900">টেস্ট SMS পাঠান</h3>
                          <p className="text-[11px] font-semibold text-slate-500">Gateway ও Sender ID কাজ করছে কি যাচাই করুন</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-[9px] font-black text-slate-400 uppercase">ব্যালেন্স</p>
                        <p className="text-sm font-black text-slate-900">
                          {smsBalanceLoading ? 'লোড...' : smsBalance !== null ? `${Number(smsBalance).toFixed(2)} টাকা` : '—'}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-[220px_1fr_auto] gap-3">
                      <input
                        type="tel"
                        value={testSmsPhone}
                        onChange={(e) => setTestSmsPhone(e.target.value)}
                        placeholder="88017XXXXXXXX"
                        className="px-3.5 py-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-black text-slate-900 outline-none focus:border-amber-400"
                      />
                      <input
                        type="text"
                        value={testSmsMessage}
                        onChange={(e) => setTestSmsMessage(e.target.value)}
                        placeholder="টেস্ট SMS মেসেজ"
                        className="px-3.5 py-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-900 outline-none focus:border-amber-400"
                      />
                      <button
                        type="button"
                        onClick={sendTestSms}
                        disabled={testSmsSending || !form.notificationPolicy.smsEnabled}
                        className="px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                        {testSmsSending ? <RefreshCw size={15} className="animate-spin" /> : <MessageSquare size={15} />}
                        টেস্ট SMS পাঠান
                      </button>
                    </div>
                  </div>

                  {/* Student SMS Card */}
                  <div className="bg-white rounded-[28px] p-5 lg:p-7 shadow-[0_8px_30px_rgba(6,13,31,0.055)] border border-slate-200/70 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                          <Users size={18} />
                        </div>
                        <div>
                          <h3 className="text-base font-black text-slate-900">শিক্ষার্থী ও অভিভাবক (SMS)</h3>
                          <p className="text-[11px] font-semibold text-slate-500">ভর্তি, তথ্য পরিবর্তন ও হাজিরার SMS অ্যালার্ট</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-right">
                          <p className="text-[9px] font-black text-emerald-700 uppercase tracking-wide">SMS ব্যালেন্স</p>
                          <p className="text-sm font-black text-emerald-950 min-w-[52px]">
                            {smsBalanceLoading
                              ? 'লোড হচ্ছে'
                              : smsBalanceError
                                ? '—'
                                : smsBalance !== null
                                  ? `${Number(smsBalance).toFixed(2)} টাকা`
                                  : '০.০০ টাকা'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={fetchSmsBalance}
                          disabled={smsBalanceLoading}
                          className="w-9 h-9 rounded-xl border border-slate-200 bg-white text-slate-600 flex items-center justify-center hover:bg-slate-50 disabled:opacity-50"
                          title="SMS ব্যালেন্স রিফ্রেশ"
                        >
                          <RefreshCw size={15} className={smsBalanceLoading ? 'animate-spin' : ''} />
                        </button>
                        {!form.notificationPolicy.smsEnabled && (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-slate-100 text-slate-500">
                            মাস্টার SMS বন্ধ
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <SettingToggleRow
                        title="নতুন শিক্ষার্থী রেজিস্ট্রেশনের পর SMS"
                        description="ভর্তি সম্পন্ন হলে অভিভাবকের মোবাইলে স্টুডেন্ট আইডি ও স্বাগতম মেসেজ যাবে"
                        checked={form.notificationPolicy.student.onRegisterSms}
                        onChange={(v) => setNotifGroup('student', 'onRegisterSms', v)}
                        disabled={!form.notificationPolicy.smsEnabled}
                        tone="emerald"
                      />
                      <SettingToggleRow
                        title="শিক্ষার্থীর তথ্য এডিটের পর SMS"
                        description="প্রোফাইল বা শ্রেণি/রোল হালনাগাদ করা হলে অভিভাবককে জানানো হবে"
                        checked={form.notificationPolicy.student.onEditSms}
                        onChange={(v) => setNotifGroup('student', 'onEditSms', v)}
                        disabled={!form.notificationPolicy.smsEnabled}
                        tone="emerald"
                      />
                      <SettingToggleRow
                        title="বছর শেষে প্রমোশন / টিসি SMS"
                        description="নতুন সেশনে উত্তীর্ণ বা ট্রান্সফার হলে অভিভাবকের নম্বরে SMS যাবে"
                        checked={form.notificationPolicy.student.onPromoteSms}
                        onChange={(v) => setNotifGroup('student', 'onPromoteSms', v)}
                        disabled={!form.notificationPolicy.smsEnabled}
                        tone="emerald"
                      />
                      <SettingToggleRow
                        title="অনুপস্থিত (Absent) হলে অভিভাবককে SMS"
                        description="নির্ধারিত সময়ের মধ্যে পাঞ্চ না করলে অভিভাবককে অনুপস্থিতির খবর পাঠানো হবে"
                        checked={form.notificationPolicy.student.onAbsentSms}
                        onChange={(v) => setNotifGroup('student', 'onAbsentSms', v)}
                        disabled={!form.notificationPolicy.smsEnabled}
                        tone="emerald"
                      />

                      {form.notificationPolicy.student.onAbsentSms && (
                        <div className="ml-2 p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <p className="text-xs font-black text-emerald-950">অটো-অ্যাবসেন্ট SMS পাঠানোর সময়</p>
                            <p className="text-[11px] font-semibold text-emerald-700">কাটঅফ সময়ের ৫–১০ মিনিট পর রাখা উত্তম</p>
                          </div>
                          <input
                            type="time"
                            value={form.notificationPolicy.student.absentSmsTime}
                            onChange={(e) => setNotifGroup('student', 'absentSmsTime', e.target.value)}
                            disabled={!form.notificationPolicy.smsEnabled}
                            className="px-3.5 py-2 rounded-xl bg-white border border-emerald-300 text-xs font-black text-slate-900 outline-none"
                          />
                        </div>
                      )}

                      <SettingToggleRow
                        title="উপস্থিত (Present) পাঞ্চ করলে তাৎক্ষণিক SMS"
                        description="প্রতিদিন বায়োমেট্রিক পাঞ্চের সাথে সাথে অভিভাবককে মেসেজ পাঠাবে"
                        badge={
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-amber-100 text-amber-800">
                            উচ্চ SMS খরচ
                          </span>
                        }
                        checked={form.notificationPolicy.student.onPresentSms}
                        onChange={(v) => setNotifGroup('student', 'onPresentSms', v)}
                        disabled={!form.notificationPolicy.smsEnabled}
                        tone="amber"
                      />
                    </div>
                  </div>

                  {/* Teacher SMS & Email Matrix Card */}
                  <div className="bg-white rounded-[28px] p-5 lg:p-7 shadow-[0_8px_30px_rgba(6,13,31,0.055)] border border-slate-200/70 space-y-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                        <GraduationCap size={18} />
                      </div>
                      <div>
                        <h3 className="text-base font-black text-slate-900">শিক্ষক নোটিফিকেশন (SMS ও Email)</h3>
                        <p className="text-[11px] font-semibold text-slate-500">প্রতিটি ইভেন্টের জন্য আলাদাভাবে SMS এবং Email নির্ধারণ করুন</p>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-100 text-[10px] font-black uppercase tracking-wider text-slate-400">
                            <th className="py-2.5 pr-4">ইভেন্ট</th>
                            <th className="py-2.5 px-3 text-center">SMS</th>
                            <th className="py-2.5 pl-3 text-center">Email</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {[
                            {
                              title: 'শিক্ষক রেজিস্ট্রেশন',
                              desc: 'নতুন শিক্ষক নিবন্ধনের পর কনফার্মেশন',
                              smsKey: 'onRegisterSms',
                              emailKey: 'onRegisterEmail'
                            },
                            {
                              title: 'শিক্ষকের তথ্য এডিট',
                              desc: 'প্রোফাইল বা বেতন/পদবি পরিবর্তনের পর',
                              smsKey: 'onEditSms',
                              emailKey: 'onEditEmail'
                            },
                            {
                              title: 'অ্যাকাউন্ট অ্যাপ্রুভাল',
                              desc: 'অ্যাডমিন রেজিস্ট্রেশন অনুমোদন করলে',
                              smsKey: 'onApprovalSms',
                              emailKey: 'onApprovalEmail'
                            },
                            {
                              title: 'ছুটির আবেদন স্ট্যাটাস',
                              desc: 'ছুটি মঞ্জুর বা বাতিল হলে অ্যালার্ট',
                              smsKey: 'onLeaveStatusSms',
                              emailKey: 'onLeaveStatusEmail'
                            }
                          ].map((row) => (
                            <tr key={row.smsKey} className="hover:bg-slate-50/70 transition">
                              <td className="py-3.5 pr-4">
                                <p className="font-black text-slate-800">{row.title}</p>
                                <p className="text-[11px] font-semibold text-slate-400">{row.desc}</p>
                              </td>
                              <td className="py-3.5 px-3 text-center">
                                <div className="flex justify-center">
                                  <PremiumToggle
                                    size="sm"
                                    tone="emerald"
                                    disabled={!form.notificationPolicy.smsEnabled}
                                    checked={form.notificationPolicy.teacher[row.smsKey]}
                                    onChange={(v) => setNotifGroup('teacher', row.smsKey, v)}
                                  />
                                </div>
                              </td>
                              <td className="py-3.5 pl-3 text-center">
                                <div className="flex justify-center">
                                  <PremiumToggle
                                    size="sm"
                                    tone="indigo"
                                    disabled={!form.notificationPolicy.emailEnabled}
                                    checked={form.notificationPolicy.teacher[row.emailKey]}
                                    onChange={(v) => setNotifGroup('teacher', row.emailKey, v)}
                                  />
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Payroll Notifications */}
                  <div className="bg-white rounded-[28px] p-5 lg:p-7 shadow-[0_8px_30px_rgba(6,13,31,0.055)] border border-slate-200/70 space-y-3">
                    <div className="flex items-center gap-2.5 mb-2">
                      <div className="w-9 h-9 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center">
                        <Wallet size={18} />
                      </div>
                      <div>
                        <h3 className="text-base font-black text-slate-900">বেতন ও লোন নোটিফিকেশন</h3>
                        <p className="text-[11px] font-semibold text-slate-500">স্যালারি স্লিপ ও লোন এন্ট্রির অ্যালার্ট</p>
                      </div>
                    </div>

                    <SettingToggleRow
                      icon={Mail}
                      title="মাসিক স্যালারি স্লিপ (Email)"
                      description="বেতন শিট অনুমোদিত হলে শিক্ষকের ইমেইলে ডিজিটাল পে-স্লিপ যাবে"
                      checked={form.notificationPolicy.payroll.onSalarySlipEmail}
                      onChange={(v) => setNotifGroup('payroll', 'onSalarySlipEmail', v)}
                      disabled={!form.notificationPolicy.emailEnabled}
                      tone="indigo"
                    />
                    <SettingToggleRow
                      icon={MessageSquare}
                      title="বেতন পরিশোধ/ট্রান্সফার অ্যালার্ট (SMS)"
                      description="বেতন পরিশোধ মার্ক করলে শিক্ষকের মোবাইলে SMS যাবে"
                      checked={form.notificationPolicy.payroll.onSalaryPaidSms}
                      onChange={(v) => setNotifGroup('payroll', 'onSalaryPaidSms', v)}
                      disabled={!form.notificationPolicy.smsEnabled}
                      tone="emerald"
                    />
                    <SettingToggleRow
                      icon={MessageSquare}
                      title="অগ্রিম বেতন / লোন এন্ট্রি (SMS)"
                      description="নতুন লোন বা অগ্রিম বেতন অনুমোদিত হলে শিক্ষকের মোবাইলে SMS যাবে"
                      checked={form.notificationPolicy.payroll.onLoanCreatedSms}
                      onChange={(v) => setNotifGroup('payroll', 'onLoanCreatedSms', v)}
                      disabled={!form.notificationPolicy.smsEnabled}
                      tone="emerald"
                    />
                  </div>
                </div>
              )}

              {/* ==================== 6. PORTAL & PERMISSIONS ==================== */}
              {activeSection === 'portal' && (
                <div className="space-y-5">
                  <div className="bg-white rounded-[28px] p-5 lg:p-7 shadow-[0_8px_30px_rgba(6,13,31,0.055)] border border-slate-200/70 space-y-5">
                    <SectionHeader
                      icon={Shield}
                      badge="Access Control & Maintenance"
                      title="পোর্টাল কন্ট্রোল ও রোল পারমিশন"
                      subtitle="মেইনটেন্যান্স মোড, ফলাফল প্রকাশের সময় এবং শিক্ষকদের ডেটা অ্যাক্সেস অনুমতি"
                      accent="from-indigo-700 to-slate-950"
                    />

                    {/* Maintenance Mode Danger Box */}
                    <div
                      className={`p-4 lg:p-5 rounded-2xl border transition-all ${
                        form.studentPortal.maintenanceMode
                          ? 'bg-red-50 border-red-300 shadow-sm'
                          : 'bg-slate-50/70 border-slate-200/80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                              form.studentPortal.maintenanceMode ? 'bg-red-600 text-white' : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            <ShieldAlert size={20} />
                          </div>
                          <div>
                            <p className="text-sm font-black text-slate-900">মেইনটেন্যান্স মোড (Maintenance Mode)</p>
                            <p className="text-[11px] font-semibold text-slate-600 mt-0.5">
                              চালু করলে সাধারণ ভিজিটর ও শিক্ষকদের জন্য পোর্টাল সাময়িকভাবে বন্ধ থাকবে
                            </p>
                          </div>
                        </div>
                        <PremiumToggle
                          checked={form.studentPortal.maintenanceMode}
                          onChange={(v) => setPortal('maintenanceMode', v)}
                          tone="danger"
                        />
                      </div>
                    </div>

                    
{/* ডাটাবেজ শিক্ষাবর্ষ ও Inactive শিক্ষার্থী কন্ট্রোল */}
                    <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-200/80 space-y-3.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-black text-indigo-950">
                            ডিফল্ট শিক্ষাবর্ষ (Active Session)
                          </p>
                          <p className="text-[11px] font-semibold text-indigo-700/80 mt-0.5">
                            ডাটাবেজ থেকে কোন শিক্ষাবর্ষের শিক্ষার্থীরা ড্যাশবোর্ডে দেখাবে তা নির্ধারণ করুন
                          </p>
                        </div>
                        <select
                          value={form.studentPortal.activeSession || 'All'}
                          onChange={(e) => setPortal('activeSession', e.target.value)}
                          className="px-4 py-2.5 rounded-xl bg-white border border-indigo-300 focus:border-[#060D1F] text-xs font-black text-slate-900 outline-none shrink-0"
                        >
                          <option value="All">সকল শিক্ষাবর্ষ (All Sessions)</option>
                          {['2025', '2026', '2027', '2028', '2029'].map((yr) => (
                            <option key={yr} value={yr}>শিক্ষাবর্ষ {yr}</option>
                          ))}
                        </select>
                      </div>

                      <SettingToggleRow
                        icon={Users}
                        title="নিষ্ক্রিয় (Inactive) শিক্ষার্থী দেখান"
                        description="বন্ধ করলে ডাটাবেজ থেকে Inactive স্ট্যাটাসের শিক্ষার্থীরা ড্যাশবোর্ডের তালিকায় আসবে না"
                        checked={form.studentPortal.includeInactiveStudents}
                        onChange={(v) => setPortal('includeInactiveStudents', v)}
                        tone="indigo"
                      />
                    </div>

                    <SettingToggleRow
                      icon={Lock}
                      title="শুধুমাত্র অ্যাডমিন ফলাফল দেখতে পারবেন (Only Admin Results)"
                      description="ফলাফল সম্পূর্ণ চূড়ান্ত না হওয়া পর্যন্ত পাবলিক রেজাল্ট পেজ সুরক্ষিত রাখুন"
                      checked={form.studentPortal.onlyAdminResults}
                      onChange={(v) => setPortal('onlyAdminResults', v)}
                    />
                    <div className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80">
                      <label className="block text-xs font-black text-slate-700 mb-1">
                        ফলাফল প্রকাশের নির্ধারিত তারিখ ও সময় (Result Publish Timer)
                      </label>
                      <p className="text-[11px] font-semibold text-slate-400 mb-2.5">
                        বাংলাদেশ সময় (UTC+06:00) অনুযায়ী কাউন্টডাউন টাইমার চলবে
                      </p>
                      <input
                        type="datetime-local"
                        value={toDatetimeLocal(form.studentPortal.resultPublishTime)}
                        onChange={(e) => setPortal('resultPublishTime', fromDatetimeLocal(e.target.value))}
                        className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-white border border-slate-200 focus:border-[#060D1F] text-sm font-black text-slate-900 outline-none"
                      />
                    </div>
                  </div>

                  {/* Role Permissions Matrix */}
                  <div className="bg-white rounded-[28px] p-5 lg:p-7 shadow-[0_8px_30px_rgba(6,13,31,0.055)] border border-slate-200/70 space-y-4">
                    <div>
                      <h3 className="text-base font-black text-slate-900">শিক্ষকদের পোর্টাল পারমিশন ম্যাট্রিক্স</h3>
                      <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                        শ্রেণি শিক্ষক ও সাধারণ শিক্ষকরা কোন কোন কার্যক্রম করতে পারবেন তা নির্ধারণ করুন
                      </p>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-100 text-[10px] font-black uppercase tracking-wider text-slate-400">
                            <th className="py-2.5 pr-4">রোল / স্কোপ</th>
                            <th className="py-2.5 px-2 text-center">নতুন ভর্তি</th>
                            <th className="py-2.5 px-2 text-center">এডিট</th>
                            <th className="py-2.5 px-2 text-center">ডিলিট</th>
                            <th className="py-2.5 pl-2 text-center">এক্সপোর্ট</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {[
                            {
                              label: 'শ্রেণি শিক্ষক (নিজ শ্রেণি)',
                              sub: 'অ্যাসাইন করা নিজের শ্রেণির শিক্ষার্থী',
                              perms: form.studentPortal.classTeacherPermissions.ownClass,
                              onToggle: (act, val) => setClassTeacherPerm('ownClass', act, val)
                            },
                            {
                              label: 'শ্রেণি শিক্ষক (অন্য শ্রেণি)',
                              sub: 'অন্য শ্রেণির শিক্ষার্থীদের তথ্য',
                              perms: form.studentPortal.classTeacherPermissions.otherClass,
                              onToggle: (act, val) => setClassTeacherPerm('otherClass', act, val)
                            },
                            {
                              label: 'সাধারণ শিক্ষক',
                              sub: 'যাদের কোনো শ্রেণি অ্যাসাইন নেই',
                              perms: form.studentPortal.nonClassTeacherPermissions,
                              onToggle: (act, val) => setNonClassTeacherPerm(act, val)
                            }
                          ].map((row) => (
                            <tr key={row.label} className="hover:bg-slate-50/70 transition">
                              <td className="py-3.5 pr-4">
                                <p className="font-black text-slate-800">{row.label}</p>
                                <p className="text-[11px] font-semibold text-slate-400">{row.sub}</p>
                              </td>
                              {['add', 'edit', 'delete', 'export'].map((act) => (
                                <td key={act} className="py-3.5 px-2 text-center">
                                  <div className="flex justify-center">
                                    <PremiumToggle
                                      size="sm"
                                      tone={act === 'delete' ? 'danger' : 'navy'}
                                      checked={Boolean(row.perms?.[act])}
                                      onChange={(v) => row.onToggle(act, v)}
                                    />
                                  </div>
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            {/* ==================== 7. RECYCLE BIN (DELETED STUDENTS) ==================== */}
              {activeSection === 'sessions' && (
                <AdminSessionSecurity showToast={showToast} />
              )}

              {activeSection === 'recycle_bin' && (
                <div className="bg-white rounded-[28px] p-5 lg:p-7 shadow-[0_8px_30px_rgba(6,13,31,0.055)] border border-slate-200/70 space-y-5">
                  <SectionHeader
                    icon={Trash2}
                    badge="Recycle Bin · Safe Recovery"
                    title="ডিলিটকৃত শিক্ষার্থী ও রিস্টোর"
                    subtitle="ভুলবশত ডিলিট হওয়া শিক্ষার্থীদের তালিকা দেখুন এবং এক ক্লিকে পুনরায় সক্রিয় (Active) করুন"
                    accent="from-red-700 to-rose-950"
                  />

                  {/* Search & Refresh Toolbar */}
                  <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
                    <div className="relative flex-1">
                      <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={deletedSearch}
                        onChange={(e) => setDeletedSearch(e.target.value)}
                        placeholder="নাম, আইডি, শ্রেণি বা রোল দিয়ে খুঁজুন..."
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#060D1F] text-xs font-bold text-slate-800 outline-none transition"
                      />
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-3 py-2 rounded-xl bg-red-50 border border-red-200/80 text-xs font-black text-red-700">
                        মোট: {deletedStudents.length} জন
                      </span>
                      <button
                        type="button"
                        onClick={fetchDeletedStudents}
                        disabled={deletedLoading}
                        className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 active:scale-95 transition"
                        title="তালিকা রিফ্রেশ করুন"
                      >
                        <RefreshCw size={16} className={deletedLoading ? 'animate-spin' : ''} />
                      </button>
                    </div>
                  </div>

                  {/* List Body */}
                  {deletedLoading ? (
                    <div className="space-y-3">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="h-20 rounded-2xl bg-slate-100 animate-pulse" />
                      ))}
                    </div>
                  ) : filteredDeletedStudents.length === 0 ? (
                    <div className="py-14 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50">
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                        <Trash2 size={22} />
                      </div>
                      <p className="text-sm font-black text-slate-700">
                        {deletedSearch ? 'এই অনুসন্ধানে কোনো ডিলিটকৃত শিক্ষার্থী নেই' : 'রিসাইকেল বিন খালি'}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-400 mt-1">
                        বর্তমানে কোনো ডিলিট করা শিক্ষার্থীর রেকর্ড নেই।
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredDeletedStudents.map((st) => {
                        const isBusy = actionStudentId === st._id;
                        return (
                          <div
                            key={st._id}
                            className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-slate-300 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <div className="w-12 h-12 rounded-xl overflow-hidden bg-slate-200 border border-slate-200 shrink-0 flex items-center justify-center">
                                {st.profilePicture?.url ? (
                                  <img
                                    src={st.profilePicture.url}
                                    alt={st.fullNameBng}
                                    className="w-full h-full object-cover grayscale"
                                  />
                                ) : (
                                  <span className="text-sm font-black text-slate-500">{st.roll || '#'}</span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="text-sm font-black text-slate-900 truncate">
                                    {st.fullNameBng || st.fullNameEng}
                                  </p>
                                  <span className="px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-700 font-mono text-[10px] font-bold">
                                    {st.studentCode}
                                  </span>
                                </div>
                                <p className="text-[11px] font-bold text-slate-500 mt-0.5">
                                  {st.classBn} · রোল {st.roll} · সেশন {st.session}
                                  {st.updatedAt && (
                                    <span className="text-slate-400 ml-1.5">
                                      · ডিলিট: {new Date(st.updatedAt).toLocaleDateString('bn-BD')}
                                    </span>
                                  )}
                                </p>
                                {st.statusReason && (
                                  <p className="text-[11px] font-semibold text-red-600/90 mt-1 truncate">
                                    কারণ: {st.statusReason}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={Boolean(actionStudentId)}
                                onClick={() => handleRestoreStudent(st)}
                                className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition disabled:opacity-50"
                              >
                                <RotateCcw size={14} className={isBusy ? 'animate-spin' : ''} />
                                <span>{isBusy ? 'প্রসেসিং...' : 'রিস্টোর করুন'}</span>
                              </button>

                              {isAdmin && (
                                <button
                                  type="button"
                                  disabled={Boolean(actionStudentId)}
                                  onClick={() => handlePermanentDeleteStudent(st)}
                                  title="ডাটাবেজ থেকে স্থায়ীভাবে মুছুন"
                                  className="px-3 py-2.5 rounded-xl bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 text-xs font-black flex items-center gap-1.5 transition active:scale-95 disabled:opacity-50"
                                >
                                  <Trash2 size={14} />
                                  <span>স্থায়ী ডিলিট</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </main>
          </div>
        )}
      </div>

      {/* ==================== FLOATING UNSAVED CHANGES BAR ==================== */}
      {hasChanges && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 w-[94%] max-w-2xl">
          <div className="bg-[#060D1F]/95 backdrop-blur-xl text-white border border-[#D4A843]/45 rounded-2xl px-4 lg:px-5 py-3.5 shadow-[0_20px_50px_rgba(6,13,31,0.5)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#D4A843]/20 text-[#F7E09A] flex items-center justify-center shrink-0">
                <Sparkles size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-black text-white truncate">
                  {dirtyCount}টি সেকশনে অসংরক্ষিত পরিবর্তন আছে
                </p>
                <p className="text-[10px] font-semibold text-slate-300 hidden sm:block">
                  পরিবর্তনগুলো কার্যকর করতে সংরক্ষণ বাটনে ক্লিক করুন
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleReset}
                disabled={saving}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-black flex items-center gap-1.5 transition"
              >
                <RotateCcw size={14} />
                <span className="hidden sm:inline">রিসেট</span>
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#D4A843] to-[#F7E09A] text-[#060D1F] text-xs font-black flex items-center gap-1.5 shadow-lg active:scale-95 transition"
              >
                {saving ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
                <span>{saving ? 'সেভ হচ্ছে...' : 'সংরক্ষণ করুন'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SettingsView;