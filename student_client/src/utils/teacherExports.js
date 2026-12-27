import * as XLSX from 'xlsx';
import signImg from '../assets/principal-sign.png';
import { CONFIG, DEFAULT_IMAGE } from '../config/systemConfig';

// ================================================================
// HELPERS
// ================================================================
const cleanPhone = (p) => String(p || '').replace(/[^\d+]/g, '');

const toISODate = (dStr) => {
  if (!dStr) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(String(dStr))) return String(dStr).slice(0, 10);
  const d = new Date(dStr);
  if (isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const fmtDate = (d) => {
  if (!d) return 'N/A';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return String(d);
  return dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
};

const fmtAddressBn = (addr) => {
  if (!addr) return 'N/A';
  const parts = [
    addr.houseNameBn || addr.houseOrRoad,
    addr.villageBn || addr.village,
    addr.unionBn,
    addr.wardNo ? `ওয়ার্ড-${addr.wardNo}` : '',
    addr.postOffice ? `ডাকঘর: ${addr.postOffice}${addr.postCode ? `-${addr.postCode}` : ''}` : '',
    addr.upazilaBn || addr.upazila,
    addr.districtBn || addr.district,
    addr.divisionBn
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : 'N/A';
};

const fmtAddressEn = (addr) => {
  if (!addr) return 'N/A';
  const parts = [
    addr.houseNameEn || addr.houseOrRoad,
    addr.villageEn || addr.village,
    addr.unionEn,
    addr.wardNo ? `Ward-${addr.wardNo}` : '',
    addr.postOffice ? `PO: ${addr.postOffice}${addr.postCode ? `-${addr.postCode}` : ''}` : '',
    addr.upazilaEn || addr.upazila,
    addr.districtEn || addr.district,
    addr.divisionEn
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : 'N/A';
};

const fmtQualificationLine = (q) => {
  if (!q) return '';
  const res =
    ['GPA', 'CGPA'].includes(q.resultType) && q.gpaOrCgpa
      ? `${q.resultType} ${q.gpaOrCgpa}/${q.scale || 5}`
      : q.resultGrade
      ? `${q.resultGrade} ${q.resultType}`
      : q.resultType || '';
  return [
    q.examTitle || q.degreeLevel,
    q.majorOrGroup ? `(${q.majorOrGroup})` : '',
    q.boardOrUniversity,
    q.passingYear,
    res ? `[${res}]` : ''
  ]
    .filter(Boolean)
    .join(' · ');
};

const fmtAllQualifications = (quals = []) => {
  if (!Array.isArray(quals) || quals.length === 0) return 'N/A';
  return quals.map(fmtQualificationLine).join(' | ');
};

const fmtBankSummary = (b) => {
  if (!b) return 'N/A';
  const parts = [
    b.bankName,
    b.branchName ? `Branch: ${b.branchName}` : '',
    b.accountHolderName ? `A/C Name: ${b.accountHolderName}` : '',
    b.accountNumber ? `A/C No: ${b.accountNumber}` : '',
    b.routingNumber ? `Routing: ${b.routingNumber}` : ''
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : 'N/A';
};

// ================================================================
// 1. vCard (.vcf) EXPORT — Base64 Photo + Progress + ALL Data
// ================================================================
const vcardEscape = (str) => {
  if (str === undefined || str === null) return '';
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
};

const foldLine = (line) => {
  if (line.length <= 75) return line;
  let out = '';
  let count = 0;
  for (let i = 0; i < line.length; i++) {
    if (count === 75) {
      out += '\r\n ';
      count = 0;
    }
    out += line[i];
    count++;
  }
  return out;
};

const fetchAsBase64 = async (url) => {
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) throw new Error('bad status');
    const blob = await res.blob();
    const type = blob.type || 'image/jpeg';
    const buf = await blob.arrayBuffer();
    let binary = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return { base64: btoa(binary), type };
  } catch {
    return null;
  }
};

const buildTeacherVCard = async (t, index) => {
  const rank = t.rankingMetrics?.overallMadrasahRank ?? (index + 1);
  const rankStr = String(rank).padStart(2, '0');
  const vcardName = `T${rankStr} ${t.fullNameEng || t.fullNameBng || ''}`.trim();
  const imgUrl = t.profilePicture?.url || '';
  const photoData = imgUrl ? await fetchAsBase64(imgUrl) : null;

  const pAddr = t.presentAddress || {};
  const street = [pAddr.houseNameEn || pAddr.houseOrRoad, pAddr.villageEn || pAddr.village]
    .filter(Boolean)
    .join(', ');
  const adrLine = `;;${vcardEscape(street)};${vcardEscape(pAddr.upazilaEn || pAddr.upazila || '')};${vcardEscape(
    pAddr.unionEn || ''
  )};${vcardEscape(pAddr.postCode || '')};${vcardEscape(pAddr.districtEn || pAddr.district || '')}`;

  const noteLines = [
    `নাম: ${t.fullNameBng || 'N/A'}`,
    `Rank: #${rank} | Teacher ID: ${t.teacherCode || 'N/A'}`,
    `Biometric ID: ${t.biometricDeviceId ?? 'N/A'} | Index No: ${t.indexNumber || 'N/A'}`,
    `Designation: ${t.designationBng || ''} (${t.designation || ''})`,
    `Category: ${t.staffCategory || 'N/A'} | Type: ${t.employmentType || 'N/A'}`,
    `Subject: ${t.subject || 'N/A'} | Assigned Class: ${t.assignedClass || 'N/A'}`,
    `Joining Date: ${fmtDate(t.joiningDate)}`,
    `Father: ${t.fathersNameBng || ''} / ${t.fathersNameEng || ''}`,
    `Mother: ${t.mothersNameBng || ''} / ${t.mothersNameEng || ''}`,
    `Gender: ${t.gender || 'N/A'} | Religion: ${t.religion || 'N/A'} | Marital: ${t.maritalStatus || 'N/A'}`,
    `Blood Group: ${t.bloodGroup || 'N/A'}`,
    `NID: ${t.nidNumber || 'N/A'} | BRN: ${t.birthRegNumber || 'N/A'}`,
    `Emergency: ${t.emergencyContact?.contactName || 'N/A'} (${t.emergencyContact?.relationship || 'N/A'}) - ${
      t.emergencyContact?.phone || 'N/A'
    }`,
    `Basic Salary: ${t.basicSalary ?? 0} BDT | Payment: ${t.paymentMethod || 'N/A'} | Leave Quota: ${
      t.customLeaveQuota ?? 'N/A'
    }`,
    `Bank: ${fmtBankSummary(t.bankDetails)}`,
    `Qualifications: ${fmtAllQualifications(t.academicQualifications)}`,
    `Present Address: ${fmtAddressBn(t.presentAddress)}`,
    `Permanent Address: ${fmtAddressBn(t.permanentAddress)}`
  ];

  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    foldLine(`FN:${vcardEscape(vcardName)}`),
    foldLine(`N:${vcardEscape(vcardName)};;;;`)
  ];

  if (t.phone) lines.push(foldLine(`TEL;TYPE=CELL,VOICE:${vcardEscape(cleanPhone(t.phone))}`));
  if (t.emergencyContact?.phone && cleanPhone(t.emergencyContact.phone) !== cleanPhone(t.phone)) {
    lines.push(foldLine(`TEL;TYPE=HOME,VOICE:${vcardEscape(cleanPhone(t.emergencyContact.phone))}`));
  }
  if (t.email) lines.push(foldLine(`EMAIL;TYPE=INTERNET:${vcardEscape(t.email)}`));
  lines.push(foldLine(`ADR;TYPE=HOME:${adrLine}`));
  const dobIso = toISODate(t.dateOfBirth);
  if (dobIso) lines.push(`BDAY:${dobIso}`);
  lines.push(foldLine(`ORG:${vcardEscape(CONFIG.APP_NAME)} (${vcardEscape(t.employmentType || 'Staff')})`));
  lines.push(foldLine(`TITLE:${vcardEscape(t.designation || '')}${t.subject ? ` - ${vcardEscape(t.subject)}` : ''}`));
  lines.push(foldLine(`CATEGORIES:ARDM,Teachers,${vcardEscape(t.staffCategory || 'Teaching')}`));
  lines.push(foldLine(`NOTE:${vcardEscape(noteLines.join('\n'))}`));

  if (photoData) {
    const subtype = (photoData.type.split('/')[1] || 'JPEG').toUpperCase();
    lines.push(foldLine(`PHOTO;ENCODING=b;TYPE=${subtype}:${photoData.base64}`));
  } else if (imgUrl) {
    lines.push(foldLine(`PHOTO;VALUE=URI:${imgUrl}`));
  }

  lines.push(`REV:${new Date().toISOString()}`);
  lines.push('END:VCARD');
  return lines.join('\r\n');
};

export const downloadTeacherContactsVCF = async (teachers = [], setContactProgress = null) => {
  if (!teachers.length) return;
  setContactProgress?.({ show: true, current: 0, total: teachers.length, name: '' });
  try {
    const cards = [];
    for (let i = 0; i < teachers.length; i++) {
      const t = teachers[i];
      setContactProgress?.({
        show: true,
        current: i,
        total: teachers.length,
        name: t.fullNameEng || t.fullNameBng || ''
      });
      cards.push(await buildTeacherVCard(t, i));
    }
    setContactProgress?.({ show: true, current: teachers.length, total: teachers.length, name: '' });

    const blob = new Blob([cards.join('\r\n')], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ARDM_Teacher_Contacts_${teachers.length}_${new Date().toISOString().slice(0, 10)}.vcf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } finally {
    setTimeout(() => setContactProgress?.({ show: false, current: 0, total: 0, name: '' }), 300);
  }
};

// ================================================================
// 2. EXCEL (.csv UTF-8 BOM) — 100% ALL TEACHER SCHEMA COLUMNS
// ================================================================
export const downloadTeacherExcel = (teachers = []) => {
  if (!teachers.length) return;
  const sortedTeachers = [...teachers].sort((a, b) =>
    (a.rankingMetrics?.overallMadrasahRank ?? 999999) -
    (b.rankingMetrics?.overallMadrasahRank ?? 999999)
  );

  const registerRows = sortedTeachers.map((t, i) => {
    const p = t.presentAddress || {};
    const b = t.bankDetails || {};
    const rm = t.rankingMetrics || {};
    return {
      'ক্রমিক': i + 1,
      'র‍্যাংক': rm.overallMadrasahRank ?? i + 1,
      'টিচার আইডি': t.teacherCode || '',
      'বায়োমেট্রিক আইডি': t.biometricDeviceId ?? '',
      'ইনডেক্স নম্বর': t.indexNumber || '',
      'নাম (বাংলা)': t.fullNameBng || '',
      'নাম (ইংরেজি)': t.fullNameEng || '',
      'পদবি': t.designationBng || t.designation || '',
      'ক্যাটাগরি': t.staffCategory || '',
      'শ্রেণি': t.assignedClass || '',
      'বিষয়': t.subject || '',
      'নিয়োগের ধরন': t.employmentType || '',
      'যোগদানের তারিখ': toISODate(t.joiningDate),
      'মোবাইল': t.phone || '',
      'ইমেইল': t.email || '',
      'জন্ম তারিখ': toISODate(t.dateOfBirth),
      'লিঙ্গ': t.gender || '',
      'রক্তের গ্রুপ': t.bloodGroup || '',
      'ধর্ম': t.religion || '',
      'বৈবাহিক অবস্থা': t.maritalStatus || '',
      'পিতা': t.fathersNameBng || '',
      'মাতা': t.mothersNameBng || '',
      'জরুরি ব্যক্তি': t.emergencyContact?.contactName || '',
      'সম্পর্ক': t.emergencyContact?.relationship || '',
      'জরুরি ফোন': t.emergencyContact?.phone || '',
      'NID': t.nidNumber || '',
      'Birth Registration': t.birthRegNumber || '',
      'বেসিক বেতন': t.basicSalary ?? 0,
      'বেতনের পদ্ধতি': t.paymentMethod || '',
      'ছুটির কোটা': t.customLeaveQuota ?? '',
      'ব্যাংক': b.bankName || '',
      'শাখা': b.branchName || '',
      'হোল্ডারের নাম': b.accountHolderName || '',
      'একাউন্ট নম্বর': b.accountNumber || '',
      'Routing Number': b.routingNumber || '',
      'বর্তমান ঠিকানা': fmtAddressBn(p),
      'বর্তমান ঠিকানা (English)': fmtAddressEn(p),
      'স্থায়ী ঠিকানা': fmtAddressBn(t.permanentAddress),
      'স্থায়ী ঠিকানা (English)': fmtAddressEn(t.permanentAddress),
      'শিক্ষাগত যোগ্যতা': fmtAllQualifications(t.academicQualifications),
      'Status': t.isActive !== false ? 'Active' : 'Inactive',
      'Registration': t.registrationStatus || ''
    };
  });

  const qualificationRows = sortedTeachers.flatMap((t, i) =>
    (Array.isArray(t.academicQualifications) ? t.academicQualifications : []).map((q, qi) => ({
      'ক্রমিক': i + 1,
      'টিচার আইডি': t.teacherCode || '',
      'নাম': t.fullNameBng || t.fullNameEng || '',
      'দৈর্ঘ্য': qi + 1,
      'পরীক্ষা/ডিগ্রি': q.examTitle || q.degreeLevel || '',
      'বিষয়/গ্রুপ': q.majorOrGroup || '',
      'বোর্ড/বিশ্ববিদ্যালয়': q.boardOrUniversity || '',
      'পাসের বছর': q.passingYear || '',
      'ফলাফল': fmtQualificationLine(q)
    }))
  );

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(registerRows), 'Teacher Register');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(qualificationRows), 'Qualifications');

  const registerSheet = workbook.Sheets['Teacher Register'];
  const qualificationSheet = workbook.Sheets['Qualifications'];
  registerSheet['!cols'] = [
    { wch: 8 }, { wch: 8 }, { wch: 14 }, { wch: 16 }, { wch: 14 },
    { wch: 22 }, { wch: 22 }, { wch: 18 }, { wch: 16 }, { wch: 12 },
    { wch: 18 }, { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 24 },
    { wch: 14 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 16 },
    { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 12 }, { wch: 14 },
    { wch: 16 }, { wch: 18 }, { wch: 12 }, { wch: 14 }, { wch: 10 },
    { wch: 18 }, { wch: 16 }, { wch: 18 }, { wch: 16 }, { wch: 14 },
    { wch: 36 }, { wch: 36 }, { wch: 36 }, { wch: 36 }, { wch: 42 },
    { wch: 12 }, { wch: 16 }
  ];
  registerSheet['!freeze'] = { xSplit: 5, ySplit: 1 };
  qualificationSheet['!cols'] = [
    { wch: 8 }, { wch: 14 }, { wch: 22 }, { wch: 8 }, { wch: 18 },
    { wch: 18 }, { wch: 24 }, { wch: 12 }, { wch: 42 }
  ];
  qualificationSheet['!freeze'] = { xSplit: 3, ySplit: 1 };

  XLSX.writeFile(workbook, `ARDM_Teacher_Register_${new Date().toISOString().slice(0, 10)}.xlsx`);
};

// ================================================================
// 3. TABLE REGISTER PDF (Student Register Style · B&W Institutional · ALL DATA)
// ================================================================
export const printTeacherTable = (teachers = []) => {
  if (!teachers.length) return;
  const w = window.open('', '_blank');
  const maleCount = teachers.filter((t) => t.gender === 'Male').length;
  const femaleCount = teachers.filter((t) => t.gender === 'Female').length;
  const teachingCount = teachers.filter((t) => t.staffCategory !== 'Non-Teaching').length;
  const nonTeachingCount = teachers.filter((t) => t.staffCategory === 'Non-Teaching').length;
  const mpoCount = teachers.filter((t) => t.employmentType === 'MPO').length;

  w.document.write(`
    <html>
    <head>
      <link rel="preconnect" href="https://fonts.googleapis.com">
      <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
      <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap" rel="stylesheet">
      <title>${CONFIG.APP_NAME} - Teacher Register</title>
      <style>
        @media print { @page { size: A4 landscape; margin: 10mm 7mm 8mm; } }
        * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        body { font-family: 'Hind Siliguri', sans-serif; font-size: 11px; color: #000; margin: 0; }
        h2 { text-align: center; margin: 0 0 3px; font-size: 18px; text-transform: uppercase; }
        .sub { text-align: center; font-size: 11.5px; font-weight: 700; margin: 2px 0 8px; }
        table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 10.5px; }
        th, td { border: 1px solid #000; padding: 3.5px 4px; vertical-align: top; word-wrap: break-word; }
        th { background: #eee; text-align: center; font-weight: 700; }
        thead { display: table-header-group; }
        tr { page-break-inside: avoid; }
        .col-img { width: 8.5%; padding: 2px; vertical-align: middle; text-align: center; }
        .col-name { width: 18%; }
        .col-job { width: 18%; }
        .col-family { width: 18.5%; }
        .col-qual { width: 18%; }
        .col-addr { width: 19%; }
        .photo { width: 100%; height: 100%; min-height: 82px; object-fit: cover; object-position: center top; display: block; }
        .lbl { font-weight: 700; }
        .block div { line-height: 1.3; margin-bottom: 1px; }
      </style>
    </head>
    <body>
      <h2>${CONFIG.APP_NAME} - Teacher & Staff Register</h2>
      <p class="sub">
        Total: ${teachers.length} | Teaching: ${teachingCount} | Non-Teaching: ${nonTeachingCount} |
        MPO: ${mpoCount} | Male: ${maleCount} | Female: ${femaleCount}
      </p>

      <table>
        <thead>
          <tr>
            <th class="col-img">Photo</th>
            <th class="col-name">Identity & Personal</th>
            <th class="col-job">Job, Salary & Bank</th>
            <th class="col-family">Family & Contact</th>
            <th class="col-qual">Academic Qualifications</th>
            <th class="col-addr">Present & Permanent Address</th>
          </tr>
        </thead>
        <tbody>
          ${teachers
            .map((t, idx) => {
              const rank = t.rankingMetrics?.overallMadrasahRank ?? (idx + 1);
              return `
              <tr>
                <td class="col-img">
                  <img class="photo" src="${t.profilePicture?.url || DEFAULT_IMAGE}" />
                </td>
                <td class="col-name block">
                  <div><span class="lbl">${t.fullNameBng || ''}</span></div>
                  <div><span class="lbl">${t.fullNameEng || ''}</span></div>
                  <div><span class="lbl">ID:</span> ${t.teacherCode || 'N/A'} | <span class="lbl">Bio:</span> ${t.biometricDeviceId ?? 'N/A'}</div>
                  ${t.indexNumber ? `<div><span class="lbl">Index:</span> ${t.indexNumber}</div>` : ''}
                  <div><span class="lbl">NID:</span> ${t.nidNumber || 'N/A'}</div>
                  ${t.birthRegNumber ? `<div><span class="lbl">BRN:</span> ${t.birthRegNumber}</div>` : ''}
                  <div><span class="lbl">DOB:</span> ${fmtDate(t.dateOfBirth)}</div>
                  <div><span class="lbl">Blood:</span> ${t.bloodGroup || 'N/A'} | ${t.gender || 'N/A'} | ${t.religion || 'N/A'} | ${t.maritalStatus || 'N/A'}</div>
                </td>
                <td class="col-job block">
                  <div><span class="lbl">${t.designationBng || ''}</span> (${t.designation || ''})</div>
                  <div><span class="lbl">Category:</span> ${t.staffCategory || 'N/A'} | <span class="lbl">Type:</span> ${t.employmentType || 'N/A'}</div>
                  <div><span class="lbl">Subject:</span> ${t.subject || 'N/A'} | <span class="lbl">Class:</span> ${t.assignedClass || 'N/A'}</div>
                  <div><span class="lbl">Joining:</span> ${fmtDate(t.joiningDate)}</div>
                  ${t.resignationDate ? `<div><span class="lbl">Resigned:</span> ${fmtDate(t.resignationDate)}</div>` : ''}
                  <div><span class="lbl">Salary:</span> ৳${t.basicSalary ?? 0} (${t.paymentMethod || 'Cash'}) | <span class="lbl">Leave:</span> ${t.customLeaveQuota ?? 2}d</div>
                  ${fmtBankSummary(t.bankDetails) !== 'N/A' ? `<div><span class="lbl">Bank:</span> ${fmtBankSummary(t.bankDetails)}</div>` : ''}
                  <div><span class="lbl">Role:</span> ${t.role || 'Teacher'} | <span class="lbl">Status:</span> ${t.isActive !== false ? 'Active' : 'Inactive'}</div>
                </td>
                <td class="col-family block">
                  <div><span class="lbl">পিতা:</span> ${t.fathersNameBng || 'N/A'} (${t.fathersNameEng || ''})</div>
                  <div><span class="lbl">মাতা:</span> ${t.mothersNameBng || 'N/A'} (${t.mothersNameEng || ''})</div>
                  <div><span class="lbl">Mobile:</span> ${t.phone || 'N/A'}</div>
                  <div><span class="lbl">Email:</span> ${t.email || 'N/A'}</div>
                  <div><span class="lbl">Emergency:</span> ${t.emergencyContact?.phone || 'N/A'}</div>
                  <div><span class="lbl">Em. Person:</span> ${t.emergencyContact?.contactName || 'N/A'} (${t.emergencyContact?.relationship || 'N/A'})</div>
                </td>
                <td class="col-qual block">
                  ${
                    Array.isArray(t.academicQualifications) && t.academicQualifications.length > 0
                      ? t.academicQualifications
                          .map((q, qi) => `<div><span class="lbl">${qi + 1}.</span> ${fmtQualificationLine(q)}</div>`)
                          .join('')
                      : '<div>N/A</div>'
                  }
                </td>
                <td class="col-addr block">
                  <div><span class="lbl">বর্তমান:</span> ${fmtAddressBn(t.presentAddress)}</div>
                  <div style="margin-top:3px;"><span class="lbl">স্থায়ী:</span> ${fmtAddressBn(t.permanentAddress)}</div>
                </td>
              </tr>`;
            })
            .join('')}
        </tbody>
      </table>
      <script>
        window.onload = function () { setTimeout(() => window.print(), 700); };
      </script>
    </body>
    </html>
  `);
  w.document.close();
};

// ================================================================
// 4. PDF INFO SHEET (1 FULL A4 PAGE PER TEACHER · B&W INSTITUTIONAL · ALL DATA)
// ================================================================
export const printTeacherPdfInfo = (teachers = []) => {
  if (!teachers.length) return;
  const w = window.open('', '_blank', 'height=950,width=1100');
  if (!w) return alert('পপআপ ব্লক হয়েছে!');
  const pagesHtml = teachers.map((t, idx) => {
    const rank = t.rankingMetrics?.overallMadrasahRank ?? (idx + 1);
    const b = t.bankDetails || {};
    const quals = Array.isArray(t.academicQualifications) ? t.academicQualifications : [];
    const history = Array.isArray(t.employmentHistory) ? t.employmentHistory : [];
    const employmentPeriod = history.length
      ? history.map((h) => `${fmtDate(h.startDate)} - ${h.endDate ? fmtDate(h.endDate) : 'চলমান'}`).join(', ')
      : `${fmtDate(t.joiningDate)} - ${t.resignationDate ? fmtDate(t.resignationDate) : 'চলমান'}`;

    return `
      <div class="page">
        <article class="sheet">
          <div class="header">
            <h1>${CONFIG.APP_NAME}</h1>
            <p class="bn-inst">আবদুর রাজ্জাক দাখিল মাদরাসা · সরফভাটা, রাঙ্গুনিয়া, চট্টগ্রাম</p>
            <div class="doc-title">OFFICIAL TEACHER / STAFF INFORMATION SHEET</div>
          </div>

          <div class="meta-bar">
            <span>Madrasah Rank: <b>#${rank}</b></span>
            <span>Teacher ID: <b>${t.teacherCode || 'N/A'}</b></span>
            <span>Biometric ID: <b>${t.biometricDeviceId ?? 'N/A'}</b></span>
            <span>Index No: <b>${t.indexNumber || 'N/A'}</b></span>
            <span>Status: <b>${t.isActive !== false ? 'Active' : 'Inactive'} (${t.registrationStatus || 'Approved'})</b></span>
          </div>

          <div class="top-row">
            <div class="photo-box">
              <img src="${t.profilePicture?.url || DEFAULT_IMAGE}" alt="${t.fullNameEng || t.fullNameBng || 'Teacher'}" />
              <div class="photo-cap">Rank #${rank}</div>
              <div class="photo-sub">${t.employmentType || 'Non-MPO'}</div>
            </div>
            <table class="info-table identity-table">
              <tbody>
                <tr><td class="lbl">নাম</td><td class="val bold">${t.fullNameBng || 'N/A'}</td><td class="lbl">Name</td><td class="val bold">${t.fullNameEng || 'N/A'}</td></tr>
                <tr><td class="lbl">পিতা</td><td class="val">${t.fathersNameBng || 'N/A'}</td><td class="lbl">Father</td><td class="val">${t.fathersNameEng || 'N/A'}</td></tr>
                <tr><td class="lbl">মাতা</td><td class="val">${t.mothersNameBng || 'N/A'}</td><td class="lbl">Mother</td><td class="val">${t.mothersNameEng || 'N/A'}</td></tr>
                <tr><td class="lbl">জন্ম / DOB</td><td class="val">${fmtDate(t.dateOfBirth)}</td><td class="lbl">রক্ত / Blood</td><td class="val bold">${t.bloodGroup || 'N/A'}</td></tr>
                <tr><td class="lbl">লিঙ্গ / Gender</td><td class="val">${t.gender || 'N/A'}</td><td class="lbl">ধর্ম / Religion</td><td class="val">${t.religion || 'N/A'}</td></tr>
                <tr><td class="lbl">বৈবাহিক অবস্থা / Marital Status</td><td class="val">${t.maritalStatus || 'N/A'}</td><td class="lbl">NID / BRN</td><td class="val mono">${t.nidNumber || 'N/A'} / ${t.birthRegNumber || 'N/A'}</td></tr>
                <tr><td class="lbl">UID</td><td colspan="3" class="val mono">${t.uid || 'N/A'}</td></tr>
              </tbody>
            </table>
          </div>

          <section class="info-section">
            <h3><span>01</span> চাকরি ও প্রাতিষ্ঠানিক তথ্য / Job & Institutional Information</h3>
            <div class="data-grid">
              <div><span>পদবি / Designation</span><strong>${t.designationBng || 'N/A'} / ${t.designation || 'N/A'}</strong></div>
              <div><span>ক্যাটাগরি / Staff Category</span><strong>${t.staffCategory || 'N/A'}</strong></div>
              <div><span>নিয়োগের ধরন / Employment</span><strong>${t.employmentType || 'N/A'}</strong></div>
              <div><span>বিষয় / Subject</span><strong>${t.subject || 'N/A'}</strong></div>
              <div><span>নির্ধারিত শ্রেণি / Class</span><strong>${t.assignedClass || 'নেই'}${t.canEditAssignedClass ? ' (Edit Allowed)' : ''}</strong></div>
              <div><span>যোগদান / Resignation</span><strong>${fmtDate(t.joiningDate)} / ${t.resignationDate ? fmtDate(t.resignationDate) : 'চলমান'}</strong></div>
              <div><span>ছুটির কোটা / Leave Quota</span><strong>${t.customLeaveQuota ?? 2} দিন</strong></div>
              <div><span>চাকরির মেয়াদ / Service Period</span><strong>${employmentPeriod}</strong></div>
            </div>
          </section>

          <section class="info-section">
            <h3><span>02</span> যোগাযোগ ও জরুরি তথ্য / Contact & Emergency Information</h3>
            <div class="data-grid">
              <div><span>মোবাইল / Phone</span><strong>${t.phone || 'N/A'}</strong></div>
              <div><span>ইমেইল / Email</span><strong>${t.email || 'N/A'}</strong></div>
              <div><span>জরুরি ব্যক্তি / Emergency Person</span><strong>${t.emergencyContact?.contactName || 'N/A'} (${t.emergencyContact?.relationship || 'N/A'})</strong></div>
              <div><span>জরুরি নম্বর / Emergency Phone</span><strong>${t.emergencyContact?.phone || 'N/A'}</strong></div>
            </div>
          </section>

          <section class="info-section address-section">
            <h3><span>03</span> ঠিকানা / Present & Permanent Address</h3>
            <div class="address-grid">
              <div><span>বর্তমান / Present</span><strong>${fmtAddressBn(t.presentAddress)}</strong><small>${fmtAddressEn(t.presentAddress)}</small></div>
              <div><span>স্থায়ী / Permanent</span><strong>${fmtAddressBn(t.permanentAddress)}</strong><small>${fmtAddressEn(t.permanentAddress)}</small></div>
            </div>
          </section>

          <section class="info-section qualification-section">
            <h3><span>04</span> শিক্ষাগত যোগ্যতা / Academic Qualifications</h3>
            <table class="qualification-table">
              <thead>
                <tr><th>স্তর / Level</th><th>পরীক্ষা / Exam</th><th>বিষয় / Group</th><th>বোর্ড / University</th><th>সন / Year</th><th>ফলাফল / Result</th><th>রোল / Roll</th><th>রেজি / Reg.</th></tr>
              </thead>
              <tbody>
                ${quals.length
                  ? quals.map((q) => {
                      const result = ['GPA', 'CGPA'].includes(q.resultType) && q.gpaOrCgpa != null
                        ? `${q.resultType}: ${q.gpaOrCgpa}/${q.scale || 5}`
                        : q.resultGrade ? `${q.resultGrade} ${q.resultType || ''}` : q.resultType || 'Passed';
                      const level = [q.degreeLevel, q.courseDuration ? `${q.courseDuration} yr` : ''].filter(Boolean).join(' · ');
                      return `<tr><td>${level}</td><td>${q.examTitle || ''}</td><td>${q.majorOrGroup || '-'}</td><td>${q.boardOrUniversity || ''}</td><td>${q.passingYear || ''}</td><td>${result}</td><td>${q.rollNumber || '-'}</td><td>${q.registrationNumber || '-'}</td></tr>`;
                    }).join('')
                  : '<tr><td colspan="8" class="empty">কোনো শিক্ষাগত যোগ্যতা যুক্ত করা হয়নি</td></tr>'}
              </tbody>
            </table>
          </section>

          <section class="info-section payroll-section">
            <h3><span>05</span> বেতন ও ব্যাংক তথ্য / Payroll & Bank Details</h3>
            <div class="data-grid payroll-grid">
              <div><span>মূল বেতন / Basic Salary</span><strong>৳ ${Number(t.basicSalary || 0).toLocaleString('en-IN')} /-</strong></div>
              <div><span>পেমেন্ট পদ্ধতি / Payment</span><strong>${t.paymentMethod || 'Cash'}</strong></div>
              <div><span>ব্যাংক / Bank</span><strong>${b.bankName || 'N/A'}${b.branchName ? `, ${b.branchName}` : ''}</strong></div>
              <div><span>Account Holder</span><strong>${b.accountHolderName || 'N/A'}</strong></div>
              <div><span>Account Number</span><strong>${b.accountNumber || 'N/A'}</strong></div>
              <div><span>Routing Number</span><strong>${b.routingNumber || 'N/A'}</strong></div>
            </div>
          </section>

          <div class="meta-footer">
            <span>Created: ${fmtDate(t.createdAt)}</span>
            <span>Updated: ${fmtDate(t.updatedAt)}</span>
          </div>

          <footer class="signature-row">
            <div><span></span><strong>শিক্ষক / কর্মচারী</strong><small>Teacher / Staff</small></div>
            <div><span></span><strong>সুপারিনটেনডেন্ট</strong><small>Superintendent / Seal</small></div>
          </footer>
        </article>
      </div>`;
  }).join('');

  w.document.write(`
    <html>
    <head>
      <link rel="preconnect" href="https://fonts.googleapis.com">
      <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
      <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap" rel="stylesheet">
      <title>Teacher Information Sheet - ${CONFIG.APP_NAME}</title>
      <style>
        @media print {
          @page { size: A4 portrait; margin: 9mm; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
        * { box-sizing: border-box; }
        body { font-family: 'Hind Siliguri', Arial, sans-serif; color: #000; background: #fff; margin: 0; font-size: 10px; }
        .page { width: 192mm; height: 279mm; page-break-after: always; break-after: page; }
        .page:last-child { page-break-after: auto; break-after: auto; }
        .sheet {
          width: 192mm;
          height: 279mm;
          border: 2px solid #000;
          padding: 8px 10px;
          display: flex;
          flex-direction: column;
        }
        .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 6px; }
        .header h1 { margin: 0; font-size: 20px; text-transform: uppercase; letter-spacing: .8px; }
        .bn-inst { margin: 1px 0 4px; font-size: 12px; font-weight: 600; }
        .doc-title { display: inline-block; border: 1.5px solid #000; background: #eee; padding: 2px 14px; font-size: 10px; font-weight: 700; letter-spacing: .5px; }
        .meta-bar { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 4px 8px; border-bottom: 1px solid #000; padding: 4px 2px; margin-bottom: 7px; font-size: 9px; }
        .top-row { display: flex; gap: 8px; align-items: stretch; margin-bottom: 4px; }
        .photo-box { width: 94px; flex-shrink: 0; border: 1px solid #000; padding: 3px; text-align: center; display: flex; flex-direction: column; justify-content: center; }
        .photo-box img { width: 82px; height: 100px; object-fit: cover; object-position: center top; border: 1px solid #000; margin: 0 auto 3px; display: block; }
        .photo-cap { font-weight: 700; font-size: 9px; border-top: 1px solid #000; padding-top: 2px; }
        .photo-sub { font-size: 8px; font-weight: 600; }
        .sec-title, .info-section h3 { background: #eee; border: 1px solid #000; border-bottom: none; padding: 3px 7px; font-weight: 700; font-size: 9.5px; margin: 5px 0 0; }
        .info-section h3 { height: auto; display: block; }
        .info-section h3 span { margin-right: 4px; }
        .info-table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 9px; }
        .info-table th, .info-table td { border: 1px solid #000; padding: 2.5px 4px; vertical-align: top; overflow-wrap: anywhere; }
        .info-table th { background: #f3f3f3; text-align: left; font-weight: 700; font-size: 8.5px; }
        .lbl { width: 18%; font-weight: 700; background: #fafafa; }
        .val { width: 32%; }
        .bold { font-weight: 700; }
        .mono { font-family: monospace; font-size: 8.5px; }
        .tc { text-align: center; }
        .identity-table { flex: 1; }
        .identity-table .lbl { width: 17%; }
        .identity-table .val { width: 33%; }
        .data-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); border-left: 1px solid #000; border-top: 1px solid #000; }
        .data-grid div { min-height: 8mm; display: grid; grid-template-columns: 38% minmax(0, 1fr); align-items: center; padding: 2px 4px; border-right: 1px solid #000; border-bottom: 1px solid #000; overflow-wrap: anywhere; }
        .data-grid span { font-weight: 700; background: #fafafa; }
        .data-grid strong { font-weight: 400; line-height: 1.2; }
        .address-grid { display: grid; grid-template-columns: 1fr 1fr; border-left: 1px solid #000; border-top: 1px solid #000; }
        .address-grid div { min-height: 13mm; padding: 3px 5px; border-right: 1px solid #000; border-bottom: 1px solid #000; }
        .address-grid span { display: block; font-weight: 700; margin-bottom: 2px; }
        .address-grid strong { display: block; font-size: 8.5px; line-height: 1.2; }
        .address-grid small { display: block; font-size: 8px; line-height: 1.2; margin-top: 2px; }
        .qualification-table { width: 100%; border-collapse: collapse; border: 1px solid #000; table-layout: fixed; font-size: 7.5px; }
        .qualification-table th { background: #f3f3f3; color: #000; border: 1px solid #000; padding: 2px; text-align: center; }
        .qualification-table td { border: 1px solid #000; padding: 2px 3px; vertical-align: top; overflow-wrap: anywhere; }
        .qualification-table th:nth-child(1) { width: 15%; }
        .qualification-table th:nth-child(2) { width: 17%; }
        .qualification-table th:nth-child(3) { width: 13%; }
        .qualification-table th:nth-child(4) { width: 18%; }
        .qualification-table th:nth-child(5) { width: 7%; }
        .qualification-table th:nth-child(6) { width: 10%; }
        .qualification-table th:nth-child(7) { width: 9%; }
        .qualification-table th:nth-child(8) { width: 11%; }
        .qualification-table tbody tr { page-break-inside: avoid; break-inside: avoid; }
        .qualification-table .empty { text-align: center; }
        .meta-footer { display: flex; justify-content: space-between; margin-top: 4px; color: #333; font-size: 8px; }
        .footer { margin-top: auto; padding-top: 22px; display: flex; justify-content: space-between; align-items: flex-end; }
        .sign { border-top: 1.5px solid #000; width: 165px; text-align: center; padding-top: 3px; font-size: 9px; font-weight: 700; }
        .sign span { font-size: 8px; font-weight: 400; }
        .issued { font-size: 8.5px; color: #333; }
      </style>
    </head>
    <body>
      ${pagesHtml}
      <script>
        window.onload = function () { setTimeout(() => window.print(), 700); };
      </script>
    </body>
    </html>
  `);
  w.document.close();
};

// ================================================================
// 5. TEACHER ID CARDS PRINT (USER'S EXACT DESIGN — 100% VERBATIM)
// ================================================================
const formatIdCardDate = (dStr) => {
  if (!dStr) return '';
  try {
    const d = new Date(dStr);
    if (isNaN(d.getTime())) return dStr;
    const day = d.getDate();
    const month = d.toLocaleString('en-US', { month: 'short' }).toUpperCase();
    const year = d.getFullYear();
    return `${day} ${month} ${year}`;
  } catch {
    return dStr;
  }
};

const formatIdCardFullDate = (dStr) => {
  if (!dStr) return '';
  try {
    const d = new Date(dStr);
    if (isNaN(d.getTime())) return dStr;
    const day = d.getDate();
    const month = d.toLocaleString('en-US', { month: 'long' }).toUpperCase();
    const year = d.getFullYear();
    return `${day} ${month} ${year}`;
  } catch {
    return dStr;
  }
};

const formatIdCardPhone = (val) => {
  const digits = String(val || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('880')) return '0' + digits.slice(3);
  if (digits.startsWith('0')) return digits;
  return '0' + digits;
};

const formatIdCardBlood = (bg) => {
  const clean = String(bg || '').trim();
  if (!clean || clean === 'N/A') return 'N/A';
  if (clean.endsWith('+')) return `${clean} (Positive)`;
  if (clean.endsWith('-')) return `${clean} (Negative)`;
  return clean;
};

const formatIdCardBiometricId = (id) => {
  const clean = String(id ?? '').trim();
  if (!clean) return 'N/A';
  return /^\d$/.test(clean) ? `0${clean}` : clean;
};

export const printTeacherIDCards = (teachersToPrint = []) => {
  if (!teachersToPrint.length) return;

  const printWindow = window.open('', '_blank');
  if (!printWindow) return alert('পপআপ ব্লক হয়েছে!');

  let htmlContent = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>ARDM - Print ID Cards</title>
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800;900&family=Noto+Sans+Bengali:wght@500;600;700&display=swap');
        @import url('https://fonts.googleapis.com/css2?family=Libre+Barcode+128&display=swap');
        @import url('https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Poppins:wght@400;500;600;700;800;900&family=Noto+Sans+Bengali:wght@500;600;700&display=swap');
        
        :root {
          --primary: #0B192C;       
          --secondary: #1A365D;     
          --accent: #D4AF37;        
          --accent-light: #FBECA1;  
          --text-main: #0F172A;     
          --text-light: #64748B;    
          --bg-color: #F8FAFC;      
          --white: #FFFFFF;
          --danger: #E11D48;
          --gold-gradient: linear-gradient(135deg, #BF953F, #FCF6BA, #B38728, #FBF5B7, #AA771C);
        }

        * {
          box-sizing: border-box;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          margin: 0;
          padding: 0;
        }

        body {
          font-family: 'Poppins', 'Noto Sans Bengali', sans-serif;
          background: #D1D5DB;
        }

        /* Container for the cards on screen */
        #print-container {
          display: flex;
          justify-content:space-between;
          align-items: flex-start;
          gap: 40px;
          padding: 50px;
          min-height: 100vh;
          flex-wrap: wrap;
        }

        .id-card {
          width: 2.125in;
          height: 3.375in;
          background: var(--white);
          position: relative;
          border-radius: 10px;
          overflow: hidden;
          border: 1px solid #E2E8F0;
          z-index: 1;
        }

        .id-card::before {
          content: '';
          position: absolute;
          inset: 0;
          background-image: radial-gradient(var(--secondary) 0.5px, transparent 0.5px);
          background-size: 12px 12px;
          opacity: 0.04;
          z-index: -2;
        }

        .header-bg {
          position: absolute;
          top: 0; left: 0; width: 100%;
          height: 125px;
          background: linear-gradient(145deg, var(--primary) 0%, var(--secondary) 100%);
          clip-path: polygon(0 0, 100% 0, 100% 78%, 0% 100%);
          z-index: 0;
        }

        .header-bg::after {
          content: '';
          position: absolute;
          bottom: 0; left: 0; width: 100%; height: 4px;
          background: var(--gold-gradient);
        }

        .header-content {
          position: relative;
          z-index: 1;
          text-align: center;
          padding-top: 15px;
          color: var(--white);
        }

        .inst-title {
          font-family: 'Bebas Neue';
          font-size: 17px;
          font-weight: normal;
          text-transform: uppercase;
          padding: 0 10px;
          text-shadow: 0 2px 4px rgba(0,0,0,0.4);
        }

        .inst-sub {
          font-family: 'Poppins', sans-serif;
          font-size: 7px;
          font-weight: 500;
          color: #CBD5E1;
          margin-top: 0px;
          letter-spacing: 0.8px;
          text-transform: uppercase;
        }

        .profile-area {
          position: relative;
          z-index: 2;
          display: flex;
          flex-direction: column;
          align-items: center;
          margin-top: 10px;
        }

        .photo-frame {
          width: 90px;
          height: 90px;
          background: var(--white);
          border-radius: 20px; 
          position: relative;
        }

        .photo-frame::before {
          content: '';
          position: absolute;
          inset: -2.5px;
          background: var(--gold-gradient);
          border-radius: 22px;
          z-index: -1;
        }

        .photo-frame img {
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          border-radius: 20px;
          display: block;
          margin: 0;
          padding: 0;
        }

        .person-info {
          text-align: center;
          margin-top: 8px;
          padding: 0 10px;
        }

        .name-en {
          font-size: 12px; 
          font-weight: 800;
          color: var(--primary);
          text-transform: uppercase;
          letter-spacing: -0.2px;
          line-height: 1.1;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .name-bn {
          font-size: 11px;
          font-weight: 600;
          color: var(--text-light);
          margin-top: 1px;
        }

        .designation {
          font-size: 7px;
          font-weight: 700;
          color: var(--accent);
          text-transform: uppercase;
          letter-spacing: 1.2px;
          margin-top: 2px;
          background: var(--primary);
          display: inline-block;
          padding: 3px 10px;
          border-radius: 4px;
        }

        .details-table {
          width: 85%;
          margin: 8px auto 0;
          display: grid;
          grid-template-columns: 68px 10px 1fr;
          row-gap: 3.5px;
          font-size: 9px;
        }

        .signature-area {
          position: absolute;
          right: 15px;
          bottom: 13px;
          text-align: center;
          z-index: 2;
        }

        .signature-area img {
          width: 60px;
          display: block;
          margin-bottom: -23px;
        }

        .sig-line {
          width: 60px;
          border-top: 1px solid #000;
          margin-bottom: 2px;
        }

        .sig-text {
          font-size: 6px;
          font-weight: 700;
          color: #000;
        }

        .d-lbl { font-weight: 700; color: var(--text-light); text-transform: uppercase; }
        .d-col { font-weight: 700; color: var(--text-main); text-align: center;}
        .d-val { font-weight: 800; color: var(--text-main); }
        .d-val.blood { color: var(--danger); font-weight: 900; font-size: 9px; }

        .card-footer-color {
          position: absolute;
          bottom: 0; left: 0; width: 100%; height: 11px;
          border-top: 2px solid var(--accent);
          background: var(--primary);
        }

        /* BACK SIDE DESIGN */
        .back-header {
          background: var(--primary);
          padding: 10px 10px;
          text-align: center;
          border-bottom: 2px solid var(--accent);
        }

        .back-header h3 {
          font-family: 'Bebas Neue', sans-serif;
          color: var(--white);
          font-size: 14px;
          font-weight: normal;
          text-transform: uppercase;
          letter-spacing: 1px;
        }

        .back-body {
          padding: 12px 14px;
          display: flex;
          flex-direction: column;
          height: calc(100% - 35px);
          position: relative;
          top: -7px;
        }

        .address-box {
          background: var(--bg-color);
          border: 1px solid #E2E8F0;
          border-left: 3px solid var(--primary);
          border-radius: 4px;
          padding: 8px;
          margin-bottom: 7px;
        }

        .s-title {
          font-size: 8px;
          font-weight: 800;
          color: var(--primary);
          text-transform: uppercase;
          letter-spacing: 0.5px;
          margin-bottom: 3px;
        }

        .s-text {
          font-size: 7px;
          text-transform: capitalize;
          color: var(--text-main);
          font-weight: 600;
          line-height: 1.4;
        }

        .mid-section {
          display: flex;
          justify-content:left;
          gap:15px;
          align-items: center;
          margin-bottom: 10px;
        }

        .qr-holder {
          width: 55px;
          height: 55px;
          background: var(--white);
          padding: 3px;
          border: 1px solid #CBD5E1;
          border-radius: 6px;
          box-shadow: 0 2px 4px rgba(0,0,0,0.05);
        }

        .qr-holder img { width: 100%; height: 100%; display: block; }

        .issue-info {
          display: grid;
          grid-template-columns: auto auto;
          column-gap: 5px;
          row-gap: 2px;
          align-items: center;
          font-size: 5.5px;
          white-space: nowrap;
        }
        .i-lbl { color: var(--text-light); font-weight: 700; text-transform: uppercase; }
        .i-val { color: var(--primary); font-size: 7.5px; font-weight: 800; }
        .status-badge {
          grid-column: 1/-1;
          justify-self: start;
          margin-top: 3px;
          background: #059669;
          color: var(--white);
          font-size: 4.5px;
          padding: 2px 6px;
          border-radius: 5px;
          text-transform: uppercase;
          font-weight: 800;
          white-space: nowrap;
        }

        .terms-box { margin-bottom: 3px; }
        .terms-box ul { padding-left: 12px; margin: 0; }
        .terms-box li { font-size: 6.5px; color: var(--text-light); font-weight: 500; margin-bottom: 3px; line-height: 1.3;}

        .emergency-strip {
          background: #FFF1F2;
          border: 1px dashed #FECDD3;
          border-radius: 6px;
          text-align: center;
          padding: 3px 5px;
          margin-top: 0px;
          margin-bottom: 17px;
          position: relative;
          top: -2px;
        }
        .em-lbl { font-size: 6.5px; color: var(--danger); font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px;}
        .em-num { font-size: 12px; font-weight: 900; color: #BE123C; margin-top: 2px;}

        .return-footer {
          position: absolute;
          bottom: 0; left: 0; width: 100%;
          background: var(--primary);
          color: #CBD5E1;
          font-size: 10px;
          font-family:'Bebas Neue';
          text-align: center;
          padding: 8px 0;
          font-weight: 500;
          letter-spacing: 0.5px;
          text-transform: uppercase;
        }

        /* PRINT SPECIFICATIONS - A4 Landscape, 4 pairs per page */
        @media print {
          body {
            background: none;
            padding: 0;
            margin: 0;
            display: block;
          }
          #print-container {
            padding: 0;
            min-height: auto;
            display: flex;
            flex-wrap: wrap;
            justify-content: space-between;
            align-content: flex-start;
            gap: 0;
            row-gap: 25px;
            column-gap: 0;
          }
          .id-pair {
            display: flex;
            gap: 8px;
          }
          .id-card {
            margin: 0px 5px;
            float: left;
            page-break-inside: avoid;
            box-shadow: none;
            border: 0.5px dashed #94A3B8; 
          }
          @page {
            size: A4 landscape;
            margin: 0.5in;
          }
        }
        
        .loading-screen {
          position: fixed;
          top: 0; left: 0; width: 100%; height: 100%;
          background: white;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
          z-index: 9999;
          font-family: sans-serif;
        }
      </style>
    </head>
    <body>
      <div id="loading" class="loading-screen">
        <h2 style="color: #0B192C;">Preparing ID Cards for Print...</h2>
        <p style="color: #64748B;">Please wait while fonts and images load.</p>
      </div>
      <div id="print-container">
  `;

  teachersToPrint.forEach((t) => {
    const photo = t.profilePicture?.url || 'https://placehold.co/400x400/ffffff/64748b?text=No+Photo';
    const tid = t.teacherCode || '';
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=https://ardm.netlify.app/teacher/${tid}`;
    const dobFormat = formatIdCardFullDate(t.dateOfBirth);
    const joinFormat = formatIdCardDate(t.joiningDate);
    const issuedFormat = formatIdCardDate(new Date());
    const joiningYear = t.joiningDate ? new Date(t.joiningDate).getFullYear() : new Date().getFullYear();
    const validYear = joiningYear && !Number.isNaN(joiningYear) ? joiningYear + 8 : new Date().getFullYear() + 2;

    const addr = (t.permanentAddress && (t.permanentAddress.houseNameEn || t.permanentAddress.houseOrRoad || t.permanentAddress.villageEn || t.permanentAddress.village))
      ? t.permanentAddress
      : (t.presentAddress || {});

    const house = addr.houseNameEn || addr.houseOrRoad || '';
    const village = addr.villageEn || addr.village || '';
    const postOffice = addr.postOffice || '';
    const postCode = addr.postCode || '';
    const upazila = addr.upazilaEn || addr.upazila || '';
    const district = addr.districtEn || addr.district || '';

    htmlContent += `
      <!-- FRONT -->
      <div class="id-pair">
        <div class="id-card">
          <div class="header-bg"></div>
          <div class="header-content">
            <div class="inst-title">Abdur Razzak Dakhil Madrasah</div>
            <div class="inst-sub">Sarafbhata, Rangunia, Chattogram</div>
          </div>
          <div class="profile-area">
            <div class="photo-frame">
              <img src="${photo}" alt="Teacher Photo">
            </div>
          </div>
          <div class="person-info">
            <div class="name-en">${t.fullNameEng || ''}</div>
            <div class="name-bn">${t.fullNameBng || ''}</div>
            <div class="designation">${t.designation || ''}</div>
          </div>
          <div class="details-table">
            <div class="d-lbl">Teacher ID</div><div class="d-col">:</div><div class="d-val">${tid}</div>
            <div class="d-lbl">Mobile</div><div class="d-col">:</div><div class="d-val">${formatIdCardPhone(t.phone)}</div>
            <div class="d-lbl">Blood Group</div><div class="d-col">:</div><div class="d-val blood">${formatIdCardBlood(t.bloodGroup)}</div>
            <div class="d-lbl">Date Of Birth</div><div class="d-col">:</div><div class="d-val">${dobFormat}</div>
          </div>
          <div class="signature-area">
            <img src="${signImg}" alt="Superintendent Signature">
            <div class="sig-line"></div>
            <div class="sig-text">Superintendent</div>
          </div>
          <div class="card-footer-color"></div>
        </div>

        <!-- BACK -->
        <div class="id-card">
          <div class="back-header">
            <h3>Abdur Razzak Dakhil Madrasah</h3>
          </div>
          <div class="back-body">
            <div class="address-box">
              <div class="s-title">Permanent Address</div>
              <div class="s-text">
                <div style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%;">House: ${house},</div>
                <div style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%;"> Vill: ${village}, Post: ${postOffice} - ${postCode}, </div>
                Upazila: ${upazila}, District: ${district}.
              </div>
            </div>

            <div class="mid-section">
              <div class="qr-holder">
                <img src="${qrUrl}" alt="QR Code">
              </div>
              <div class="issue-info">
                <div class="i-lbl">Joined</div>
                <div class="i-val">${joinFormat}</div>
                <div class="i-lbl">Issued</div>
                <div class="i-val">${issuedFormat}</div>
                <div class="i-lbl">Valid till</div>
                <div class="i-val">31 DEC ${validYear}</div>
                <div class="status-badge">Biometric Device ID: ${formatIdCardBiometricId(t.biometricDeviceId)}</div>
              </div>
            </div>
            <div class="terms-box">
              <div class="s-title" style="border-bottom: 1px solid #E2E8F0; padding-bottom: 3px; margin-bottom: 4px;">Terms & Conditions</div>
              <ul>
                <li>This card is property of the institution.</li>
                <li>Must be worn visibly during duty hours.</li>
                <li>If lost, inform the authority immediately.</li>
              </ul>
            </div>
            <div class="emergency-strip">
              <div class="em-lbl">Emergency Contact Number</div>
              <div class="em-num">${formatIdCardPhone(t.emergencyContact?.phone)}</div>
            </div>
          </div>
          <div class="return-footer">
            IF FOUND, PLEASE RETURN TO THE MADRASAH OFFICE.
            <small style="display:block;font:500 7.5px 'Poppins',sans-serif;text-transform:none;letter-spacing:0;margin-top:2px;">01865415088, 01610988489 | ardm.netlify.app</small>
          </div>
        </div>
      </div>
    `;
  });

  htmlContent += `
      </div>
      <script>
        window.onload = function() {
          setTimeout(function() {
            document.querySelectorAll('.name-en').forEach(function(name) {
              if (name.scrollWidth <= name.clientWidth) return;

              var words = name.textContent.trim().split(/\\s+/);
              if (words.length > 1) {
                name.textContent = words.slice(1).join(' ');
                var bengaliName = name.nextElementSibling;
                if (bengaliName && bengaliName.classList.contains('name-bn')) {
                  var bengaliWords = bengaliName.textContent.trim().split(/\\s+/);
                  if (bengaliWords.length > 1) {
                    bengaliName.textContent = bengaliWords.slice(1).join(' ');
                  }
                }
              }
            });
            document.getElementById('loading').style.display = 'none';
            window.print();
          }, 1000);
        }
      <\/script>
    </body>
    </html>
  `;

  printWindow.document.write(htmlContent);
  printWindow.document.close();
};