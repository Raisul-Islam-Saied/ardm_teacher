import certificateTemplate from '../templates/protoyon-certificate.html?raw';

const normalizeCertificateStudent = (student) => {
  const address = student.permanentAddress || student.PermanentAddress || student.presentAddress || {};
  return {
    studentCode: student.studentCode || student.ID,
    fullNameBng: student.fullNameBng || student.StudentNameBn,
    fullNameEng: student.fullNameEng || student.StudentNameEn,
    dateOfBirth: student.dateOfBirth || student.DOB,
    gender: student.gender || student.Gender,
    brnNumber: student.brnNumber || student.BRN,
    session: student.session || student.Session,
    classBn: student.classBn || student.ClassBn,
    roll: student.roll ?? student.Roll,
    fathersNameBng: student.fathersNameBng || student.FatherNameBn,
    mothersNameBng: student.mothersNameBng || student.MotherNameBn,
    permanentAddress: address,
    profilePicture: {
      url: student.profilePicture?.url || student.ImageURL
    }
  };
};

const serializeForInlineScript = (value) => JSON.stringify(value)
  .replace(/</g, '\\u003c')
  .replace(/\u2028/g, '\\u2028')
  .replace(/\u2029/g, '\\u2029');

const replaceRequired = (content, search, replacement, label) => {
  const index = content.indexOf(search);
  if (index < 0) throw new Error(`প্রত্যয়ন পত্র টেমপ্লেটে ${label} পাওয়া যায়নি।`);
  return `${content.slice(0, index)}${replacement}${content.slice(index + search.length)}`;
};

export const printSavedProtoyonCertificates = (certificates) => {
  if (!Array.isArray(certificates) || certificates.length === 0) {
    throw new Error('প্রিন্ট করার জন্য কোনো সংরক্ষিত প্রত্যয়ন পত্র নির্বাচন করা হয়নি।');
  }

  const studentMarker = 'const student = {';
  const configMarker = '\nconst config = {';
  const start = certificateTemplate.indexOf(studentMarker);
  const end = certificateTemplate.indexOf(configMarker, start);
  if (start < 0 || end < 0) {
    throw new Error('প্রত্যয়ন পত্র টেমপ্লেটের শিক্ষার্থী ডেটা অংশ শনাক্ত করা যায়নি।');
  }

  const origin = window.location.origin;
  const printableCertificates = certificates.map((certificate) => ({
    student: normalizeCertificateStudent(certificate.studentSnapshot || {}),
    certificateConfig: {
      certId: certificate.certificateNumber,
      issued: certificate.issuedAt,
      expiresAt: certificate.expiresAt,
      head: certificate.authoritySnapshot?.name,
      headPhone: certificate.authoritySnapshot?.phone,
      verifyUrl: `${origin}/certificate/verify/${encodeURIComponent(certificate.certificateNumber || certificate.publicId)}`
    }
  }));
  const serializedCertificates = serializeForInlineScript(printableCertificates);
  let html = `${certificateTemplate.slice(0, start)}const certificates = ${serializedCertificates};${certificateTemplate.slice(end)}`;
  html = replaceRequired(
    html,
    'root.innerHTML = buildCertificate(student, config);',
    `document.head.insertAdjacentHTML('beforeend', '<style>.print-toolbar{position:sticky;top:0;z-index:10;display:flex;justify-content:center;padding:12px;background:#e2e8f0}.print-toolbar button{border:0;border-radius:10px;padding:10px 22px;background:#b45309;color:#fff;font:700 14px sans-serif;cursor:pointer}@media print{.print-toolbar{display:none!important}#root .cert:not(:last-child){break-after:page;page-break-after:always}}</style>');\nroot.innerHTML = '<div class=\"print-toolbar\"><button id=\"print-certificates\" type=\"button\" disabled>তথ্য প্রস্তুত হচ্ছে…</button></div>' + certificates.map(({student, certificateConfig}) => buildCertificate(student, {...config, ...certificateConfig})).join('');\nconst printButton = document.getElementById('print-certificates');\nprintButton.addEventListener('click', () => window.print());\nconst prepareForPrint = async () => {\n  await document.fonts.ready;\n  await Promise.all(Array.from(document.images, image => {\n    if (image.complete) return image.decode ? image.decode().catch(() => {}) : Promise.resolve();\n    return new Promise(resolve => {\n      image.addEventListener('load', () => resolve(image.decode ? image.decode().catch(() => {}) : undefined), {once:true});\n      image.addEventListener('error', resolve, {once:true});\n    });\n  }));\n  printButton.disabled = false;\n  printButton.textContent = 'প্রিন্ট করুন';\n};\nprepareForPrint();`,
    'certificate renderer'
  );

  const printWindow = window.open('', '_blank');
  if (!printWindow) throw new Error('প্রত্যয়ন পত্র খোলা যায়নি। পপ-আপ অনুমতি দিন, তারপর আবার চেষ্টা করুন।');
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
};
