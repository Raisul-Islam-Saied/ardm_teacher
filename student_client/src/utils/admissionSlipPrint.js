const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#039;');

const firstValue = (student, keys) => {
  for (const key of keys) {
    const value = student?.[key];
    if (value !== undefined && value !== null && String(value).trim()) return value;
  }
  return '';
};

const toIsoDate = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return escapeHtml(value);
  return date.toLocaleDateString('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
};

const normalizeStudent = (student) => {
  const present = {
    ...(student?.presentAddress || student?.PresentAddress || {}),
    houseNameBn: firstValue(student, ['houseNameBn', 'HouseNameBn']),
    houseNameEn: firstValue(student, ['houseNameEn', 'HouseNameEn']),
    villageBn: firstValue(student, ['villageBn', 'VillageBn']),
    villageEn: firstValue(student, ['villageEn', 'VillageEn']),
    unionBn: firstValue(student, ['unionBn', 'UnionBn']),
    unionEn: firstValue(student, ['unionEn', 'UnionEn']),
    wardNo: firstValue(student, ['wardNo', 'WardNo']),
    postOffice: firstValue(student, ['postOffice', 'PostOffice']),
    upazilaBn: firstValue(student, ['upazilaBn', 'UpazilaBn']),
    upazilaEn: firstValue(student, ['upazilaEn', 'UpazilaEn']),
    districtBn: firstValue(student, ['districtBn', 'DistrictBn']),
    districtEn: firstValue(student, ['districtEn', 'DistrictEn'])
  };
  const guardian = {
    ...(student?.localGuardian || student?.LocalGuardian || {}),
    name: firstValue(student, ['LocalGuardianName', 'localGuardianName']) || (student?.LocalGuardian?.name || ''),
    relation: firstValue(student, ['LocalGuardianRelation', 'localGuardianRelation']) || (student?.LocalGuardian?.relation || ''),
    nid: firstValue(student, ['LocalGuardianNid', 'localGuardianNid']) || (student?.LocalGuardian?.nid || ''),
    phone: firstValue(student, ['LocalGuardianPhone', 'localGuardianPhone']) || (student?.LocalGuardian?.phone || '')
  };
  const emergency = {
    ...(student?.emergencyContact || student?.EmergencyContact || {}),
    contactName: firstValue(student, ['EmergencyContactName', 'emergencyContactName', 'emergencyContactNameBn']) || '',
    nameBn: firstValue(student, ['EmergencyContactNameBn', 'emergencyContactNameBn']) || '',
    relationship: firstValue(student, ['EmergencyRelationship', 'emergencyRelationship']) || '',
    phone: firstValue(student, ['EmergencyNo', 'emergencyNo', 'emergencyPhone']) || ''
  };
  const fee = {
    ...(student?.feeDetails || student?.FeeDetails || {}),
    feeCategory: firstValue(student, ['FeeCategory', 'feeCategory']),
    monthlyFee: firstValue(student, ['MonthlyFee', 'monthlyFee']),
    siblingStudentCode: firstValue(student, ['SiblingStudentCode', 'siblingStudentCode'])
  };
  const profile = student?.profilePicture?.url || student?.ImageURL || student?.imageUrl || '';
  const academicHistory = Array.isArray(student?.academicHistory)
    ? student.academicHistory
    : (Array.isArray(student?.AcademicHistory) ? student.AcademicHistory : []);

  return {
    studentCode: firstValue(student, ['studentCode', 'ID', 'id']),
    session: firstValue(student, ['session', 'Session']),
    classEn: firstValue(student, ['classEn', 'ClassEn']),
    classBn: firstValue(student, ['classBn', 'ClassBn']),
    roll: firstValue(student, ['roll', 'Roll']),
    status: firstValue(student, ['status', 'Status']) || 'Active',
    admissionDate: firstValue(student, ['admissionDate', 'AdmissionDate']),
    createdAt: firstValue(student, ['createdAt', 'CreatedAt']),
    fullNameEng: firstValue(student, ['fullNameEng', 'fullNameEn', 'StudentNameEn']),
    fullNameBng: firstValue(student, ['fullNameBng', 'fullNameBn', 'StudentNameBn']),
    gender: firstValue(student, ['gender', 'Gender']),
    religion: firstValue(student, ['religion', 'Religion']),
    bloodGroup: firstValue(student, ['bloodGroup', 'BloodGroup']),
    dateOfBirth: firstValue(student, ['dateOfBirth', 'DOB']),
    brnNumber: firstValue(student, ['brnNumber', 'BRNNumber', 'BRN']),
    medicalNote: firstValue(student, ['medicalNote', 'MedicalNote']),
    biometricDeviceId: firstValue(student, ['biometricDeviceId', 'BiometricId']),
    phone: firstValue(student, ['phone', 'WhatsApp']),
    group: firstValue(student, ['group', 'Group']),
    fourthSubject: firstValue(student, ['fourthSubject', 'FourthSubject']),
    annualIncome: firstValue(student, ['annualIncome', 'AnnualIncome']),
    fathersNameEng: firstValue(student, ['fathersNameEng', 'FatherNameEn']),
    fathersNameBng: firstValue(student, ['fathersNameBng', 'FatherNameBn']),
    fathersNameBn: firstValue(student, ['fathersNameBng', 'FatherNameBn']),
    fatherNid: firstValue(student, ['fatherNid', 'FatherNid']),
    fatherOccupation: firstValue(student, ['fatherOccupation', 'FatherOccupation']),
    mothersNameEng: firstValue(student, ['mothersNameEng', 'MotherNameEn']),
    mothersNameBng: firstValue(student, ['mothersNameBng', 'MotherNameBn']),
    mothersNameBn: firstValue(student, ['mothersNameBng', 'MotherNameBn']),
    motherNid: firstValue(student, ['motherNid', 'MotherNid']),
    motherOccupation: firstValue(student, ['motherOccupation', 'MotherOccupation']),
    guardianBn: firstValue(student, ['guardianBn', 'GuardianBn']),
    localGuardian: guardian,
    emergencyContact: emergency,
    feeDetails: fee,
    presentAddress: present,
    profilePicture: { url: profile },
    academicHistory
  };
};

