/**
- ARDM Student Portal — Export Controller
- Excel CSV · 2-per-page PDF Info Sheet · A4 Table Register · Bulk CR80 ID Cards ·
- vCard (.vcf) · Copy IDs.
 *
- ⚠️ প্রিন্ট/এক্সপোর্ট টেমপ্লেটগুলো মূল Index.jsx থেকে অক্ষরে অক্ষরে কপি করা —
-    এগুলো কখনো পরিবর্তন করা যাবে না।
 */
import signImg from '../assets/principal-sign.png';
import { CONFIG, DEFAULT_IMAGE, getPortalSettings } from '../config/systemConfig';
import { canExportStudents, formatBloodGroup, formatDate, toISODate } from '../models/studentModel';
import { printAllAdmissionSlips } from '../utils/admissionSlipPrint';
import { printProtoyonCertificates } from '../utils/protoyonCertificatePrint';

// ── vCard EXPORT HELPERS (ported from register→contact tool) ──
const vcardEscape = (str) => {
  if (str === undefined || str === null) return "";
  return String(str)
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
};

const foldLine = (line) => {
  if (line.length <= 75) return line;
  let out = "";
  let count = 0;
  for (let i = 0; i < line.length; i++) {
    if (count === 75) { out += "\r\n "; count = 0; }
    out += line[i];
    count++;
  }
  return out;
};

const fetchAsBase64 = async (url) => {
  try {
    const res = await fetch(url, { mode: "cors" });
    if (!res.ok) throw new Error("bad status");
    const blob = await res.blob();
    const type = blob.type || "image/jpeg";
    const buf = await blob.arrayBuffer();
    let binary = "";
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return { base64: btoa(binary), type };
  } catch (err) {
    return null;
  }
};

const buildContactAddress = (s) => {
  const street = [s.houseEn, s.villageEn].filter(Boolean).join(", ");
  return `;;${vcardEscape(street)};${vcardEscape(s.upazilaEn)};${vcardEscape(s.unionEn)};;${vcardEscape(s.districtEn)}`;
};

const buildContactNote = (s) => {
  const lines = [
    `নাম: ${s.nameBn}`,
    `Student ID: ${s.id}`,
    `Father: ${s.fatherEn}`,
    `পিতা: ${s.fatherBn ? ` ${s.fatherBn}` : ""}`,
    `Mother: ${s.motherEn}`,
    `মাতা: ${s.motherBn ? ` ${s.motherBn}` : ""}`,
    `Blood Group: ${s.blood || "N/A"}`,
    `BRN: ${s.brn || "N/A"}`,
    `Class: ${s.classEn} · Roll ${s.roll}`
  ];
  return lines.join("\n");
};

const normalizeForVCard = (data) => {
  const contactName = String(data.StudentNameEn || data.StudentNameBn || '').trim();
  return {
    id: data.ID,
    classEn: data.ClassEn,
    roll: data.Roll,
    nameEn: data.StudentNameEn || '',
    nameBn: data.StudentNameBn,
    brn: data.BRN,
    dob: toISODate(data.DOB),
    session: data.Session,
    blood: data.BloodGroup,
    fatherEn: data.FatherNameEn, fatherBn: data.FatherNameBn,
    motherEn: data.MotherNameEn, motherBn: data.MotherNameBn,
    mobile: data.WhatsApp, emergency: data.EmergencyNo,
    houseEn: data.HouseNameEn, villageEn: data.VillageEn,
    unionEn: data.UnionEn, upazilaEn: data.UpazilaEn, districtEn: data.DistrictEn,
    imageUrl: data.ImageURL,
    vcardName: contactName
  };
};

const buildContactVCard = async (data) => {
  const s = normalizeForVCard(data);
  let photoData = null;
  if (s.imageUrl) photoData = await fetchAsBase64(s.imageUrl);

  const lines = [];
  lines.push("BEGIN:VCARD");
  lines.push("VERSION:3.0");
  lines.push(foldLine(`FN:${vcardEscape(s.vcardName)}`));
  lines.push(foldLine(`N:${vcardEscape(s.vcardName)};;;;`));
  if (s.mobile) lines.push(foldLine(`TEL;TYPE=CELL,VOICE:${vcardEscape(s.mobile)}`));
  if (s.emergency && s.emergency !== s.mobile) lines.push(foldLine(`TEL;TYPE=HOME,VOICE:${vcardEscape(s.emergency)}`));
  lines.push(foldLine(`ADR;TYPE=HOME:${buildContactAddress(s)}`));
  if (s.dob) lines.push(`BDAY:${s.dob}`);
  lines.push(foldLine(`ORG:Class ${vcardEscape(s.classEn)} (Roll: ${vcardEscape(s.roll)}) Session: ${vcardEscape(s.session)}`));
  lines.push(foldLine(`TITLE:Student`));
  lines.push(foldLine(`CATEGORIES:ARDM,Class ${vcardEscape(s.classEn)}`));
  lines.push(foldLine(`NOTE:${vcardEscape(buildContactNote(s))}`));
  if (photoData) {
    const subtype = (photoData.type.split("/")[1] || "JPEG").toUpperCase();
    lines.push(foldLine(`PHOTO;ENCODING=b;TYPE=${subtype}:${photoData.base64}`));
  } else if (s.imageUrl) {
    lines.push(foldLine(`PHOTO;VALUE=URI:${s.imageUrl}`));
  }
  lines.push(`REV:${new Date().toISOString()}`);
  lines.push("END:VCARD");
  return lines.join("\r\n");
};

/**
- ctx = { filteredList, currentUser, showToast, setContactProgress, portalSettings }
- (filteredList = বর্তমানে স্ক্রিনে দেখানো লিস্ট)
 */
