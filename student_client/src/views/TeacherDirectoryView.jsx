import {
  Activity,
  ArrowUpDown,
  Award,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  Clock,
  Contact,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  Filter,
  Fingerprint,
  Grid,
  LayoutList,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  Printer,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Square,
  UserCheck,
  UserMinus,
  Users,
  X
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CONFIG, DEFAULT_IMAGE } from '../config/systemConfig';
import { toUiUser } from '../models/studentModel';
import { extractApiErrorMessage } from '../services/axiosClient';
import { authApi, teacherPortalApi } from '../services/studentApiService';
import {
  downloadTeacherContactsVCF,
  downloadTeacherExcel,
  printTeacherIDCards,
  printTeacherPdfInfo,
  printTeacherTable
} from '../utils/teacherExports';

const ROLE_STYLES = {
  SuperAdmin: {
    badge: 'bg-purple-50 text-purple-700 border-purple-200',
    pill: 'bg-purple-500/20 text-purple-200 border-purple-400/40'
  },
  Admin: {
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    pill: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40'
  },
  Teacher: {
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    pill: 'bg-white/10 text-slate-200 border-white/20'
  },
  Student: {
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    pill: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
  }
};

const getSortOptions = (adminFlag) => [
  { value: 'default', label: 'Sort: Default' },
  { value: 'name_asc', label: 'Name A → Z' },
  { value: 'name_desc', label: 'Name Z → A' },
  { value: 'bio_asc', label: 'Bio ID ↑' },
  { value: 'bio_desc', label: 'Bio ID ↓' },
  { value: 'code_asc', label: 'Teacher ID ↑' },
  { value: 'code_desc', label: 'Teacher ID ↓' },
  { value: 'time_desc', label: 'Newest First' },
  { value: 'time_asc', label: 'Oldest First' },
  { value: 'role_asc', label: 'Role A → Z' },
  ...(adminFlag ? [{ value: 'designation_group', label: 'Designation Group' }] : [])
];

const toBnDigits = (val) =>
  String(val ?? '').replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);

