/**
 * ARDM Enterprise Attendance Print Engine (A4 Landscape · Pure English · Color Coded)
 * Supports:
 *  1. DAILY_REGISTER          (Single Class / Class Range / Whole Madrasah — 1 class per page)
 *  2. MONTHLY_REGISTER        (Single Class / Class Range / Whole Madrasah — 31-day matrix, 1 class per page)
 *  3. YEARLY_CLASS_SUMMARY    (Single Class — 12-Month Matrix Jan..Dec on A4 Landscape)
 *  4. YEARLY_CLASS_DETAILED   (Single Class — 12-Page Month-by-Month 31-Day Register)
 *  5. STUDENT_MONTHLY         (Individual Student — Detailed Monthly Attendance Transcript)
 *  6. STUDENT_YEARLY          (Individual Student — 12x31 Full-Year Attendance Matrix on 1 A4 Page)
 *  7. SUMMARY_REPORT          (Institutional Class-wise Summary — Day / Month / Range / Full Year)
 */

import { CLASS_ORDER } from '../../config/systemConfig';

export const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export const MONTHS_SHORT_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

const CLASS_BN_TO_EN = {
  'প্লে': 'Play',
  'নার্সারি': 'Nursery',
  'শিশু': 'Shishu',
  'প্রথম': 'Class 1',
  '১ম': 'Class 1',
  'দ্বিতীয়': 'Class 2',
  'দ্বিতীয়': 'Class 2',
  '২য়': 'Class 2',
  '২য়': 'Class 2',
  'তৃতীয়': 'Class 3',
  'তৃতীয়': 'Class 3',
  '৩য়': 'Class 3',
  '৩য়': 'Class 3',
  'চতুর্থ': 'Class 4',
  '৪র্থ': 'Class 4',
  'পঞ্চম': 'Class 5',
  '৫ম': 'Class 5',
  'ষষ্ঠ': 'Class 6',
  '৬ষ্ঠ': 'Class 6',
  'সপ্তম': 'Class 7',
  '৭ম': 'Class 7',
  'অষ্টম': 'Class 8',
  '৮ম': 'Class 8',
  'নবম': 'Class 9',
  '৯ম': 'Class 9',
  'দশম': 'Class 10',
  '১০ম': 'Class 10'
};

export const normalizeClassBn = (val) =>
  String(val || '').replace(/\u09DF/g, '\u09AF\u09BC').trim();

export const getClassEnName = (classBn, fallbackEn = '') => {
  if (fallbackEn && /^[A-Za-z0-9\s\-()]+$/.test(String(fallbackEn).trim())) {
    return String(fallbackEn).trim();
  }
  const normalized = normalizeClassBn(classBn);
  return CLASS_BN_TO_EN[normalized] || CLASS_BN_TO_EN[String(classBn || '').trim()] || fallbackEn || normalized || 'Unassigned';
};

export const getClassSortWeight = (classBn, classOrder) => {
  if (Number.isFinite(Number(classOrder)) && Number(classOrder) > 0) return Number(classOrder);
  const normalized = normalizeClassBn(classBn);
  const keys = Object.keys(CLASS_ORDER || {});
  const idx = keys.findIndex((k) => normalizeClassBn(k) === normalized);
  return idx >= 0 ? idx + 1 : 999;
};

export const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const getStudentDisplayName = (student) => {
  const eng = String(student?.fullNameEng || '').trim();
  if (eng) return eng;
  return String(student?.fullNameBng || 'Unnamed Student').trim();
};

export const formatPunchTimeEn = (iso) => {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleTimeString('en-US', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  } catch {
    return '-';
  }
};

export const formatDateEn = (isoDate) => {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(String(isoDate))) return String(isoDate || '-');
  const [y, m, d] = String(isoDate).split('-').map(Number);
  return `${String(d).padStart(2, '0')} ${MONTHS_SHORT_EN[m - 1] || m} ${y}`;
};

export const statusToCode = (status) => {
  switch (status) {
    case 'Present':
      return 'P';
    case 'Absent':
      return 'A';
    case 'Holiday':
      return 'H';
    case 'Closed':
      return 'C';
    default:
      return '-';
  }
};

const getGeneratedStamp = () => {
  const now = new Date();
  return now.toLocaleString('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
};

const getDocumentRef = (prefix = 'ATT') => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = String(now.getTime()).slice(-4);
  return `ARDM-${prefix}-${y}${m}${d}-${rand}`;
};

const sortStudentsByRoll = (students = []) =>
  [...students].sort((a, b) => {
    const rollA = Number(a.roll) || 9999;
    const rollB = Number(b.roll) || 9999;
    if (rollA !== rollB) return rollA - rollB;
    return String(a.studentCode || '').localeCompare(String(b.studentCode || ''));
  });

const groupRecordsByClass = (records = []) => {
  const map = new Map();
  records.forEach((rec) => {
    const key = normalizeClassBn(rec.classBn) || 'Unassigned';
    if (!map.has(key)) {
      map.set(key, {
        classBn: key,
        classEn: getClassEnName(key, rec.classEn),
        weight: getClassSortWeight(key, rec.classOrder),
        students: []
      });
    }
    map.get(key).students.push(rec);
  });

  return Array.from(map.values())
    .sort((a, b) => a.weight - b.weight || a.classEn.localeCompare(b.classEn))
    .map((group) => ({
      ...group,
      students: sortStudentsByRoll(group.students)
    }));
};