export const createExportController = ({ filteredList, currentUser, showToast, setContactProgress, portalSettings }) => {
  // --- EXPORT FUNCTIONS (FULL RESTORED) ---
  const getFilteredData = () => {
    return filteredList;
  };

  const checkExportPermission = () => {
    if (!currentUser || currentUser?.role === 'Visitor') {
      showToast("ভিজিটরদের ডাটা ডাউনলোড করার অনুমতি নেই!", "error");
      return false;
    }

    const activeSettings = portalSettings || getPortalSettings();

    // যদি ফিল্টার করা লিস্টে কোনো ডাটা থাকে, প্রতিটি শিক্ষার্থীর শ্রেণির এক্সপোর্ট অনুমতি যাচাই করা হবে
    if (Array.isArray(filteredList) && filteredList.length > 0) {
      const hasUnauthorized = filteredList.some(
        (s) => !canExportStudents(currentUser, s.ClassBn, activeSettings)
      );
      if (hasUnauthorized) {
        showToast(
          currentUser.classBn
            ? `আপনি শুধুমাত্র অনুমোদিত শ্রেণি (${currentUser.classBn}) এর ডাটা ডাউনলোড করতে পারবেন!`
            : "আপনার শিক্ষার্থীর তথ্য এক্সপোর্ট করার অনুমতি নেই!",
          "error"
        );
        return false;
      }
      return true;
    }

    // লিস্ট খালি থাকলে সাধারণ এক্সপোর্ট অনুমতি যাচাই
    if (!canExportStudents(currentUser, null, activeSettings)) {
      showToast("আপনার শিক্ষার্থীর তথ্য এক্সপোর্ট করার অনুমতি নেই!", "error");
      return false;
    }

    return true;
  };

  const handleExportTablePDF = () => {
    if (!checkExportPermission()) return;

    const data = getFilteredData();
    if (!data || data.length === 0) {
      showToast("লিস্ট প্রিন্ট করার জন্য কোনো ডাটা নেই", "error");
      return;
    }

    const w = window.open('', '_blank');
    w.document.write(`
    <html>
    <head>
    <link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@300;400;500;600;700&display=swap" rel="stylesheet">
    
      <title>${CONFIG.APP_NAME} - Register</title>
      <style>
        @media print { @page { size: A4; margin: 12mm 8mm 8mm; } }
        body { font-family: 'Hind Siliguri', sans-serif; font-size: 15px; }
        h2 { text-align:center; margin-bottom:5px; }
        table { width:100%; font-size: 14px; border-collapse: collapse; table-layout: fixed; }
        th, td { border:1px solid #000; padding:3px 5px; vertical-align: top; }
        th { background:#eee; text-align:center; }
        thead { display: table-header-group; }

      .col-img {width : 11%; padding: 3px;}
        .col-small { width: 13.5%; }
        .col-name { width: 27%; }
        .col-family { width: 27%; }
        .col-address { width: 21.5%; }
        img { width: 100%; height: 100%; object-fit: contain; object-position: center center; }
        .block div { margin:0 0; }
        .label { font-weight:bold; }

      </style>
    </head>
 <body>
  <h2>${CONFIG.APP_NAME} - Student Register</h2>
  <p style="text-align:center; font-size:13px; font-weight:bold; margin:4px 0; margin-bottom :0px;">
  Total: ${data.length} | 
  Male: ${data.filter(s => s.Gender === 'Male').length} | 
  Female: ${data.filter(s => s.Gender === 'Female').length}
</p>

<p style="text-align:center; font-size:13.5px; font-weight:bold; margin-bottom:5px;">
  ${[...new Set(data.map(s => s.ClassEn))].length === 1 
    ? `Class: ${data[0].ClassEn}` 
    : [...new Set(data.map(s => s.ClassEn))]
        .map(c => `${c}: ${data.filter(s => s.ClassEn === c).length}`)
        .join(' | ')
  }
</p>

  <table>
    <thead>
      <tr>
        <th class="col-small">Photo</th>
        <th class="col-name">Name Info</th>
        <th class="col-small">Class Info</th>
        <th class="col-family">Family & Phone</th>
        <th class="col-address">Address</th>
      </tr>
    </thead>
    <tbody>
      ${data.map(s => `
        <tr>
          <td class="col-img">
            <img src="${s.ImageURL || DEFAULT_IMAGE }" />
          </td>
          <td class="col-name block">
            <div><span class="label"> ${s.StudentNameBn || ''}</span></div>
            <div><span class="label"> ${s.StudentNameEn || ''}</span></div>
            <div><span class="label"> ID: ${s.ID || ''}</span></div>
          <div><span class="label"> BRN: ${s.BRN || ''}</span></div>
       
          </td>
          <td class="col-small block">
            <div><span class="label">Class:</span> ${s.ClassEn || s.ClassBn || ''}</div>
            <div><span class="label">Roll:</span> ${s.Roll || ''}</div>
            <div><span class="label">Blood:</span> ${s.BloodGroup || ''}</div>
            <div><span class="label">${s.Gender || ''}</span> </div>
            
          </td>
          <td class="col-family block">
            <div><span class="label">পিতা:</span> ${s.FatherNameBn || ''}</div>
            <div><span class="label">মাতা:</span> ${s.MotherNameBn || ''}</div>
            <div><span class="label">Phone:</span> ${s.WhatsApp || ''}</div>
         <div><span class="label">DOB:</span> ${formatDate(s.DOB) || ''}</div>
         
          </td>
          <td class="col-address block">
            <div>
              ${s.HouseNameBn || ''}, ${s.VillageBn || ''}, 
              ${s.UnionBn || ''}, ${s.UpazilaBn || ''}, 
              ${s.DistrictBn || ''}
            </div>
          </td>
        </tr>
      `).join('')}
    </tbody>
  </table>
 <script>
  window.onload = function () {
    setTimeout(() => {
      window.print();
    }, 800); // QR + photo load হওয়ার সময় দেয়
  };
</script>

</body>

    </html>
    `);
    w.document.close();
  };

  const stripBiometricCommas = (val) =>
    String(val ?? '').replace(/,/g, ' ').replace(/\s+/g, ' ').trim();

  const splitStudentBiometricName = (rawName, maxLen = 24) => {
    const cleanName = stripBiometricCommas(rawName);
    if (!cleanName) return { firstName: '', lastName: '' };
    if (cleanName.length <= maxLen) {
      return { firstName: cleanName, lastName: '' };
    }

    const parts = cleanName.split(' ').filter(Boolean);
    let first = '';
    let last = '';

    if (parts.length === 3) {
      first = parts.slice(0, 2).join(' ');
      last = parts.slice(2).join(' ');
    } else if (parts.length === 4) {
      first = parts.slice(0, 2).join(' ');
      last = parts.slice(2, 4).join(' ');
    } else if (parts.length > 1) {
      last = parts[parts.length - 1];
      first = parts.slice(0, -1).join(' ');
    } else {
      first = cleanName.slice(0, maxLen);
      last = cleanName.slice(maxLen, maxLen * 2);
    }

    if (first.length > maxLen) {
      const overflow = first.slice(maxLen).trim();
      first = first.slice(0, maxLen).trim();
      last = [overflow, last].filter(Boolean).join(' ').trim();
    }

    return {
      firstName: first.slice(0, maxLen).trim(),
      lastName: last.slice(0, maxLen).trim()
    };
  };

  const extractStudentMiddleSixDigits = (rawId) => {
    const digits = String(rawId ?? '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.length <= 6) return digits;
    const start = Math.floor((digits.length - 6) / 2);
    return digits.slice(start, start + 6);
  };

  const formatStudentBiometricDate = (raw) => {
    if (!raw) return '';
    const dt = new Date(raw);
    if (Number.isNaN(dt.getTime())) return String(raw).slice(0, 10);
    return dt.toISOString().split('T')[0];
  };

 const handleExportBiometricCSV = () => {
    if (!checkExportPermission()) return;

    const dataToExport = getFilteredData();
    if (!dataToExport || dataToExport.length === 0) {
      return showToast('বায়োমেট্রিক CSV ডাউনলোড করার জন্য কোনো ডাটা নেই!', 'error');
    }

    const headers = [
      'Emp ID',
      'First Name',
      'Last Name',
      'Department',
      'Position',
      'Gender',
      'Card Number',
      'Hired Date',
      'Email Address',
      'Title',
      'Birthday',
      'Phone',
      'Address',
      'Termination Date',
      'Termination Reason',
      'Country and Region',
      'City',
      'Privilege',
      'Password'
    ];

    const rows = dataToExport.map((s) => {
      const addr = s.presentAddress || {};
      const empId = s.biometricDeviceId ?? s.BiometricId ?? '';
      const rawName = s.fullNameEng || s.StudentNameEn || s.fullNameBng || s.StudentNameBn || '';
      const { firstName, lastName } = splitStudentBiometricName(rawName, 24);
      const department = s.classEn || s.ClassEn || s.classBn || s.ClassBn || 'Student';
      const rollVal = s.roll ?? s.Roll;
      const position = rollVal !== undefined && rollVal !== null && String(rollVal) !== ''
        ? `Roll ${rollVal}`
        : 'Student';
      const genderVal = s.gender || s.Gender || '';
      const cardNumber = '';
      const hiredDate = '';
      const emailVal = '';
      const titleVal = '';
      const birthdayVal = formatStudentBiometricDate(s.dateOfBirth || s.DOB);
      const phoneVal = (s.phone || s.WhatsApp) ? String(s.phone || s.WhatsApp).trim() : '';
      const englishHouseName =
        addr.houseNameEn ||
        s.HouseNameEn ||
        (addr.houseNameBn && !/[\u0980-\u09FF]/.test(addr.houseNameBn) ? addr.houseNameBn : '') ||
        (s.HouseNameBn && !/[\u0980-\u09FF]/.test(s.HouseNameBn) ? s.HouseNameBn : '');
      const terminationDate = '';
      const terminationReason = '';
      const countryRegion =
        addr.divisionEn || s.DivisionEn || addr.districtEn || s.DistrictEn || 'Bangladesh';
      const city =
        addr.upazilaEn || s.UpazilaEn || addr.districtEn || s.DistrictEn || '';
      const privilegeVal = 'User';
      const passwordVal = extractStudentMiddleSixDigits(s.studentCode || s.ID);

      return [
        empId,
        firstName,
        lastName,
        department,
        position,
        genderVal,
        cardNumber,
        hiredDate,
        emailVal,
        titleVal,
        birthdayVal,
        phoneVal,
        englishHouseName,
        terminationDate,
        terminationReason,
        countryRegion,
        city,
        privilegeVal,
        passwordVal
      ]
        .map((f) => stripBiometricCommas(f))
        .join(',');
    });

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      headers.join(',') +
      '\n' +
      rows.join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.href = encodedUri;
    link.download = `Biometric_Students_${new Date().toLocaleDateString()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`${dataToExport.length} জনের বায়োমেট্রিক CSV ডাউনলোড হয়েছে`, 'success');
  };

  const handleExportExcel = () => {
    if (!checkExportPermission()) return;

    const dataToExport = getFilteredData();
    if (dataToExport.length === 0)  return showToast("এক্সেল ডাউনলোড করার জন্য কোনো ডাটা নেই!", "error");

    const headers = [
      "ID", "Time", "Session", "Name (Bn)", "Name (En)", "Roll", "Class (Bn)", "Class (En)", 
      "BRN", "DOB", "Blood", "Gender","Father (Bn)", "Father (En)", "Mother (Bn)", "Mother (En)", 
      "Mobile", "Emergency", "House (Bn)", "House (En)", "Village (Bn)", "Village (En)", 
      "Union (Bn)", "Union (En)", "Ward", "Upazila (Bn)", "Upazila (En)", 
      "District (Bn)", "District (En)", "Image URL", "Status"
    ];

    const rows = dataToExport.map(s => [
          s.ID, s.Time, s.Session, s.StudentNameBn, s.StudentNameEn, s.Roll, s.ClassBn, s.ClassEn,
          `'${s.BRN}`, s.DOB, s.BloodGroup, s.Gender,s.FatherNameBn, s.FatherNameEn, s.MotherNameBn, s.MotherNameEn,
          `'${s.WhatsApp}`, `'${s.EmergencyNo}`, s.HouseNameBn, s.HouseNameEn, s.VillageBn, s.VillageEn,
          s.UnionBn, s.UnionEn, s.WardNo, s.UpazilaBn, s.UpazilaEn, s.DistrictBn, s.DistrictEn,
          s.ImageURL, s.Status
        ].map(f => `"${f || ''}"`).join(",")
    );

    const csvContent = "data:text/csv;charset=utf-8,\uFEFF" + headers.join(",") + "\n" + rows.join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.href = encodedUri;
    link.download = `Student_Data_${new Date().toLocaleDateString()}.csv`;

    link.click();
  };

  const handleCopyAllIds = async () => {
    const list = filteredList;
    if (!list || list.length === 0) {
      return showToast("কপি করার জন্য কোনো আইডি নেই", "error");
    }
    const idsText = list.map(s => s.ID).filter(Boolean).join(', ');
    try {
      await navigator.clipboard.writeText(idsText);
      showToast(`${list.length}টি স্টুডেন্ট আইডি কপি হয়েছে`, "success");
    } catch (e) {
      showToast("কপি করা যায়নি", "error");
    }
  };

  const handleExportContacts = async () => {
    if (!checkExportPermission()) return;

    const list = getFilteredData();
    if (!list || list.length === 0) {
      return showToast("কন্টাক ডাউনলোড করার জন্য কোনো ডাটা নেই", "error");
    }

    setContactProgress({ show: true, current: 0, total: list.length, name: '' });

    try {
      const cards = [];
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        setContactProgress({ show: true, current: i, total: list.length, name: s.StudentNameEn || s.StudentNameBn || '' });
        cards.push(await buildContactVCard(s));
      }
      setContactProgress({ show: true, current: list.length, total: list.length, name: '' });

      const vcfText = cards.join("\r\n");
      const blob = new Blob([vcfText], { type: "text/vcard;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ARDM_Contacts_${list.length}_${new Date().toISOString().slice(0,10)}.vcf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      showToast(`${list.length} টি কন্টাক কার্ড ডাউনলোড হয়েছে`, "success");
    } catch (e) {
      showToast("কন্টাক তৈরি করতে সমস্যা হয়েছে", "error");
    } finally {
      setTimeout(() => setContactProgress({ show: false, current: 0, total: 0, name: '' }), 300);
    }
  };

  const handleExportPDF = () => {
    if (!checkExportPermission()) return;

    const dataToExport = getFilteredData();
    if (dataToExport.length === 0) return showToast("ইনফো শিটের জন্য কোনো ডাটা পাওয়া যায়নি!", "error");

    const printWindow = window.open('', '_blank', 'height=900,width=1100');
    if (!printWindow) {
      return alert("পপআপ ব্লক হয়েছে!");
    }

    printWindow.document.write(`
    <html>
    <head>
      <title>Student Information Sheet</title>
      <style>
        @media print {
          @page { size: A4; margin: 10mm; }
        }

        body {
          font-family: Arial, sans-serif;
          font-size: 11px;
          margin: 0;
        }

        .page {
          page-break-after: always;
        }

        .student-card {
          border: 2px solid #000;
          padding: 8px;
          margin-bottom: 38px;
          height: 48%;
          box-sizing: border-box;
        }

        .header {
          text-align: center;
          border-bottom: 2px solid #000;
          margin-bottom: 6px;
        }

        .header h2 {
          margin: 0;
          font-size: 20px;
        }

        .header p {
          margin: 0;
          font-size: 15px;
        }

        .top-row {
          display: flex;
          gap: 10px;
        }

        .photo-box {
          width: 110px;
          text-align: center;
        }

        .photo-box img {
          width: 100px;
          height: 110px;
          border: 1px solid #000;
        }

        table {
        font-size : 13px;
          width: 100%;
          border-collapse: collapse;
        }

        td {
          border: 1px solid #000;
          padding: 3px;
          vertical-align: top;
        }

        .label {
          width: 35%;
          font-weight: bold;
        }

        .footer {
          margin-top: 28px;
          display: flex;
          justify-content: space-between;
        }

        .sign {
          border-top: 1px solid #000;
          width: 150px;
          text-align: center;
          font-size: 10px;
        }
      </style>
    </head>
    <body>
    `);

    dataToExport.forEach((s, i) => {
      if (i % 2 === 0) printWindow.document.write(`<div class="page">`);

      printWindow.document.write(`
        <div class="student-card">
          <div class="header">
            <h2>${CONFIG.APP_NAME}</h2>
            <p>Student Information Form</p>
          </div>

          <div class="top-row">
            <div class="photo-box">
              <img src="${s.ImageURL || DEFAULT_IMAGE}">
              <div>Roll: ${s.Roll}</div>
              <div>Class: ${s.ClassEn || s.ClassBn}</div>
            </div>

            <table>
              <tr><td class="label">শিক্ষার্থীর নাম :</td><td>${s.StudentNameBn}</td></tr>
              <tr><td class="label">Student's Name :</td><td>${s.StudentNameEn}</td></tr>
               <tr><td class="label">Student ID :</td><td>${s.ID}</td></tr>
              <tr><td class="label">জন্ম নিবন্ধন নং :</td><td>${s.BRN}</td></tr>
              <tr><td class="label">Date of Birth :</td><td>${formatDate(s.DOB)}</td></tr>
              <tr><td class="label">Blood Group :</td><td>${s.BloodGroup}</td></tr>
                <tr><td class="label">Gender :</td><td>${s.Gender}</td></tr>
              <tr><td class="label">Session :</td><td>${s.Session}</td></tr>

              <tr><td class="label">পিতার নাম :</td><td>${s.FatherNameBn}</td></tr>
              <tr><td class="label">Father's Name :</td><td>${s.FatherNameEn}</td></tr>
              <tr><td class="label">মাতার নাম :</td><td>${s.MotherNameBn}</td></tr>
              <tr><td class="label">Mother's Name :</td><td>${s.MotherNameEn}</td></tr>

              <tr><td class="label">মোবাইল :</td><td>${s.WhatsApp}</td></tr>
              <tr><td class="label">জরুরী নম্বর :</td><td>${s.EmergencyNo}</td></tr>

              <tr><td class="label">ঠিকানা (বাংলা) :</td>
                <td>${s.HouseNameBn || ''}, ${s.VillageBn || ''}, ${s.UnionBn || ''}, ${s.UpazilaBn || ''}, ${s.DistrictBn || ''}</td>
              </tr>

              <tr><td class="label">Address (English) :</td>
                <td>${s.HouseNameEn || ''}, ${s.VillageEn || ''}, ${s.UnionEn || ''}, ${s.UpazilaEn || ''}, ${s.DistrictEn || ''}</td>
              </tr>
            </table>
          </div>

          <div class="footer">
            <div class="sign">Guardian's Signature</div>
            <div class="sign">Head Teacher</div>
          </div>
        </div>
      `);

      if (i % 2 === 1 || i === dataToExport.length - 1)
        printWindow.document.write(`</div>`);
    });

    printWindow.document.write(`
      <script>
        window.onload = function() {
          window.print();
        }
      <\/script>
    </body></html>
    `);

    printWindow.document.close();
  };

  const handleExportAllIDCards = (designId = 'classic', curveEnabled = true) => {
    if (!checkExportPermission()) return;
    const solidBlack = designId === 'solid-black';
    const emerald = designId === 'emerald';
    const royalNavy = designId === 'royal-navy';
    const premiumGreen = designId === 'premium-green';
    const premiumPink = designId === 'premium-pink';
    const roseGradient = designId === 'rose-gradient';
    const roseSolid = designId === 'rose-solid';
    const roseGradientSoft = designId === 'rose-gradient-soft';
    const anyRose = roseGradient || roseSolid || roseGradientSoft;
    const cardBackground = roseGradientSoft ? '#FCC0D2' : (solidBlack || emerald || royalNavy || premiumGreen || premiumPink || anyRose) ? '#FFFFFF' : '#E5EDF8';
    const headerBackground = solidBlack ? '#000000' : emerald ? '#0F766E' : royalNavy ? '#163A70' : premiumGreen ? '#064E3B' : premiumPink ? '#9F1239' : roseGradient ? 'linear-gradient(135deg,#C4003A 0%,#EC0A4A 32%,#F54A86 62%,#F8A4C4 82%,#FDF2F7 100%)' : roseGradientSoft ? '#ED1252' : roseSolid ? '#ED1252' : 'linear-gradient(to bottom, #12315C 0%, #245AA5 100%)';
    const accentBackground = roseGradientSoft ? '#FCC0D2' : (solidBlack || emerald || royalNavy || premiumGreen || premiumPink) ? '#FFFFFF' : anyRose ? '#FFF4F8' : '#CFDEF0';
    const qrBackground = roseGradientSoft ? '#FCC0D2' : (solidBlack || emerald || royalNavy || premiumGreen || premiumPink) ? '#FFFFFF' : anyRose ? '#FFF7FA' : '#C9DCF4';
    const borderColor = (solidBlack || emerald || royalNavy || premiumGreen || premiumPink) ? '#D1D5DB' : anyRose ? '#F3A6C1' : '#B4C7E0';
    const primaryColor = solidBlack ? '#000000' : emerald ? '#0F766E' : royalNavy ? '#163A70' : premiumGreen ? '#064E3B' : premiumPink ? '#9F1239' : roseGradient ? '#EC0A4A' : (roseGradientSoft || roseSolid) ? '#ED1252' : '#163E73';

    const list = getFilteredData();
    if (list.length === 0) return showToast("আইডি কার্ডের জন্য কোনো ডাটা নেই", "error");

    // ── Front bottom smooth wave (single element, no pseudo) ──
    const curveSvg =
      `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 24' preserveAspectRatio='none'>` +
      `<path fill='${primaryColor}' d='M0,24 L0,0 C20,0 30,8 50,8 C70,8 80,2 95,2 C120,2 125,20 148,20 C160,20 165,17 178,17 C190,17 195,22 200,24 Z'/>` +
      `</svg>`;
    const curveUrl = `url("data:image/svg+xml,${encodeURIComponent(curveSvg)}")`;

    const w = window.open('', '_blank');
    if (!w) return showToast("Popup blocked. ব্রাউজারের popup permission দিন", "error");

    w.document.write(`
    <html>
    <head>
      <title>All ID Cards</title>
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+Bengali:wght@400;600;700&display=swap');
        @import url('https://fonts.googleapis.com/css2?family=Oswald:wght@500;700&display=swap');

        @media print {
          @page { size: A4 landscape; margin: 0mm; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }

        body {
          font-family: 'Noto Sans Bengali', sans-serif;
          margin: 0;
        }

        
  .page {
    width: 297mm;
    height: 210mm;
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    grid-template-rows: repeat(2, 1fr);
    gap: 20px;
    justify-items: center;
    align-items: center;
    page-break-after: always;
    
  }
        .print-container {
          display: flex;
          gap: 2px;
          align-items: flex-start;
        }

        .id-card-box {
          width: 2.125in;
          height: 3.375in;
          position: relative;
          background: ${cardBackground};
          border-radius: 8px;
          overflow: hidden;
          border: 1px solid ${borderColor};
          box-sizing: border-box;
        }

        .front-header {
          background: ${headerBackground};
          height: 65px;
          color: white;
          text-align: center;
          display: flex;
          flex-direction: column;
          justify-content: center;
          position: relative;
          z-index: 1;
        }

        .front-header-main {
          height: 95px;
          display: block;
          border-radius: 0 0 50% 50% / 0 0 22px 22px;
          overflow: hidden;
        }
 
        .front-header-main h2 {
          position: absolute;
          top: 12px;
          left: 5px;
          right: 5px;
        }
 
        .front-header-main p {
          position: absolute;
          top: 30px;
          left: 5px;
          right: 5px;
        }

        .front-header h2 {
          font-size: 11.5px;
          margin: 0;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          font-family: 'Oswald', sans-serif;
          padding: 0 5px;
        }

        .front-header p {
          font-size: 9px;
          margin: 2px 0 0;
          opacity: 0.8;
        }

        .session-year-line {
          display: flex;
          align-items: center;
          justify-content: flex-start;
          gap: 4px;
        }

        .rfid-signal {
          width: 16px;
          height: 16px;
          color: #163E73;
          flex-shrink: 0;
        }

        .photo-box {
          width: 72px;
          height: 72px;
          margin: -42px auto 0;
          position: relative;
          z-index: 2;
          background: white;
          padding: 3px;
          border-radius: 6px;
          box-shadow: 0 3px 8px rgba(0,0,0,0.15);
        }

        .photo-box img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          border-radius: 4px;
          display: block;
        }

        .student-info {
          text-align: center;
          margin-top: 7px;
          margin-bottom: 7px;
        }

        .s-name-en { font-size: 12px; font-weight: 800; color: #000; text-transform: uppercase; line-height: 1.2; }
        .s-name-bn { font-size: 11px; font-weight: 600; color: #000; }

        .id-pill {
          background: ${primaryColor};
          color: white;
          font-size: 9px;
          padding: 1px 8px;
          border-radius: 10px;
          display: inline-block;
          margin: 2px 0 2px;
          font-weight: bold;
        }

        .info-table { width: 92%; margin: 0 auto; border-collapse: collapse; position: relative; z-index: 1; }

        .info-table td {
          font-size: 10.5px;
          padding: 1.5px 5px;
          color: #000;
          vertical-align: middle;
        }

        .info-table .lbl { font-weight: 700; color: #333; width: 40px; text-align: left; }
        .info-table .val { font-weight: 600; text-align: left; }
        .info-table .row-border { border-bottom: 1px dotted #C2D3E8; }

        .signature-area {
          position: absolute;
          bottom: 8px;
          right: 15px;
          text-align: center;
          z-index: 2;
        }

        .front-curve {
          position: absolute;
          left: 0;
          bottom: 0;
          width: 100%;
          height: 24px;
          background-image: ${curveUrl};
          background-repeat: no-repeat;
          background-size: 100% 100%;
          z-index: 0;
          pointer-events: none;
        }

        .sig-line { width: 60px; border-top: 1px solid #000000; margin-bottom: 2px; }
        .sig-text { font-size: 6px; font-weight: 700; color: #000; }

        .back-container {
          height: 100%;
          display: flex;
          flex-direction: column;
          background: ${cardBackground};
          position: relative;
        }

        .back-content {
          flex: 1;
          padding: 10px 18px;
          display: flex;
          flex-direction: column;
          align-items: center;
          position: relative;
          z-index: 1;
        }

        .guardian-card {
          width: 100%;
          border: 1px solid ${borderColor};
          background: ${accentBackground};
          border-radius: 6px;
          padding: 6px;
          margin-bottom: 8px;
          text-align: left;
          box-sizing: border-box;
        }

        .section-title {
          font-size: 8px;
          font-weight: 700;
          text-transform: uppercase;
          color: #000;
          margin-bottom: 3px;
          border-bottom: 1px solid #B5C9E2;
          padding-bottom: 2px;
          display: block;
        }

        .address-text { font-size: 9px; color: #000; line-height: 1.3; font-weight: 500; }

        .qr-wrapper {
          display: flex;
          align-items: center;
          gap: 8px;
          margin: 5px 0 8px;
          width: 100%;
          background: ${qrBackground};
          padding: 4px;
          border: 1px dashed ${solidBlack ? '#111111' : emerald ? '#0F766E' : royalNavy ? '#163A70' : premiumGreen ? '#064E3B' : premiumPink ? '#BE123C' : anyRose ? '#F54A86' : '#3F70B8'};
          border-radius: 6px;
          box-sizing: border-box;
        }

        .qr-img { width: 55px; height: 55px; display: block; }

        .validity-info { flex: 1; text-align: left; }

        .valid-label { font-size: 7px; color: #000; text-transform: uppercase; font-weight: 700; }
        .valid-year {
          font-size: 14px;
          font-weight: 800;
          color: #000;
          font-family: 'Oswald', sans-serif;
          display: block;
          margin-top: -2px;
        }

        .scan-hint { font-size: 6px; color: #000; margin-top: 2px; }
        .biometric-device-id { font-size: 6px; color: #000; margin-top: 2px; overflow-wrap: anywhere; }

        .rules-list { width: 100%; text-align: left; margin-bottom: auto; }

        .rules-list ul { margin: 0; padding-left: 12px; }

        .rules-list li {
          font-size: 7px;
          color: #000;
          margin-bottom: 2px;
          line-height: 1.2;
        }

        .emergency-footer {
          width: 100%;
          margin-top: 5px;
          background: #fee2e2;
          border: 1px solid #fecaca;
          border-radius: 4px;
          padding: 4px;
          text-align: center;
          box-sizing: border-box;
        }

        .emergency-label { font-size: 7px; color: #dc2626; font-weight: 700; text-transform: uppercase; }
        .emergency-num { font-size: 10px; font-weight: 800; color: #b91c1c; }

        .return-strip {
          background: ${primaryColor};
          color: white;
          font-size: 7px;
          text-align: center;
          padding: 4px 0;
          width: 100%;
          margin-top: 5px;
        }
      </style>
    </head>
    <body>
    `);

    list.forEach((data, i) => {
      const qrData = `${window.location.origin}/${data.ID}`;
      const qrImage = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(qrData)}`;

      if (i % 4 === 0) {
        if (i !== 0) w.document.write(`</div>`);
        w.document.write(`<div class="page">`);
      }

      w.document.write(`
        <div class="print-container">

          <!-- FRONT -->
          <div class="id-card-box">
            <div class="front-header front-header-main">
              <h2>${CONFIG.APP_NAME}</h2>
              <p>Sarafbhata, Rangunia, Chattogram</p>
            </div>

            <div class="photo-box">
              <img src="${data.ImageURL || 'https://via.placeholder.com/150'}" />
            </div>

            <div class="student-info">
              <div class="s-name-en">${data.StudentNameEn}</div>
              <div class="s-name-bn">${data.StudentNameBn}</div>
              <div class="id-pill">ID: ${data.ID}</div>
            </div>

            <table class="info-table">
              <tr class="row-border">
                <td class="lbl">Class</td>
                <td class="val">: ${data.ClassEn} | Roll: ${data.Roll}</td>
              </tr>
              <tr class="row-border">
                <td class="lbl">Father</td>
                <td class="val">: ${data.FatherNameBn}</td>
              </tr>
              <tr class="row-border">
                <td class="lbl">Mother</td>
                <td class="val">: ${data.MotherNameBn}</td>
              </tr>
              <tr class="row-border">
                <td class="lbl">DOB</td>
                <td class="val">: <span style="font-weight:800;">${formatDate(data.DOB)}</span></td>
              </tr>
              <tr class="row-border">
                <td class="lbl">Blood</td>
                <td class="val">: <span style="color:#ef4444; font-weight:800;">${formatBloodGroup(data.BloodGroup)}</span></td>
              </tr>
              <tr>
                <td class="lbl">Mobile</td>
                <td class="val">: ${data.WhatsApp}</td>
              </tr>
            </table>

            <div class="signature-area">
              <img src="${signImg}" style="width:60px; display:block; margin-bottom:-23px;" />
              <div class="sig-line"></div>
              <div class="sig-text">Superintendent</div>
            </div>

            ${curveEnabled ? '<div class="front-curve"></div>' : ''}
          </div>

          <!-- BACK -->
          <div class="id-card-box">
            <div class="back-container">

              <div class="front-header" style="height: 50px;">
                <h2>${CONFIG.APP_NAME}</h2>
              </div>

              <div class="back-content">
                <div class="guardian-card">
                  <span class="section-title">Permanent Address</span>
             <div class="address-text">
    ${
      [
        data.HouseNameBn,
        data.VillageBn,
        data.UnionBn,
        data.UpazilaBn,
        data.DistrictBn
      ]
      .filter(Boolean)
      .join(', ')
    }।
  </div>

                </div>

                <div class="qr-wrapper">
                  <img src="${qrImage}" class="qr-img" />
                  <div class="validity-info">
                    <div class="valid-label">Academic Session</div>
                    <div class="session-year-line">
                      <div class="valid-year">${String(data.Session || '').match(/\d{4}/)?.[0] || data.Session || ''}</div>
                      <svg class="rfid-signal" viewBox="0 0 24 24" fill="none" aria-label="RFID enabled">
                        <circle cx="5" cy="12" r="1.8" fill="currentColor"/>
                        <path d="M9.2 8.2C10.8 9.8 10.8 14.2 9.2 15.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
                        <path d="M12.8 5.5C16.3 9 16.3 15 12.8 18.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
                        <path d="M16.4 3C21.3 7.9 21.3 16.1 16.4 21" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
                      </svg>
                    </div>
                    <div class="scan-hint">Scan to verify student profile</div>
                    <div class="biometric-device-id">Biometric Device ID: ${data.BiometricId || data.biometricDeviceId || 'N/A'}</div>
                  </div>
                </div>

                <div class="rules-list">
                  <span class="section-title">Instructions</span>
                  <ul>
                    <li>This card is non-transferable.</li>
                    <li>Must be worn during institution hours.</li>
                    <li>Report lost card immediately to office.</li>
                    <li>Phone : 01865415088 | 01837713062</li>
                    <li>Email : raisulislamsaied@gmail.com</li>
                  </ul>
                </div>

                <div class="emergency-footer">
                  <div class="emergency-label">this id card is valid until
  </div>
                  <div class="emergency-num" style="text-transform: uppercase;">31 January ${parseInt(data.Session) + 1}</div>
                </div>

              </div>

              <div class="return-strip">
                If found, please return to the madrasah office.
              </div>
            </div>
          </div>

        </div>
      `);
    });

    if (list.length > 0) {
      w.document.write(`</div>`);
    }

    w.document.write(`
    <script>
    window.onload = function () {
      setTimeout(() => {
        window.print();
      }, 700);
    };
    </script>
    </body>
    </html>
    `);

    w.document.close();
  };

  const handleExportAllAdmissionSlips = () => {
    if (!checkExportPermission()) return;
    printAllAdmissionSlips(filteredList);
  };
  const handleExportProtoyonCertificates = () => {
    if (!checkExportPermission()) return;
    const data = getFilteredData();
    if (!data || data.length === 0) {
      showToast('প্রত্যয়ন পত্র তৈরির জন্য কোনো শিক্ষার্থী নেই!', 'error');
      return;
    }
    try {
      printProtoyonCertificates(data);
    } catch (error) {
      showToast(error?.message || 'প্রত্যয়ন পত্র তৈরি করা যায়নি।', 'error');
    }
  };
const handleExportExcelBijoy = () => {
    if (!checkExportPermission()) return;

    const dataToExport = getFilteredData();
    if (dataToExport.length === 0) return showToast("এক্সেল ডাউনলোড করার জন্য কোনো ডাটা নেই!", "error");

    const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const isPreKar = (n) => n === "ি" || n === "ৈ" || n === "ে";
    const isHalant = (n) => n === "্";
    const isBanjonborno = (n) =>
      n === "ক" || n === "খ" || n === "গ" || n === "ঘ" || n === "ঙ" || n === "চ" || n === "ছ" || n === "জ" || n === "ঝ" || n === "ঞ" || n === "ট" || n === "ঠ" || n === "ড" || n === "ঢ" || n === "ণ" || n === "ত" || n === "থ" || n === "দ" || n === "ধ" || n === "ন" || n === "প" || n === "ফ" || n === "ব" || n === "ভ" || n === "ম" || n === "শ" || n === "ষ" || n === "স" || n === "হ" || n === "য" || n === "র" || n === "ল" || n === "য়" || n === "ং" || n === "ঃ" || n === "ঁ" || n === "ৎ";

    const uni2bijoyMap = {"।":"|","‘":"Ô","’":"Õ","“":"Ò","”":"Ó","্র্য":"ª¨","র‌্য":"i¨","ক্ক":"°","ক্ট":"±","ক্ত":"³","ক্ব":"K¡","স্ক্র":"¯Œ","ক্র":"µ","ক্ল":"K¬","ক্ষ্ন":"¶è","ক্ষ্ণ":"¶è","হ্ম":"þ","ক্ষ্ম":"²","ঙ্ক্ষ":"•¶","ক্ষ":"¶","ক্স":"·","ক্ম":"´","ঙ্গু":"½y","গু":"¸","গ্ধ":"»","গ্ন":"Mœ","গ্ম":"M¥","গ্লু":"Møæ","গ্ল":"Mø","গ্রু":"Mªæ","ঘ্ন":"Nœ","ঙ্ক":"¼","ঙ্খ":"•L","ঙ্গ":"½","ঙ্ঘ":"•N","চ্চ":"”P","চ্ছ":"”Q","চ্ছ্ব":"”Q¡","চ্ঞ":"”T","জ্জ্ব":"¾¡","জ্জ":"¾","জ্ঝ":"À","জ্ঞ":"Á","জ্ব":"R¡","ঞ্চ":"Â","ঞ্ছ":"Ã","ঞ্জ":"Ä","ঞ্ঝ":"Å","ট্ট":"Æ","ট্ব":"U¡","ট্ম":"U¥","ড্ড":"Ç","ণ্ট":"È","ণ্ঠ":"É","ন্স":"Ý","ণ্ড":"Ð","ন্তু":"š‘","ণ্ব":"Y^","ত্ত্ব":"Ë¡","ন্ত্ব":"šÍ¡","ত্ত":"Ë","ত্থ":"Ì","ত্ন":"Zœ","ত্ম":"Z¥","ত্ব":"Z¡","ত্রু":"Îæ","ত্রূ":"Îƒ","থ্ব":"_¡","দ্গ":"˜M","দ্ঘ":"˜N","দ্দ":"Ï","দ্ধ":"×","ন্দ্ব":"›Ø","দ্ব":"Ø","দ্ভ্র":"™£","দ্ভ":"™¢","দ্ম":"Ù","দ্রু":"`ªæ","শ্রু":"kÖæ","প্রু":"cÖæ","প্লু":"cøæ","ধ্ব":"aŸ","ধ্ম":"a¥","ন্ট":"›U","ন্ঠ":"Ú","ন্ড":"Û","ন্ত্র":"š¿","ন্ত":"šÍ","স্ত্র":"¯¿","ত্র":"Î","ন্থ":"š’","ন্দ":"›`","ন্ধ":"Ü","ণ্ণ":"Yœ","ণ্ন":"Yœ","ন্ন":"bœ","ন্ব":"š^","ন্ম":"b¥","প্ট":"Þ","প্ত":"ß","প্ন":"cœ","প্প":"à","প্ল":"cø","প্স":"á","ফ্ল":"d¬","ব্জ":"â","ব্দ":"ã","ব্ধ":"ä","ব্ব":"eŸ","ব্ল":"eø","ভ্র":"å","ম্ন":"gœ","ম্প":"¤ú","ম্ফ":"ç","ম্ব":"¤^","ম্ভ":"¤¢","ম্ভ্র":"¤£","ম্ম":"¤§","ম্ল":"¤ø","ড়ু":"o–","ঢ়ু":"p–","রু":"iæ","রূ":"iƒ","ল্ক":"é","ল্গ":"ê","ল্প":"í","ল্ট":"ë","ল্ড":"ì","ল্ফ":"î","ল্ব":"j¦","ল্ম":"j¥","ল্ল":"jø","শু":"ï","শ্চ":"ð","শ্ছ":"ñ","শ্ন":"kœ","শ্ব":"k¦","শ্ম":"k¥","শ্ল":"kø","ষ্ক":"®‹","ষ্ক্র":"®Œ","ষ্ট":"ó","ষ্ঠ":"ô","ষ্ণ":"ò","ষ্প":"®ú","ষ্ফ":"õ","ষ্ম":"®§","স্ক":"¯‹","স্ট":"÷","স্খ":"ö","স্তু":"¯‘","স্ত":"¯Í","স্থ":"¯’","স্ন":"mœ","স্প":"¯ú","স্ফ":"ù","স্ব":"¯^","স্ম":"¯§","স্ল":"¯ø","হ্ব":"nŸ","হু":"û","হ্ণ":"nè","হ্ন":"ý","হ্ল":"n¬","হৃ":"ü","র্":"©","্র":"ª","্য":"¨","্":"&","আ":"Av","অ":"A","ই":"B","ঈ":"C","উ":"D","ঊ":"E","ঋ":"F","এ":"G","ঐ":"H","ও":"I","ঔ":"J","ক":"K","খ":"L","গ":"M","ঘ":"N","ঙ":"O","চ":"P","ছ":"Q","জ":"R","ঝ":"S","ঞ":"T","ট":"U","ঠ":"V","ড":"W","ঢ":"X","ণ":"Y","ত":"Z","থ":"_","দ":"`","ধ":"a","ন":"b","প":"c","ফ":"d","ব":"e","ভ":"f","ম":"g","য":"h","র":"i","ল":"j","শ":"k","ষ":"l","স":"m","হ":"n","ড়":"o","ঢ়":"p","য়":"q","ৎ":"r","০":"0","১":"1","২":"2","৩":"3","৪":"4","5":"5","6":"6","7":"7","8":"8","9":"9","া":"v","ি":"w","ী":"x","ু":"y","ূ":"~","…":"...","ৃ":"…","ে":"‡","ৈ":"‰","ৗ":"Š","ং":"s","ঃ":"t","ঁ":"u","—":"Ñ","॥":"\\"};
    const karMap = {"¨y":"y¨","¨~":"~¨",vu:"uv","¨u":"u¨",Ky:"Kz","K~":"K‚",Py:"Pz","P~":"P‚",Qy:"Qz","Q~":"Q‚",Sy:"Sz","S~":"S‚",Uy:"Uz","U~":"U‚",Vy:"Vz","V~":"V‚",Wy:"Wz","W~":"W‚",Xy:"Xz","X~":"X‚",Zy:"Zz","Z~":"Z‚",dy:"dz","d~":"d‚",fy:"fz","f~":"f‚","¶y":"¶z","¶~":"¶‚","Áy":"Áz","Á~":"Á‚","þy":"þz","þ~":"þ‚","¾y":"¾z","¾~":"¾‚","°y":"°z","°~":"°‚","¼y":"¼z","¼~":"¼‚","Üy":"Üz","Ü~":"Ü‚","×y":"×z","×~":"x‚","äy":"äz","ä~":"ä‚","§…":"§„","¥…":"¥„","c…":"c„","N…":"N„","g…":"g„","e…":"e„","k…":"k„","L…":"L„","M…":"M„","m…":"m„","l…":"l„","R…":"R„","_…":"_„","`…":"`„","a…":"a„","b…":"b„","j…":"j„","h…":"h„","Y…":"Y„","j&¸":"êy","'‡":"'†",'"‡':'"†',"{‡":"{†","-‡":"-†","'‰":"'ˆ",'"‰':'"ˆ',"{‰":"{ˆ","-‰":"-ˆ","©y":"©z","©~":"©‚","‹y":"‹z","‹~":"‹‚","÷y":"÷z","÷~":"÷‚","ùy":"ùz","ù~":"ù‚"};
    const roFolaMap = {"&iæ":"ªæ","&iƒ":"ªƒ","Mª":"MÖ","cª":"cÖ","dª":"d«","Nªæ":"Nªy","Pªæ":"Pªy","Qªæ":"Qªy","Sªæ":"Sªy","Uªæ":"Uªy","Vªæ":"Vªy","Wªæ":"Wªy","Xªæ":"Xªy","Yªæ":"Yªy","bªæ":"bªy","d«æ":"d«y","hªæ":"hªy","jªæ":"jªy","lªæ":"lªy","nªæ":"nªy","åy":"åæ","Nªƒ":"Nª~","Pªƒ":"Pª~","Qªƒ":"Qª~","Sªƒ":"Sª~","Uªƒ":"Uª~","Vªƒ":"Vª~","Wªƒ":"Wª~","Xªƒ":"Xª~","Yªƒ":"Yª~","bªƒ":"bª~","d«ƒ":"d«~","hªƒ":"hª~","jªƒ":"jª~","lªƒ":"lª~","nªƒ":"nª~","å~":"åƒ","”Q&e":"”Q¡","kª":"kÖ","mª":"mÖ","g&å":"¤£"};

    const patterns = Object.keys(uni2bijoyMap).map((k) => ({
      regex: new RegExp(esc(k), "g"),
      replacement: uni2bijoyMap[k],
    }));

    const replaceMapSafe = (str, map) => {
      let out = str;
      for (const k in map) {
        if (Object.prototype.hasOwnProperty.call(map, k)) {
          out = out.replace(new RegExp(esc(k), "g"), map[k]);
        }
      }
      return out;
    };

    const replaceEdge = (str, target, rep, mode) =>
      str
        .split("\n")
        .map((line) => {
          const parts = line.split(/(\s+)/);
          let joined = "";
          for (let r = 0; r < parts.length; r++) {
            if (r % 2 === 0) {
              const rx = mode === "first" ? new RegExp("^" + esc(target), "g") : new RegExp(esc(target) + "$", "g");
              joined += parts[r].replace(rx, rep);
            } else {
              joined += parts[r];
            }
          }
          return joined.trim();
        })
        .join("\n");

    const rearrange = (n) => {
      let o = 0;
      for (let t = 0; t < n.length; t++) {
        if (isPreKar(n.charAt(t))) {
          let r = 1;
          while (isBanjonborno(n.charAt(t - r))) {
            if (t - r < 0 || t - r <= o) break;
            if (isHalant(n.charAt(t - r - 1))) r += 2;
            else break;
          }
          n = n.substring(0, t - r) + n.charAt(t) + n.substring(t - r, t) + n.substring(t + 1);
          o = t + 1;
          continue;
        }
        if (t < n.length - 1 && isHalant(n.charAt(t)) && n.charAt(t - 1) === "র") {
          let i = 1, e = 0;
          while (true) {
            if (isBanjonborno(n.charAt(t + i)) && isHalant(n.charAt(t + i + 1))) i += 2;
            else if (isBanjonborno(n.charAt(t + i)) && isPreKar(n.charAt(t + i + 1))) {
              e = 1;
              break;
            } else break;
          }
          n =
            n.substring(0, t - 1) +
            n.substring(t + i + 1, t + i + e + 1) +
            n.substring(t + 1, t + i + 1) +
            n.charAt(t - 1) +
            n.charAt(t) +
            n.substring(t + i + e + 1);
          t += i + e;
          o = t + 1;
        }
      }
      return n;
    };

    const toBijoy = (val) => {
      let n = String(val ?? "");
      if (!n || !/[\u0980-\u09FF]/.test(n)) return n;
      n = n
        .replace(/ব়/g, "র")
        .replace(/ড়/g, "ড়")
        .replace(/ঢ়/g, "ঢ়")
        .replace(/য়/g, "য়")
        .replace(/ো/g, "ো")
        .replace(/ৌ/g, "ৌ")
        .replace(/্র্য/g, "্র‍্য");
      n = replaceEdge(n, "র্", "i&", "last");
      n = replaceEdge(n, "র্‌", "i&", "last");
      n = rearrange(n);
      for (let i = 0; i < patterns.length; i++) {
        n = n.replace(patterns[i].regex, patterns[i].replacement);
      }
      n = replaceEdge(n, "‡", "†", "first");
      n = replaceEdge(n, "‰", "ˆ", "first");
      n = n
        .replace("(‡", "(†")
        .replace("[‡", "[†")
        .replace("Ô‡", "Ô†")
        .replace("Ò‡", "Ò†")
        .replace("(‰", "(ˆ")
        .replace("[‰", "[ˆ")
        .replace("Ô‰", "Ôˆ")
        .replace("Ò‰", "Òˆ");
      n = replaceMapSafe(n, karMap);
      return replaceMapSafe(n, roFolaMap);
    };

    const headers = [
      "ID", "Time", "Session", "Name (Bn)", "Name (En)", "Roll", "Class (Bn)", "Class (En)",
      "BRN", "DOB", "Blood", "Gender", "Father (Bn)", "Father (En)", "Mother (Bn)", "Mother (En)",
      "Mobile", "Emergency", "House (Bn)", "House (En)", "Village (Bn)", "Village (En)",
      "Union (Bn)", "Union (En)", "Ward", "Upazila (Bn)", "Upazila (En)",
      "District (Bn)", "District (En)", "Image URL", "Status"
    ];

    const rows = dataToExport.map((s) =>
      [
        s.ID, s.Time, s.Session, toBijoy(s.StudentNameBn), s.StudentNameEn, s.Roll, toBijoy(s.ClassBn), s.ClassEn,
        `'${s.BRN}`, s.DOB, s.BloodGroup, s.Gender, toBijoy(s.FatherNameBn), s.FatherNameEn, toBijoy(s.MotherNameBn), s.MotherNameEn,
        `'${s.WhatsApp}`, `'${s.EmergencyNo}`, toBijoy(s.HouseNameBn), s.HouseNameEn, toBijoy(s.VillageBn), s.VillageEn,
        toBijoy(s.UnionBn), s.UnionEn, s.WardNo, toBijoy(s.UpazilaBn), s.UpazilaEn, toBijoy(s.DistrictBn), s.DistrictEn,
        s.ImageURL, s.Status
      ]
        .map((f) => `"${String(f || "").replace(/"/g, '""')}"`)
        .join(",")
    );

    const csvText = "\uFEFF" + headers.join(",") + "\n" + rows.join("\n");
    const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Student_Data_Bijoy_${new Date().toLocaleDateString()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };
  return {
    handleExportTablePDF,
    handleExportExcel,
    handleExportBiometricCSV,
    handleCopyAllIds,
    handleExportContacts,
    handleExportPDF,
    handleExportAllIDCards,
    handleExportAllAdmissionSlips,
    handleExportProtoyonCertificates,
    checkExportPermission,
    handleExportExcelBijoy
  };
};
