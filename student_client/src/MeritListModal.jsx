import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Loader2, Printer, Settings2, X } from 'lucide-react';
import { createPortal } from 'react-dom';

const STORAGE_KEY = 'ardm-merit-list-columns-v3';
const PREVIOUS_STORAGE_KEY = 'ardm-merit-list-columns-v2';
const LEGACY_STORAGE_KEY = 'ardm-merit-list-columns-v1';
const PRINT_STORAGE_KEY = 'ardm-merit-list-print-v1';
const DEFAULT_PRINT_SETTINGS = {
  orientation: 'portrait',
  margins: 'institutional',
  separateClassPages: true,
  textSize: 'normal',
  showMeritForAllFail: false
};

const DEFAULT_COLUMNS = [
  { key: 'serial', label: 'সিরিয়াল', enabled: true },
  { key: 'name', label: 'শিক্ষার্থীর নাম', enabled: true },
  { key: 'studentRoll', label: 'রোল', enabled: true },
  { key: 'nameEn', label: 'Name (English)', enabled: true },
  { key: 'previousRoll', label: 'পূর্বের রোল', enabled: true },
  { key: 'roll', label: 'বর্তমান রোল', enabled: true },
  { key: 'id', label: 'আইডি', enabled: false },
  { key: 'idEn', label: 'ID (English)', enabled: false },
  { key: 'totalMarks', label: 'মোট নম্বর', enabled: false },
  { key: 'average', label: 'গড় নম্বর (%)', enabled: false },
  { key: 'fullMarks', label: 'পূর্ণমান', enabled: false },
  { key: 'highestMark', label: 'সর্বোচ্চ নম্বর', enabled: false },
  { key: 'totalGp', label: 'মোট জিপি', enabled: false },
  { key: 'gpa', label: 'জিপিএ', enabled: false },
  { key: 'grade', label: 'গ্রেড', enabled: false },
  { key: 'merit', label: 'মেধাস্থান', enabled: false },
  { key: 'status', label: 'ফলাফল', enabled: false }
];
const NUMERIC_COLUMN_KEYS = new Set([
  'serial', 'studentRoll', 'previousRoll', 'roll', 'id', 'idEn', 'totalMarks', 'average',
  'fullMarks', 'highestMark', 'totalGp', 'gpa', 'merit'
]);
const NON_SUBJECT_HEADERS = new Set([
  'sl', 'serial', 'id', 'studentid', 'studentcode', 'name', 'namebn', 'nameen',
  'nameenglish', 'studentname', 'studentnamebn', 'studentnamebangla',
  'studentnameen', 'studentnameenglish', 'roll', 'studentroll',
  'previousroll', 'prevroll', 'oldroll', 'currentroll', 'class', 'classname',
  'section', 'gender', 'totalmarks', 'total', 'average', 'average%', 'avg',
  'fullmarks', 'fullmark', 'highestmark', 'highest', 'totalgp',
  'totalgradepoint', 'gpa', 'grade', 'meritposition', 'merit', 'status',
  'আইডি', 'শিক্ষার্থীরনাম', 'বাংলানাম', 'পূর্বেররোল', 'পূবেররোল',
  'বর্তমানরোল', 'শ্রেণি', 'মোটনম্বর', 'গড়নম্বর', 'গ্রেড', 'মেধাস্থান',
  'ফলাফল'
]);

const CLASS_LABELS = {
  Play: 'প্লে',
  Nursery: 'নার্সারি',
  'Class One': '১ম',
  'Class Two': '২য়',
  'Class Three': '৩য়',
  'Class Four': '৪র্থ',
  'Class Five': '৫ম',
  'Class Six': '৬ষ্ঠ',
  'Class Seven': '৭ম',
  'Class Eight': '৮ম',
  'Class Nine': '৯ম',
  'Class Ten': '১০ম'
};