/* ============================================================================
   BASE A4 LANDSCAPE PRINT STYLESHEET (CENTERED HEADER · COLOR CODED · BOTTOM SIGN)
============================================================================ */
const buildBaseStyles = () => `
  @page {
    size: A4 landscape;
    margin: 7mm 8mm;
  }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  html, body {
    margin: 0;
    padding: 0;
    background: #ffffff;
    color: #0f172a;
    font-family: "Inter", "Segoe UI", Arial, Helvetica, sans-serif;
    font-size: 10px;
    line-height: 1.3;
  }
  .print-page {
    width: 100%;
    min-height: 194mm;
    display: flex;
    flex-direction: column;
    page-break-after: always;
    break-after: page;
    position: relative;
  }
  .print-page:last-child {
    page-break-after: auto;
    break-after: auto;
  }
  .page-content {
    flex: 1 0 auto;
  }
  .page-bottom {
    margin-top: auto;
    padding-top: 14px;
    page-break-inside: avoid;
    break-inside: avoid;
  }

  /* Centered Header */
  .doc-header {
    text-align: center;
    border-bottom: 2px solid #060D1F;
    padding-bottom: 6px;
    margin-bottom: 8px;
  }
  .inst-name {
    font-size: 16px;
    font-weight: 900;
    letter-spacing: 0.6px;
    text-transform: uppercase;
    color: #060D1F;
    margin: 0;
  }
  .inst-address {
    font-size: 9.5px;
    font-weight: 600;
    color: #334155;
    margin: 2px 0 5px 0;
  }
  .doc-title-line {
    display: inline-block;
    padding: 3px 14px;
    border: 1.5px solid #060D1F;
    background: #060D1F;
    border-radius: 3px;
    font-size: 10.5px;
    font-weight: 900;
    color: #F7E09A;
    letter-spacing: 0.5px;
    text-transform: uppercase;
  }
  .doc-subtitle-line {
    font-size: 10px;
    font-weight: 800;
    color: #0f172a;
    margin: 4px 0 0 0;
  }
  .doc-meta-line {
    font-size: 8px;
    color: #475569;
    margin: 2px 0 0 0;
    font-weight: 600;
  }

  /* Left-Aligned Meta Strip */
  .meta-bar {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding: 5px 10px;
    margin-bottom: 7px;
    border: 1px solid #cbd5e1;
    background: #f8fafc;
    border-radius: 3px;
    font-size: 9.5px;
  }
  .meta-item {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .meta-label {
    font-weight: 700;
    color: #475569;
    text-transform: uppercase;
    font-size: 8.5px;
  }
  .meta-val {
    font-weight: 900;
    color: #0f172a;
  }

  /* Tables */
  table.att-table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    margin-bottom: 6px;
  }
  table.att-table.auto-layout {
    table-layout: auto;
  }
  table.att-table thead {
    display: table-header-group;
  }
  table.att-table tr {
    page-break-inside: avoid;
    break-inside: avoid;
  }
  table.att-table th,
  table.att-table td {
    border: 1px solid #94a3b8;
    padding: 3px 2px;
    text-align: center;
    vertical-align: middle;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  table.att-table th {
    background: #060D1F;
    color: #ffffff;
    font-weight: 800;
    font-size: 8.5px;
    text-transform: uppercase;
  }
  table.att-table tbody tr:nth-child(even) {
    background: #fafafa;
  }
  table.att-table td.left,
  table.att-table th.left {
    text-align: left;
    padding-left: 5px;
    padding-right: 4px;
  }
  table.att-table td.right,
  table.att-table th.right {
    text-align: right;
    padding-right: 5px;
  }
  table.att-table tr.total-row td {
    background: #f1f5f9 !important;
    font-weight: 900;
    border-top: 2px solid #060D1F;
  }

  /* Compact 31-day Matrix Cells */
  table.matrix-31 th,
  table.matrix-31 td {
    font-size: 8.5px;
    padding: 2.5px 1px;
  }
  table.matrix-31 td.name-cell {
    text-align: left;
    padding: 2.5px 4px;
    white-space: nowrap;
    font-weight: 700;
    font-size: 8.5px;
  }
  .cell-P {
    font-weight: 900;
    color: #047857;
    background: #ecfdf5 !important;
  }
  .cell-A {
    font-weight: 900;
    color: #dc2626;
    background: #fef2f2 !important;
  }
  .cell-H {
    font-weight: 800;
    color: #b45309;
    background: #fffbeb !important;
  }
  .cell-C {
    font-weight: 700;
    color: #475569;
    background: #f1f5f9 !important;
  }
  .cell-U {
    color: #94a3b8;
  }

  /* Progress Bar inside Summary Table */
  .bar-track {
    width: 100%;
    height: 7px;
    border: 1px solid #cbd5e1;
    background: #f1f5f9;
    border-radius: 3px;
    overflow: hidden;
  }
  .bar-fill {
    height: 100%;
    background: #059669;
  }

  /* Left-Aligned Legend */
  .legend-bar {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-start;
    align-items: center;
    gap: 12px;
    font-size: 8.5px;
    color: #1e293b;
    padding: 4px 2px;
    margin-top: 2px;
  }
  .legend-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-weight: 700;
  }
  .legend-box {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 15px;
    border: 1px solid #94a3b8;
    border-radius: 2px;
    font-size: 8px;
    font-weight: 900;
  }

  /* Signatures pinned to bottom */
  .sig-footer {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    padding: 0 12px 4px 12px;
  }
  .sig-box {
    width: 195px;
    text-align: center;
  }
  .sig-space {
    height: 34px;
  }
  .sig-line {
    border-top: 1px solid #060D1F;
    padding-top: 3px;
    font-size: 9px;
    font-weight: 800;
    color: #060D1F;
  }
  .sig-sub {
    font-size: 8px;
    color: #475569;
    margin-top: 1px;
  }
  .page-foot-note {
    margin-top: 6px;
    border-top: 1px dashed #94a3b8;
    padding-top: 3px;
    display: flex;
    justify-content: space-between;
    font-size: 7.5px;
    color: #475569;
  }

  /* Student Info Card (for Individual Transcript) */
  .student-profile-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 6px;
    border: 1.5px solid #060D1F;
    padding: 7px 10px;
    margin-bottom: 8px;
    background: #f8fafc;
    border-radius: 3px;
    text-align: left;
  }
  .sp-item-label {
    font-size: 7.5px;
    font-weight: 700;
    text-transform: uppercase;
    color: #475569;
  }
  .sp-item-val {
    font-size: 10px;
    font-weight: 900;
    color: #0f172a;
    margin-top: 1px;
  }
`;

/* ============================================================================
   SHARED DOCUMENT CHROME (CENTERED HEADER, LEFT LEGEND, BOTTOM SIGNATURES)
============================================================================ */
const buildHeaderHtml = ({ title, subtitle, refCode, options = {} }) => {
  const {
    institutionName = 'ABDUR RAZZAK DAKHIL MADRASAH',
    institutionAddress = 'Sarafvata, Rangunia, Chattogram, Bangladesh'
  } = options;

  return `
    <div class="doc-header">
      <h1 class="inst-name">${escapeHtml(institutionName)}</h1>
      <p class="inst-address">${escapeHtml(institutionAddress)}</p>
      <div class="doc-title-line">${escapeHtml(title)}</div>
      ${subtitle ? `<p class="doc-subtitle-line">${escapeHtml(subtitle)}</p>` : ''}
      <p class="doc-meta-line">Ref: ${escapeHtml(refCode)}  |  Printed: ${escapeHtml(getGeneratedStamp())}</p>
    </div>
  `;
};

