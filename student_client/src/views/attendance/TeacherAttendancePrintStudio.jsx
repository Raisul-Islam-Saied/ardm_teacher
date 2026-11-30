import {
    BarChart3,
    Calendar,
    CalendarDays,
    Check,
    FileText,
    Loader2,
    Printer,
    RefreshCw,
    Search,
    SlidersHorizontal,
    User
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { extractApiErrorMessage } from '../../services/axiosClient';
import { teacherAttendanceApi, teacherPortalApi } from '../../services/studentApiService';

const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const MONTHS_SHORT_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

const getDhakaToday = () => {
  const now = new Date();
  const dhaka = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Dhaka' }));
  const y = dhaka.getFullYear();
  const m = String(dhaka.getMonth() + 1).padStart(2, '0');
  const d = String(dhaka.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatDateEn = (isoDate) => {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(String(isoDate))) return String(isoDate || '-');
  const [y, m, d] = String(isoDate).split('-').map(Number);
  return `${String(d).padStart(2, '0')} ${MONTHS_SHORT_EN[m - 1] || m} ${y}`;
};

const formatPunchTimeEn = (iso) => {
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

const getGeneratedStamp = () => {
  return new Date().toLocaleString('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
};

const getDocumentRef = (prefix = 'T-ATT') => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = String(now.getTime()).slice(-4);
  return `ARDM-${prefix}-${y}${m}${d}-${rand}`;
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const teacherStatusToCode = (status) => {
  switch (status) {
    case 'Present':
    case 'Holiday Duty':
    case 'Official Duty':
    case 'Late (Excused)':
      return 'P';
    case 'Late':
      return 'L';
    case 'Absent':
      return 'A';
    case 'Leave':
    case 'Approved Sick Leave':
    case 'Approved Casual Leave':
      return 'LV';
    case 'Holiday':
      return 'H';
    default:
      return '-';
  }
};

const buildPrintStyles = () => `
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
  table.att-table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 6px;
  }
  table.att-table th,
  table.att-table td {
    border: 1px solid #94a3b8;
    padding: 3px 3px;
    text-align: center;
    vertical-align: middle;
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
    padding-left: 6px;
    padding-right: 4px;
  }
  table.matrix-31 th,
  table.matrix-31 td {
    font-size: 8.5px;
    padding: 2.5px 1px;
  }
  table.matrix-31 td.name-cell {
    text-align: left;
    padding: 2.5px 5px;
    white-space: nowrap;
    font-weight: 700;
  }
  .cell-P { font-weight: 900; color: #047857; background: #ecfdf5 !important; }
  .cell-L { font-weight: 900; color: #b45309; background: #fffbeb !important; }
  .cell-A { font-weight: 900; color: #dc2626; background: #fef2f2 !important; }
  .cell-LV { font-weight: 900; color: #1d4ed8; background: #eff6ff !important; }
  .cell-H { font-weight: 800; color: #b45309; background: #fffbeb !important; }
  .cell-U { color: #94a3b8; }
  .legend-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    font-size: 8.5px;
    color: #1e293b;
    padding: 4px 2px;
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
    width: 18px;
    height: 15px;
    border: 1px solid #94a3b8;
    border-radius: 2px;
    font-size: 8px;
    font-weight: 900;
  }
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
  .sig-space { height: 34px; }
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
  .profile-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 6px;
    border: 1.5px solid #060D1F;
    padding: 7px 10px;
    margin-bottom: 8px;
    background: #f8fafc;
    border-radius: 3px;
  }
  .sp-label { font-size: 7.5px; font-weight: 700; text-transform: uppercase; color: #475569; }
  .sp-val { font-size: 10px; font-weight: 900; color: #0f172a; margin-top: 1px; }
`;

const wrapDoc = (title, body) => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>${buildPrintStyles()}</style>
</head>
<body>${body}</body>
</html>
`;

const headerHtml = (title, subtitle, refCode) => `
  <div class="doc-header">
    <h1 class="inst-name">ABDUR RAZZAK DAKHIL MADRASAH</h1>
    <p class="inst-address">Sarafvata, Rangunia, Chattogram, Bangladesh</p>
    <div class="doc-title-line">${escapeHtml(title)}</div>
    ${subtitle ? `<p class="doc-subtitle-line">${escapeHtml(subtitle)}</p>` : ''}
    <p class="doc-meta-line">Ref: ${escapeHtml(refCode)}  |  Printed: ${escapeHtml(getGeneratedStamp())}</p>
  </div>
`;

const legendHtml = () => `
  <div class="legend-bar">
    <span class="legend-chip"><span class="legend-box cell-P">P</span> Present / Duty</span>
    <span class="legend-chip"><span class="legend-box cell-L">L</span> Late</span>
    <span class="legend-chip"><span class="legend-box cell-LV">LV</span> Leave</span>
    <span class="legend-chip"><span class="legend-box cell-A">A</span> Absent</span>
    <span class="legend-chip"><span class="legend-box cell-H">H</span> Holiday</span>
    <span class="legend-chip"><span class="legend-box cell-U">-</span> Unmarked</span>
  </div>
`;

const footerHtml = (refCode, showSignatures) => `
  <div class="page-bottom">
    ${showSignatures ? `
      <div class="sig-footer">
        <div class="sig-box"><div class="sig-space"></div><div class="sig-line">Accounts / Admin Officer</div><div class="sig-sub">Signature &amp; Date</div></div>
        <div class="sig-box"><div class="sig-space"></div><div class="sig-line">Vice / Asst. Superintendent</div><div class="sig-sub">Verified By</div></div>
        <div class="sig-box"><div class="sig-space"></div><div class="sig-line">Superintendent / Principal</div><div class="sig-sub">Abdur Razzak Dakhil Madrasah</div></div>
      </div>
    ` : ''}
    <div class="page-foot-note">
      <span>ARDM Enterprise Teacher Attendance System · Official Record</span>
      <span>Ref: ${escapeHtml(refCode)}  |  Page 1 of 1</span>
    </div>
  </div>
`;

const buildTeacherDailyHtml = (dailyData, showSignatures) => {
  const date = dailyData?.date || '';
  const rows = dailyData?.records || [];
  const refCode = getDocumentRef('T-DAY');

  const presentCount = rows.filter((r) => ['Present', 'Holiday Duty', 'Official Duty', 'Late (Excused)'].includes(r.status)).length;
  const lateCount = rows.filter((r) => r.status === 'Late').length;
  const leaveAbsentCount = rows.filter((r) => ['Leave', 'Absent', 'Approved Sick Leave', 'Approved Casual Leave'].includes(r.status)).length;

  const bodyRows = rows
    .map((row, idx) => {
      const t = row.teacher || {};
      const code = teacherStatusToCode(row.status);
      const cls = code === '-' ? 'cell-U' : `cell-${code}`;
      return `
        <tr>
          <td>${idx + 1}</td>
          <td style="font-weight:900;">${escapeHtml(t.biometricDeviceId ?? '-')}</td>
          <td class="left" style="font-weight:800;">${escapeHtml(t.fullNameEng || t.fullNameBng || 'Teacher')}</td>
          <td class="left">${escapeHtml(t.designation || t.designationBng || 'Teacher')}</td>
          <td style="font-weight:700;">${escapeHtml(row.inTime24 || formatPunchTimeEn(row.punchTime))}</td>
          <td class="${cls}">${code}</td>
          <td>${escapeHtml(row.monthlyQuotaUsedBefore ?? 0)} / ${escapeHtml(row.monthlyQuotaLimit ?? 2)}</td>
          <td class="left">${escapeHtml(row.remarks || row.status || 'Unmarked')}</td>
        </tr>
      `;
    })
    .join('');

  return wrapDoc(
    `Teacher Daily Attendance - ${date}`,
    `<div class="print-page"><div class="page-content">
      ${headerHtml('Teacher Daily Attendance Register', `Date: ${formatDateEn(date)}`, refCode)}
      <div class="meta-bar">
        <span class="meta-item"><span class="meta-label">Date:</span> <span class="meta-val">${escapeHtml(formatDateEn(date))}</span></span>
        <span class="meta-item"><span class="meta-label">Total Teachers:</span> <span class="meta-val">${rows.length}</span></span>
        <span class="meta-item"><span class="meta-label">Present:</span> <span class="meta-val" style="color:#047857;">${presentCount}</span></span>
        <span class="meta-item"><span class="meta-label">Late:</span> <span class="meta-val" style="color:#b45309;">${lateCount}</span></span>
        <span class="meta-item"><span class="meta-label">Leave / Absent:</span> <span class="meta-val" style="color:#dc2626;">${leaveAbsentCount}</span></span>
      </div>
      <table class="att-table">
        <thead>
          <tr>
            <th style="width:36px;">SL</th>
            <th style="width:52px;">Dev ID</th>
            <th class="left">Teacher Name</th>
            <th class="left" style="width:145px;">Designation</th>
            <th style="width:76px;">In Time</th>
            <th style="width:54px;">Status</th>
            <th style="width:74px;">Quota Used</th>
            <th class="left" style="width:180px;">Remarks</th>
          </tr>
        </thead>
        <tbody>${bodyRows}</tbody>
      </table>
      ${legendHtml()}
    </div>${footerHtml(refCode, showSignatures)}</div>`
  );
};

const buildTeacherMonthlyMatrixHtml = (teachers, summaries, month, year, showSignatures) => {
  const refCode = getDocumentRef('T-MON');
  const monthName = MONTHS_EN[(Number(month) || 1) - 1] || `Month ${month}`;
  const daysInMonth = new Date(Number(year), Number(month), 0).getDate();
  const dayHeaders = Array.from({ length: daysInMonth }, (_, i) => `<th style="width:18px;">${i + 1}</th>`).join('');

  const rowsHtml = teachers
    .map((t, idx) => {
      const sumObj = summaries.get(String(t._id)) || { summary: {}, dailyLogs: [] };
      const s = sumObj.summary || {};
      const dayMap = new Map((sumObj.dailyLogs || []).map((log) => [Number(String(log.date || '').split('-')[2]), log.status]));
      const dayCells = Array.from({ length: daysInMonth }, (_, i) => {
        const code = teacherStatusToCode(dayMap.get(i + 1));
        const cls = code === '-' ? 'cell-U' : `cell-${code}`;
        return `<td class="${cls}">${code}</td>`;
      }).join('');

      return `
        <tr>
          <td style="width:26px;">${idx + 1}</td>
          <td class="name-cell" style="width:145px;">${escapeHtml(t.fullNameEng || t.fullNameBng || 'Teacher')}</td>
          ${dayCells}
          <td style="width:28px;font-weight:900;color:#047857;">${s.totalPresent ?? 0}</td>
          <td style="width:28px;font-weight:900;color:#b45309;">${s.totalLateCount ?? 0}</td>
          <td style="width:28px;font-weight:900;color:#1d4ed8;">${s.totalLeaveCount ?? 0}</td>
          <td style="width:28px;font-weight:900;color:#dc2626;">${s.totalUnexcusedAbsentCount ?? 0}</td>
        </tr>
      `;
    })
    .join('');

  return wrapDoc(
    `Teacher Monthly Register - ${monthName} ${year}`,
    `<div class="print-page"><div class="page-content">
      ${headerHtml('Teacher Monthly Attendance Register', `${monthName} ${year}`, refCode)}
      <div class="meta-bar">
        <span class="meta-item"><span class="meta-label">Period:</span> <span class="meta-val">${escapeHtml(monthName)} ${escapeHtml(year)}</span></span>
        <span class="meta-item"><span class="meta-label">Total Teachers:</span> <span class="meta-val">${teachers.length}</span></span>
      </div>
      <table class="att-table matrix-31">
        <thead>
          <tr>
            <th style="width:26px;">SL</th>
            <th class="left" style="width:145px;">Teacher Name</th>
            ${dayHeaders}
            <th style="width:28px;">P</th>
            <th style="width:28px;">L</th>
            <th style="width:28px;">LV</th>
            <th style="width:28px;">A</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      ${legendHtml()}
    </div>${footerHtml(refCode, showSignatures)}</div>`
  );
};

const buildSingleTeacherTranscriptHtml = (teacher, summaryData, month, year, showSignatures) => {
  const refCode = getDocumentRef('T-IND');
  const monthName = MONTHS_EN[(Number(month) || 1) - 1] || `Month ${month}`;
  const s = summaryData?.summary || {};
  const logs = summaryData?.dailyLogs || [];
  const name = teacher?.fullNameEng || teacher?.fullNameBng || 'Teacher';

  const rowsHtml = logs
    .map((log, idx) => {
      const code = teacherStatusToCode(log.status);
      const cls = code === '-' ? 'cell-U' : `cell-${code}`;
      return `
        <tr>
          <td style="width:36px;">${idx + 1}</td>
          <td style="width:92px;font-family:monospace;">${escapeHtml(log.date)}</td>
          <td style="width:54px;" class="${cls}">${code}</td>
          <td style="width:82px;">${escapeHtml(formatPunchTimeEn(log.punchTime))}</td>
          <td style="width:68px;">${escapeHtml(log.deductionWeight ?? 0)}</td>
          <td class="left">${escapeHtml(log.remarks || log.status || '-')}</td>
        </tr>
      `;
    })
    .join('');

  return wrapDoc(
    `Teacher Transcript - ${name} (${monthName} ${year})`,
    `<div class="print-page"><div class="page-content">
      ${headerHtml('Individual Teacher Attendance Sheet', `${monthName} ${year}`, refCode)}
      <div class="profile-grid">
        <div><div class="sp-label">Teacher Name</div><div class="sp-val">${escapeHtml(name)}</div></div>
        <div><div class="sp-label">Designation</div><div class="sp-val">${escapeHtml(teacher?.designation || teacher?.designationBng || 'Teacher')}</div></div>
        <div><div class="sp-label">Device ID / Code</div><div class="sp-val">${escapeHtml(teacher?.biometricDeviceId ?? '-')} / ${escapeHtml(teacher?.teacherCode || '-')}</div></div>
        <div><div class="sp-label">Period</div><div class="sp-val">${escapeHtml(monthName)} ${escapeHtml(year)}</div></div>
      </div>
      <div class="meta-bar">
        <span class="meta-item"><span class="meta-label">Present:</span> <span class="meta-val" style="color:#047857;">${s.totalPresent ?? 0}</span></span>
        <span class="meta-item"><span class="meta-label">Late:</span> <span class="meta-val" style="color:#b45309;">${s.totalLateCount ?? 0}</span></span>
        <span class="meta-item"><span class="meta-label">Leave:</span> <span class="meta-val" style="color:#1d4ed8;">${s.totalLeaveCount ?? 0}</span></span>
        <span class="meta-item"><span class="meta-label">Absent:</span> <span class="meta-val" style="color:#dc2626;">${s.totalUnexcusedAbsentCount ?? 0}</span></span>
        <span class="meta-item"><span class="meta-label">Quota Used:</span> <span class="meta-val">${s.totalQuotaUsed ?? 0} / ${s.monthlyAllowedQuota ?? 2}</span></span>
        <span class="meta-item"><span class="meta-label">Est. Deduction:</span> <span class="meta-val">BDT ${s.estimatedSalaryDeduction ?? 0}</span></span>
      </div>
      <table class="att-table">
        <thead>
          <tr>
            <th style="width:36px;">SL</th>
            <th style="width:92px;">Date</th>
            <th style="width:54px;">Code</th>
            <th style="width:82px;">Punch Time</th>
            <th style="width:68px;">Quota Cut</th>
            <th class="left">Remarks / Status</th>
          </tr>
        </thead>
        <tbody>${rowsHtml || '<tr><td colspan="6" style="padding:14px;">No attendance logs for this month.</td></tr>'}</tbody>
      </table>
      ${legendHtml()}
    </div>${footerHtml(refCode, showSignatures)}</div>`
  );
};

const buildTeacherSummaryHtml = (teachers, summaries, month, year, showSignatures) => {
  const refCode = getDocumentRef('T-SUM');
  const monthName = MONTHS_EN[(Number(month) || 1) - 1] || `Month ${month}`;

  const rowsHtml = teachers
    .map((t, idx) => {
      const s = summaries.get(String(t._id))?.summary || {};
      return `
        <tr>
          <td>${idx + 1}</td>
          <td style="font-weight:900;">${escapeHtml(t.biometricDeviceId ?? '-')}</td>
          <td class="left" style="font-weight:800;">${escapeHtml(t.fullNameEng || t.fullNameBng || 'Teacher')}</td>
          <td class="left">${escapeHtml(t.designation || t.designationBng || 'Teacher')}</td>
          <td style="font-weight:900;color:#047857;">${s.totalPresent ?? 0}</td>
          <td style="font-weight:900;color:#b45309;">${s.totalLateCount ?? 0}</td>
          <td style="font-weight:900;color:#1d4ed8;">${s.totalLeaveCount ?? 0}</td>
          <td style="font-weight:900;color:#dc2626;">${s.totalUnexcusedAbsentCount ?? 0}</td>
          <td>${s.totalQuotaUsed ?? 0} / ${s.monthlyAllowedQuota ?? 2}</td>
          <td style="font-weight:900;">${s.totalDaysForSalaryCut ?? 0}d (BDT ${s.estimatedSalaryDeduction ?? 0})</td>
        </tr>
      `;
    })
    .join('');

  return wrapDoc(
    `Teacher Summary Report - ${monthName} ${year}`,
    `<div class="print-page"><div class="page-content">
      ${headerHtml('Teacher Monthly Attendance & Deduction Summary', `${monthName} ${year}`, refCode)}
      <div class="meta-bar">
        <span class="meta-item"><span class="meta-label">Period:</span> <span class="meta-val">${escapeHtml(monthName)} ${escapeHtml(year)}</span></span>
        <span class="meta-item"><span class="meta-label">Total Teachers:</span> <span class="meta-val">${teachers.length}</span></span>
      </div>
      <table class="att-table">
        <thead>
          <tr>
            <th style="width:34px;">SL</th>
            <th style="width:48px;">ID</th>
            <th class="left">Teacher Name</th>
            <th class="left" style="width:130px;">Designation</th>
            <th style="width:42px;">P</th>
            <th style="width:42px;">L</th>
            <th style="width:42px;">LV</th>
            <th style="width:42px;">A</th>
            <th style="width:74px;">Quota</th>
            <th style="width:105px;">Salary Cut</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      ${legendHtml()}
    </div>${footerHtml(refCode, showSignatures)}</div>`
  );
};

export const printHtmlDocument = (html) => {
  if (typeof document === 'undefined' || !html) return;
  const existing = document.getElementById('ardm-teacher-print-iframe');
  if (existing) existing.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'ardm-teacher-print-iframe';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) return;
  doc.open();
  doc.write(html);
  doc.close();

  let printed = false;
  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => iframe.remove(), 1500);
    }
  };

  iframe.onload = () => setTimeout(triggerPrint, 250);
  setTimeout(triggerPrint, 1100);
};

const REPORT_MODES = [
  { id: 'DAILY_REGISTER', label: 'দৈনিক রেজিস্টার', enSub: 'Single Day · All Teachers', icon: Calendar },
  { id: 'MONTHLY_MATRIX', label: 'মাসিক ম্যাট্রিক্স', enSub: '31-Day Matrix · All Teachers', icon: CalendarDays },
  { id: 'SINGLE_TEACHER', label: 'একক শিক্ষক শিট', enSub: 'Individual Monthly Log', icon: User },
  { id: 'SUMMARY_REPORT', label: 'সামারি রিপোর্ট', enSub: 'Quota & Deduction Summary', icon: BarChart3 }
];

const TeacherAttendancePrintStudio = ({ showToast }) => {
  const todayStr = getDhakaToday();
  const nowYear = Number(todayStr.slice(0, 4));
  const nowMonth = Number(todayStr.slice(5, 7));

  const [reportMode, setReportMode] = useState('DAILY_REGISTER');
  const [singleDate, setSingleDate] = useState(todayStr);
  const [month, setMonth] = useState(nowMonth);
  const [year, setYear] = useState(nowYear);

  const [teachers, setTeachers] = useState([]);
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [teacherSearch, setTeacherSearch] = useState('');
  const [showSignatures, setShowSignatures] = useState(true);

  const [generating, setGenerating] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewMeta, setPreviewMeta] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const reqRef = useRef(0);

  useEffect(() => {
    let active = true;
    teacherPortalApi
      .listTeachers()
      .then((list) => {
        if (!active) return;
        const arr = Array.isArray(list) ? list : [];
        setTeachers(arr);
        if (arr.length > 0 && !selectedTeacherId) {
          setSelectedTeacherId(String(arr[0]._id));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const filteredTeachers = useMemo(() => {
    if (!teacherSearch.trim()) return teachers;
    const q = teacherSearch.trim().toLowerCase();
    return teachers.filter(
      (t) =>
        String(t.fullNameBng || '').toLowerCase().includes(q) ||
        String(t.fullNameEng || '').toLowerCase().includes(q) ||
        String(t.biometricDeviceId || '').includes(q) ||
        String(t.teacherCode || '').includes(q)
    );
  }, [teachers, teacherSearch]);

  const selectedTeacher = useMemo(
    () => teachers.find((t) => String(t._id) === String(selectedTeacherId)) || teachers[0] || null,
    [teachers, selectedTeacherId]
  );

  useEffect(() => {
    const currentReq = ++reqRef.current;
    const cancelled = () => reqRef.current !== currentReq;

    const timer = setTimeout(async () => {
      if (cancelled()) return;
      setGenerating(true);
      try {
        let html = '';
        let title = '';

        if (reportMode === 'DAILY_REGISTER') {
          const dailyData = await teacherAttendanceApi.getDaily({ date: singleDate });
          if (cancelled()) return;
          html = buildTeacherDailyHtml(dailyData, showSignatures);
          title = `Teacher Daily Register | ${formatDateEn(singleDate)}`;
        } else if (reportMode === 'SINGLE_TEACHER') {
          if (!selectedTeacher) {
            setGenerating(false);
            return;
          }
          const summaryData = await teacherAttendanceApi.getMonthlySummary({
            teacherId: selectedTeacher._id,
            month,
            year
          });
          if (cancelled()) return;
          html = buildSingleTeacherTranscriptHtml(selectedTeacher, summaryData, month, year, showSignatures);
          title = `Teacher Sheet | ${selectedTeacher.fullNameEng || selectedTeacher.fullNameBng} (${MONTHS_SHORT_EN[month - 1]} ${year})`;
        } else {
          const list = teachers.length > 0 ? teachers : await teacherPortalApi.listTeachers();
          const summaryMap = new Map();
          await Promise.all(
            (list || []).map(async (t) => {
              try {
                const sData = await teacherAttendanceApi.getMonthlySummary({
                  teacherId: t._id,
                  month,
                  year
                });
                summaryMap.set(String(t._id), sData);
              } catch {
                summaryMap.set(String(t._id), { summary: {}, dailyLogs: [] });
              }
            })
          );
          if (cancelled()) return;
          if (reportMode === 'MONTHLY_MATRIX') {
            html = buildTeacherMonthlyMatrixHtml(list || [], summaryMap, month, year, showSignatures);
            title = `Teacher Monthly Matrix | ${MONTHS_SHORT_EN[month - 1]} ${year}`;
          } else {
            html = buildTeacherSummaryHtml(list || [], summaryMap, month, year, showSignatures);
            title = `Teacher Summary | ${MONTHS_SHORT_EN[month - 1]} ${year}`;
          }
        }

        if (cancelled()) return;
        setPreviewHtml(html);
        setPreviewMeta({
          title,
          generatedAt: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
        });
      } catch (err) {
        if (!cancelled()) {
          showToast?.(extractApiErrorMessage(err, 'প্রিন্ট প্রিভিউ তৈরি করা যায়নি'), 'error');
        }
      } finally {
        if (!cancelled()) setGenerating(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [reportMode, singleDate, month, year, selectedTeacher, teachers, showSignatures, refreshTick, showToast]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-[28px] p-5 border border-slate-200/80 shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#060D1F] text-[#F7E09A] flex items-center justify-center">
                  <SlidersHorizontal size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">শিক্ষক প্রিন্ট কনফিগারেশন</h3>
                  <p className="text-[10px] font-bold text-slate-400">A4 Landscape · Auto Live Preview</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                Auto Sync
              </span>
            </div>

            {reportMode === 'DAILY_REGISTER' ? (
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">তারিখ নির্বাচন করুন (Date)</label>
                <input
                  type="date"
                  value={singleDate}
                  onChange={(e) => setSingleDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black outline-none focus:border-[#060D1F]"
                />
              </div>
            ) : (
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

            {reportMode === 'SINGLE_TEACHER' && (
              <div className="space-y-2">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={teacherSearch}
                    onChange={(e) => setTeacherSearch(e.target.value)}
                    placeholder="শিক্ষকের নাম বা Device ID..."
                    className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold outline-none focus:bg-white focus:border-[#060D1F]"
                  />
                </div>
                <div className="max-h-44 overflow-y-auto rounded-2xl border border-slate-200/80 divide-y divide-slate-100 bg-slate-50/40">
                  {filteredTeachers.map((t) => {
                    const isSel = String(t._id) === String(selectedTeacher?._id);
                    return (
                      <button
                        key={t._id}
                        type="button"
                        onClick={() => setSelectedTeacherId(String(t._id))}
                        className={`w-full px-3 py-2.5 text-left flex items-center justify-between gap-2 transition ${
                          isSel ? 'bg-[#060D1F] text-white' : 'hover:bg-white text-slate-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className={`text-xs font-black truncate ${isSel ? 'text-[#F7E09A]' : 'text-slate-800'}`}>
                            {t.fullNameBng || t.fullNameEng}
                          </p>
                          <p className={`text-[10px] font-semibold ${isSel ? 'text-slate-300' : 'text-slate-400'}`}>
                            {t.designationBng || t.designation || 'শিক্ষক'} · ID {t.biometricDeviceId ?? '-'}
                          </p>
                        </div>
                        {isSel && <Check size={15} className="text-[#D4A843] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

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
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="bg-[#0F172A] rounded-[28px] p-4 lg:p-5 border border-slate-700/80 shadow-xl flex flex-col min-h-[620px]">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 mb-3.5 border-b border-white/10 text-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#D4A843]/20 text-[#F7E09A] flex items-center justify-center shrink-0">
                  <FileText size={16} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black truncate">
                    {previewMeta?.title || 'Teacher A4 Landscape Live Preview'}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-400">
                    {generating
                      ? 'Updating preview...'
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

            <div className="relative flex-1 bg-white rounded-2xl overflow-hidden shadow-2xl border border-slate-300">
              {generating && (
                <div className="absolute inset-0 z-10 bg-white/75 backdrop-blur-[1px] flex flex-col items-center justify-center text-slate-700">
                  <Loader2 size={28} className="animate-spin text-[#060D1F] mb-2" />
                  <p className="text-xs font-black">প্রিভিউ আপডেট হচ্ছে...</p>
                </div>
              )}
              {previewHtml ? (
                <iframe
                  title="ARDM Teacher Attendance A4 Landscape Preview"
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

export default TeacherAttendancePrintStudio;