const templateHead = (title) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Tinos:wght@400;700&family=Noto+Serif+Bengali:wght@400;700&display=swap" rel="stylesheet">
<script src="https://cdnjs.cloudflare.com/ajax/libs/jsbarcode/3.11.5/JsBarcode.all.min.js"><\/script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"><\/script>
<style>
@page{size:A5 landscape;margin:0}
*{margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{background:#777}.bar{text-align:center;padding:8px}.bar button{font:700 15px serif;padding:7px 28px}
.slip{display:block;margin:auto;width:100%;max-width:210mm;background:#fff;font-family:Tinos,"Noto Serif Bengali",serif;fill:#111}
@media print{body{background:#fff}.bar{display:none}.slip{width:210mm;height:147.5mm;max-width:none}}
#sheet{position:relative;width:100%;max-width:210mm;margin:auto;background:#fff}
#cut{display:none;position:absolute;left:0;right:0;top:50%;height:0;border-top:.3mm dashed #000}
#cut span{position:absolute;left:2mm;top:0;transform:translateY(-50%);font:14pt/1 serif;background:#fff}
#sheet.two{aspect-ratio:210/297}#sheet.two .slip{height:50%;width:100%}#sheet.two #cut{display:block;transform:translateY(-.15mm)}
@media print{#sheet{width:210mm;max-width:none}}
</style>
<style id="paper"></style>
</head>
<body>`;

const templateTail = `
<div id="qrtmp" hidden></div>
<script>
const S=document.getElementById("slip"),NS="http://www.w3.org/2000/svg";
let activeTarget=S;
function add(tag,a,parent=activeTarget){const e=document.createElementNS(NS,tag);for(const k in a)e.setAttribute(k,a[k]);parent.appendChild(e);return e}
function T(x,y,t,o={}){const e=add("text",{x,y,"font-size":o.s||27,"font-weight":o.b?700:400,"text-anchor":o.a||"start"});e.textContent=t===0||t?t:"-";
 if(o.w&&e.getComputedTextLength()>o.w){e.setAttribute("textLength",o.w);e.setAttribute("lengthAdjust","spacingAndGlyphs")}return e}
const line=(x1,y1,x2,y2,w=2,dash="")=>add("line",{x1,y1,x2,y2,stroke:"#111","stroke-width":w,"stroke-dasharray":dash});
const date=v=>v?new Date(v.$date??v).toLocaleDateString("en-GB",{timeZone:"Asia/Dhaka"}):"";
const join=(...a)=>a.filter(Boolean).join(" / ");
function wrap(t,w){const out=[""];for(const word of t.split(" ")){const test=(out.at("-1")+" "+word).trim();const m=T(0,0,test);const long=m.getComputedTextLength()>w;m.remove();if(long&&out.at("-1"))out.push(word);else out[out.length-1]=test}return out}
let last,ready=Promise.resolve();
function renderSlip(s,target=S){
 last=s;activeTarget=target||S;activeTarget.replaceChildren();
 const g=s.localGuardian||{},e=s.emergencyContact||{},f=s.feeDetails||{},a=s.presentAddress||{};
 const id=String(s.studentCode),cls=join(s.classEn,s.classBn);
 T(1210,263,"Admission Slip",{s:46,b:1,a:"middle"});T(1210,313,"ABDUR RAZZAK DAKHIL MADRASAH",{s:36,b:1,a:"middle",w:640});
 const bc=add("svg",{});JsBarcode(bc,id,{displayValue:false,margin:0,height:50});
 const bw=parseFloat(bc.getAttribute("width")),bh=parseFloat(bc.getAttribute("height"));
 for(const [k,v] of Object.entries({x:175,y:185,width:360,height:70,viewBox:\`0 0 \${bw} \${bh}\`,preserveAspectRatio:"none"}))bc.setAttribute(k,v);
 T(175,325,id,{s:38,b:1});
 const q=document.getElementById("qrtmp");q.replaceChildren();new QRCode(q,{text:\`\${location.origin}/\${id}\`,width:300,height:300});
 add("image",{href:q.querySelector("canvas").toDataURL(),x:1870,y:158,width:272,height:272});
 [["Admission Date",date(s.admissionDate)],["Registration Date",date(s.createdAt)],["Session",s.session],["Class",cls],["Roll No.",s.roll],["Status",s.status]]
  .forEach(([k,v],i)=>{const y=385+i*34;T(185,y,k+":");T(545,y,v,{b:1,w:500})});
 [["Fee Category",f.feeCategory],["Monthly Fee",f.monthlyFee!=null?"Tk "+f.monthlyFee:""],["Annual Income",s.annualIncome?"Tk "+s.annualIncome:""],["Group / 4th Subject",join(s.group,s.fourthSubject)],["Sibling ID",f.siblingStudentCode],["Contact No.",s.phone]]
  .forEach(([k,v],i)=>{const y=385+i*34;T(1090,y,k+":");T(1440,y,v,{b:1,w:450})});
 T(212,615,"শিক্ষার্থীর মূল তথ্যঃ",{s:24});T(1480,615,"পারিবারিক ও অতিরিক্ত তথ্যঃ",{s:24});
 line(212,635,2190,635,4);line(1462,635,1462,1200,4);line(200,1200,2190,1200,4);
 add("rect",{x:212,y:652,width:272,height:348,fill:"none",stroke:"#111","stroke-width":2});
 const u=s.profilePicture?.url;
 if(u){ready=new Promise(r=>{const i=add("image",{x:212,y:652,width:272,height:348,preserveAspectRatio:"xMidYMid slice",style:"filter:grayscale(1)"});i.onload=i.onerror=r;i.setAttribute("href",u)})}
 const field=(x,y,k,v,w=440)=>{T(x,y,k+":");T(x,y+37,v,{b:1,s:29,w})};
 field(212,1040,"Gender/ লিঙ্গ",s.gender,270);field(212,1125,"Date of Birth/ জন্ম তারিখ",date(s.dateOfBirth),270);
 [["Full Name/ নাম",s.fullNameEng?.toUpperCase()],["Name in Bangla/ বাংলা নাম",s.fullNameBng],["Birth Reg. No./ জন্ম নিবন্ধন",s.brnNumber],["Blood Group/ রক্তের গ্রুপ",s.bloodGroup],["Admission Date/ ভর্তির তারিখ",date(s.admissionDate)],["Medical Note/ স্বাস্থ্য তথ্য",s.medicalNote],["Student ID/ আইডি",id],["Biometric ID/ বায়োমেট্রিক",s.biometricDeviceId?"#"+s.biometricDeviceId:"-"],["Religion/ ধর্ম",s.religion]]
  .forEach(([k,v],i)=>field(i%2?955:505,690+Math.floor(i/2)*112,k,v,i%2?480:420));
 T(2056,530,s.biometricDeviceId?"#"+s.biometricDeviceId:"-",{s:88,b:1,a:"middle",w:270});
 let y=668;const row=(k,v)=>{T(1478,y,k);T(1668,y,v,{w:522,b:/Father|Mother|Guardian|Name/.test(k)});y+=32};
 row("Father:",s.fathersNameEng?.toUpperCase());row("পিতা:",s.fathersNameBng);row("NID / Job:",join(s.fatherNid,s.fatherOccupation));y+=8;
 row("Mother:",s.mothersNameEng?.toUpperCase());row("মাতা:",s.mothersNameBng);row("NID / Job:",join(s.motherNid,s.motherOccupation));y+=8;
 row("Guardian:",g.name?.toUpperCase());row("অভিভাবক:",s.guardianBn);row("Relation:",g.relation);row("NID / Phone:",join(g.nid,g.phone));y+=8;
 T(1478,y,"Emergency Contact:",{b:1});T(1760,y,e.relationship);y+=32;
 row("Name:",e.contactName?.toUpperCase());row("নাম:",e.nameBn);row("Contact No:",e.phone);
 const X=[212,300,700,1300,1550,2190],hist=(s.academicHistory||[]).slice(-2),n=hist.length+1;
 for(let i=0;i<=n;i++)line(212,1218+i*40,2190,1218+i*40);X.forEach(x=>line(x,1218,x,1218+n*40));
 [["No","Session","Class","Roll","Result Status"],...hist.map((h,i)=>[i+1+".",h.session,join(h.classEn,h.classBn),h.roll,h.resultStatus])]
  .forEach((r,i)=>r.forEach((v,j)=>T(X[j]+14,1247+i*40,v,{b:!i,w:X[j+1]-X[j]-24})));
 const list=(keys,labels)=>keys.map((k,i)=>a[k]&&labels[i]+": "+a[k]).filter(Boolean).join(",  ");
 const en=list(["houseNameEn","villageEn","unionEn","wardNo","postOffice","upazilaEn","districtEn"],["House","Vill","Union","Ward","P.O","Upazila","Dist"]);
 const bn=list(["houseNameBn","villageBn","unionBn","wardNo","postOffice","upazilaBn","districtBn"],["বাড়ি","গ্রাম","ইউনিয়ন","ওয়ার্ড","ডাকঘর","উপজেলা","জেলা"]);
 let ay=1382;
 [["Address:",en],["ঠিকানা:",bn]].forEach(([k,v])=>{T(212,ay,k,{b:1});wrap(v,1830).forEach(l=>{T(355,ay,l,{w:1830});ay+=34});ay+=6});
 setTimeout(()=>setCopies(copies));
 T(1210,1555,"Keep this slip safe and quote the Student ID: "+id,{s:26,a:"middle"});
}
function pickPhoto(input){const file=input.files[0];if(!file)return;const r=new FileReader();r.onload=()=>renderSlip({...last,profilePicture:{url:r.result}});r.readAsDataURL(file)}
let copies=1;
function setCopies(n){copies=n;document.querySelectorAll(".copy").forEach(c=>c.remove());
 if(n===2){const c=S.cloneNode(true);c.removeAttribute("id");c.classList.add("copy");S.after(c)}
 document.getElementById("sheet").classList.toggle("two",n===2);
 document.getElementById("paper").textContent=n===2?"@media print{@page{size:A4 portrait;margin:0}html,body{height:296.9mm;overflow:hidden}#sheet.two{height:296.9mm;aspect-ratio:auto}#sheet.two .slip{height:50%;width:210mm}}":""}
async function printSlip(){await Promise.all([ready,document.fonts.ready]);print()}
</script>
</body>
</html>`;

const openSlipWindow = (students, copies) => {
  const w = window.open('', '_blank');
  if (!w) return;
  const slips = copies === 2
    ? `<div id="sheet"><svg id="slip" class="slip" viewBox="120 120 2100 1480" xmlns="http://www.w3.org/2000/svg"></svg><div id="cut"><span>✂</span></div></div>`
    : `<div id="sheet"><svg id="slip" class="slip" viewBox="120 120 2100 1480" xmlns="http://www.w3.org/2000/svg"></svg><div id="cut"><span>✂</span></div></div>`;
  w.document.write(templateHead(copies === 2 ? 'Admission Slip A4' : 'Admission Slip') + slips + templateTail);
  w.document.close();
  w.onload = () => {
    const student = normalizeStudent(students[0]);
    w.renderSlip?.(student);
    w.setCopies?.(copies);
  };
  w.setTimeout(() => w.document.querySelector('#slip') && w.renderSlip(normalizeStudent(students[0])), 100);
  w.setTimeout(() => {
    w.setCopies(copies);
    w.print();
  }, 800);
};

export const printAdmissionSlip = (student) => openSlipWindow([student], 1);
export const printAllAdmissionSlips = (students) => {
  if (!Array.isArray(students) || students.length === 0) return;
  const w = window.open('', '_blank');
  if (!w) return;
  const normalized = students.map(normalizeStudent);
  const pages = [];
  for (let i = 0; i < normalized.length; i += 2) {
    const pair = normalized.slice(i, i + 2);
    pages.push(`<div class="sheet two" style="position:relative;width:210mm;height:297mm;background:#fff;page-break-after:always">
      ${pair.map((_, j) => `<svg id="slip${i + j}" class="slip" viewBox="120 120 2100 1480" xmlns="http://www.w3.org/2000/svg" style="display:block;width:210mm;height:148.5mm"></svg>`).join('')}
      <div id="cut" style="display:block;position:absolute;left:0;right:0;top:50%;height:0;border-top:.3mm dashed #000"><span style="position:absolute;left:2mm;top:0;transform:translateY(-50%);font:14pt/1 serif;background:#fff">✂</span></div>
    </div>`);
  }
  w.document.write(templateHead('Admission Slips A4') + `<style>@page{size:A4 portrait;margin:0}body{background:#fff}</style>` + pages.join('') + templateTail);
  w.document.close();
  w.onload = () => {
    normalized.forEach((student, index) => w.renderSlip(student, w.document.getElementById(`slip${index}`)));
  };
  w.setTimeout(() => {
    normalized.forEach((student, index) => w.renderSlip(student, w.document.getElementById(`slip${index}`)));
    w.print();
  }, 900);
};