const buildLegendHtml = (extraNote = '') => `
  <div class="legend-bar">
    <span class="legend-chip"><span class="legend-box cell-P">P</span> Present</span>
    <span class="legend-chip"><span class="legend-box cell-A">A</span> Absent</span>
    <span class="legend-chip"><span class="legend-box cell-H">H</span> Holiday</span>
    <span class="legend-chip"><span class="legend-box cell-C">C</span> Class Closed</span>
    <span class="legend-chip"><span class="legend-box cell-U">-</span> Unmarked</span>
    ${extraNote ? `<span class="legend-chip" style="color:#0f172a;">| &nbsp; ${escapeHtml(extraNote)}</span>` : ''}
  </div>
`;

const buildFooterHtml = ({ pageIndex, totalPages, refCode, options = {} }) => {
  const { showSignatures = true } = options;

  const sigHtml = showSignatures
    ? `
      <div class="sig-footer">
        <div class="sig-box">
          <div class="sig-space"></div>
          <div class="sig-line">Class Teacher</div>
          <div class="sig-sub">Signature &amp; Date</div>
        </div>
        <div class="sig-box">
          <div class="sig-space"></div>
          <div class="sig-line">Attendance In-Charge</div>
          <div class="sig-sub">Verified By</div>
        </div>
        <div class="sig-box">
          <div class="sig-space"></div>
          <div class="sig-line">Superintendent / Principal</div>
          <div class="sig-sub">Abdur Razzak Dakhil Madrasah</div>
        </div>
      </div>
    `
    : '';

  return `
    <div class="page-bottom">
      ${sigHtml}
      <div class="page-foot-note">
        <span>ARDM Enterprise Attendance Management System · Official Computer-Generated Record</span>
        <span>Ref: ${escapeHtml(refCode)}  |  Page ${pageIndex} of ${totalPages}</span>
      </div>
    </div>
  `;
};

const wrapHtmlDocument = (title, bodyHtml) => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>${buildBaseStyles()}</style>
</head>
<body>
  ${bodyHtml}
</body>
</html>
`;

/* ============================================================================
   1. DAILY ATTENDANCE REGISTER (SINGLE CLASS / RANGE / WHOLE MADRASAH)
============================================================================ */
export const buildDailyRegisterHtml = ({ dailyData, options = {} }) => {
  const date = dailyData?.date || '';
  const groups = groupRecordsByClass(dailyData?.records || []);
  const refCode = getDocumentRef('DAY');
  const totalPages = Math.max(1, groups.length);

  if (groups.length === 0) {
    return wrapHtmlDocument(
      `Daily Attendance - ${date}`,
      `<div class="print-page"><div class="page-content">${buildHeaderHtml({ title: 'Daily Attendance Register', subtitle: formatDateEn(date), refCode, options })}<p style="padding:30px;text-align:center;font-weight:700;">No student records available for this selection.</p></div>${buildFooterHtml({ pageIndex: 1, totalPages: 1, refCode, options })}</div>`
    );
  }

  const pagesHtml = groups
    .map((group, idx) => {
      const present = group.students.filter((s) => s.status === 'Present').length;
      const absent = group.students.filter((s) => s.status === 'Absent').length;
      const holiday = group.students.filter((s) => s.status === 'Holiday').length;
      const unmarked = group.students.length - present - absent - holiday;
      const rate = group.students.length > 0 ? ((present / group.students.length) * 100).toFixed(1) : '0.0';

      const rowsHtml = group.students
        .map((st, rIdx) => {
          const code = statusToCode(st.status);
          const cellClass = code === '-' ? 'cell-U' : `cell-${code}`;
          return `
            <tr>
              <td style="width:34px;">${rIdx + 1}</td>
              <td style="width:44px;font-weight:900;">${escapeHtml(st.roll ?? '-')}</td>
              <td style="width:92px;font-family:monospace;font-size:8.5px;">${escapeHtml(st.studentCode || '-')}</td>
              <td class="left" style="font-weight:800;">${escapeHtml(getStudentDisplayName(st))}</td>
              <td style="width:72px;">${escapeHtml(st.group || '-')}</td>
              <td style="width:78px;font-weight:700;">${escapeHtml(formatPunchTimeEn(st.punchTime))}</td>
              <td style="width:48px;" class="${cellClass}">${code}</td>
              <td style="width:90px;font-family:monospace;font-size:8.5px;">${escapeHtml(st.phone || '-')}</td>
              <td class="left" style="width:170px;font-size:8.5px;">${escapeHtml(st.status === 'Present' ? 'On Time' : st.status === 'Absent' ? 'Absent' : st.status || 'Unmarked')}</td>
            </tr>
          `;
        })
        .join('');

      return `
        <div class="print-page">
          <div class="page-content">
            ${buildHeaderHtml({
              title: 'Daily Attendance Register',
              subtitle: `Class: ${group.classEn} | ${formatDateEn(date)}`,
              refCode,
              options
            })}
            <div class="meta-bar">
              <span class="meta-item"><span class="meta-label">Class:</span> <span class="meta-val">${escapeHtml(group.classEn)}</span></span>
              <span class="meta-item"><span class="meta-label">Date:</span> <span class="meta-val">${escapeHtml(formatDateEn(date))}</span></span>
              <span class="meta-item"><span class="meta-label">Total Students:</span> <span class="meta-val">${group.students.length}</span></span>
              <span class="meta-item"><span class="meta-label">Present (P):</span> <span class="meta-val" style="color:#047857;">${present}</span></span>
              <span class="meta-item"><span class="meta-label">Absent (A):</span> <span class="meta-val" style="color:#dc2626;">${absent}</span></span>
              <span class="meta-item"><span class="meta-label">Unmarked:</span> <span class="meta-val">${unmarked}</span></span>
              <span class="meta-item"><span class="meta-label">Rate:</span> <span class="meta-val">${rate}%</span></span>
            </div>
            <table class="att-table auto-layout">
              <thead>
                <tr>
                  <th style="width:34px;">SL</th>
                  <th style="width:44px;">Roll</th>
                  <th style="width:92px;">Student ID</th>
                  <th class="left">Student Name (English)</th>
                  <th style="width:72px;">Group</th>
                  <th style="width:78px;">Punch Time</th>
                  <th style="width:48px;">Status</th>
                  <th style="width:90px;">Guardian Phone</th>
                  <th class="left" style="width:170px;">Remarks</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
            ${buildLegendHtml()}
          </div>
          ${buildFooterHtml({ pageIndex: idx + 1, totalPages, refCode, options })}
        </div>
      `;
    })
    .join('');

  const classLabel = groups.map((group) => group.classEn).join(', ');
  return wrapHtmlDocument(`Daily Attendance Register - ${date} - ${classLabel}`, pagesHtml);
};

/* ============================================================================
   2. MONTHLY 31-DAY MATRIX REGISTER (1 CLASS PER PAGE, PLAY -> CLASS 10)
============================================================================ */
export const buildMonthlyRegisterHtml = ({ monthlyData, month, year, options = {} }) => {
  const groups = groupRecordsByClass(monthlyData?.records || []);
  const monthName = MONTHS_EN[(Number(month) || 1) - 1] || `Month ${month}`;
  const daysInMonth = new Date(Number(year), Number(month), 0).getDate();
  const refCode = getDocumentRef('MON');
  const totalPages = Math.max(1, groups.length);

  if (groups.length === 0) {
    return wrapHtmlDocument(
      `Monthly Attendance - ${monthName} ${year}`,
      `<div class="print-page"><div class="page-content">${buildHeaderHtml({ title: 'Monthly Attendance Register', subtitle: `${monthName} ${year}`, refCode, options })}<p style="padding:30px;text-align:center;font-weight:700;">No student records found for ${escapeHtml(monthName)} ${escapeHtml(year)}.</p></div>${buildFooterHtml({ pageIndex: 1, totalPages: 1, refCode, options })}</div>`
    );
  }

  const classSummaryMap = new Map(
    (monthlyData?.classSummary || []).map((c) => [normalizeClassBn(c.classBn), c])
  );

  const pagesHtml = groups
    .map((group, idx) => {
      const clsStats = classSummaryMap.get(group.classBn);
      const totalP = group.students.reduce((s, r) => s + (r.present || 0), 0);
      const totalA = group.students.reduce((s, r) => s + (r.absent || 0), 0);
      const markedTotal = totalP + totalA;
      const classAvgPct = markedTotal > 0 ? ((totalP / markedTotal) * 100).toFixed(1) : '0.0';

      const dayHeaders = Array.from({ length: daysInMonth }, (_, i) => {
        const dNum = i + 1;
        return `<th style="width:18px;">${dNum}</th>`;
      }).join('');

      const rowsHtml = group.students
        .map((st) => {
          const dayMap = new Map((st.daily || []).map((d) => [Number(d.date.split('-')[2]), d.status]));
          const dayCells = Array.from({ length: daysInMonth }, (_, i) => {
            const code = statusToCode(dayMap.get(i + 1));
            const cls = code === '-' ? 'cell-U' : `cell-${code}`;
            return `<td class="${cls}">${code}</td>`;
          }).join('');

          const marked = (st.present || 0) + (st.absent || 0);
          const pct = marked > 0 ? Math.round(((st.present || 0) / marked) * 100) : 0;

          return `
            <tr>
              <td style="width:28px;font-weight:900;">${escapeHtml(st.roll ?? '-')}</td>
              <td class="name-cell" style="width:138px;">${escapeHtml(getStudentDisplayName(st))}</td>
              ${dayCells}
              <td style="width:24px;font-weight:900;color:#047857;">${st.present || 0}</td>
              <td style="width:24px;font-weight:900;color:#dc2626;">${st.absent || 0}</td>
              <td style="width:32px;font-weight:900;">${pct}%</td>
            </tr>
          `;
        })
        .join('');

      const dailyTotalsCells = Array.from({ length: daysInMonth }, (_, i) => {
        const dNum = i + 1;
        const pCount = group.students.reduce((acc, st) => {
          const found = (st.daily || []).find((d) => Number(d.date.split('-')[2]) === dNum);
          return acc + (found?.status === 'Present' ? 1 : 0);
        }, 0);
        return `<td style="font-size:7.5px;">${pCount > 0 ? pCount : '-'}</td>`;
      }).join('');

      return `
        <div class="print-page">
          <div class="page-content">
            ${buildHeaderHtml({
              title: 'Monthly Attendance Register',
              subtitle: `Class: ${group.classEn} | ${monthName} ${year}`,
              refCode,
              options
            })}
            <div class="meta-bar">
              <span class="meta-item"><span class="meta-label">Class:</span> <span class="meta-val">${escapeHtml(group.classEn)}</span></span>
              <span class="meta-item"><span class="meta-label">Month:</span> <span class="meta-val">${escapeHtml(monthName)} ${escapeHtml(year)}</span></span>
              <span class="meta-item"><span class="meta-label">Students:</span> <span class="meta-val">${group.students.length}</span></span>
              <span class="meta-item"><span class="meta-label">Working Days:</span> <span class="meta-val">${clsStats?.workingDays ?? monthlyData?.workingDays ?? '-'}</span></span>
              <span class="meta-item"><span class="meta-label">Total P:</span> <span class="meta-val" style="color:#047857;">${totalP}</span></span>
              <span class="meta-item"><span class="meta-label">Total A:</span> <span class="meta-val" style="color:#dc2626;">${totalA}</span></span>
              <span class="meta-item"><span class="meta-label">Class Avg:</span> <span class="meta-val">${classAvgPct}%</span></span>
            </div>
            <table class="att-table matrix-31">
              <thead>
                <tr>
                  <th style="width:28px;">Roll</th>
                  <th class="left" style="width:138px;">Student Name</th>
                  ${dayHeaders}
                  <th style="width:24px;">P</th>
                  <th style="width:24px;">A</th>
                  <th style="width:32px;">%</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
                <tr class="total-row">
                  <td colspan="2" class="right">Daily Present Count</td>
                  ${dailyTotalsCells}
                  <td style="color:#047857;">${totalP}</td>
                  <td style="color:#dc2626;">${totalA}</td>
                  <td>${classAvgPct}%</td>
                </tr>
              </tbody>
            </table>
            ${buildLegendHtml()}
          </div>
          ${buildFooterHtml({ pageIndex: idx + 1, totalPages, refCode, options })}
        </div>
      `;
    })
    .join('');

  const classLabel = groups.map((group) => group.classEn).join(', ');
  return wrapHtmlDocument(`Monthly Attendance Register - ${monthName} ${year} - ${classLabel}`, pagesHtml);
};

/* ============================================================================
   3. FULL YEAR — SINGLE CLASS (12-MONTH SUMMARY MATRIX ON A4 LANDSCAPE)
============================================================================ */
export const buildYearlyClassSummaryHtml = ({ classBn, year, monthlyDatasets = [], options = {} }) => {
  const refCode = getDocumentRef('YR-CLS');
  const classEn = getClassEnName(classBn, monthlyDatasets[0]?.records?.[0]?.classEn);

  const studentMap = new Map();
  monthlyDatasets.forEach((mData, monthIdx) => {
    (mData?.records || []).forEach((rec) => {
      const id = String(rec.studentId);
      if (!studentMap.has(id)) {
        studentMap.set(id, {
          studentId: id,
          roll: rec.roll,
          studentCode: rec.studentCode,
          fullNameEng: rec.fullNameEng,
          fullNameBng: rec.fullNameBng,
          months: Array.from({ length: 12 }, () => ({ p: 0, a: 0 })),
          totalP: 0,
          totalA: 0
        });
      }
      const entry = studentMap.get(id);
      const p = Number(rec.present || 0);
      const a = Number(rec.absent || 0);
      entry.months[monthIdx] = { p, a };
      entry.totalP += p;
      entry.totalA += a;
    });
  });

  const students = sortStudentsByRoll(Array.from(studentMap.values()));
  const grandP = students.reduce((s, st) => s + st.totalP, 0);
  const grandA = students.reduce((s, st) => s + st.totalA, 0);
  const grandRate = grandP + grandA > 0 ? ((grandP / (grandP + grandA)) * 100).toFixed(1) : '0.0';

  const monthHeaders = MONTHS_SHORT_EN.map((m) => `<th>${m}<br/><span style="font-size:7px;font-weight:600;">P / A</span></th>`).join('');

  const rowsHtml = students
    .map((st) => {
      const cells = st.months
        .map(({ p, a }) => {
          if (p === 0 && a === 0) return `<td class="cell-U">-</td>`;
          return `<td><strong style="color:#047857;">${p}</strong><span style="color:#94a3b8;">/</span><strong style="color:#dc2626;">${a}</strong></td>`;
        })
        .join('');
      const totalMarked = st.totalP + st.totalA;
      const pct = totalMarked > 0 ? ((st.totalP / totalMarked) * 100).toFixed(1) : '0.0';
      return `
        <tr>
          <td style="width:32px;font-weight:900;">${escapeHtml(st.roll ?? '-')}</td>
          <td style="width:74px;font-family:monospace;font-size:8px;">${escapeHtml(st.studentCode || '-')}</td>
          <td class="left" style="width:150px;font-weight:800;">${escapeHtml(getStudentDisplayName(st))}</td>
          ${cells}
          <td style="width:36px;font-weight:900;color:#047857;">${st.totalP}</td>
          <td style="width:36px;font-weight:900;color:#dc2626;">${st.totalA}</td>
          <td style="width:44px;font-weight:900;">${pct}%</td>
        </tr>
      `;
    })
    .join('');

  const pageHtml = `
    <div class="print-page">
      <div class="page-content">
        ${buildHeaderHtml({
          title: 'Annual Class Attendance Ledger',
          subtitle: `Class: ${classEn} | Academic Year: ${year}`,
          refCode,
          options
        })}
        <div class="meta-bar">
          <span class="meta-item"><span class="meta-label">Class:</span> <span class="meta-val">${escapeHtml(classEn)}</span></span>
          <span class="meta-item"><span class="meta-label">Year:</span> <span class="meta-val">${escapeHtml(year)}</span></span>
          <span class="meta-item"><span class="meta-label">Total Students:</span> <span class="meta-val">${students.length}</span></span>
          <span class="meta-item"><span class="meta-label">Yearly Present (P):</span> <span class="meta-val" style="color:#047857;">${grandP}</span></span>
          <span class="meta-item"><span class="meta-label">Yearly Absent (A):</span> <span class="meta-val" style="color:#dc2626;">${grandA}</span></span>
          <span class="meta-item"><span class="meta-label">Overall Rate:</span> <span class="meta-val">${grandRate}%</span></span>
        </div>
        <table class="att-table matrix-31">
          <thead>
            <tr>
              <th style="width:32px;">Roll</th>
              <th style="width:74px;">ID</th>
              <th class="left" style="width:150px;">Student Name</th>
              ${monthHeaders}
              <th style="width:36px;">Tot P</th>
              <th style="width:36px;">Tot A</th>
              <th style="width:44px;">Rate %</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        ${buildLegendHtml(`Format: P / A per month (${year})`)}
      </div>
      ${buildFooterHtml({ pageIndex: 1, totalPages: 1, refCode, options })}
    </div>
  `;

  return wrapHtmlDocument(`Annual Attendance Ledger - ${classEn} (${year})`, pageHtml);
};

/* ============================================================================
   4. FULL YEAR — SINGLE CLASS (12-PAGE DETAILED MONTH-BY-MONTH REGISTER)
============================================================================ */
export const buildYearlyClassDetailedHtml = ({ classBn, year, monthlyDatasets = [], options = {} }) => {
  const refCode = getDocumentRef('YR-DET');
  const classEn = getClassEnName(classBn, monthlyDatasets[0]?.records?.[0]?.classEn);
  const activeMonths = monthlyDatasets
    .map((data, idx) => ({ month: idx + 1, data }))
    .filter(({ data }) => (data?.records || []).length > 0);

  const totalPages = Math.max(1, activeMonths.length);

  if (activeMonths.length === 0) {
    return wrapHtmlDocument(
      `Annual Detailed Register - ${classEn} (${year})`,
      `<div class="print-page"><div class="page-content">${buildHeaderHtml({ title: 'Annual Detailed Attendance Register', subtitle: `Class: ${classEn} | ${year}`, refCode, options })}<p style="padding:30px;text-align:center;font-weight:700;">No records found for ${escapeHtml(classEn)} in ${escapeHtml(year)}.</p></div>${buildFooterHtml({ pageIndex: 1, totalPages: 1, refCode, options })}</div>`
    );
  }

  const pagesHtml = activeMonths
    .map(({ month, data }, idx) => {
      const monthName = MONTHS_EN[month - 1];
      const daysInMonth = new Date(Number(year), month, 0).getDate();
      const students = sortStudentsByRoll(data.records || []);
      const totalP = students.reduce((s, r) => s + (r.present || 0), 0);
      const totalA = students.reduce((s, r) => s + (r.absent || 0), 0);
      const avgPct = totalP + totalA > 0 ? ((totalP / (totalP + totalA)) * 100).toFixed(1) : '0.0';

      const dayHeaders = Array.from({ length: daysInMonth }, (_, i) => `<th style="width:18px;">${i + 1}</th>`).join('');
      const rowsHtml = students
        .map((st) => {
          const dayMap = new Map((st.daily || []).map((d) => [Number(d.date.split('-')[2]), d.status]));
          const cells = Array.from({ length: daysInMonth }, (_, i) => {
            const code = statusToCode(dayMap.get(i + 1));
            const cls = code === '-' ? 'cell-U' : `cell-${code}`;
            return `<td class="${cls}">${code}</td>`;
          }).join('');
          const marked = (st.present || 0) + (st.absent || 0);
          const pct = marked > 0 ? Math.round(((st.present || 0) / marked) * 100) : 0;
          return `
            <tr>
              <td style="width:28px;font-weight:900;">${escapeHtml(st.roll ?? '-')}</td>
              <td class="name-cell" style="width:138px;">${escapeHtml(getStudentDisplayName(st))}</td>
              ${cells}
              <td style="width:24px;font-weight:900;color:#047857;">${st.present || 0}</td>
              <td style="width:24px;font-weight:900;color:#dc2626;">${st.absent || 0}</td>
              <td style="width:32px;font-weight:900;">${pct}%</td>
            </tr>
          `;
        })
        .join('');

      return `
        <div class="print-page">
          <div class="page-content">
            ${buildHeaderHtml({
              title: 'Annual Detailed Attendance Register',
              subtitle: `Class: ${classEn} | ${monthName} ${year}`,
              refCode,
              options
            })}
            <div class="meta-bar">
              <span class="meta-item"><span class="meta-label">Class:</span> <span class="meta-val">${escapeHtml(classEn)}</span></span>
              <span class="meta-item"><span class="meta-label">Month:</span> <span class="meta-val">${escapeHtml(monthName)} ${escapeHtml(year)}</span></span>
              <span class="meta-item"><span class="meta-label">Students:</span> <span class="meta-val">${students.length}</span></span>
              <span class="meta-item"><span class="meta-label">Total P:</span> <span class="meta-val" style="color:#047857;">${totalP}</span></span>
              <span class="meta-item"><span class="meta-label">Total A:</span> <span class="meta-val" style="color:#dc2626;">${totalA}</span></span>
              <span class="meta-item"><span class="meta-label">Monthly Avg:</span> <span class="meta-val">${avgPct}%</span></span>
            </div>
            <table class="att-table matrix-31">
              <thead>
                <tr>
                  <th style="width:28px;">Roll</th>
                  <th class="left" style="width:138px;">Student Name</th>
                  ${dayHeaders}
                  <th style="width:24px;">P</th>
                  <th style="width:24px;">A</th>
                  <th style="width:32px;">%</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
            ${buildLegendHtml()}
          </div>
          ${buildFooterHtml({ pageIndex: idx + 1, totalPages, refCode, options })}
        </div>
      `;
    })
    .join('');

  return wrapHtmlDocument(`Annual Detailed Register - ${classEn} (${year})`, pagesHtml);
};

/* ============================================================================
   5. INDIVIDUAL STUDENT TRANSCRIPT (MONTHLY OR FULL-YEAR 12x31 MATRIX)
============================================================================ */
export const buildStudentTranscriptHtml = ({
  student,
  mode = 'yearly',
  month,
  year,
  monthlyDatasets = [],
  options = {}
}) => {
  const refCode = getDocumentRef('STD');
  const classEn = getClassEnName(student?.classBn, student?.classEn);
  const nameEn = getStudentDisplayName(student);

  const profileGrid = `
    <div class="student-profile-grid">
      <div><div class="sp-item-label">Student Name</div><div class="sp-item-val">${escapeHtml(nameEn)}</div></div>
      <div><div class="sp-item-label">Student ID</div><div class="sp-item-val" style="font-family:monospace;">${escapeHtml(student?.studentCode || '-')}</div></div>
      <div><div class="sp-item-label">Class &amp; Roll</div><div class="sp-item-val">${escapeHtml(classEn)} | Roll ${escapeHtml(student?.roll ?? '-')}</div></div>
      <div><div class="sp-item-label">Session / Phone</div><div class="sp-item-val">${escapeHtml(student?.session || '-')} ${student?.phone ? `| ${escapeHtml(student.phone)}` : ''}</div></div>
    </div>
  `;

  if (mode === 'monthly') {
    const monthName = MONTHS_EN[(Number(month) || 1) - 1];
    const rec = monthlyDatasets[0]?.records?.[0] || { daily: [], present: 0, absent: 0, holiday: 0, unmarked: 0 };
    const daysInMonth = new Date(Number(year), Number(month), 0).getDate();
    const dayMap = new Map((rec.daily || []).map((d) => [Number(d.date.split('-')[2]), d]));
    const marked = (rec.present || 0) + (rec.absent || 0);
    const pct = marked > 0 ? ((rec.present / marked) * 100).toFixed(1) : '0.0';

    const dayHeaders = Array.from({ length: daysInMonth }, (_, i) => `<th>${i + 1}</th>`).join('');
    const dayCodes = Array.from({ length: daysInMonth }, (_, i) => {
      const code = statusToCode(dayMap.get(i + 1)?.status);
      const cls = code === '-' ? 'cell-U' : `cell-${code}`;
      return `<td class="${cls}" style="padding:6px 1px;font-size:10px;">${code}</td>`;
    }).join('');

    const half = Math.ceil(daysInMonth / 2);
    const detailRows = Array.from({ length: half }, (_, i) => {
      const d1 = i + 1;
      const d2 = i + 1 + half;
      const r1 = dayMap.get(d1);
      const r2 = d2 <= daysInMonth ? dayMap.get(d2) : null;
      const c1 = statusToCode(r1?.status);
      const c2 = d2 <= daysInMonth ? statusToCode(r2?.status) : '';
      return `
        <tr>
          <td style="font-weight:800;">${String(d1).padStart(2, '0')} ${MONTHS_SHORT_EN[month - 1]}</td>
          <td class="${c1 === '-' ? 'cell-U' : `cell-${c1}`}">${c1}</td>
          <td>${escapeHtml(formatPunchTimeEn(r1?.punchTime))}</td>
          <td style="width:14px;background:#e2e8f0;"></td>
          ${d2 <= daysInMonth
            ? `<td style="font-weight:800;">${String(d2).padStart(2, '0')} ${MONTHS_SHORT_EN[month - 1]}</td>
               <td class="${c2 === '-' ? 'cell-U' : `cell-${c2}`}">${c2}</td>
               <td>${escapeHtml(formatPunchTimeEn(r2?.punchTime))}</td>`
            : '<td></td><td></td><td></td>'}
        </tr>
      `;
    }).join('');

    const pageHtml = `
      <div class="print-page">
        <div class="page-content">
          ${buildHeaderHtml({
            title: 'Individual Student Attendance Report',
            subtitle: `${monthName} ${year}`,
            refCode,
            options
          })}
          ${profileGrid}
          <div class="meta-bar">
            <span class="meta-item"><span class="meta-label">Period:</span> <span class="meta-val">${escapeHtml(monthName)} ${escapeHtml(year)}</span></span>
            <span class="meta-item"><span class="meta-label">Present (P):</span> <span class="meta-val" style="color:#047857;">${rec.present || 0}</span></span>
            <span class="meta-item"><span class="meta-label">Absent (A):</span> <span class="meta-val" style="color:#dc2626;">${rec.absent || 0}</span></span>
            <span class="meta-item"><span class="meta-label">Holiday (H):</span> <span class="meta-val" style="color:#b45309;">${rec.holiday || 0}</span></span>
            <span class="meta-item"><span class="meta-label">Attendance Rate:</span> <span class="meta-val">${pct}%</span></span>
          </div>
          <table class="att-table matrix-31" style="margin-bottom:8px;">
            <thead><tr>${dayHeaders}</tr></thead>
            <tbody><tr>${dayCodes}</tr></tbody>
          </table>
          <table class="att-table auto-layout">
            <thead>
              <tr>
                <th>Date</th><th>Status</th><th>Punch Time</th>
                <th style="width:14px;"></th>
                <th>Date</th><th>Status</th><th>Punch Time</th>
              </tr>
            </thead>
            <tbody>${detailRows}</tbody>
          </table>
          ${buildLegendHtml()}
        </div>
        ${buildFooterHtml({ pageIndex: 1, totalPages: 1, refCode, options })}
      </div>
    `;
    return wrapHtmlDocument(`Student Attendance - ${nameEn} (${monthName} ${year})`, pageHtml);
  }

  // FULL YEAR 12 x 31 MATRIX ON 1 SINGLE A4 LANDSCAPE PAGE
  let grandP = 0;
  let grandA = 0;
  let grandH = 0;

  const dayHeaders = Array.from({ length: 31 }, (_, i) => `<th style="width:20px;">${i + 1}</th>`).join('');
  const monthRows = MONTHS_EN.map((mName, mIdx) => {
    const daysInThisMonth = new Date(Number(year), mIdx + 1, 0).getDate();
    const rec = monthlyDatasets[mIdx]?.records?.[0] || { daily: [], present: 0, absent: 0, holiday: 0 };
    const dayMap = new Map((rec.daily || []).map((d) => [Number(d.date.split('-')[2]), d.status]));
    const p = Number(rec.present || 0);
    const a = Number(rec.absent || 0);
    const h = Number(rec.holiday || 0);
    grandP += p;
    grandA += a;
    grandH += h;
    const marked = p + a;
    const pct = marked > 0 ? Math.round((p / marked) * 100) : 0;

    const cells = Array.from({ length: 31 }, (_, dIdx) => {
      const dNum = dIdx + 1;
      if (dNum > daysInThisMonth) {
        return `<td style="background:#cbd5e1 !important;"></td>`;
      }
      const code = statusToCode(dayMap.get(dNum));
      const cls = code === '-' ? 'cell-U' : `cell-${code}`;
      return `<td class="${cls}">${code}</td>`;
    }).join('');

    return `
      <tr>
        <td class="left" style="width:74px;font-weight:900;">${mName}</td>
        ${cells}
        <td style="width:28px;font-weight:900;color:#047857;">${p}</td>
        <td style="width:28px;font-weight:900;color:#dc2626;">${a}</td>
        <td style="width:28px;font-weight:700;color:#b45309;">${h}</td>
        <td style="width:36px;font-weight:900;">${marked > 0 ? `${pct}%` : '-'}</td>
      </tr>
    `;
  }).join('');

  const grandMarked = grandP + grandA;
  const grandPct = grandMarked > 0 ? ((grandP / grandMarked) * 100).toFixed(1) : '0.0';
  const standing = Number(grandPct) >= 90 ? 'EXCELLENT' : Number(grandPct) >= 75 ? 'SATISFACTORY' : Number(grandPct) >= 60 ? 'NEEDS IMPROVEMENT' : 'IRREGULAR';

  const pageHtml = `
    <div class="print-page">
      <div class="page-content">
        ${buildHeaderHtml({
          title: 'Annual Student Attendance Transcript',
          subtitle: `Academic Year: ${year}`,
          refCode,
          options
        })}
        ${profileGrid}
        <div class="meta-bar">
          <span class="meta-item"><span class="meta-label">Academic Year:</span> <span class="meta-val">${escapeHtml(year)}</span></span>
          <span class="meta-item"><span class="meta-label">Total Present (P):</span> <span class="meta-val" style="color:#047857;">${grandP} Days</span></span>
          <span class="meta-item"><span class="meta-label">Total Absent (A):</span> <span class="meta-val" style="color:#dc2626;">${grandA} Days</span></span>
          <span class="meta-item"><span class="meta-label">Holidays (H):</span> <span class="meta-val" style="color:#b45309;">${grandH} Days</span></span>
          <span class="meta-item"><span class="meta-label">Annual Rate:</span> <span class="meta-val">${grandPct}%</span></span>
          <span class="meta-item"><span class="meta-label">Standing:</span> <span class="meta-val">${standing}</span></span>
        </div>
        <table class="att-table matrix-31">
          <thead>
            <tr>
              <th class="left" style="width:74px;">Month</th>
              ${dayHeaders}
              <th style="width:28px;">P</th>
              <th style="width:28px;">A</th>
              <th style="width:28px;">H</th>
              <th style="width:36px;">%</th>
            </tr>
          </thead>
          <tbody>
            ${monthRows}
            <tr class="total-row">
              <td class="left">ANNUAL TOTAL</td>
              <td colspan="31" class="right" style="padding-right:8px;">Marked Days: ${grandMarked}  |  Overall Standing: ${standing}</td>
              <td style="color:#047857;">${grandP}</td>
              <td style="color:#dc2626;">${grandA}</td>
              <td style="color:#b45309;">${grandH}</td>
              <td>${grandPct}%</td>
            </tr>
          </tbody>
        </table>
        ${buildLegendHtml()}
      </div>
      ${buildFooterHtml({ pageIndex: 1, totalPages: 1, refCode, options })}
    </div>
  `;

  return wrapHtmlDocument(`Annual Attendance Transcript - ${nameEn} (${year})`, pageHtml);
};

/* ============================================================================
   6. INSTITUTIONAL CLASS-WISE SUMMARY REPORT (DAY / MONTH / RANGE / YEAR)
============================================================================ */
export const buildSummaryReportHtml = ({
  periodLabel,
  scopeLabel = 'All Classes',
  rows = [],
  options = {}
}) => {
  const refCode = getDocumentRef('SUM');

  const sortedRows = [...rows].sort((a, b) => {
    const wA = getClassSortWeight(a.classBn, a.classOrder);
    const wB = getClassSortWeight(b.classBn, b.classOrder);
    return wA - wB || getClassEnName(a.classBn, a.classEn).localeCompare(getClassEnName(b.classBn, b.classEn));
  });

  const totals = sortedRows.reduce(
    (acc, r) => {
      acc.students += Number(r.totalStudents || 0);
      acc.present += Number(r.present || 0);
      acc.absent += Number(r.absent || 0);
      acc.workingDays = Math.max(acc.workingDays, Number(r.workingDays || 0));
      return acc;
    },
    { students: 0, present: 0, absent: 0, workingDays: 0 }
  );

  const overallRate = totals.present + totals.absent > 0
    ? ((totals.present / (totals.present + totals.absent)) * 100).toFixed(1)
    : '0.0';

  const tableRowsHtml = sortedRows
    .map((r, idx) => {
      const p = Number(r.present || 0);
      const a = Number(r.absent || 0);
      const rate = Number.isFinite(Number(r.rate))
        ? Number(r.rate).toFixed(1)
        : p + a > 0
          ? ((p / (p + a)) * 100).toFixed(1)
          : '0.0';

      return `
        <tr>
          <td style="width:36px;">${idx + 1}</td>
          <td class="left" style="font-weight:900;">${escapeHtml(getClassEnName(r.classBn, r.classEn))}</td>
          <td style="width:82px;font-weight:800;">${r.totalStudents || 0}</td>
          <td style="width:82px;">${r.workingDays ?? '-'}</td>
          <td style="width:88px;font-weight:900;" class="cell-P">${p}</td>
          <td style="width:88px;font-weight:900;" class="cell-A">${a}</td>
          <td style="width:76px;font-weight:900;">${rate}%</td>
          <td style="width:150px;padding:4px 8px;">
            <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, Number(rate))}%;"></div></div>
          </td>
        </tr>
      `;
    })
    .join('');

  const pageHtml = `
    <div class="print-page">
      <div class="page-content">
        ${buildHeaderHtml({
          title: 'Institutional Attendance Summary Report',
          subtitle: `${periodLabel} | ${scopeLabel}`,
          refCode,
          options
        })}
        <div class="meta-bar">
          <span class="meta-item"><span class="meta-label">Period:</span> <span class="meta-val">${escapeHtml(periodLabel)}</span></span>
          <span class="meta-item"><span class="meta-label">Classes:</span> <span class="meta-val">${sortedRows.length}</span></span>
          <span class="meta-item"><span class="meta-label">Total Students:</span> <span class="meta-val">${totals.students}</span></span>
          <span class="meta-item"><span class="meta-label">Total Present (P):</span> <span class="meta-val" style="color:#047857;">${totals.present}</span></span>
          <span class="meta-item"><span class="meta-label">Total Absent (A):</span> <span class="meta-val" style="color:#dc2626;">${totals.absent}</span></span>
          <span class="meta-item"><span class="meta-label">Overall Rate:</span> <span class="meta-val">${overallRate}%</span></span>
        </div>
        <table class="att-table auto-layout">
          <thead>
            <tr>
              <th style="width:36px;">SL</th>
              <th class="left">Class Name</th>
              <th style="width:82px;">Total Students</th>
              <th style="width:82px;">Working Days</th>
              <th style="width:88px;">Total Present (P)</th>
              <th style="width:88px;">Total Absent (A)</th>
              <th style="width:76px;">Rate (%)</th>
              <th style="width:150px;">Attendance Visual</th>
            </tr>
          </thead>
          <tbody>
            ${tableRowsHtml}
            <tr class="total-row">
              <td colspan="2" class="right">GRAND TOTAL / OVERALL</td>
              <td>${totals.students}</td>
              <td>${totals.workingDays || '-'}</td>
              <td style="color:#047857;">${totals.present}</td>
              <td style="color:#dc2626;">${totals.absent}</td>
              <td>${overallRate}%</td>
              <td style="padding:4px 8px;">
                <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, Number(overallRate))}%;"></div></div>
              </td>
            </tr>
          </tbody>
        </table>
        ${buildLegendHtml()}
      </div>
      ${buildFooterHtml({ pageIndex: 1, totalPages: 1, refCode, options })}
    </div>
  `;

  return wrapHtmlDocument(`Attendance Summary - ${periodLabel} - ${scopeLabel}`, pageHtml);
};

/* ============================================================================
   POPUP-FREE ISOLATED IFRAME PRINT LAUNCHER
============================================================================ */
let activePrintCleanup;

export const printHtmlDocument = (html) => {
  if (typeof document === 'undefined' || !html) return;

  activePrintCleanup?.();
  const existing = document.getElementById('ardm-print-iframe');
  if (existing) existing.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'ardm-print-iframe';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  let printed = false;
  const previousTitle = document.title;
  const suggestedFilename = (doc.title || 'ARDM Attendance')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  let cleanupTimer;
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (document.title === suggestedFilename) document.title = previousTitle;
    clearTimeout(cleanupTimer);
    iframe.contentWindow?.removeEventListener('afterprint', cleanup);
    window.removeEventListener('afterprint', cleanup);
    iframe.remove();
    if (activePrintCleanup === cleanup) activePrintCleanup = null;
  };
  activePrintCleanup = cleanup;
  iframe.contentWindow?.addEventListener('afterprint', cleanup, { once: true });
  window.addEventListener('afterprint', cleanup, { once: true });
  cleanupTimer = setTimeout(cleanup, 60000);

  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    try {
      document.title = suggestedFilename;
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (error) {
      cleanup();
      throw error;
    }
  };

  iframe.onload = () => setTimeout(triggerPrint, 250);
  setTimeout(triggerPrint, 1100);
};