const PRINT_CLASS_LABELS = {
  Play: 'প্লে শ্রেণি',
  Nursery: 'নার্সারি শ্রেণি',
  'Class One': 'ইবতেদায়ি প্রথম শ্রেণি',
  'Class Two': 'ইবতেদায়ি দ্বিতীয় শ্রেণি',
  'Class Three': 'ইবতেদায়ি তৃতীয় শ্রেণি',
  'Class Four': 'ইবতেদায়ি চতুর্থ শ্রেণি',
  'Class Five': 'ইবতেদায়ি পঞ্চম শ্রেণি',
  'Class Six': 'দাখিল ষষ্ঠ শ্রেণি',
  'Class Seven': 'দাখিল সপ্তম শ্রেণি',
  'Class Eight': 'দাখিল অষ্টম শ্রেণি',
  'Class Nine': 'দাখিল নবম শ্রেণি',
  'Class Ten': 'দাখিল দশম শ্রেণি'
};

const normalizeHeader = (value) => String(value ?? '')
  .trim()
  .toLowerCase()
  .replace(/\s*\[\d+\]\s*$/, '')
  .replace(/[\s_()-]+/g, '');

const findColumnIndex = (headers, aliases) => {
  const normalizedAliases = aliases.map(normalizeHeader);
  for (const alias of normalizedAliases) {
    const index = headers.findIndex((header) => normalizeHeader(header) === alias);
    if (index >= 0) return index;
  }
  return -1;
};

const getCell = (row, headers, aliases) => {
  const index = findColumnIndex(headers, aliases);
  return index < 0 ? '' : row[index] ?? '';
};

const toEnglishDigits = (value) => String(value ?? '').replace(/[০-৯]/g, (digit) => '০১২৩৪৫৬৭৮৯'.indexOf(digit));
const toBanglaDigits = (value) => String(value ?? '').replace(/\d/g, (digit) => '০১২৩৪৫৬৭৮৯'[digit]);
const numericValue = (value) => {
  const parsed = Number(toEnglishDigits(value).replace(/[,%\s]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};
const formatStatus = (value) => {
  const status = String(value ?? '').trim();
  const normalized = status.toLowerCase();
  if (normalized.startsWith('pass')) return 'উত্তীর্ণ';
  if (normalized.startsWith('fail')) {
    const failedCount = status.match(/\((\d+)\)/);
    return failedCount ? `অনুত্তীর্ণ (${toBanglaDigits(failedCount[1])})` : 'অনুত্তীর্ণ';
  }
  if (normalized.includes('absent')) return 'অনুপস্থিত';
  return status || '-';
};

function readSavedColumns() {
  try {
    const currentStored = window.localStorage.getItem(STORAGE_KEY);
    const previousStored = window.localStorage.getItem(PREVIOUS_STORAGE_KEY);
    const legacyStored = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    const isMigratingSettings = !currentStored;
    const stored = currentStored || previousStored || legacyStored;
    if (!stored) return DEFAULT_COLUMNS;
    const saved = JSON.parse(stored);
    if (!Array.isArray(saved)) return DEFAULT_COLUMNS;
    const savedByKey = new Map(saved.filter((item) => item && typeof item.key === 'string').map((item) => [item.key, item]));
    const ordered = saved
      .filter((item) => DEFAULT_COLUMNS.some((column) => column.key === item?.key))
      .map((item) => {
        const base = DEFAULT_COLUMNS.find((column) => column.key === item.key);
        const shouldEnableEnglishName = isMigratingSettings && item.key === 'nameEn';
        return { ...base, enabled: shouldEnableEnglishName || Boolean(item.enabled) };
      });
    DEFAULT_COLUMNS.forEach((column, index) => {
      if (savedByKey.has(column.key)) return;
      const nextSavedColumn = DEFAULT_COLUMNS
        .slice(index + 1)
        .find((candidate) => ordered.some((entry) => entry.key === candidate.key));
      const insertionIndex = nextSavedColumn
        ? ordered.findIndex((entry) => entry.key === nextSavedColumn.key)
        : ordered.length;
      ordered.splice(insertionIndex, 0, column);
    });
    if (legacyStored && !currentStored && !previousStored) {
      const nameEnIndex = ordered.findIndex((column) => column.key === 'nameEn');
      const nameIndex = ordered.findIndex((column) => column.key === 'name');
      if (nameEnIndex !== -1 && nameIndex !== -1 && nameEnIndex !== nameIndex + 1) {
        const [nameEnColumn] = ordered.splice(nameEnIndex, 1);
        ordered.splice(nameIndex + 1, 0, nameEnColumn);
      }
    }
    return ordered;
  } catch (error) {
    console.warn('মেধাতালিকার কলাম সেটিংস পড়া যায়নি:', error);
    return DEFAULT_COLUMNS;
  }
}

function readPrintSettings() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(PRINT_STORAGE_KEY) || 'null');
    return {
      orientation: saved?.orientation === 'landscape' ? 'landscape' : 'portrait',
      margins: saved?.margins === 'compact' ? 'compact' : 'institutional',
      separateClassPages: saved?.separateClassPages !== false,
      textSize: ['sm', 'normal', 'big', 'extraBig'].includes(saved?.textSize) ? saved.textSize : 'normal',
      showMeritForAllFail: saved?.showMeritForAllFail === true
    };
  } catch (error) {
    console.warn('মেধাতালিকার পেজ সেটিংস পড়া যায়নি:', error);
    return DEFAULT_PRINT_SETTINGS;
  }
}