const formatBnDate = (raw) => {
  if (!raw) return '—';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('bn-BD', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
};

const formatIsoDateOnly = (raw) => {
  if (!raw) return '';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toISOString().split('T')[0];
};

const extractMiddleSixDigits = (teacherCode) => {
  const digits = String(teacherCode ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length <= 6) return digits;
  const start = Math.floor((digits.length - 6) / 2);
  return digits.slice(start, start + 6);
};

const escapeCsvCell = (val) => {
  const str = String(val ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const stripCommas = (val) => String(val ?? "").replace(/,/g, " ").replace(/\s+/g, " ").trim();

const splitBiometricName = (rawName, maxLen = 24) => {
  const cleanName = stripCommas(rawName);
  if (!cleanName) return { firstName: "", lastName: "" };
  if (cleanName.length <= maxLen) {
    return { firstName: cleanName, lastName: "" };
  }

  const parts = cleanName.split(" ").filter(Boolean);
  let first = "";
  let last = "";

  if (parts.length === 3) {
    first = parts.slice(0, 2).join(" ");
    last = parts.slice(2).join(" ");
  } else if (parts.length === 4) {
    first = parts.slice(0, 2).join(" ");
    last = parts.slice(2, 4).join(" ");
  } else if (parts.length > 1) {
    last = parts[parts.length - 1];
    first = parts.slice(0, -1).join(" ");
  } else {
    first = cleanName.slice(0, maxLen);
    last = cleanName.slice(maxLen, maxLen * 2);
  }

  if (first.length > maxLen) {
    const overflow = first.slice(maxLen).trim();
    first = first.slice(0, maxLen).trim();
    last = [overflow, last].filter(Boolean).join(" ").trim();
  }

  return {
    firstName: first.slice(0, maxLen).trim(),
    lastName: last.slice(0, maxLen).trim()
  };
};

const downloadBiometricDeviceCSV = (teacherList) => {
  const headers = [
    "Emp ID",
    "First Name",
    "Last Name",
    "Department",
    "Position",
    "Gender",
    "Card Number",
    "Hired Date",
    "Email Address",
    "Title",
    "Birthday",
    "Phone",
    "Address",
    "Termination Date",
    "Termination Reason",
    "Country and Region",
    "City",
    "Privilege",
    "Password"
  ];

  const rows = teacherList.map((t) => {
    const addr = t.presentAddress || {};
    const englishHouseName =
      addr.houseNameEn ||
      (addr.houseOrRoad && !/[\u0980-\u09FF]/.test(addr.houseOrRoad)
        ? addr.houseOrRoad
        : "");

    const countryRegion = addr.divisionEn || addr.districtEn || "Bangladesh";
    const city = addr.upazilaEn || addr.districtEn || "";
    const { firstName, lastName } = splitBiometricName(
      t.fullNameEng || t.fullNameEn || t.fullNameBng || "",
      24
    );

    return [
      t.biometricDeviceId ?? "",
      firstName,
      lastName,
      "Teacher",
      t.designation || t.designationBng || "",
      t.gender || "",
      "",
      formatIsoDateOnly(t.joiningDate),
      t.email || "",
      "",
      formatIsoDateOnly(t.dateOfBirth),
      t.phone ? String(t.phone).trim() : "",
      englishHouseName,
      formatIsoDateOnly(t.resignationDate),
      "",
      countryRegion,
      city,
      t.role || "Teacher",
      extractMiddleSixDigits(t.teacherCode)
    ]
      .map((f) => stripCommas(f))
      .join(",");
  });

  const csvContent =
    "data:text/csv;charset=utf-8,\uFEFF" +
    headers.join(",") +
    "\n" +
    rows.join("\n");
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.href = encodedUri;
  link.download = `Biometric_Teachers_${new Date().toLocaleDateString()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
const TeacherDirectoryView = ({ onSelectTeacher }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [currentUser, setCurrentUser] = useState(null);
  const isAdmin = ['Admin', 'SuperAdmin'].includes(currentUser?.role);
  const requestedStatus = new URLSearchParams(location.search).get('status');
  const initialStatus = location.pathname === '/teacher/approvals'
    ? 'Pending'
    : ['Active', 'Inactive'].includes(requestedStatus)
      ? requestedStatus
      : 'Active';

  useEffect(() => {
    let active = true;
    authApi
      .me()
      .then((user) => {
        if (active && user) setCurrentUser(toUiUser(user));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [toast, setToast] = useState(null);

  // Status Tabs, Filters & Sorting State
  const [statusTab, setStatusTab] = useState(initialStatus);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [roleFilter, setRoleFilter] = useState('All');
  const [designationFilter, setDesignationFilter] = useState('All');
  const [sortBy, setSortBy] = useState('default');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('grid');

  // Menus, Selection, Quick Preview & Clipboard State
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [previewTeacher, setPreviewTeacher] = useState(null);
  const [copiedToken, setCopiedToken] = useState('');
  const [contactProgress, setContactProgress] = useState({
    show: false,
    current: 0,
    total: 0,
    name: ''
  });

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(id);
  }, [toast]);

  const loadTeachers = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setSyncing(true);

      try {
        const list = await teacherPortalApi.listTeachers();
        setTeachers(Array.isArray(list) ? list : []);
      } catch (err) {
        showToast(extractApiErrorMessage(err, 'শিক্ষক ও কর্মচারী তালিকা লোড করা যায়নি'), 'error');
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

  const handleRecalculateRanks = async () => {
    if (recalculating) return;
    setRecalculating(true);
    try {
      const res = await teacherPortalApi.recalculateRanks();
      showToast(res?.message || 'সকল শিক্ষকের র‍্যাংক সফলভাবে আপডেট হয়েছে!', 'success');
      await loadTeachers(true);
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'র‍্যাংক আপডেট করা যায়নি'), 'error');
    } finally {
      setRecalculating(false);
    }
  };

  const handleStatusTabChange = (nextStatus) => {
    setStatusTab(nextStatus);
    navigate(
      nextStatus === 'Pending'
        ? '/teacher/approvals'
        : nextStatus === 'Inactive'
          ? '/teacher?status=Inactive'
          : '/teacher'
    );
  };

  const handleCopyValue = async (e, value, key) => {
    e?.stopPropagation();
    if (value === undefined || value === null || value === '') return;
    try {
      await navigator.clipboard.writeText(String(value));
      setCopiedToken(key);
      showToast(`কপি হয়েছে: ${value}`, 'success');
      setTimeout(() => setCopiedToken(''), 1800);
    } catch {
      showToast('কপি করা যায়নি', 'error');
    }
  };

  const stats = useMemo(() => {
    const active = teachers.filter(
      (t) =>
        t.isActive !== false &&
        t.registrationStatus !== 'Pending' &&
        t.registrationStatus !== 'Rejected'
    );
    const pending = teachers.filter((t) => t.registrationStatus === 'Pending');
    const inactive = teachers.filter(
      (t) => t.isActive === false && t.registrationStatus !== 'Pending'
    );

    return {
      active,
      pending,
      inactive,
      teachingCount: active.filter((t) => t.staffCategory !== 'Non-Teaching').length,
      nonTeachingCount: active.filter((t) => t.staffCategory === 'Non-Teaching').length,
      bioCount: active.filter(
        (t) => t.biometricDeviceId !== undefined && t.biometricDeviceId !== null && t.biometricDeviceId !== ''
      ).length
    };
  }, [teachers]);

  const designations = useMemo(() => {
    const unique = new Set();
    teachers.forEach((t) => {
      const label = t.designationBng || t.designation;
      if (label) unique.add(label);
    });
    return ['All', ...Array.from(unique)];
  }, [teachers]);

  const sortOptions = useMemo(() => getSortOptions(isAdmin), [isAdmin]);

  const filteredTeachers = useMemo(() => {
    const base = teachers.filter((t) => {
      if (isAdmin) {
        if (
          statusTab === 'Active' &&
          (t.isActive === false ||
            t.registrationStatus === 'Pending' ||
            t.registrationStatus === 'Rejected')
        ) {
          return false;
        }
        if (statusTab === 'Pending' && t.registrationStatus !== 'Pending') return false;
        if (statusTab === 'Inactive' && (t.isActive !== false || t.registrationStatus === 'Pending')) {
          return false;
        }
      } else if (t.isActive === false || t.registrationStatus !== 'Approved') {
        return false;
      }

      if (categoryFilter === 'Teaching' && t.staffCategory === 'Non-Teaching') return false;
      if (categoryFilter === 'Non-Teaching' && t.staffCategory !== 'Non-Teaching') return false;
      if (roleFilter !== 'All' && (t.role || 'Teacher') !== roleFilter) return false;
      if (designationFilter !== 'All' && (t.designationBng || t.designation) !== designationFilter) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const fields = [
          t.fullNameBng,
          t.fullNameEng,
          t.fullNameEn,
          t.teacherCode,
          t.biometricDeviceId,
          t.role,
          t.phone,
          t.email,
          t.designationBng,
          t.designation,
          t.subject,
          t.assignedClass
        ];
        const hit = fields.some(
          (val) => val !== undefined && val !== null && String(val).toLowerCase().includes(q)
        );
        if (!hit) return false;
      }

      return true;
    });

    const sorted = [...base];
    sorted.sort((a, b) => {
      const nameA = String(a.fullNameEng || a.fullNameEn || a.fullNameBng || '');
      const nameB = String(b.fullNameEng || b.fullNameEn || b.fullNameBng || '');
      const bioA = Number(a.biometricDeviceId) || 999999;
      const bioB = Number(b.biometricDeviceId) || 999999;
      const codeA = String(a.teacherCode || '');
      const codeB = String(b.teacherCode || '');
      const timeA = new Date(a.createdAt || a.joiningDate || 0).getTime() || 0;
      const timeB = new Date(b.createdAt || b.joiningDate || 0).getTime() || 0;

      switch (sortBy) {
        case 'name_asc':
          return nameA.localeCompare(nameB, undefined, { sensitivity: 'base' });
        case 'name_desc':
          return nameB.localeCompare(nameA, undefined, { sensitivity: 'base' });
        case 'bio_asc':
          return bioA - bioB;
        case 'bio_desc':
          return bioB - bioA;
        case 'code_asc':
          return codeA.localeCompare(codeB, undefined, { numeric: true });
        case 'code_desc':
          return codeB.localeCompare(codeA, undefined, { numeric: true });
        case 'time_desc':
          return timeB - timeA;
        case 'time_asc':
          return timeA - timeB;
        case 'role_asc':
          return String(a.role || 'Teacher').localeCompare(String(b.role || 'Teacher'));
        case 'designation_group': {
          const dA = String(a.designationBng || a.designation || '');
          const dB = String(b.designationBng || b.designation || '');
          if (dA !== dB) return dA.localeCompare(dB, 'bn');
          return bioA - bioB;
        }
        case 'default':
        default: {
          const rA = a.rankingMetrics?.overallMadrasahRank ?? 9999;
          const rB = b.rankingMetrics?.overallMadrasahRank ?? 9999;
          if (rA !== rB) return rA - rB;
          const pA = a.rankingMetrics?.designationPriority ?? 99;
          const pB = b.rankingMetrics?.designationPriority ?? 99;
          if (pA !== pB) return pA - pB;
          return bioA - bioB;
        }
      }
    });

    return sorted;
  }, [
    teachers,
    isAdmin,
    statusTab,
    categoryFilter,
    roleFilter,
    designationFilter,
    searchQuery,
    sortBy
  ]);

  const hasActiveFilters =
    categoryFilter !== 'All' ||
    roleFilter !== 'All' ||
    designationFilter !== 'All' ||
    Boolean(searchQuery.trim());

  const resetFilters = () => {
    setCategoryFilter('All');
    setRoleFilter('All');
    setDesignationFilter('All');
    setSearchQuery('');
  };

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const exportTargetTeachers = useMemo(() => {
    if (!selectMode) return filteredTeachers;
    return filteredTeachers.filter((t) => selectedIdSet.has(t._id));
  }, [selectMode, filteredTeachers, selectedIdSet]);

  const allVisibleSelected =
    filteredTeachers.length > 0 && filteredTeachers.every((t) => selectedIdSet.has(t._id));

  const toggleSelectMode = () => {
    setSelectMode((prev) => {
      if (prev) setSelectedIds([]);
      return !prev;
    });
  };

  const toggleSelectTeacher = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(filteredTeachers.map((t) => t._id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredTeachers.map((t) => t._id)])));
    }
  };

  const getExportList = () => {
    if (selectMode && exportTargetTeachers.length === 0) {
      showToast('এক্সপোর্ট করার জন্য অন্তত ১ জন সদস্য সিলেক্ট করুন', 'error');
      return null;
    }
    if (exportTargetTeachers.length === 0) {
      showToast('এক্সপোর্ট করার জন্য কোনো ডাটা নেই', 'error');
      return null;
    }
    return exportTargetTeachers;
  };

  const handleExportBiometricCsvAction = () => {
    const list = getExportList();
    if (!list) return;
    setExportMenuOpen(false);
    downloadBiometricDeviceCSV(list);
    showToast(`${list.length} জনের বায়োমেট্রিক CSV ডাউনলোড হয়েছে`, 'success');
  };

  const handleExportContacts = async () => {
    const list = getExportList();
    if (!list) return;
    setExportMenuOpen(false);
    await downloadTeacherContactsVCF(list, setContactProgress);
    showToast(`${list.length} টি কন্টাক্ট কার্ড ডাউনলোড হয়েছে`, 'success');
  };

  const handleExportExcelAction = () => {
    const list = getExportList();
    if (!list) return;
    setExportMenuOpen(false);
    downloadTeacherExcel(list);
    showToast(`${list.length} জনের সাজানো Excel (.xlsx) ফাইল ডাউনলোড হয়েছে`, 'success');
  };

  const handleExportTableAction = () => {
    const list = getExportList();
    if (!list) return;
    setExportMenuOpen(false);
    printTeacherTable(list);
  };

  const handleExportPdfInfoAction = () => {
    const list = getExportList();
    if (!list) return;
    setExportMenuOpen(false);
    printTeacherPdfInfo(list);
  };

  const handleExportIdCardsAction = () => {
    const list = getExportList();
    if (!list) return;
    setExportMenuOpen(false);
    printTeacherIDCards(list);
  };

  const handleOpenProfile = (teacher) => {
    if (selectMode) {
      toggleSelectTeacher(teacher._id);
      return;
    }
    if (onSelectTeacher) {
      onSelectTeacher(teacher);
      return;
    }
    navigate(`/teacher/${teacher._id}`);
  };

  const handleCall = (e, phone) => {
    e?.stopPropagation();
    if (!phone) return;
    window.open(`tel:${String(phone).replace(/[^\d+]/g, '')}`);
  };

  const handleWhatsApp = (e, teacher) => {
    e?.stopPropagation();
    const digits = String(teacher.phone || '').replace(/\D/g, '');
    if (!digits) return;
    const intl = digits.startsWith('880') ? digits : `88${digits}`;
    window.open(
      `https://wa.me/${intl}?text=${encodeURIComponent(`আসসালামু আলাইকুম, ${teacher.fullNameBng || teacher.fullNameEng || ''}`)}`
    );
  };

  return (
    <div className="min-h-screen bg-[#F0F4FF] pb-24 font-bangla text-slate-800">
      {/* ==================== TOAST NOTIFICATION ==================== */}
      {toast && (
        <div
          className={`fixed top-5 right-5 z-[260] px-4 py-3 rounded-2xl shadow-2xl border text-xs font-black flex items-center gap-2.5 ${
            toast.type === 'error'
              ? 'bg-red-600 text-white border-red-400'
              : 'bg-[#060D1F] text-[#F7E09A] border-[#D4A843]/50'
          }`}
        >
          {toast.type === 'error' ? (
            <X size={15} />
          ) : (
            <CheckCircle2 size={15} className="text-emerald-400" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* ==================== STICKY TOP HEADER ==================== */}
      <header className="sticky top-0 z-40 bg-[#060D1F]/95 backdrop-blur-xl border-b border-[#D4A843]/25 text-white shadow-lg">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 h-16 lg:h-[74px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 flex items-center justify-center shrink-0 transition active:scale-95"
              title="ড্যাশবোর্ডে ফিরুন"
            >
              <ChevronLeft size={20} />
            </button>
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[0.22em] text-[#D4A843] truncate">
                {CONFIG.APP_NAME} · FACULTY DIRECTORY
              </p>
              <h1 className="text-sm sm:text-base lg:text-lg font-black text-white truncate">
                শিক্ষক ও কর্মচারী তালিকা
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/teacher/attendance')}
              className="px-3.5 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-200 text-xs font-black flex items-center gap-1.5 transition active:scale-95"
              title="শিক্ষক হাজিরা বোর্ডে যান"
            >
              <Fingerprint size={15} />
              <span>হাজিরা</span>
            </button>

            <button
              type="button"
              onClick={() => loadTeachers(true)}
              disabled={syncing}
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 flex items-center justify-center text-white transition active:scale-95"
              title="রিফ্রেশ করুন"
            >
              <RefreshCw size={16} className={syncing ? 'animate-spin text-[#D4A843]' : ''} />
            </button>

            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/teacher/assign-class')}
                  className="hidden sm:flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-slate-100 text-xs font-black transition"
                >
                  <BookOpen size={14} />
                  <span>এসাইন ক্লাস</span>
                </button>

                <button
                  type="button"
                  onClick={handleRecalculateRanks}
                  disabled={recalculating}
                  className="hidden md:flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-[#F7E09A] text-xs font-black transition"
                >
                  {recalculating ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Sparkles size={14} />
                  )}
                  <span>র‍্যাংক আপডেট</span>
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setExportMenuOpen((v) => !v)}
                    className="px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#D4A843] to-amber-500 text-[#060D1F] text-xs font-black flex items-center gap-1.5 shadow-md hover:brightness-105 transition active:scale-95"
                  >
                    <Download size={15} />
                    <span className="hidden sm:inline">এক্সপোর্ট</span>
                  </button>

                  {exportMenuOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setExportMenuOpen(false)} />
                      <div className="absolute right-0 mt-2 w-68 rounded-2xl bg-white text-slate-800 shadow-2xl border border-slate-200 p-2 z-50 space-y-1">
                        <p className="px-3 py-1.5 text-[10px] font-black text-slate-400 uppercase tracking-wider">
                          {selectMode
                            ? `নির্বাচিত ${exportTargetTeachers.length} জন ডাউনলোড`
                            : `ফিল্টারকৃত ${filteredTeachers.length} জন ডাউনলোড`}
                        </p>

                        <button
                          type="button"
                          onClick={handleExportBiometricCsvAction}
                          className="w-full px-3 py-2.5 rounded-xl hover:bg-teal-50 text-left flex items-center gap-2.5 transition"
                        >
                          <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                            <Fingerprint size={16} />
                          </div>
                          <div>
                            <p className="text-xs font-black text-slate-800">Biometric CSV (.csv)</p>
                            <p className="text-[10px] font-semibold text-slate-400">
                              হাজিরা মেশিন ইমপোর্ট ফরম্যাট
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={handleExportContacts}
                          className="w-full px-3 py-2.5 rounded-xl hover:bg-emerald-50 text-left flex items-center gap-2.5 transition"
                        >
                          <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                            <Contact size={16} />
                          </div>
                          <div>
                            <p className="text-xs font-black text-slate-800">Contact Card (.vcf)</p>
                            <p className="text-[10px] font-semibold text-slate-400">
                              ফোনবুকে সেভ করার ফাইল
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={handleExportExcelAction}
                          className="w-full px-3 py-2.5 rounded-xl hover:bg-blue-50 text-left flex items-center gap-2.5 transition"
                        >
                          <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                            <FileSpreadsheet size={16} />
                          </div>
                          <div>
                            <p className="text-xs font-black text-slate-800">Excel Register (.xlsx)</p>
                            <p className="text-[10px] font-semibold text-slate-400">
                              সম্পূর্ণ শিক্ষক তালিকা
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={handleExportTableAction}
                          className="w-full px-3 py-2.5 rounded-xl hover:bg-indigo-50 text-left flex items-center gap-2.5 transition"
                        >
                          <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                            <Printer size={16} />
                          </div>
                          <div>
                            <p className="text-xs font-black text-slate-800">Roster Table (A4 PDF)</p>
                            <p className="text-[10px] font-semibold text-slate-400">প্রিন্টযোগ্য তালিকা</p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={handleExportPdfInfoAction}
                          className="w-full px-3 py-2.5 rounded-xl hover:bg-amber-50 text-left flex items-center gap-2.5 transition"
                        >
                          <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                            <FileText size={16} />
                          </div>
                          <div>
                            <p className="text-xs font-black text-slate-800">Detailed Info PDF</p>
                            <p className="text-[10px] font-semibold text-slate-400">
                              বিস্তারিত প্রোফাইল শিট
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={handleExportIdCardsAction}
                          className="w-full px-3 py-2.5 rounded-xl hover:bg-purple-50 text-left flex items-center gap-2.5 transition"
                        >
                          <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                            <CreditCard size={16} />
                          </div>
                          <div>
                            <p className="text-xs font-black text-slate-800">Faculty ID Cards</p>
                            <p className="text-[10px] font-semibold text-slate-400">পরিচয়পত্র প্রিন্ট</p>
                          </div>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 lg:px-8 pt-6 space-y-5">
        {/* ==================== HERO SUMMARY BANNER ==================== */}
        <section
          className="relative rounded-[28px] overflow-hidden p-5 lg:p-7 text-white shadow-xl border border-[#D4A843]/25"
          style={{
            background: 'linear-gradient(135deg, #060D1F 0%, #0F1D3C 55%, #0E3B2E 100%)'
          }}
        >
          <div
            className="absolute -right-16 -top-16 w-72 h-72 rounded-full pointer-events-none"
            style={{
              background: 'radial-gradient(circle, rgba(212,168,67,0.22) 0%, transparent 70%)'
            }}
          />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.2em] text-[#F7E09A] bg-[#D4A843]/15 border border-[#D4A843]/30 px-3 py-1 rounded-full">
                  <Award size={12} /> {statusTab === 'Pending' ? 'Teacher Approval Queue' : 'Faculty Directory & Attendance'}
                </span>
                <button
                  type="button"
                  onClick={() => navigate('/teacher/attendance')}
                  className="inline-flex items-center gap-1.5 text-[11px] font-black text-emerald-200 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 px-3 py-1 rounded-full transition"
                >
                  <Activity size={12} /> হাজিরা কমান্ড সেন্টার
                </button>
              </div>

              <h2 className="text-xl lg:text-2xl font-black text-white">
                আবদুর রাজ্জাক দাখিল মাদ্রাসা · শিক্ষক ও কর্মচারীবৃন্দ
              </h2>
              <p className="text-xs text-slate-300 font-medium max-w-2xl">
                সকল শিক্ষক ও কর্মচারীর টিচার আইডি, বায়োমেট্রিক ID, Role ও হাজিরা তথ্য। কার্ডে ক্লিক করলে প্রোফাইল দেখা যাবে এবং হাজিরা বাটনে ক্লিক করলে হাজিরা বিবরণী খুলবে।
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
              <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-2xl px-4 py-3 text-center">
                <p className="text-[10px] font-black text-slate-300 uppercase">সক্রিয় সদস্য</p>
                <p className="text-xl font-black text-[#F7E09A] mt-0.5">{stats.active.length}</p>
              </div>
              <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-2xl px-4 py-3 text-center">
                <p className="text-[10px] font-black text-slate-300 uppercase">শিক্ষক</p>
                <p className="text-xl font-black text-emerald-300 mt-0.5">{stats.teachingCount}</p>
              </div>
              <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-2xl px-4 py-3 text-center">
                <p className="text-[10px] font-black text-slate-300 uppercase">কর্মচারী</p>
                <p className="text-xl font-black text-sky-300 mt-0.5">{stats.nonTeachingCount}</p>
              </div>
              <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-2xl px-4 py-3 text-center">
                <p className="text-[10px] font-black text-slate-300 uppercase">বায়োমেট্রিক</p>
                <p className="text-xl font-black text-amber-300 mt-0.5">{stats.bioCount}</p>
              </div>
            </div>
          </div>

          {isAdmin && (
            <div className="relative z-10 mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={toggleSelectMode}
                  className={`px-3.5 py-1.5 rounded-xl border text-[11px] font-black flex items-center gap-1.5 transition ${
                    selectMode
                      ? 'bg-[#D4A843] text-[#060D1F] border-[#F7E09A] shadow-md'
                      : 'bg-white/10 hover:bg-white/20 text-[#F7E09A] border-[#D4A843]/40'
                  }`}
                >
                  {selectMode ? <CheckSquare size={13} /> : <Square size={13} />}
                  <span>
                    {selectMode ? `সিলেক্ট মোড (${exportTargetTeachers.length})` : 'সিলেক্ট করুন'}
                  </span>
                </button>

                {selectMode && (
                  <button
                    type="button"
                    onClick={toggleSelectAll}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-200 text-[11px] font-black flex items-center gap-1.5 transition"
                  >
                    <Check size={13} />
                    <span>
                      {allVisibleSelected
                        ? 'সব আনসিলেক্ট'
                        : `সিলেক্ট অল (${filteredTeachers.length})`}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => navigate('/teacher/attendance')}
                  className="px-3 py-1.5 rounded-xl bg-teal-500/20 hover:bg-teal-500/35 border border-teal-400/40 text-teal-200 text-[11px] font-black flex items-center gap-1.5 transition"
                >
                  <Fingerprint size={13} /> হাজিরা
                </button>
                <button
                  type="button"
                  onClick={handleExportBiometricCsvAction}
                  className="px-3 py-1.5 rounded-xl bg-teal-500/25 hover:bg-teal-500/40 border border-teal-300/40 text-teal-100 text-[11px] font-black flex items-center gap-1.5 transition"
                >
                  <FileSpreadsheet size={13} className="text-teal-200" /> Biometric CSV
                </button>
                <button
                  type="button"
                  onClick={handleExportContacts}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-emerald-500/30 border border-white/15 text-[11px] font-black flex items-center gap-1.5 transition"
                >
                  <Contact size={13} className="text-emerald-300" /> Contact (.vcf)
                </button>
                <button
                  type="button"
                  onClick={handleExportExcelAction}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-blue-500/30 border border-white/15 text-[11px] font-black flex items-center gap-1.5 transition"
                >
                  <FileSpreadsheet size={13} className="text-sky-300" /> Excel
                </button>
                <button
                  type="button"
                  onClick={handleExportTableAction}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-indigo-500/30 border border-white/15 text-[11px] font-black flex items-center gap-1.5 transition"
                >
                  <Printer size={13} className="text-indigo-300" /> Table PDF
                </button>
                <button
                  type="button"
                  onClick={handleExportPdfInfoAction}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-amber-500/30 border border-white/15 text-[11px] font-black flex items-center gap-1.5 transition"
                >
                  <FileText size={13} className="text-[#F7E09A]" /> PDF Info
                </button>
                <button
                  type="button"
                  onClick={handleExportIdCardsAction}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-purple-500/30 border border-white/15 text-[11px] font-black flex items-center gap-1.5 transition"
                >
                  <CreditCard size={13} className="text-purple-300" /> ID Cards
                </button>
              </div>

              <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-[#D4A843]" />
                {selectMode
                  ? `নির্বাচিত: ${exportTargetTeachers.length} / ${filteredTeachers.length}`
                  : 'অ্যাডমিন কন্ট্রোল সক্রিয়'}
              </span>
            </div>
          )}
        </section>

        {/* ==================== STATUS BUCKETS + SEARCH + FILTER + SORT ==================== */}
        <section className="bg-white rounded-[24px] p-4 lg:p-5 shadow-sm border border-slate-200/80 space-y-4">
          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-slate-100">
              <button
                type="button"
                onClick={() => handleStatusTabChange('Active')}
                className={`px-4 py-2 rounded-xl text-xs font-black transition flex items-center gap-2 ${
                  statusTab === 'Active'
                    ? 'bg-[#060D1F] text-[#F7E09A] shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <UserCheck size={14} />
                <span>সক্রিয় সদস্য ({stats.active.length})</span>
              </button>

              <button
                type="button"
                onClick={() => handleStatusTabChange('Pending')}
                className={`px-4 py-2 rounded-xl text-xs font-black transition flex items-center gap-2 ${
                  statusTab === 'Pending'
                    ? 'bg-[#060D1F] text-[#F7E09A] shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Clock size={14} />
                <span>অনুমোদনের অপেক্ষায় ({stats.pending.length})</span>
                {stats.pending.length > 0 && (
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleStatusTabChange('Inactive')}
                className={`px-4 py-2 rounded-xl text-xs font-black transition flex items-center gap-2 ${
                  statusTab === 'Inactive'
                    ? 'bg-[#060D1F] text-[#F7E09A] shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <UserMinus size={14} />
                <span>নিষ্ক্রিয় / সাবেক ({stats.inactive.length})</span>
              </button>
            </div>
          )}

          {/* Search + Category + Role + Designation + Sort + View Switcher */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search
                size={16}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="নাম, টিচার আইডি, বায়োমেট্রিক ID, Role, পদবি বা মোবাইল নম্বর দিয়ে খুঁজুন..."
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

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex bg-slate-100 p-1 rounded-xl">
                {[
                  { key: 'All', label: 'সবাই' },
                  { key: 'Teaching', label: 'শিক্ষক' },
                  { key: 'Non-Teaching', label: 'কর্মচারী' }
                ].map((cat) => (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setCategoryFilter(cat.key)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-black transition ${
                      categoryFilter === cat.key
                        ? 'bg-white text-[#060D1F] shadow-sm'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Filter
                  size={13}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="pl-8 pr-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black text-slate-700 outline-none focus:border-[#060D1F]"
                >
                  <option value="All">Role: সব</option>
                  <option value="SuperAdmin">SuperAdmin</option>
                  <option value="Admin">Admin</option>
                  <option value="Teacher">Teacher</option>
                </select>
              </div>

              <select
                value={designationFilter}
                onChange={(e) => setDesignationFilter(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black text-slate-700 outline-none focus:border-[#060D1F]"
              >
                {designations.map((d) => (
                  <option key={d} value={d}>
                    {d === 'All' ? 'পদবি: সব' : d}
                  </option>
                ))}
              </select>

              <div className="relative">
                <ArrowUpDown
                  size={13}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="pl-8 pr-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black text-slate-700 outline-none focus:border-[#060D1F]"
                >
                  {sortOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="hidden sm:flex bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`p-2 rounded-lg transition ${
                    viewMode === 'grid'
                      ? 'bg-white text-[#060D1F] shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                  title="কার্ড ভিউ"
                >
                  <Grid size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`p-2 rounded-lg transition ${
                    viewMode === 'table'
                      ? 'bg-white text-[#060D1F] shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                  title="টেবিল ভিউ"
                >
                  <LayoutList size={15} />
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-black text-slate-500 pt-1">
            <span>
              মোট প্রদর্শিত: <strong className="text-slate-900">{filteredTeachers.length}</strong> জন
              {sortBy !== 'default' && (
                <span className="ml-2 text-indigo-700">
                  · {sortOptions.find((s) => s.value === sortBy)?.label}
                </span>
              )}
            </span>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-red-500 hover:underline flex items-center gap-1"
              >
                <X size={12} /> সব ফিল্টার মুছুন
              </button>
            )}
          </div>
        </section>

        {/* ==================== LOADING / EMPTY / LIST VIEW ==================== */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {[...Array(6)].map((_, idx) => (
              <div
                key={idx}
                className="h-44 rounded-[24px] bg-white border border-slate-200/70 animate-pulse p-5"
              />
            ))}
          </div>
        ) : filteredTeachers.length === 0 ? (
          <div className="bg-white rounded-[28px] border border-slate-200/80 py-16 px-6 text-center">
            <div className="w-16 h-16 rounded-3xl bg-slate-100 mx-auto mb-4 flex items-center justify-center text-slate-400">
              <Users size={28} />
            </div>
            <h3 className="text-sm font-black text-slate-700">
              কোনো শিক্ষক বা কর্মচারী পাওয়া যায়নি
            </h3>
            <p className="text-xs font-semibold text-slate-400 mt-1">
              সার্চ বা ফিল্টার পরিবর্তন করে আবার চেষ্টা করুন
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 px-4 py-2 rounded-xl bg-[#060D1F] text-[#F7E09A] text-xs font-black"
              >
                ফিল্টার রিসেট করুন
              </button>
            )}
          </div>
        ) : viewMode === 'table' ? (
          /* ==================== TABLE VIEW ==================== */
          <div className="bg-white rounded-[26px] shadow-sm border border-slate-200/80 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#060D1F] text-[#F7E09A] text-[11px] font-black uppercase tracking-wider">
                    {selectMode && (
                      <th className="py-3.5 px-3 text-center w-12">
                        <input
                          type="checkbox"
                          checked={allVisibleSelected}
                          onChange={toggleSelectAll}
                          className="w-4 h-4 accent-[#D4A843] cursor-pointer"
                        />
                      </th>
                    )}
                    <th className="py-3.5 px-4 text-center w-16">#</th>
                    <th className="py-3.5 px-4">শিক্ষক / কর্মচারী</th>
                    <th className="py-3.5 px-4">টিচার ও বায়োমেট্রিক ID</th>
                    <th className="py-3.5 px-4 text-center">Role</th>
                    <th className="py-3.5 px-4">পদবি ও বিষয়</th>
                    <th className="py-3.5 px-4 text-right">হাজিরা ও যোগাযোগ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredTeachers.map((t, index) => {
                    const rank = t.rankingMetrics?.overallMadrasahRank ?? index + 1;
                    const isSelected = selectedIdSet.has(t._id);
                    const roleName = t.role || 'Teacher';
                    const roleStyle =
                      ROLE_STYLES[roleName]?.badge || ROLE_STYLES.Teacher.badge;

                    return (
                      <tr
                        key={t._id}
                        onClick={() => handleOpenProfile(t)}
                        className={`cursor-pointer transition group ${
                          selectMode && isSelected
                            ? 'bg-amber-50/80 hover:bg-amber-50'
                            : 'hover:bg-slate-50/90'
                        }`}
                      >
                        {selectMode && (
                          <td
                            className="py-3.5 px-3 text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectTeacher(t._id)}
                              className="w-4 h-4 accent-[#060D1F] cursor-pointer"
                            />
                          </td>
                        )}

                        <td className="py-3.5 px-4 text-center">
                          <span
                            className={`inline-flex items-center justify-center w-9 h-9 rounded-xl text-xs font-black ${
                              rank <= 3
                                ? 'bg-gradient-to-br from-[#D4A843] to-amber-500 text-[#060D1F] shadow-sm'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            #{rank}
                          </span>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={t.profilePicture?.url || DEFAULT_IMAGE}
                              alt={t.fullNameEng || t.fullNameBng}
                              className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-black text-slate-900 group-hover:text-blue-700 truncate transition">
                                {t.fullNameBng || t.fullNameEng || t.fullNameEn}
                              </p>
                              <p className="text-[11px] font-semibold text-slate-400 truncate">
                                {t.fullNameEng || t.fullNameEn || '—'}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 font-bold text-slate-700">
                          <p>
                            টিচার ID:{' '}
                            <span className="font-mono font-black text-slate-900">
                              {t.teacherCode || '—'}
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            বায়োমেট্রিক ID:{' '}
                            <span className="font-mono font-black text-slate-800">
                              {t.biometricDeviceId ?? '—'}
                            </span>
                          </p>
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black border ${roleStyle}`}
                          >
                            <Shield size={10} /> {roleName}
                          </span>
                        </td>

                        <td className="py-3.5 px-4">
                          <p className="font-black text-slate-800">
                            {t.designationBng || t.designation || 'শিক্ষক'}
                          </p>
                          <p className="text-[11px] font-semibold text-slate-400">
                            {t.subject || t.staffCategory || '—'}
                          </p>
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/teacher/${t._id}/attendance`);
                              }}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-[#060D1F] text-slate-700 hover:text-[#F7E09A] text-[11px] font-black flex items-center gap-1 transition"
                            >
                              <Fingerprint size={13} /> হাজিরা
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPreviewTeacher(t);
                              }}
                              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                              title="কুইক প্রিভিউ"
                            >
                              <Eye size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleCall(e, t.phone)}
                              className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-600 hover:text-white transition"
                              title="কল করুন"
                            >
                              <Phone size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleWhatsApp(e, t)}
                              className="p-2 rounded-xl bg-green-50 hover:bg-green-600 text-green-600 hover:text-white transition"
                              title="হোয়াটসঅ্যাপ"
                            >
                              <MessageCircle size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* ==================== PREMIUM CARDS GRID ==================== */
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredTeachers.map((t, index) => {
              const rank = t.rankingMetrics?.overallMadrasahRank ?? index + 1;
              const isTopThree = rank <= 3;
              const isSelected = selectedIdSet.has(t._id);
              const roleName = t.role || 'Teacher';
              const roleStyle =
                ROLE_STYLES[roleName]?.badge || ROLE_STYLES.Teacher.badge;

              return (
                <div
                  key={t._id}
                  onClick={() => handleOpenProfile(t)}
                  className={`group rounded-[24px] p-4 border transition-all cursor-pointer flex flex-col justify-between gap-3.5 ${
                    selectMode && isSelected
                      ? 'bg-amber-50/75 border-[#D4A843] ring-2 ring-[#D4A843]/35 shadow-md'
                      : 'bg-white border-slate-200/80 shadow-[0_4px_18px_rgba(6,13,31,0.05)] hover:shadow-[0_14px_32px_rgba(6,13,31,0.11)] hover:-translate-y-0.5 hover:border-[#D4A843]/60'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    {selectMode && (
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelectTeacher(t._id);
                        }}
                        className={`mt-1 w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition ${
                          isSelected
                            ? 'bg-[#060D1F] border-[#060D1F] text-[#F7E09A]'
                            : 'bg-white border-slate-300 text-transparent'
                        }`}
                      >
                        <Check size={14} strokeWidth={3} />
                      </div>
                    )}

                    <div className="relative shrink-0">
                      <img
                        src={t.profilePicture?.url || DEFAULT_IMAGE}
                        alt={t.fullNameEng || t.fullNameBng}
                        className="w-[68px] h-[68px] rounded-[18px] object-cover"
                        style={{
                          border: isTopThree
                            ? '2.5px solid #D4A843'
                            : '2px solid rgba(6,13,31,0.12)'
                        }}
                      />
                      <span
                        className={`absolute -bottom-1.5 -right-1.5 px-2 py-0.5 rounded-lg text-[10px] font-black shadow-md ${
                          isTopThree
                            ? 'bg-gradient-to-r from-[#D4A843] to-amber-500 text-[#060D1F]'
                            : 'bg-[#060D1F] text-[#F7E09A]'
                        }`}
                      >
                        #{rank}
                      </span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-1.5">
                        <h3 className="text-[14.5px] font-black text-slate-900 group-hover:text-blue-700 truncate leading-tight transition">
                          {t.fullNameEn || t.fullNameEng || t.fullNameBng}
                        </h3>
                        <span
                          className={`text-[9.5px] font-black px-2 py-0.5 rounded-full border shrink-0 inline-flex items-center gap-1 ${roleStyle}`}
                        >
                          <Shield size={10} /> {roleName}
                        </span>
                      </div>

                      <p className="text-[12.5px] font-bold text-slate-600 truncate mt-0.5">
                        {t.fullNameBng}
                      </p>

                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className="text-[10.5px] font-black px-2.5 py-0.5 rounded-md bg-slate-100 text-[#060D1F] truncate max-w-[190px]">
                          {t.designationBng || t.designation || 'শিক্ষক'}
                        </span>
                        {t.assignedClass && (
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700">
                            {t.assignedClass}
                          </span>
                        )}
                        {isAdmin && t.registrationStatus === 'Pending' && (
                          <span className="text-[9.5px] font-black px-2 py-0.5 rounded-md bg-amber-100 text-amber-800">
                            Pending
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Teacher ID & Biometric ID Box */}
                  <div className="grid grid-cols-2 gap-2 bg-slate-50/90 border border-slate-200/70 rounded-2xl px-3 py-2 text-[11px]">
                    <div className="min-w-0 flex items-center justify-between gap-1">
                      <div className="min-w-0">
                        <p className="text-[9.5px] font-bold text-slate-400">টিচার আইডি</p>
                        <p className="font-mono font-black text-slate-900 truncate">
                          {t.teacherCode || '—'}
                        </p>
                      </div>
                      {t.teacherCode && (
                        <button
                          type="button"
                          onClick={(e) => handleCopyValue(e, t.teacherCode, `code-${t._id}`)}
                          className="p-1 rounded-lg hover:bg-slate-200/70 text-slate-400 hover:text-slate-700 transition shrink-0"
                          title="টিচার আইডি কপি করুন"
                        >
                          {copiedToken === `code-${t._id}` ? (
                            <Check size={12} className="text-emerald-600" />
                          ) : (
                            <Copy size={12} />
                          )}
                        </button>
                      )}
                    </div>

                    <div className="min-w-0 flex items-center justify-between gap-1 border-l border-slate-200/80 pl-2">
                      <div className="min-w-0">
                        <p className="text-[9.5px] font-bold text-slate-400">বায়োমেট্রিক ID</p>
                        <p className="font-mono font-black text-slate-900 truncate">
                          {t.biometricDeviceId ?? '—'}
                        </p>
                      </div>
                      {t.biometricDeviceId !== undefined &&
                        t.biometricDeviceId !== null &&
                        t.biometricDeviceId !== '' && (
                          <button
                            type="button"
                            onClick={(e) =>
                              handleCopyValue(e, t.biometricDeviceId, `bio-${t._id}`)
                            }
                            className="p-1 rounded-lg hover:bg-slate-200/70 text-slate-400 hover:text-slate-700 transition shrink-0"
                            title="বায়োমেট্রিক ID কপি করুন"
                          >
                            {copiedToken === `bio-${t._id}` ? (
                              <Check size={12} className="text-emerald-600" />
                            ) : (
                              <Copy size={12} />
                            )}
                          </button>
                        )}
                    </div>
                  </div>

                  {/* Footer Actions */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[11.5px] font-mono font-bold text-slate-500 truncate">
                      {t.phone || '—'}
                    </span>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/teacher/${t._id}/attendance`);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-teal-50 hover:bg-[#060D1F] text-teal-700 hover:text-[#F7E09A] border border-teal-200/80 text-[10.5px] font-black flex items-center gap-1 transition"
                        title="শিক্ষকের হাজিরা দেখুন"
                      >
                        <Fingerprint size={12} /> হাজিরা
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreviewTeacher(t);
                        }}
                        className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition"
                        title="কুইক প্রিভিউ"
                      >
                        <Eye size={13} />
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleCall(e, t.phone)}
                        className="w-7 h-7 rounded-lg bg-emerald-50 hover:bg-emerald-600 text-emerald-600 hover:text-white flex items-center justify-center transition"
                        title="কল করুন"
                      >
                        <Phone size={13} />
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleWhatsApp(e, t)}
                        className="w-7 h-7 rounded-lg bg-green-50 hover:bg-green-600 text-green-600 hover:text-white flex items-center justify-center transition"
                        title="হোয়াটসঅ্যাপ"
                      >
                        <MessageCircle size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ==================== QUICK PREVIEW MODAL ==================== */}
      {previewTeacher && (
        <div
          onClick={() => setPreviewTeacher(null)}
          className="fixed inset-0 z-[240] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[28px] w-full max-w-lg p-6 shadow-2xl border border-slate-200 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <img
                  src={previewTeacher.profilePicture?.url || DEFAULT_IMAGE}
                  alt={previewTeacher.fullNameEng || previewTeacher.fullNameBng}
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-[#D4A843] shrink-0"
                />
                <div className="min-w-0">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border ${
                      ROLE_STYLES[previewTeacher.role || 'Teacher']?.badge ||
                      ROLE_STYLES.Teacher.badge
                    }`}
                  >
                    <Shield size={10} /> {previewTeacher.role || 'Teacher'}
                  </span>
                  <h3 className="text-base font-black text-slate-900 truncate mt-1">
                    {previewTeacher.fullNameBng}
                  </h3>
                  <p className="text-xs font-bold text-slate-500 truncate">
                    {previewTeacher.fullNameEng || previewTeacher.fullNameEn || '—'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPreviewTeacher(null)}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/70">
                <p className="text-[10px] font-bold text-slate-400">পদবি</p>
                <p className="font-black text-slate-800 mt-0.5">
                  {previewTeacher.designationBng || previewTeacher.designation || 'শিক্ষক'}
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/70">
                <p className="text-[10px] font-bold text-slate-400">Role</p>
                <p className="font-black text-slate-800 mt-0.5">
                  {previewTeacher.role || 'Teacher'}
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/70">
                <p className="text-[10px] font-bold text-slate-400">টিচার আইডি</p>
                <p className="font-mono font-black text-slate-900 mt-0.5">
                  {previewTeacher.teacherCode || '—'}
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/70">
                <p className="text-[10px] font-bold text-slate-400">বায়োমেট্রিক ID</p>
                <p className="font-mono font-black text-slate-900 mt-0.5">
                  {previewTeacher.biometricDeviceId ?? '—'}
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/70">
                <p className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                  <Phone size={11} /> মোবাইল
                </p>
                <p className="font-mono font-black text-slate-800 mt-0.5">
                  {previewTeacher.phone || '—'}
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/70">
                <p className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                  <Briefcase size={11} /> যোগদান
                </p>
                <p className="font-black text-slate-800 mt-0.5">
                  {toBnDigits(formatBnDate(previewTeacher.joiningDate))}
                </p>
              </div>
            </div>

            {previewTeacher.email && (
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-center gap-2 text-xs font-bold text-slate-700">
                <Mail size={14} className="text-slate-400 shrink-0" />
                <span className="truncate">{previewTeacher.email}</span>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const id = previewTeacher._id;
                  setPreviewTeacher(null);
                  navigate(`/teacher/${id}/attendance`);
                }}
                className="flex-1 py-3 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black flex items-center justify-center gap-1.5 transition"
              >
                <Fingerprint size={15} /> হাজিরা দেখুন
              </button>

              <button
                type="button"
                onClick={() => {
                  const id = previewTeacher._id;
                  setPreviewTeacher(null);
                  navigate(`/teacher/${id}`);
                }}
                className="flex-1 py-3 px-4 rounded-xl bg-[#060D1F] hover:bg-[#0F1D3C] text-[#F7E09A] text-xs font-black flex items-center justify-center gap-1.5 transition"
              >
                <ExternalLink size={15} /> পূর্ণ প্রোফাইল
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== CONTACT EXPORT PROGRESS MODAL ==================== */}
      {contactProgress.show && (
        <div className="fixed inset-0 z-[250] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-slate-200 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center">
              <Loader2 size={24} className="animate-spin" />
            </div>
            <h3 className="text-sm font-black text-slate-800">কন্টাক্ট ফাইল তৈরি হচ্ছে...</h3>
            <p className="text-xs font-bold text-slate-500 truncate">
              {contactProgress.name || 'ছবি সংযুক্ত করা হচ্ছে'}
            </p>
            <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-200"
                style={{
                  width: `${
                    contactProgress.total
                      ? Math.round((contactProgress.current / contactProgress.total) * 100)
                      : 0
                  }%`
                }}
              />
            </div>
            <p className="text-[11px] font-mono font-black text-slate-400">
              {contactProgress.current} / {contactProgress.total}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeacherDirectoryView;