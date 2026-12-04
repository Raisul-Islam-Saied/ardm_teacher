import { useEffect, useMemo, useState } from 'react';
import { Banknote, Loader2, Printer } from 'lucide-react';
import { teacherPortalApi } from '../services/studentApiService';

const MONTHS_BN = [
    { val: 1, label: 'জানুয়ারি' },
    { val: 2, label: 'ফেব্রুয়ারি' },
    { val: 3, label: 'মার্চ' },
    { val: 4, label: 'এপ্রিল' },
    { val: 5, label: 'মে' },
    { val: 6, label: 'জুন' },
    { val: 7, label: 'জুলাই' },
    { val: 8, label: 'আগস্ট' },
    { val: 9, label: 'সেপ্টেম্বর' },
    { val: 10, label: 'অক্টোবর' },
    { val: 11, label: 'নভেম্বর' },
    { val: 12, label: 'ডিসেম্বর' }
];

const MONTHS_EN = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
];

const formatBDT = (amount) =>
    new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 0 }).format(Number(amount || 0));

const formatNumber = (value) =>
    (Number(value) || 0).toLocaleString('en-IN');

const numberToWordsEnglish = (value) => {
    const number = Math.round(Number(value) || 0);
    if (number === 0) return 'Zero';
    const belowTwenty = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const threeDigits = (part) => {
        const words = [];
        if (part >= 100) {
            words.push(`${belowTwenty[Math.floor(part / 100)]} Hundred`);
            part %= 100;
        }
        if (part >= 20) {
            words.push(tens[Math.floor(part / 10)]);
            part %= 10;
        }
        if (part > 0) words.push(belowTwenty[part]);
        return words.join(' ');
    };
    let remaining = Math.max(0, number);
    const groups = [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand'], [1, '']];
    const words = [];
    groups.forEach(([divisor, label]) => {
        const group = Math.floor(remaining / divisor);
        if (group > 0) {
            words.push(`${threeDigits(group)}${label ? ` ${label}` : ''}`);
            remaining %= divisor;
        }
    });
    return words.join(' ');
};

const getApiErrorMessage = (error) =>
    error?.response?.data?.message || error?.message || 'বেতন হিস্ট্রি লোড করা যায়নি।';

function extractSalarySheets(response) {
    if (Array.isArray(response)) return response;
    return response?.sheets || response?.salaries || response?.records || [];
}

function belongsToTeacher(salary, teacherId, teacherCode) {
    const populatedTeacher = salary.teacherId && typeof salary.teacherId === 'object'
        ? salary.teacherId
        : salary.teacher && typeof salary.teacher === 'object'
            ? salary.teacher
            : null;
    const salaryTeacherId = String(populatedTeacher?._id || salary.teacherId || salary.teacher || '');
    const salaryTeacherCode = String(salary.teacherCode || populatedTeacher?.teacherCode || '');

    return Boolean(
        (teacherId && salaryTeacherId === teacherId)
        || (teacherCode && salaryTeacherCode === teacherCode)
    );
}

export default function TeacherSalaryHistoryPanel({ teacherId, teacherCode, viewerId }) {
    const targetTeacherId = String(teacherId || viewerId || '');
    const targetTeacherCode = String(teacherCode || '');
    const [salaryList, setSalaryList] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState('');
    const now = new Date();
    const [selectedMonth, setSelectedMonth] = useState(String(now.getMonth() + 1).padStart(2, '0'));
    const [selectedYear, setSelectedYear] = useState(String(now.getFullYear()));

    useEffect(() => {
        let active = true;
        setIsLoading(true);
        setError('');

        teacherPortalApi
            .getMySalaryHistory(teacherId ? { teacherId } : {})
            .then((response) => {
                if (!active) return;
                const sheets = extractSalarySheets(response);
                setSalaryList(sheets.filter((salary) => (
                    belongsToTeacher(salary, targetTeacherId, targetTeacherCode)
                )));
            })
            .catch((requestError) => {
                if (active) {
                    setSalaryList([]);
                    setError(getApiErrorMessage(requestError));
                }
            })
            .finally(() => {
                if (active) setIsLoading(false);
            });

        return () => {
            active = false;
        };
    }, [teacherId, targetTeacherCode, targetTeacherId]);

    const sortedSalaryList = useMemo(() => (
        [...salaryList].sort((a, b) => (
            (Number(b.year) - Number(a.year)) ||
            (Number(b.month) - Number(a.month))
        ))
    ), [salaryList]);

    useEffect(() => {
        if (!sortedSalaryList.length) return;
        const latest = sortedSalaryList[0];
        if (!salaryList.some((salary) => (
            String(salary.month).padStart(2, '0') === selectedMonth &&
            String(salary.year) === selectedYear
        ))) {
            setSelectedMonth(String(latest.month).padStart(2, '0'));
            setSelectedYear(String(latest.year));
        }
    }, [sortedSalaryList, salaryList, selectedMonth, selectedYear]);

    const selectedSalary = sortedSalaryList.find((salary) => (
        String(salary.month).padStart(2, '0') === selectedMonth &&
        String(salary.year) === selectedYear
    ));
    const availableYears = [...new Set(sortedSalaryList.map((salary) => String(salary.year)))].sort((a, b) => Number(b) - Number(a));
    const monthName = MONTHS_EN[Number(selectedMonth) - 1] || selectedMonth;

    const preparedOn = selectedSalary?.preparedOn
        || selectedSalary?.generatedAt
        || selectedSalary?.createdAt
        || '';
    const preparedDate = preparedOn
        ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Dhaka' }).format(new Date(preparedOn))
        : '';

    const sheetRows = selectedSalary ? (() => {
        const attendance = selectedSalary.attendanceBreakdown || {};
        const basicSalary = Number(selectedSalary.basicSalarySnapshot) || 0;
        const perDaySalary = Number(selectedSalary.perDaySalary) || 0;
        const daysDivisor = basicSalary > 0 && perDaySalary > 0
            ? Math.max(1, Math.round(basicSalary / perDaySalary))
            : 30;
        const deductibleDays = Number(
            selectedSalary.manualDeductibleDays ?? attendance.totalDeductibleDays
        ) || 0;
        const deduction = Math.round(deductibleDays * basicSalary / daysDivisor);
        const bonus = Number(selectedSalary.bonusAmount) || 0;
        const adjustment = Number(selectedSalary.customAdjustment?.amount) || 0;
        const loan = Number(selectedSalary.loanDeduction?.installmentAmount) || 0;
        const extraAllowance = Number(selectedSalary.extraAllowance) || 0;
        const extraDeduction = Number(selectedSalary.extraDeduction) || 0;
        const activeDays = selectedSalary.proRataInfo?.activeDaysInMonth == null
            ? daysDivisor
            : Number(selectedSalary.proRataInfo.activeDaysInMonth);
        const effectiveBasic = selectedSalary.proRataInfo?.isProRated
            ? Math.round((basicSalary / daysDivisor) * Math.max(0, activeDays))
            : basicSalary;
        const netPayable = Math.max(0, Math.round(
            effectiveBasic - deduction - loan + bonus + adjustment + extraAllowance - extraDeduction
        ));
        return [{ basicSalary, deductibleDays, deduction, bonus, adjustment, netPayable }];
    })() : [];

    const selectedRow = sheetRows[0];
    const handlePrint = () => window.print();

    return (
        <div className="space-y-4">
            <style>{`
                .teacher-salary-sheet {
                    width: 100%;
                    max-width: 1024px;
                    margin: 0 auto;
                    color: #111827;
                    font-family: Inter, Arial, sans-serif;
                }
                .salary-sheet-header h2 {
                    margin: 0;
                    font-size: 28px;
                    font-weight: 800;
                    letter-spacing: .02em;
                }
                .salary-sheet-header p {
                    margin: 4px 0 22px;
                    color: #4b5563;
                    font-size: 14px;
                }
                .salary-sheet-title {
                    margin-bottom: 10px;
                }
                .salary-sheet-title h3 {
                    display: inline-block;
                    margin: 0;
                    padding-bottom: 4px;
                    border-bottom: 2px solid #000;
                    font-size: 18px;
                    font-weight: 800;
                    text-transform: uppercase;
                }
                .teacher-monthly-salary-table {
                    width: 100%;
                    border-collapse: collapse;
                    table-layout: fixed;
                }
                .teacher-monthly-salary-table th,
                .teacher-monthly-salary-table td {
                    border: 1px solid #1f2937;
                    padding: 8px 10px;
                    color: #111827;
                    font-size: 16px;
                }
                .teacher-monthly-salary-table th {
                    background: #f3f4f6;
                    font-weight: 800;
                    text-align: center;
                }
                .teacher-monthly-salary-table .sl-col { width: 6%; }
                .teacher-monthly-salary-table .name-col { width: 27%; text-align: left; }
                .designation-sub {
                    display: block;
                    color: #4b5563;
                    font-size: 12px;
                    font-weight: 400;
                }
                .signature-col { display: none; }
                .salary-sheet-footer {
                    margin-top: 16px;
                    padding-right: 16px;
                    color: #374151;
                    font-size: 14px;
                    line-height: 1.8;
                }
                .deduction-total { color: #dc2626; border-bottom: 1px solid #9ca3af; }
                .net-total { margin-top: 12px; color: #000; font-size: 18px; font-weight: 800; }
                .bonus-total { color: #16a34a; }
                .adjust-plus { color: #2563eb; }
                .adjust-minus { color: #ea580c; }
                .words-total, .prepared-total { font-size: 12px; }
                .salary-signatures {
                    display: none;
                    justify-content: space-between;
                    margin-top: 90px;
                    text-align: center;
                    font-size: 13px;
                    font-weight: 800;
                }
                .salary-signatures div { width: 28%; }
                .salary-signatures span {
                    display: block;
                    width: 100%;
                    border-top: 1px solid #000;
                    margin-bottom: 4px;
                }
                .salary-signatures p { margin: 0; font-size: 11px; font-weight: 400; }
                @page { size: A4 portrait; margin: 12mm 15mm; }
                @media print {
                    body * { visibility: hidden !important; }
                    #salary-print-root, #salary-print-root * { visibility: visible !important; }
                    #salary-print-root {
                        position: absolute;
                        top: 0;
                        left: 0;
                        width: 100% !important;
                        max-width: none !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        border: 0 !important;
                        border-radius: 0 !important;
                        box-shadow: none !important;
                    }
                    .no-print { display: none !important; }
                    .teacher-monthly-salary-table th { background: transparent !important; }
                    .teacher-monthly-salary-table th,
                    .teacher-monthly-salary-table td { border-color: #000 !important; font-size: 14px !important; }
                    .salary-sheet-header h2 { font-size: 24px; }
                    .salary-signatures { display: flex !important; }
                    .signature-col { display: table-cell !important; }
                }
            `}</style>
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm lg:rounded-3xl lg:p-5">
                <div>
                    <h3 className="flex items-center gap-2 text-sm font-black text-slate-800 lg:text-base">
                        <Banknote size={18} className="text-emerald-600" />
                        বেতন ও পেরোল হিস্ট্রি (Salary History)
                    </h3>
                    <p className="mt-0.5 text-[11px] font-bold text-slate-400">
                        প্রতি মাসের মূল বেতন, কর্তন ও নিট প্রাপ্য বেতনের হিসাব
                    </p>
                </div>
                <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-black text-slate-600">
                    মোট {salaryList.length} মাস
                </span>
            </div>

            {isLoading ? (
                <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200/70 bg-white p-14 text-slate-400">
                    <Loader2 className="mb-3 animate-spin text-blue-600" size={32} />
                    <span className="text-xs font-bold">বেতন হিস্ট্রি লোড হচ্ছে...</span>
                </div>
            ) : salaryList.length === 0 ? (
                <div className="rounded-3xl border border-slate-200/70 bg-white p-12 text-center">
                    {error ? (
                        <p role="alert" className="text-xs font-bold text-red-600">{error}</p>
                    ) : (
                        <p className="text-xs font-bold text-slate-400">এখনো কোনো বেতন শিট তৈরি হয়নি</p>
                    )}
                </div>
            ) : (
                <>
                    {selectedSalary && selectedRow && (
                        <div id="salary-print-root" className="teacher-salary-sheet rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:p-6">
                            <div className="salary-sheet-controls no-print mb-4 flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-2">
                                    <label className="text-xs font-bold text-slate-600">Month:</label>
                                    <select
                                        value={selectedMonth}
                                        onChange={(event) => setSelectedMonth(event.target.value)}
                                        className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-bold"
                                    >
                                        {MONTHS_BN.map((month) => (
                                            <option key={month.val} value={String(month.val).padStart(2, '0')}>{month.label}</option>
                                        ))}
                                    </select>
                                    <label className="text-xs font-bold text-slate-600">Year:</label>
                                    <select
                                        value={selectedYear}
                                        onChange={(event) => setSelectedYear(event.target.value)}
                                        className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-bold"
                                    >
                                        {(availableYears.length ? availableYears : [selectedYear]).map((year) => (
                                            <option key={year} value={year}>{year}</option>
                                        ))}
                                    </select>
                                </div>
                                <button
                                    type="button"
                                    onClick={handlePrint}
                                    className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-black text-white"
                                >
                                    <Printer size={15} /> প্রিন্ট
                                </button>
                            </div>

                            <div className="salary-sheet-header text-center">
                                <h2>Abdur Razzak Dakhil Madrasa</h2>
                                <p>Sarafbhata, Rangunia, Chattogram.</p>
                            </div>
                            <div className="salary-sheet-title text-center">
                                <h3>Salary Statement of {monthName} - {selectedYear}</h3>
                            </div>

                            <table className="teacher-monthly-salary-table">
                                <thead>
                                    <tr>
                                        <th className="sl-col">Sl.</th>
                                        <th className="name-col">Name of Employee</th>
                                        <th>Salary</th>
                                        <th>Absent</th>
                                        <th>Deduction</th>
                                        {selectedRow.bonus > 0 && <th>Bonus</th>}
                                        {selectedRow.adjustment !== 0 && <th>Adjust</th>}
                                        <th>Total</th>
                                        <th className="signature-col">Signature</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr>
                                        <td className="text-center">1</td>
                                        <td className="name-col">
                                            {selectedSalary.teacherId?.fullNameEng || selectedSalary.teacherId?.fullNameBng || ''}
                                            <span className="designation-sub">
                                                {selectedSalary.teacherId?.designationEng || selectedSalary.teacherId?.designation || ''}
                                            </span>
                                        </td>
                                        <td className="text-right">{formatNumber(selectedRow.basicSalary)}</td>
                                        <td className="text-center">{formatNumber(selectedRow.deductibleDays)}</td>
                                        <td className="text-right">{formatNumber(selectedRow.deduction)}</td>
                                        {selectedRow.bonus > 0 && <td className="text-right">{formatNumber(selectedRow.bonus)}</td>}
                                        {selectedRow.adjustment !== 0 && (
                                            <td className="text-right">{selectedRow.adjustment > 0 ? '+' : ''}{formatNumber(selectedRow.adjustment)}</td>
                                        )}
                                        <td className="text-right font-black">{formatNumber(selectedRow.netPayable)}</td>
                                        <td className="signature-col" />
                                    </tr>
                                </tbody>
                            </table>

                            <div className="salary-sheet-footer">
                                <div className="text-right">
                                    <div>Total Basic : <strong>{formatNumber(selectedRow.basicSalary)}</strong>/=</div>
                                    {selectedRow.bonus > 0 && (
                                        <div className="bonus-total">Total Bonus : <strong>+{formatNumber(selectedRow.bonus)}</strong>/=</div>
                                    )}
                                    {selectedRow.adjustment > 0 && (
                                        <div className="adjust-plus">Total Adjust (+) : <strong>+{formatNumber(selectedRow.adjustment)}</strong>/=</div>
                                    )}
                                    {selectedRow.adjustment < 0 && (
                                        <div className="adjust-minus">Total Adjust (-) : <strong>{formatNumber(selectedRow.adjustment)}</strong>/=</div>
                                    )}
                                    <div className="deduction-total">Total Deduction : <strong>{formatNumber(selectedRow.deduction)}</strong>/=</div>
                                    <div className="net-total">Net Payable Amount : <strong>{formatNumber(selectedRow.netPayable)}</strong>/=</div>
                                    <div className="words-total">In Words: {numberToWordsEnglish(selectedRow.netPayable)} Taka Only</div>
                                    {preparedDate && <div className="prepared-total">Prepared on: {preparedDate}</div>}
                                </div>
                                <div className="salary-signatures">
                                    <div><span />Prepared By<p>(Signature &amp; Date)</p></div>
                                    <div><span />Date of Payment</div>
                                    <div><span />Superintendent<p>(Signature &amp; Seal)</p></div>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:gap-4">
                    {salaryList.map((salary, index) => {
                        const monthName = MONTHS_BN.find((month) => month.val === Number(salary.month))?.label || salary.month;
                        const basic = Number(salary.basicSalarySnapshot) || 0;
                        const effectiveBasic = Number(salary.proRataInfo?.effectiveBasicSalary ?? basic);
                        const attendanceDeduction = Number(salary.leaveAndAbsentDeductionAmount) || 0;
                        const loanDeduction = Number(salary.loanDeduction?.installmentAmount) || 0;
                        const extraDeduction = Number(salary.extraDeduction) || 0;
                        const adjustment = Number(salary.customAdjustment?.amount) || 0;
                        const totalDeduction = attendanceDeduction + loanDeduction + extraDeduction + Math.max(0, -adjustment);
                        const netPayable = Number(salary.netPayableSalary) || 0;

                        return (
                            <article
                                key={salary._id || index}
                                className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:border-emerald-300 lg:rounded-3xl lg:p-5"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <p className="text-base font-black text-slate-800">
                                            {monthName} {salary.year || ''}
                                        </p>
                                        <p className="mt-0.5 text-[11px] font-bold text-slate-400">
                                            {salary.proRataInfo?.isProRated ? 'কার্যকর মূল বেতন' : 'মূল বেতন'}: ৳{formatBDT(effectiveBasic)}
                                        </p>
                                    </div>
                                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-black text-emerald-700">
                                        বেতন শিট
                                    </span>
                                </div>

                                <div className="space-y-2 border-t border-slate-100 pt-3 text-xs">
                                    <div className="flex items-center justify-between gap-3">
                                        <span className="font-bold text-slate-500">হাজিরা/ছুটি কর্তন</span>
                                        <span className="font-black text-red-600">− ৳ {formatBDT(attendanceDeduction)}</span>
                                    </div>
                                    {!!loanDeduction && (
                                        <div className="flex items-center justify-between gap-3">
                                            <span className="font-bold text-slate-500">লোন/অগ্রিম কর্তন</span>
                                            <span className="font-black text-red-600">− ৳ {formatBDT(loanDeduction)}</span>
                                        </div>
                                    )}
                                    {!!extraDeduction && (
                                        <div className="flex items-center justify-between gap-3">
                                            <span className="font-bold text-slate-500">অতিরিক্ত কর্তন</span>
                                            <span className="font-black text-red-600">− ৳ {formatBDT(extraDeduction)}</span>
                                        </div>
                                    )}
                                    {!!salary.bonusAmount && (
                                        <div className="flex items-center justify-between gap-3">
                                            <span className="font-bold text-slate-500">{salary.bonusTitle || 'বোনাস'}</span>
                                            <span className="font-black text-emerald-700">+ ৳ {formatBDT(salary.bonusAmount)}</span>
                                        </div>
                                    )}
                                    {!!adjustment && (
                                        <div className="flex items-center justify-between gap-3">
                                            <span className="font-bold text-slate-500">সমন্বয়</span>
                                            <span className={`font-black ${adjustment > 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                                                {adjustment > 0 ? '+' : '−'} ৳ {formatBDT(Math.abs(adjustment))}
                                            </span>
                                        </div>
                                    )}
                                    {!!salary.extraAllowance && (
                                        <div className="flex items-center justify-between gap-3">
                                            <span className="font-bold text-slate-500">অতিরিক্ত ভাতা</span>
                                            <span className="font-black text-emerald-700">+ ৳ {formatBDT(salary.extraAllowance)}</span>
                                        </div>
                                    )}
                                    <div className="flex items-center justify-between gap-3 border-t border-dashed border-slate-100 pt-1">
                                        <span className="font-black text-slate-600">মোট কর্তন</span>
                                        <span className="font-black text-red-700">৳ {formatBDT(totalDeduction)}</span>
                                    </div>
                                </div>

                                <div className="-mx-2 flex items-center justify-between rounded-xl border-t border-slate-100 bg-emerald-50/50 px-3 py-2.5 text-xs">
                                    <span className="font-black text-slate-700">নিট প্রাপ্য বেতন:</span>
                                    <span className="text-lg font-black text-emerald-700">৳ {formatBDT(netPayable)}</span>
                                </div>
                            </article>
                        );
                    })}
                </div>
                </>
            )}
        </div>
    );
}