export default function MeritListModal({
  isOpen,
  onClose,
  sheets = [],
  examName = '',
  year = '',
  madrasaName = 'আবদুর রাজ্জাক দাখিল মাদ্রাসা',
  loading = false
}) {
  const [columns, setColumns] = useState(readSavedColumns);
  const [printSettings, setPrintSettings] = useState(readPrintSettings);
  const [selectedClass, setSelectedClass] = useState('all');
  const [printClass, setPrintClass] = useState('all');
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleEscape = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen) {
      setSelectedClass('all');
      setPrintClass('all');
      setShowSettings(false);
    }
  }, [isOpen]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(columns));
    } catch (error) {
      console.error('মেধাতালিকার কলাম সেটিংস সংরক্ষণ করা যায়নি:', error);
    }
  }, [columns]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PRINT_STORAGE_KEY, JSON.stringify(printSettings));
    } catch (error) {
      console.error('মেধাতালিকার পেজ সেটিংস সংরক্ষণ করা যায়নি:', error);
    }
  }, [printSettings]);

  const classRows = useMemo(() => sheets.map((sheet) => {
    const data = Array.isArray(sheet.data) ? sheet.data : [];
    const headers = data[0] || [];
    const subjectColumns = headers
      .map((header, index) => {
        const normalizedHeader = normalizeHeader(header);
        if (!normalizedHeader || NON_SUBJECT_HEADERS.has(normalizedHeader)) return null;
        const fullMarks = String(header).match(/\[(\d+(?:\.\d+)?)\]/);
        return { index, fullMarks: Number(fullMarks?.[1]) || 100 };
      })
      .filter(Boolean);

    const rankedRecords = data.slice(1)
      .filter((row) => row.some((cell) => String(cell ?? '').trim()))
      .map((row, index) => {
        const id = getCell(row, headers, ['id', 'student id', 'studentcode', 'আইডি']);
        const name = getCell(row, headers, ['namebn', 'student name bangla', 'student name bn', 'শিক্ষার্থীর নাম', 'বাংলা নাম'])
          || getCell(row, headers, ['name', 'nameen', 'student name english', 'student name en'])
          || 'নাম নেই';
        const nameEn = getCell(row, headers, ['name', 'nameen', 'student name english', 'student name en']);
        const studentRoll = getCell(row, headers, ['roll', 'student roll', 'রোল']) || '-';
        const totalMarks = getCell(row, headers, ['total marks', 'total']);
        const average = getCell(row, headers, ['average (%)', 'average', 'avg']);
        const fullMarks = getCell(row, headers, ['full marks', 'fullmark']);
        const highestMark = getCell(row, headers, ['highest mark', 'highest']);
        const totalGp = getCell(row, headers, ['total gp', 'total grade point']);
        const gpa = getCell(row, headers, ['gpa']);
        const grade = getCell(row, headers, ['grade']);
        const status = getCell(row, headers, ['status']);
        const rankValue = getCell(row, headers, [
          'merit position', 'merit', 'মেধা স্থান', 'current roll', 'বর্তমান রোল'
        ]);
        const hasMarks = subjectColumns.some(({ index }) => numericValue(row[index]) > 0);
        const allSubjectsFailed = subjectColumns.length > 0
          && hasMarks
          && !String(status).toLowerCase().includes('absent')
          && subjectColumns.every(({ index, fullMarks }) => {
            const subjectMark = String(row[index] ?? '').trim();
            if (!subjectMark || /^(a|abs|absent)$/i.test(subjectMark)) return false;
            return fullMarks > 0 && numericValue(subjectMark) / fullMarks * 100 < 33;
          });
        return {
          originalIndex: index,
          id,
          idEn: id,
          name,
          nameEn,
          studentRoll,
          previousRoll: studentRoll,
          totalMarks,
          average,
          fullMarks,
          highestMark,
          totalGp,
          gpa,
          grade,
          status,
          allSubjectsFailed,
          importedMerit: rankValue
        };
      })
      .sort((first, second) => {
        const firstRank = numericValue(first.importedMerit);
        const secondRank = numericValue(second.importedMerit);
        if (firstRank && secondRank && firstRank !== secondRank) return firstRank - secondRank;
        if (firstRank && !secondRank) return -1;
        if (!firstRank && secondRank) return 1;
        return numericValue(second.totalMarks) - numericValue(first.totalMarks)
          || numericValue(second.average) - numericValue(first.average)
          || numericValue(second.gpa) - numericValue(first.gpa)
          || numericValue(first.studentRoll) - numericValue(second.studentRoll)
          || first.originalIndex - second.originalIndex;
      })
      .map((record, index) => ({
        ...record,
        roll: numericValue(record.importedMerit) > 0 ? record.importedMerit : index + 1,
        merit: numericValue(record.importedMerit) > 0 ? record.importedMerit : index + 1
      }));
    const records = rankedRecords.sort((first, second) => {
      const firstRoll = toEnglishDigits(first.studentRoll).trim();
      const secondRoll = toEnglishDigits(second.studentRoll).trim();
      const firstNumber = firstRoll && Number.isFinite(Number(firstRoll)) ? Number(firstRoll) : null;
      const secondNumber = secondRoll && Number.isFinite(Number(secondRoll)) ? Number(secondRoll) : null;
      const firstHasRoll = Boolean(firstRoll && firstRoll !== '-');
      const secondHasRoll = Boolean(secondRoll && secondRoll !== '-');
      if (firstNumber !== null && secondNumber !== null && firstNumber !== secondNumber) {
        return firstNumber - secondNumber;
      }
      if (firstHasRoll && !secondHasRoll) return -1;
      if (!firstHasRoll && secondHasRoll) return 1;
      if (firstHasRoll && secondHasRoll && firstRoll !== secondRoll) {
        return firstRoll.localeCompare(secondRoll, undefined, { numeric: true, sensitivity: 'base' });
      }
      return first.originalIndex - second.originalIndex;
    });

    return { ...sheet, records };
  }), [sheets]);

  const visibleSheets = selectedClass === 'all'
    ? classRows
    : classRows.filter((sheet) => sheet.className === selectedClass);
  const printSheets = printClass === 'all'
    ? classRows
    : classRows.filter((sheet) => sheet.className === printClass);
  const enabledColumns = columns.filter((column) => column.enabled);
  const previewSheet = visibleSheets[0];
  const displayExamName = examName || 'পরীক্ষা';
  const examNameForTitle = displayExamName.replace(/পরীক্ষা(?=\s|$)/, 'পরীক্ষার');
  const meritExamTitle = `${examNameForTitle} মেধাতালিকা${year ? ` - ${toBanglaDigits(year)}` : ''}`;
  const screenFontSizes = { sm: '10px', normal: '12px', big: '14px', extraBig: '16px' };
  const printFontSizes = { sm: '7pt', normal: '9pt', big: '11pt', extraBig: '13pt' };
  const pageMargins = printSettings.margins === 'institutional'
    ? '4.72cm 1.5cm 2.3cm'
    : '0.8in 0.5in';
  const classPageBreak = printSettings.separateClassPages ? 'page' : 'auto';

  const moveColumn = (index, direction) => {
    setColumns((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const toggleColumn = (key) => {
    setColumns((current) => current.map((column) =>
      column.key === key ? { ...column, enabled: !column.enabled } : column
    ));
  };

  const printList = (scope) => {
    if (!enabledColumns.length) return;
    setPrintClass(scope);
    window.setTimeout(() => {
      const startPrint = () => {
        const originalTitle = document.title;
        const scopeLabel = scope === 'all'
          ? 'সব-শ্রেণি'
          : (CLASS_LABELS[scope] || String(scope));
        const printTitle = [
          madrasaName,
          meritExamTitle,
          scopeLabel
        ]
          .filter(Boolean)
          .join('-')
          .replace(/[\\/:*?"<>|]+/g, '-')
          .replace(/\s+/g, ' ')
          .trim();

        document.title = printTitle;
        document.body.dataset.meritPrint = 'true';
        const cleanup = () => {
          delete document.body.dataset.meritPrint;
          document.title = originalTitle;
          window.removeEventListener('afterprint', cleanup);
        };
        window.addEventListener('afterprint', cleanup);
        window.print();
        window.setTimeout(cleanup, 1500);
      };

      if (document.fonts?.ready) {
        document.fonts.ready.then(startPrint);
      } else {
        startPrint();
      }
    }, 0);
  };

  const updatePrintSetting = (key, value) => {
    setPrintSettings((current) => ({ ...current, [key]: value }));
  };

  const renderValue = (record, key, index) => {
    const values = {
      serial: toBanglaDigits(index + 1),
      name: record.name,
      studentRoll: toBanglaDigits(record.studentRoll || '-'),
      nameEn: record.nameEn || '-',
      previousRoll: toBanglaDigits(record.previousRoll || '-'),
      roll: record.allSubjectsFailed && !printSettings.showMeritForAllFail
        ? '--'
        : toBanglaDigits(record.roll || '-'),
      id: toBanglaDigits(record.id || '-'),
      idEn: toEnglishDigits(record.id || '-'),
      totalMarks: record.totalMarks !== '' ? toBanglaDigits(record.totalMarks) : '-',
      average: record.average !== '' ? `${toBanglaDigits(record.average)}%` : '-',
      fullMarks: record.fullMarks !== '' ? toBanglaDigits(record.fullMarks) : '-',
      highestMark: record.highestMark !== '' ? toBanglaDigits(record.highestMark) : '-',
      totalGp: record.totalGp !== '' ? toBanglaDigits(record.totalGp) : '-',
      gpa: record.gpa !== '' ? toBanglaDigits(record.gpa) : '-',
      grade: record.grade || '-',
      merit: record.allSubjectsFailed && !printSettings.showMeritForAllFail
        ? '--'
        : toBanglaDigits(record.merit),
      status: formatStatus(record.status)
    };
    return values[key] ?? '-';
  };

  if (!isOpen) return null;

  return createPortal(
    <>
      <style>{`
        @page { size: A4 ${printSettings.orientation}; margin: ${pageMargins}; }
        @media print {
          body[data-merit-print] > * { display: none !important; }
          body[data-merit-print] #merit-print-root,
          body[data-merit-print] #merit-print-root * { visibility: visible !important; }
          body[data-merit-print] #merit-print-root {
            display: block !important;
            position: absolute !important;
            inset: 0 !important;
            width: 100% !important;
            background: #fff !important;
          }
          #merit-modal-ui { display: none !important; }
          .merit-print-page {
            display: block !important;
            width: 100%;
            min-height: ${printSettings.orientation === 'portrait' ? '185mm' : '125mm'};
            color: #000 !important;
            background: #fff !important;
            font-family: 'Hind Siliguri', sans-serif !important;
            page-break-after: ${classPageBreak};
            break-after: ${classPageBreak};
          }
          .merit-print-page:last-child { page-break-after: auto; break-after: auto; }
          .merit-print-page table { width: 100%; border-collapse: collapse; table-layout: auto; }
          .merit-print-page th, .merit-print-page td {
            border: 1px solid #222 !important;
            color: #000 !important;
            background: #fff !important;
            padding: 5px 4px !important;
            font-size: ${printFontSizes[printSettings.textSize]} !important;
            text-align: center;
          }
          .merit-print-page th { font-weight: 700 !important; }
          .merit-print-page td[data-column="name"] { text-align: left; padding-left: 7px !important; }
          .merit-print-page td { font-weight: 700 !important; }
          .merit-print-page td[data-numeric="true"] { font-weight: 700 !important; font-variant-numeric: lining-nums; }
          .merit-print-page td[data-column="idEn"] { font-family: Arial, sans-serif !important; }
          .merit-print-header,
          .merit-print-school,
          .merit-print-exam,
          .merit-print-class {
            font-family: 'Hind Siliguri', sans-serif !important;
          }
          .merit-print-header { text-align: center; margin-bottom: 12px; }
          .merit-print-school { font-size: 19pt; font-weight: 900; }
          .merit-print-exam { margin-top: 3px; font-size: 13pt; font-weight: 700; }
          .merit-print-class { margin-top: 2px; font-size: 12pt; font-weight: 700; }
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        }
      `}</style>

      <div
        id="merit-modal-ui"
        className="fixed inset-0 z-[100000] flex items-center justify-center bg-slate-950/70 p-2 backdrop-blur-sm sm:p-5"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="merit-modal-title"
          className="flex max-h-[96vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/60 bg-slate-100 shadow-2xl sm:rounded-[28px]"
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6 sm:py-4">
            <div className="min-w-0">
              <p className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500">Academic merit report</p>
              <h2 id="merit-modal-title" className="truncate text-base font-black text-slate-900 sm:text-xl">
                মেধাতালিকা তৈরি করুন
              </h2>
              <p className="truncate text-[11px] font-semibold text-slate-500 sm:text-xs">{meritExamTitle}</p>
            </div>
            <button type="button" aria-label="বন্ধ করুন" onClick={onClose} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600 transition hover:bg-slate-200">
              <X size={19} />
            </button>
          </div>

          <div className="grid min-h-0 flex-1 overflow-hidden lg:grid-cols-[300px_minmax(0,1fr)]">
            <aside className="max-h-[34vh] overflow-y-auto border-b border-slate-200 bg-white p-3 sm:p-4 lg:max-h-none lg:border-b-0 lg:border-r">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-black text-slate-800">প্রিন্ট সেটিংস</h3>
                <button type="button" onClick={() => setShowSettings((value) => !value)} className="flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[10px] font-bold text-slate-700 hover:bg-slate-200">
                  <Settings2 size={13} /> কলাম
                  <ChevronDown className={`h-3 w-3 transition-transform ${showSettings ? 'rotate-180' : ''}`} />
                </button>
              </div>

              <label className="mb-3 block text-[10px] font-bold text-slate-500">
                কোন তালিকা দেখবেন
                <select
                  value={selectedClass}
                  onChange={(event) => setSelectedClass(event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-slate-500"
                >
                  <option value="all">সব শ্রেণি · একসাথে</option>
                  {classRows.map((sheet) => (
                    <option key={sheet.sheetName} value={sheet.className}>{CLASS_LABELS[sheet.className] || sheet.className}</option>
                  ))}
                </select>
              </label>

              <div className="mb-3 grid grid-cols-2 gap-2">
                <label className="text-[10px] font-bold text-slate-500">
                  পেজের দিক
                  <select
                    value={printSettings.orientation}
                    onChange={(event) => updatePrintSetting('orientation', event.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2.5 text-[11px] font-bold text-slate-800 outline-none focus:border-slate-500"
                  >
                    <option value="portrait">Portrait</option>
                    <option value="landscape">Landscape</option>
                  </select>
                </label>
                <label className="text-[10px] font-bold text-slate-500">
                  পেজ মার্জিন
                  <select
                    value={printSettings.margins}
                    onChange={(event) => updatePrintSetting('margins', event.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2.5 text-[10px] font-bold text-slate-800 outline-none focus:border-slate-500"
                  >
                    <option value="institutional">প্রতিষ্ঠানিক</option>
                    <option value="compact">কম মার্জিন</option>
                  </select>
                </label>
              </div>
              <label className="mb-3 flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[10px] font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={printSettings.separateClassPages}
                  onChange={(event) => updatePrintSetting('separateClassPages', event.target.checked)}
                  className="accent-slate-800"
                />
                প্রতিটি শ্রেণি নতুন পৃষ্ঠায়
              </label>
              <p className="mb-1 text-[10px] font-bold text-slate-500">সব বিষয়ে ফেল করলে</p>
              <label className="mb-3 flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[10px] font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={printSettings.showMeritForAllFail}
                  onChange={(event) => updatePrintSetting('showMeritForAllFail', event.target.checked)}
                  className="accent-slate-800"
                />
                বর্তমান রোল (মেধাক্রম) দেখান
              </label>
              <label className="mb-3 block text-[10px] font-bold text-slate-500">
                লেখার আকার
                <select
                  value={printSettings.textSize}
                  onChange={(event) => updatePrintSetting('textSize', event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-slate-500"
                >
                  <option value="sm">ছোট · SM</option>
                  <option value="normal">স্বাভাবিক · Normal</option>
                  <option value="big">বড় · Big</option>
                  <option value="extraBig">অনেক বড় · Extra big</option>
                </select>
              </label>

              {showSettings && (
                <div className="max-h-52 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2 lg:max-h-[45vh]">
                  <p className="px-1 pb-1 text-[9px] font-semibold text-slate-500">চেক করে কলাম দেখান; ↑ ↓ দিয়ে ক্রম সাজান</p>
                  {columns.map((column, index) => (
                    <div key={column.key} className="flex items-center gap-1 rounded-lg bg-white px-2 py-1.5">
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-[10px] font-bold text-slate-700">
                        <input type="checkbox" checked={column.enabled} onChange={() => toggleColumn(column.key)} className="accent-slate-800" />
                        <span className="truncate">{column.label}</span>
                      </label>
                      <button type="button" disabled={index === 0} onClick={() => moveColumn(index, -1)} aria-label={`${column.label} উপরে নিন`} className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30">
                        <ArrowUp size={13} />
                      </button>
                      <button type="button" disabled={index === columns.length - 1} onClick={() => moveColumn(index, 1)} aria-label={`${column.label} নিচে নিন`} className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30">
                        <ArrowDown size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-3 flex gap-2">
                <button type="button" disabled={!enabledColumns.length || loading || !classRows.length} onClick={() => printList('all')} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2.5 text-[10px] font-extrabold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40">
                  <Printer size={14} /> সব শ্রেণি প্রিন্ট
                </button>
                <button type="button" disabled={!enabledColumns.length || loading || !previewSheet} onClick={() => printList(previewSheet?.className)} className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-[10px] font-extrabold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40">
                  <Printer size={14} /> একটি
                </button>
              </div>
              <p className="mt-2 text-[9px] leading-relaxed text-slate-400">সাদা-কালো A4 · পেজ ও কলাম সেটিংস এই ডিভাইসে সংরক্ষিত</p>
            </aside>

            <main className="min-h-0 flex-1 overflow-auto p-3 sm:p-5">
              {loading ? (
                <div className="flex min-h-48 items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white text-sm font-bold text-slate-600">
                  <Loader2 className="animate-spin" size={20} /> ফলাফল প্রস্তুত হচ্ছে...
                </div>
              ) : previewSheet ? (
                <div className="mx-auto max-w-5xl bg-white p-3 shadow-sm sm:p-6">
                  <div className="mb-4 border-b-2 border-slate-900 pb-3 text-center text-slate-950">
                    <h3 className="text-lg font-black sm:text-2xl">{madrasaName}</h3>
                    <p className="mt-1 text-sm font-bold">{meritExamTitle}</p>
                    <p className="text-sm font-bold">{PRINT_CLASS_LABELS[previewSheet.className] || previewSheet.className}</p>
                  </div>
                  <div className="overflow-x-auto">
                    <table
                      className="w-full min-w-[640px] border-collapse text-slate-900"
                      style={{
                        fontFamily: "'Hind Siliguri','Noto Sans Bengali',sans-serif",
                        fontSize: screenFontSizes[printSettings.textSize]
                      }}
                    >
                      <thead>
                        <tr>{enabledColumns.map((column) => <th key={column.key} className="border border-slate-500 bg-slate-100 px-2 py-2 font-black">{column.label}</th>)}</tr>
                      </thead>
                      <tbody>
                        {previewSheet.records.map((record, index) => (
                          <tr key={`${record.id || record.studentRoll}-${index}`} className="odd:bg-white even:bg-slate-50">
                            {enabledColumns.map((column) => (
                              <td
                                key={column.key}
                                data-column={column.key}
                                data-numeric={NUMERIC_COLUMN_KEYS.has(column.key)}
                                className={`border border-slate-400 px-2 py-1.5 font-bold ${column.key === 'name' ? 'pl-2 text-left' : 'text-center'} ${NUMERIC_COLUMN_KEYS.has(column.key) ? 'tabular-nums' : ''}`}
                                style={NUMERIC_COLUMN_KEYS.has(column.key) ? { fontWeight: 700 } : undefined}
                              >
                                {renderValue(record, column.key, index)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!previewSheet.records.length && <p className="py-8 text-center text-xs font-semibold text-slate-500">এই শ্রেণির কোনো শিক্ষার্থীর ফলাফল পাওয়া যায়নি।</p>}
                  </div>
                </div>
              ) : (
                <div className="flex min-h-48 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white text-sm font-bold text-slate-500">
                  কোনো শ্রেণির রেজাল্ট পাওয়া যায়নি।
                </div>
              )}
            </main>
          </div>
        </div>
      </div>

      <div id="merit-print-root" className="hidden">
        {printSheets.map((sheet) => (
          <section key={sheet.sheetName} className="merit-print-page">
            <header className="merit-print-header">
              <div className="merit-print-school">{madrasaName}</div>
              <div className="merit-print-exam">{meritExamTitle}</div>
              <div className="merit-print-class">{PRINT_CLASS_LABELS[sheet.className] || sheet.className}</div>
            </header>
            <table>
              <thead>
                <tr>{enabledColumns.map((column) => <th key={column.key}>{column.label}</th>)}</tr>
              </thead>
              <tbody>
                {sheet.records.map((record, index) => (
                  <tr key={`${record.id || record.studentRoll}-${index}`}>
                    {enabledColumns.map((column) => (
                      <td
                        key={column.key}
                        data-column={column.key}
                        data-numeric={NUMERIC_COLUMN_KEYS.has(column.key)}
                      >
                        {renderValue(record, column.key, index)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {!sheet.records.length && <p style={{ textAlign: 'center' }}>কোনো ফলাফল পাওয়া যায়নি</p>}
          </section>
        ))}
      </div>
    </>,
    document.body
  );
}
