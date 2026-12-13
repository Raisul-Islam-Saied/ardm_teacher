import {
    BarChart3,
    Calendar,
    CalendarDays,
    CalendarRange,
    Check,
    FileSpreadsheet,
    FileText,
    Layers,
    Loader2,
    Printer,
    RefreshCw,
    Search,
    SlidersHorizontal,
    User
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CLASS_ORDER } from '../../config/systemConfig';
import { extractApiErrorMessage } from '../../services/axiosClient';
import studentApi, { studentAttendanceApi } from '../../services/studentApiService';
import {
    MONTHS_EN,
    buildDailyRegisterHtml,
    buildMonthlyRegisterHtml,
    buildStudentTranscriptHtml,
    buildSummaryReportHtml,
    buildYearlyClassDetailedHtml,
    buildYearlyClassSummaryHtml,
    formatDateEn,
    getClassEnName,
    normalizeClassBn,
    printHtmlDocument
} from './attendancePrintEngine';

const ALL_CLASSES = Object.keys(CLASS_ORDER || {});

const getDhakaToday = () => {
  const now = new Date();
  const dhaka = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Dhaka' }));
  const y = dhaka.getFullYear();
  const m = String(dhaka.getMonth() + 1).padStart(2, '0');
  const d = String(dhaka.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

// Fetch 12 months in safe batches of 4 to avoid rate-limiting or timeouts
const fetchFullYearMonthlyDatasets = async ({ year, classBn, studentId, onProgress, isCancelled }) => {
  const results = new Array(12).fill(null);
  const batches = [
    [1, 2, 3, 4],
    [5, 6, 7, 8],
    [9, 10, 11, 12]
  ];
  let completed = 0;

  for (const batch of batches) {
    if (isCancelled?.()) return results;
    const batchRes = await Promise.all(
      batch.map(async (m) => {
        const params = { month: m, year };
        if (classBn) params.classBn = classBn;
        if (studentId) params.studentId = studentId;
        try {
          const data = await studentAttendanceApi.getMonthly(params);
          return { m, data };
        } catch {
          return { m, data: { records: [], classSummary: [], workingDays: 0, holidayDays: 0 } };
        } finally {
          completed += 1;
          if (!isCancelled?.()) onProgress?.(completed, 12);
        }
      })
    );
    batchRes.forEach(({ m, data }) => {
      results[m - 1] = data;
    });
  }
  return results;
};

const REPORT_MODES = [
  {
    id: 'MONTHLY_REGISTER',
    label: 'মাসিক রেজিস্টার',
    enSub: '31-Day Matrix · 1 Class/Page',
    icon: CalendarDays
  },
  {
    id: 'DAILY_REGISTER',
    label: 'দৈনিক রেজিস্টার',
    enSub: 'Single Day · Class / All',
    icon: Calendar
  },
  {
    id: 'YEARLY_CLASS',
    label: 'বার্ষিক ক্লাস শিট',
    enSub: 'Full Year · 1 Class',
    icon: FileSpreadsheet
  },
  {
    id: 'STUDENT_TRANSCRIPT',
    label: 'একক শিক্ষার্থী',
    enSub: 'Month or 12×31 Year',
    icon: User
  },
  {
    id: 'SUMMARY_REPORT',
    label: 'সামারি রিপোর্ট',
    enSub: 'Day / Month / Range / Year',
    icon: BarChart3
  }
];

const AttendancePrintStudio = ({ isAdmin, canViewAllClasses, defaultClass, showToast }) => {
  const todayStr = getDhakaToday();
  const nowYear = Number(todayStr.slice(0, 4));
  const nowMonth = Number(todayStr.slice(5, 7));

  // Core Report State
  const [reportMode, setReportMode] = useState('MONTHLY_REGISTER');

  // Class Scope State ('all' | 'single' | 'range')
  const [classScope, setClassScope] = useState(isAdmin || !defaultClass ? 'all' : 'single');
  const [selectedClass, setSelectedClass] = useState(isAdmin ? (ALL_CLASSES[0] || '') : defaultClass);
  const [rangeFromClass, setRangeFromClass] = useState(ALL_CLASSES[0] || '');
  const [rangeToClass, setRangeToClass] = useState(ALL_CLASSES[ALL_CLASSES.length - 1] || '');

  // Period State
  const [singleDate, setSingleDate] = useState(todayStr);
  const [month, setMonth] = useState(nowMonth);
  const [year, setYear] = useState(nowYear);
  const [startDate, setStartDate] = useState(`${todayStr.slice(0, 7)}-01`);
  const [endDate, setEndDate] = useState(todayStr);

  // Sub-modes
  const [yearlyClassStyle, setYearlyClassStyle] = useState('summary'); // 'summary' | 'detailed'
  const [studentPeriodMode, setStudentPeriodMode] = useState('yearly'); // 'monthly' | 'yearly'
  const [summaryPeriodType, setSummaryPeriodType] = useState('month'); // 'day' | 'month' | 'range' | 'year'

  // Individual Student Picker State
  const [allStudents, setAllStudents] = useState([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [studentClassFilter, setStudentClassFilter] = useState(isAdmin || !defaultClass ? 'All' : defaultClass);
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);

  // Only Signature Box toggle (always B&W, no logo, legend always on, no digital sign)
  const [showSignatures, setShowSignatures] = useState(true);

  // Preview & Auto-Generation State
  const [generating, setGenerating] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewMeta, setPreviewMeta] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const requestIdRef = useRef(0);

  // Load active students when entering STUDENT_TRANSCRIPT mode
  useEffect(() => {
    if (reportMode !== 'STUDENT_TRANSCRIPT' || allStudents.length > 0) return;
    let active = true;
    setStudentsLoading(true);
    const params = { status: 'Active' };
    if (!canViewAllClasses && defaultClass) params.classBn = defaultClass;
    studentApi
      .list(params)
      .then((list) => {
        if (!active) return;
        const sorted = [...(list || [])].sort(
          (a, b) => (Number(a.classOrder) || 99) - (Number(b.classOrder) || 99) || (Number(a.roll) || 999) - (Number(b.roll) || 999)
        );
        setAllStudents(sorted);
        if (sorted.length > 0 && !selectedStudent) {
          setSelectedStudent(sorted[0]);
        }
      })
      .catch((err) => {
        if (active) showToast?.(extractApiErrorMessage(err, 'শিক্ষার্থী তালিকা লোড করা যায়নি'), 'error');
      })
      .finally(() => {
        if (active) setStudentsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reportMode, canViewAllClasses, defaultClass]);

  const filteredStudentPickerList = useMemo(() => {
    let list = allStudents;
    if (studentClassFilter && studentClassFilter !== 'All') {
      const norm = normalizeClassBn(studentClassFilter);
      list = list.filter((s) => normalizeClassBn(s.classBn) === norm);
    }
    if (studentSearch.trim()) {
      const q = studentSearch.trim().toLowerCase();
      list = list.filter(
        (s) =>
          String(s.fullNameEng || '').toLowerCase().includes(q) ||
          String(s.fullNameBng || '').toLowerCase().includes(q) ||
          String(s.studentCode || '').toLowerCase().includes(q) ||
          String(s.roll || '').includes(q)
      );
    }
    return list.slice(0, 60);
  }, [allStudents, studentClassFilter, studentSearch]);

  const resolvedClassList = useMemo(() => {
    if (!canViewAllClasses) return defaultClass ? [defaultClass] : [];
    if (classScope === 'all') return ALL_CLASSES;
    if (classScope === 'single') return selectedClass ? [selectedClass] : [];
    const idxA = ALL_CLASSES.indexOf(rangeFromClass);
    const idxB = ALL_CLASSES.indexOf(rangeToClass);
    if (idxA === -1 || idxB === -1) return ALL_CLASSES;
    const start = Math.min(idxA, idxB);
    const end = Math.max(idxA, idxB);
    return ALL_CLASSES.slice(start, end + 1);
  }, [canViewAllClasses, defaultClass, classScope, selectedClass, rangeFromClass, rangeToClass]);

  const resolvedScopeLabel = useMemo(() => {
    if (!canViewAllClasses) return getClassEnName(defaultClass);
    if (classScope === 'all') return 'Whole Madrasah (Play - Class 10)';
    if (classScope === 'single') return getClassEnName(selectedClass);
    if (resolvedClassList.length === 1) return getClassEnName(resolvedClassList[0]);
    return `${getClassEnName(resolvedClassList[0])} to ${getClassEnName(resolvedClassList[resolvedClassList.length - 1])} (${resolvedClassList.length} Classes)`;
  }, [canViewAllClasses, defaultClass, classScope, selectedClass, resolvedClassList]);

  const buildClassQueryParam = () => {
    if (!canViewAllClasses && defaultClass) return { classBn: defaultClass };
    if (classScope === 'all') return {};
    if (classScope === 'single') return { classBn: selectedClass };
    return { classBns: resolvedClassList.join(',') };
  };

  /* ==================== AUTO-PREVIEW ENGINE (DEBOUNCED & RACE-SAFE) ==================== */
  useEffect(() => {
    if (reportMode === 'STUDENT_TRANSCRIPT' && !selectedStudent) return;
    if (reportMode === 'SUMMARY_REPORT' && summaryPeriodType === 'range' && (!startDate || !endDate || startDate > endDate)) {
      return;
    }

    const currentReqId = ++requestIdRef.current;
    const isCancelled = () => requestIdRef.current !== currentReqId;

    const timer = setTimeout(async () => {
      if (isCancelled()) return;
      setGenerating(true);
      setProgressText('Generating A4 preview...');

      const printOptions = {
        showSignatures,
        institutionName: 'ABDUR RAZZAK DAKHIL MADRASAH',
        institutionAddress: 'Sarafvata, Rangunia, Chattogram, Bangladesh'
      };

      try {
        let html = '';
        let summaryTitle = '';

        // 1. DAILY REGISTER
        if (reportMode === 'DAILY_REGISTER') {
          const params = { date: singleDate, ...buildClassQueryParam() };
          const dailyData = await studentAttendanceApi.getDaily(params);
          if (isCancelled()) return;
          html = buildDailyRegisterHtml({ dailyData, options: printOptions });
          summaryTitle = `Daily Register | ${formatDateEn(singleDate)} | ${resolvedScopeLabel}`;
        }

        // 2. MONTHLY REGISTER
        else if (reportMode === 'MONTHLY_REGISTER') {
          const params = { month, year, ...buildClassQueryParam() };
          const monthlyData = await studentAttendanceApi.getMonthly(params);
          if (isCancelled()) return;
          html = buildMonthlyRegisterHtml({ monthlyData, month, year, options: printOptions });
          summaryTitle = `Monthly Register | ${MONTHS_EN[month - 1]} ${year} | ${resolvedScopeLabel}`;
        }

        // 3. FULL YEAR — SINGLE CLASS
        else if (reportMode === 'YEARLY_CLASS') {
          const targetClass = canViewAllClasses ? selectedClass : defaultClass;
          if (!targetClass) return;
          const monthlyDatasets = await fetchFullYearMonthlyDatasets({
            year,
            classBn: targetClass,
            isCancelled,
            onProgress: (done, total) => setProgressText(`Loading Month ${done} of ${total} (${year})...`)
          });
          if (isCancelled()) return;
          html =
            yearlyClassStyle === 'detailed'
              ? buildYearlyClassDetailedHtml({ classBn: targetClass, year, monthlyDatasets, options: printOptions })
              : buildYearlyClassSummaryHtml({ classBn: targetClass, year, monthlyDatasets, options: printOptions });
          summaryTitle = `Yearly ${yearlyClassStyle === 'detailed' ? 'Detailed 12-Page' : 'Ledger'} | ${getClassEnName(targetClass)} (${year})`;
        }

        // 4. INDIVIDUAL STUDENT TRANSCRIPT
        else if (reportMode === 'STUDENT_TRANSCRIPT') {
          const studentId = selectedStudent._id || selectedStudent.studentId;
          let monthlyDatasets = [];
          if (studentPeriodMode === 'monthly') {
            setProgressText(`Loading ${MONTHS_EN[month - 1]} ${year}...`);
            const data = await studentAttendanceApi.getMonthly({ month, year, studentId });
            monthlyDatasets = [data];
          } else {
            monthlyDatasets = await fetchFullYearMonthlyDatasets({
              year,
              studentId,
              isCancelled,
              onProgress: (done, total) => setProgressText(`Loading Month ${done} of ${total} (${year})...`)
            });
          }
          if (isCancelled()) return;
          html = buildStudentTranscriptHtml({
            student: selectedStudent,
            mode: studentPeriodMode,
            month,
            year,
            monthlyDatasets,
            options: printOptions
          });
          summaryTitle = `Student Transcript | ${selectedStudent.fullNameEng || selectedStudent.fullNameBng} (${studentPeriodMode === 'monthly' ? `${MONTHS_EN[month - 1]} ${year}` : year})`;
        }

        // 5. INSTITUTIONAL CLASS-WISE SUMMARY REPORT
        else if (reportMode === 'SUMMARY_REPORT') {
          let periodLabel = '';
          let rows = [];

          if (summaryPeriodType === 'day') {
            const data = await studentAttendanceApi.getDaily({ date: singleDate, ...buildClassQueryParam() });
            if (isCancelled()) return;
            periodLabel = `Date: ${formatDateEn(singleDate)}`;
            rows = (data.classSummary || []).map((c) => ({
              classBn: c.classBn,
              classEn: c.classEn,
              totalStudents: c.totalStudents,
              workingDays: data.isHoliday ? 0 : 1,
              present: c.Present || 0,
              absent: c.Absent || 0
            }));
          } else if (summaryPeriodType === 'month') {
            const data = await studentAttendanceApi.getMonthly({ month, year, ...buildClassQueryParam() });
            if (isCancelled()) return;
            periodLabel = `Month: ${MONTHS_EN[month - 1]} ${year}`;
            rows = (data.classSummary || []).map((c) => ({
              classBn: c.classBn,
              classEn: c.classEn,
              totalStudents: c.totalStudents,
              workingDays: c.workingDays ?? data.workingDays ?? 0,
              present: c.presentRecords || 0,
              absent: c.absentRecords || 0
            }));
          } else {
            const rangeStart = summaryPeriodType === 'year' ? `${year}-01-01` : startDate;
            const rangeEnd = summaryPeriodType === 'year' ? `${year}-12-31` : endDate;
            const data = await studentAttendanceApi.getRangeReport({
              startDate: rangeStart,
              endDate: rangeEnd,
              ...buildClassQueryParam()
            });
            if (isCancelled()) return;
            periodLabel =
              summaryPeriodType === 'year'
                ? `Academic Year: ${year}`
                : `${formatDateEn(rangeStart)} to ${formatDateEn(rangeEnd)}`;

            const aggByClass = new Map();
            (data.records || []).forEach((rec) => {
              const key = normalizeClassBn(rec.classBn);
              if (!aggByClass.has(key)) {
                aggByClass.set(key, { classEn: rec.classEn, present: 0, absent: 0 });
              }
              const item = aggByClass.get(key);
              item.present += Number(rec.present || 0);
              item.absent += Number(rec.absent || 0);
            });

            rows = (data.classSummary || []).map((c) => {
              const key = normalizeClassBn(c.classBn);
              const agg = aggByClass.get(key) || { present: 0, absent: 0 };
              return {
                classBn: c.classBn,
                classEn: agg.classEn || c.classEn,
                totalStudents: c.totalStudents,
                workingDays: c.workingDays,
                present: agg.present,
                absent: agg.absent,
                rate: c.averageAttendancePercentage
              };
            });
          }

          html = buildSummaryReportHtml({
            periodLabel,
            scopeLabel: resolvedScopeLabel,
            rows,
            options: printOptions
          });
          summaryTitle = `Summary Report | ${periodLabel}`;
        }

        if (isCancelled()) return;
        setPreviewHtml(html);
        setPreviewMeta({
          title: summaryTitle,
          generatedAt: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
        });
      } catch (err) {
        if (!isCancelled()) {
          showToast?.(extractApiErrorMessage(err, 'প্রিন্ট প্রিভিউ তৈরি করা যায়নি'), 'error');
        }
      } finally {
        if (!isCancelled()) {
          setGenerating(false);
          setProgressText('');
        }
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [
    reportMode,
    classScope,
    selectedClass,
    rangeFromClass,
    rangeToClass,
    singleDate,
    month,
    year,
    startDate,
    endDate,
    yearlyClassStyle,
    studentPeriodMode,
    summaryPeriodType,
    selectedStudent,
    showSignatures,
    refreshTick
  ]);

  const showClassScopeControl = ['DAILY_REGISTER', 'MONTHLY_REGISTER', 'SUMMARY_REPORT'].includes(reportMode);

  return (
    <div className="space-y-5">
      {/* ==================== REPORT TYPE SELECTOR STRIP ==================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {REPORT_MODES.map((m) => {
          const Icon = m.icon;
          const active = reportMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setReportMode(m.id)}
              className={`p-3.5 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                active
                  ? 'bg-[#060D1F] text-white border-[#D4A843]/60 shadow-[0_10px_24px_rgba(6,13,31,0.22)]'
                  : 'bg-white text-slate-700 border-slate-200/80 hover:border-slate-300'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  active ? 'bg-[#D4A843]/20 text-[#F7E09A] border border-[#D4A843]/40' : 'bg-slate-100 text-slate-500'
                }`}
              >
                <Icon size={18} />
              </div>
              <div className="min-w-0">
                <p className={`text-xs font-black truncate ${active ? 'text-white' : 'text-slate-800'}`}>{m.label}</p>
                <p className={`text-[10px] font-semibold truncate mt-0.5 ${active ? 'text-slate-300' : 'text-slate-400'}`}>
                  {m.enSub}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* ==================== 12-COL STUDIO WORKSPACE ==================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT PANEL: CONFIGURATION (5 COLS) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-[28px] p-5 border border-slate-200/80 shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#060D1F] text-[#F7E09A] flex items-center justify-center">
                  <SlidersHorizontal size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">প্রিন্ট কনফিগারেশন</h3>
                  <p className="text-[10px] font-bold text-slate-400">A4 Landscape · Auto Live Preview</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                Auto Sync
              </span>
            </div>

            {/* 1. CLASS SCOPE CONTROL (Daily, Monthly, Summary) */}
            {showClassScopeControl && (
              <div className="space-y-3">
                <label className="text-xs font-black text-slate-700 flex items-center gap-1.5">
                  <Layers size={14} className="text-[#060D1F]" /> শ্রেণির আওতা (Class Scope)
                </label>

                {canViewAllClasses ? (
                  <>
                    <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
                      {[
                        { id: 'all', label: 'পুরো মাদ্রাসা' },
                        { id: 'single', label: 'একটি শ্রেণি' },
                        { id: 'range', label: 'ক্লাস রেঞ্জ' }
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setClassScope(opt.id)}
                          className={`py-2 rounded-lg text-[11px] font-black transition ${
                            classScope === opt.id
                              ? 'bg-[#060D1F] text-[#F7E09A] shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {classScope === 'single' && (
                      <select
                        value={selectedClass}
                        onChange={(e) => setSelectedClass(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black text-slate-800 outline-none focus:border-[#060D1F]"
                      >
                        {ALL_CLASSES.map((c) => (
                          <option key={c} value={c}>
                            {c} ({getClassEnName(c)})
                          </option>
                        ))}
                      </select>
                    )}

                    {classScope === 'range' && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 mb-1">শুরু (From)</label>
                          <select
                            value={rangeFromClass}
                            onChange={(e) => setRangeFromClass(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none"
                          >
                            {ALL_CLASSES.map((c) => (
                              <option key={c} value={c}>{c} ({getClassEnName(c)})</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 mb-1">শেষ (To)</label>
                          <select
                            value={rangeToClass}
                            onChange={(e) => setRangeToClass(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none"
                          >
                            {ALL_CLASSES.map((c) => (
                              <option key={c} value={c}>{c} ({getClassEnName(c)})</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}

                    <p className="text-[10px] font-bold text-slate-500 bg-slate-50 px-3 py-2 rounded-xl border border-slate-100">
                      নির্বাচিত: <span className="text-slate-900">{resolvedScopeLabel}</span>
                      {reportMode !== 'SUMMARY_REPORT' && resolvedClassList.length > 1 && ' · প্রতি পেজে ১টি করে ক্লাস প্রিন্ট হবে'}
                    </p>
                  </>
                ) : (
                  <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black text-slate-700">
                    নির্ধারিত শ্রেণি: {defaultClass} ({getClassEnName(defaultClass)})
                  </div>
                )}
              </div>
            )}

            {/* 2. YEARLY SINGLE CLASS CONTROLS */}
            {reportMode === 'YEARLY_CLASS' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-black text-slate-500 mb-1">শ্রেণি</label>
                    <select
                      value={canViewAllClasses ? selectedClass : defaultClass}
                      disabled={!canViewAllClasses}
                      onChange={(e) => setSelectedClass(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none disabled:opacity-70"
                    >
                      {ALL_CLASSES.map((c) => (
                        <option key={c} value={c}>{c} ({getClassEnName(c)})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-500 mb-1">শিক্ষাবর্ষ (Year)</label>
                    <select
                      value={year}
                      onChange={(e) => setYear(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none"
                    >
                      {[nowYear - 2, nowYear - 1, nowYear, nowYear + 1].map((y) => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setYearlyClassStyle('summary')}
                    className={`p-3 rounded-xl border text-left transition ${
                      yearlyClassStyle === 'summary'
                        ? 'bg-[#060D1F] text-white border-[#D4A843]/60'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    <p className="text-xs font-black">১২ মাসের সামারি (১ পেজ)</p>
                    <p className={`text-[10px] mt-0.5 ${yearlyClassStyle === 'summary' ? 'text-slate-300' : 'text-slate-400'}`}>
                      Jan–Dec P/A Ledger
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setYearlyClassStyle('detailed')}
                    className={`p-3 rounded-xl border text-left transition ${
                      yearlyClassStyle === 'detailed'
                        ? 'bg-[#060D1F] text-white border-[#D4A843]/60'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    <p className="text-xs font-black">পূর্ণাঙ্গ রেজিস্টার (১২ পেজ)</p>
                    <p className={`text-[10px] mt-0.5 ${yearlyClassStyle === 'detailed' ? 'text-slate-300' : 'text-slate-400'}`}>
                      প্রতি মাসের ৩১ দিনের শিট
                    </p>
                  </button>
                </div>
              </div>
            )}

            {/* 3. INDIVIDUAL STUDENT PICKER & PERIOD */}
            {reportMode === 'STUDENT_TRANSCRIPT' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setStudentPeriodMode('yearly')}
                    className={`py-2 rounded-lg text-[11px] font-black transition ${
                      studentPeriodMode === 'yearly' ? 'bg-[#060D1F] text-[#F7E09A]' : 'text-slate-600'
                    }`}
                  >
                    পুরো বছর (12×31 শিট)
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudentPeriodMode('monthly')}
                    className={`py-2 rounded-lg text-[11px] font-black transition ${
                      studentPeriodMode === 'monthly' ? 'bg-[#060D1F] text-[#F7E09A]' : 'text-slate-600'
                    }`}
                  >
                    নির্দিষ্ট ১ মাস
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {studentPeriodMode === 'monthly' && (
                    <div>
                      <label className="block text-[10px] font-black text-slate-500 mb-1">মাস (Month)</label>
                      <select
                        value={month}
                        onChange={(e) => setMonth(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none"
                      >
                        {MONTHS_EN.map((mName, idx) => (
                          <option key={mName} value={idx + 1}>{mName}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className={studentPeriodMode === 'yearly' ? 'col-span-2' : ''}>
                    <label className="block text-[10px] font-black text-slate-500 mb-1">বছর (Year)</label>
                    <select
                      value={year}
                      onChange={(e) => setYear(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none"
                    >
                      {[nowYear - 2, nowYear - 1, nowYear, nowYear + 1].map((y) => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Student Filter + List */}
                <div className="space-y-2">
                  <div className="flex gap-2">
                    {canViewAllClasses && (
                      <select
                        value={studentClassFilter}
                        onChange={(e) => setStudentClassFilter(e.target.value)}
                        className="w-32 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none"
                      >
                        <option value="All">সব শ্রেণি</option>
                        {ALL_CLASSES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    )}
                    <div className="relative flex-1">
                      <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={studentSearch}
                        onChange={(e) => setStudentSearch(e.target.value)}
                        placeholder="নাম, রোল বা আইডি..."
                        className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold outline-none focus:bg-white focus:border-[#060D1F]"
                      />
                    </div>
                  </div>

                  <div className="max-h-44 overflow-y-auto rounded-2xl border border-slate-200/80 divide-y divide-slate-100 bg-slate-50/40">
                    {studentsLoading ? (
                      <p className="p-4 text-center text-xs font-bold text-slate-400">শিক্ষার্থী লোড হচ্ছে...</p>
                    ) : filteredStudentPickerList.length === 0 ? (
                      <p className="p-4 text-center text-xs font-bold text-slate-400">কোনো শিক্ষার্থী পাওয়া যায়নি</p>
                    ) : (
                      filteredStudentPickerList.map((st) => {
                        const isSel = selectedStudent?._id === st._id;
                        return (
                          <button
                            key={st._id}
                            type="button"
                            onClick={() => setSelectedStudent(st)}
                            className={`w-full px-3 py-2.5 text-left flex items-center justify-between gap-2 transition ${
                              isSel ? 'bg-[#060D1F] text-white' : 'hover:bg-white text-slate-700'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className={`text-xs font-black truncate ${isSel ? 'text-[#F7E09A]' : 'text-slate-800'}`}>
                                {st.fullNameEng || st.fullNameBng}
                              </p>
                              <p className={`text-[10px] font-semibold ${isSel ? 'text-slate-300' : 'text-slate-400'}`}>
                                {getClassEnName(st.classBn, st.classEn)} · Roll {st.roll} · ID {st.studentCode}
                              </p>
                            </div>
                            {isSel && <Check size={15} className="text-[#D4A843] shrink-0" />}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 4. PERIOD CONTROLS FOR DAILY / MONTHLY / SUMMARY */}
            {reportMode === 'DAILY_REGISTER' && (
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">তারিখ নির্বাচন করুন (Date)</label>
                <input
                  type="date"
                  value={singleDate}
                  onChange={(e) => setSingleDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none focus:border-[#060D1F]"
                />
              </div>
            )}

            {reportMode === 'MONTHLY_REGISTER' && (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-black text-slate-500 mb-1">মাস (Month)</label>
                  <select
                    value={month}
                    onChange={(e) => setMonth(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none"
                  >
                    {MONTHS_EN.map((mName, idx) => (
                      <option key={mName} value={idx + 1}>{mName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-500 mb-1">বছর (Year)</label>
                  <select
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none"
                  >
                    {[nowYear - 2, nowYear - 1, nowYear, nowYear + 1].map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {reportMode === 'SUMMARY_REPORT' && (
              <div className="space-y-3">
                <label className="text-xs font-black text-slate-700 flex items-center gap-1.5">
                  <CalendarRange size={14} /> সামারির সময়কাল (Period)
                </label>
                <div className="grid grid-cols-4 gap-1.5 bg-slate-100 p-1 rounded-xl">
                  {[
                    { id: 'day', label: 'দিন' },
                    { id: 'month', label: 'মাস' },
                    { id: 'range', label: 'রেঞ্জ' },
                    { id: 'year', label: 'বছর' }
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSummaryPeriodType(p.id)}
                      className={`py-2 rounded-lg text-[11px] font-black transition ${
                        summaryPeriodType === p.id ? 'bg-[#060D1F] text-[#F7E09A]' : 'text-slate-600'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {summaryPeriodType === 'day' && (
                  <input
                    type="date"
                    value={singleDate}
                    onChange={(e) => setSingleDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none"
                  />
                )}

                {summaryPeriodType === 'month' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <select
                      value={month}
                      onChange={(e) => setMonth(Number(e.target.value))}
                      className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none"
                    >
                      {MONTHS_EN.map((mName, idx) => (
                        <option key={mName} value={idx + 1}>{mName}</option>
                      ))}
                    </select>
                    <select
                      value={year}
                      onChange={(e) => setYear(Number(e.target.value))}
                      className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none"
                    >
                      {[nowYear - 2, nowYear - 1, nowYear, nowYear + 1].map((y) => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </div>
                )}

                {summaryPeriodType === 'range' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 mb-1">From</label>
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 mb-1">To</label>
                      <input
                        type="date"
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none"
                      />
                    </div>
                  </div>
                )}

                {summaryPeriodType === 'year' && (
                  <select
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none"
                  >
                    {[nowYear - 2, nowYear - 1, nowYear, nowYear + 1].map((y) => (
                      <option key={y} value={y}>Academic Year {y}</option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {/* 5. ONLY SIGNATURE BOX TOGGLE */}
            <div className="pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowSignatures((v) => !v)}
                className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-black flex items-center justify-between gap-2 transition ${
                  showSignatures
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-slate-50 text-slate-500 border-slate-200'
                }`}
              >
                <span>স্বাক্ষরের ঘর (Signature Block)</span>
                <span
                  className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                    showSignatures ? 'bg-emerald-600 text-white' : 'bg-slate-200'
                  }`}
                >
                  {showSignatures && <Check size={12} strokeWidth={3} />}
                </span>
              </button>
            </div>

            {/* 6. PRINT ACTION BAR */}
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setRefreshTick((t) => t + 1)}
                disabled={generating}
                title="প্রিভিউ রিফ্রেশ করুন"
                className="p-3 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 active:scale-95 transition disabled:opacity-60"
              >
                <RefreshCw size={16} className={generating ? 'animate-spin' : ''} />
              </button>

              <button
                type="button"
                onClick={() => previewHtml && printHtmlDocument(previewHtml)}
                disabled={generating || !previewHtml}
                className="flex-1 py-3 px-4 rounded-xl bg-[#060D1F] hover:bg-[#0F1D3C] text-[#F7E09A] border border-[#D4A843]/50 text-xs font-black flex items-center justify-center gap-2 shadow-lg transition active:scale-95 disabled:opacity-50"
              >
                {generating ? <Loader2 size={15} className="animate-spin" /> : <Printer size={15} />}
                <span>{generating ? 'প্রিভিউ প্রস্তুত হচ্ছে...' : 'প্রিন্ট করুন (A4 Landscape)'}</span>
              </button>
            </div>

            {generating && progressText && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-black text-amber-800 flex items-center gap-2">
                <RefreshCw size={14} className="animate-spin shrink-0" />
                <span>{progressText}</span>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANEL: LIVE A4 LANDSCAPE PREVIEW DESK (7 COLS) */}
        <div className="lg:col-span-7">
          <div className="bg-[#0F172A] rounded-[28px] p-4 lg:p-5 border border-slate-700/80 shadow-xl flex flex-col min-h-[620px]">
            {/* Preview Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 mb-3.5 border-b border-white/10 text-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#D4A843]/20 text-[#F7E09A] flex items-center justify-center shrink-0">
                  <FileText size={16} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black truncate">
                    {previewMeta?.title || 'A4 Landscape Live Preview'}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-400">
                    {generating
                      ? progressText || 'Updating preview...'
                      : previewMeta
                        ? `Updated at ${previewMeta.generatedAt} · 297×210mm Landscape`
                        : 'Loading preview...'}
                  </p>
                </div>
              </div>

              {previewHtml && (
                <button
                  type="button"
                  onClick={() => printHtmlDocument(previewHtml)}
                  disabled={generating}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#D4A843] to-[#F7E09A] text-[#060D1F] text-xs font-black flex items-center gap-1.5 shadow-md active:scale-95 transition shrink-0 disabled:opacity-60"
                >
                  <Printer size={14} />
                  <span>Print Now (A4)</span>
                </button>
              )}
            </div>

            {/* A4 Sheet Viewport */}
            <div className="relative flex-1 bg-white rounded-2xl overflow-hidden shadow-2xl border border-slate-300">
              {generating && (
                <div className="absolute inset-0 z-10 bg-white/75 backdrop-blur-[1px] flex flex-col items-center justify-center text-slate-700">
                  <Loader2 size={28} className="animate-spin text-[#060D1F] mb-2" />
                  <p className="text-xs font-black">{progressText || 'প্রিভিউ আপডেট হচ্ছে...'}</p>
                </div>
              )}
              {previewHtml ? (
                <iframe
                  title="ARDM Attendance A4 Landscape Preview"
                  srcDoc={previewHtml}
                  className="w-full h-[560px] lg:h-[620px] border-0 bg-white"
                />
              ) : (
                <div className="h-[560px] lg:h-[620px] flex flex-col items-center justify-center text-slate-400 text-xs font-bold">
                  <Loader2 size={24} className="animate-spin mb-2" />
                  <span>প্রিভিউ লোড হচ্ছে...</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AttendancePrintStudio;