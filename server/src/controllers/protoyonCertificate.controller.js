const crypto = require('crypto');
const moment = require('moment-timezone');
const ProtoyonCertificate = require('../models/ProtoyonCertificate');
const Student = require('../models/Student');
const Teacher = require('../models/Teacher');
const SystemSettings = require('../models/SystemSettings');
const { ROLES, STUDENT_CLASSES } = require('../constants/system.constants');
const { assertStudentActionPermission } = require('./student.controller');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');

const normalizeClassBn = (value) => String(value || '')
    .replace(/\u09DF/g, '\u09AF\u09BC')
    .trim();

const getCertificateClassScope = async (user) => {
    if ([ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(user.role)) return null;
    if (user.role !== ROLES.TEACHER) throw new ApiError(403, 'প্রত্যয়ন পত্র দেখার অনুমতি নেই।');

    const settings = await SystemSettings.getSettings();
    const policy = settings.studentPortal || {};
    const assignedClass = normalizeClassBn(user.assignedClass);
    if (!assignedClass) {
        if (!policy.nonClassTeacherPermissions?.export) {
            throw new ApiError(403, 'প্রত্যয়ন পত্র দেখার অনুমতি নেই।');
        }
        return null;
    }

    const mayExportOwnClass = Boolean(
        policy.classTeacherPermissions?.ownClass?.export && user.canEditAssignedClass
    );
    const mayExportOtherClasses = Boolean(policy.classTeacherPermissions?.otherClass?.export);
    const classes = STUDENT_CLASSES
        .map(({ classBn }) => classBn)
        .filter((classBn) => {
            const isOwnClass = normalizeClassBn(classBn) === assignedClass;
            return isOwnClass ? mayExportOwnClass : mayExportOtherClasses;
        });

    if (!classes.length) throw new ApiError(403, 'প্রত্যয়ন পত্র দেখার অনুমতি নেই।');
    return classes;
};

const makeStudentSnapshot = (student) => ({
    studentCode: student.studentCode,
    fullNameBng: student.fullNameBng,
    fullNameEng: student.fullNameEng,
    dateOfBirth: student.dateOfBirth,
    gender: student.gender,
    brnNumber: student.brnNumber,
    session: student.session,
    classBn: student.classBn,
    roll: student.roll,
    fathersNameBng: student.fathersNameBng,
    mothersNameBng: student.mothersNameBng,
    permanentAddress: student.permanentAddress || student.presentAddress || {},
    profilePicture: { url: student.profilePicture?.url || '' }
});

const getCertificateAuthority = async () => {
    const superintendent = await Teacher.findOne({
        designation: 'Superintendent',
        isActive: true,
        registrationStatus: 'Approved'
    }).select('fullNameBng phone designationBng').lean();

    if (!superintendent?.fullNameBng || !superintendent?.phone) {
        throw new ApiError(503, 'সার্ভারে সক্রিয় সুপারিনটেনডেন্টের নাম ও ফোন নম্বর সেট করা নেই।');
    }

    return {
        name: superintendent.fullNameBng,
        phone: superintendent.phone,
        title: superintendent.designationBng || 'সুপারিনটেন্ডেন্ট'
    };
};

const createProtoyonCertificates = asyncHandler(async (req, res) => {
    const rawCodes = req.body?.studentCodes;
    const expiryDate = String(req.body?.expiresAt || '').trim();
    const expiryMoment = moment.tz(expiryDate, 'YYYY-MM-DD', true, 'Asia/Dhaka');

    if (
        !Array.isArray(rawCodes)
        || rawCodes.length === 0
        || rawCodes.length > 500
        || rawCodes.some((code) => !/^\d{10}$/.test(String(code || '').trim()))
    ) {
        throw new ApiError(400, '১ থেকে ৫০০ জন শিক্ষার্থীর বৈধ ১০ ডিজিটের আইডি দিতে হবে।');
    }
    if (!expiryMoment.isValid() || expiryMoment.isBefore(moment.tz('Asia/Dhaka').startOf('day'))) {
        throw new ApiError(400, 'মেয়াদ শেষের তারিখ আজ বা ভবিষ্যতের বৈধ YYYY-MM-DD তারিখ হতে হবে।');
    }

    const studentCodes = [...new Set(rawCodes.map((code) => String(code).trim()))];
    const students = await Student.find({
        studentCode: { $in: studentCodes },
        status: 'Active',
        isActive: true
    }).lean();
    const studentsByCode = new Map(students.map((student) => [student.studentCode, student]));
    const missingCodes = studentCodes.filter((studentCode) => !studentsByCode.has(studentCode));
    if (missingCodes.length) {
        throw new ApiError(404, `সক্রিয় শিক্ষার্থী পাওয়া যায়নি: ${missingCodes.join(', ')}`);
    }

    for (const student of students) {
        await assertStudentActionPermission(req.user, 'export', student.classBn);
    }

    const authoritySnapshot = await getCertificateAuthority();
    const issuedAt = new Date();
    const issuedTimestamp = issuedAt.getTime();
    const documents = students.map((student) => ({
        publicId: crypto.randomBytes(18).toString('hex'),
        certificateNumber: `${issuedTimestamp}${String(crypto.randomInt(10000, 100000))}`,
        studentId: student._id,
        studentCode: student.studentCode,
        classBn: student.classBn,
        studentSnapshot: makeStudentSnapshot(student),
        authoritySnapshot,
        issuedAt,
        expiresAt: expiryMoment.clone().endOf('day').toDate(),
        issuedBy: req.user._id
    }));

    const certificates = await ProtoyonCertificate.insertMany(documents, { ordered: true });
    return res.status(201).json(new ApiResponse(201, 'প্রত্যয়ন পত্র সার্ভারে সংরক্ষণ করা হয়েছে।', {
        certificates,
        count: certificates.length
    }));
});

const getProtoyonCertificates = asyncHandler(async (req, res) => {
    const classScope = await getCertificateClassScope(req.user);
    const query = classScope ? { classBn: { $in: classScope } } : {};
    const page = Number(req.query.page || 1);
    if (!Number.isInteger(page) || page < 1) {
        throw new ApiError(400, 'পৃষ্ঠার নম্বর বৈধ হতে হবে।');
    }
    const limit = 50;
    const total = await ProtoyonCertificate.countDocuments(query);
    let certificates = await ProtoyonCertificate.find(query)
        .sort({ issuedAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean();
    if (certificates.some((certificate) => !certificate.authoritySnapshot)) {
        const authoritySnapshot = await getCertificateAuthority();
        certificates = certificates.map((certificate) => ({
            ...certificate,
            authoritySnapshot: certificate.authoritySnapshot || authoritySnapshot
        }));
    }

    return res.status(200).json(new ApiResponse(200, 'সংরক্ষিত প্রত্যয়ন পত্র পাওয়া গেছে।', {
        certificates,
        pagination: {
            page,
            limit,
            total,
            pages: Math.ceil(total / limit)
        }
    }));
});

const getPublicProtoyonCertificate = asyncHandler(async (req, res) => {
    const identifier = String(req.params.publicId || '').trim();
    if (!identifier) throw new ApiError(400, 'যাচাই নম্বর দিন।');
    const certificate = await ProtoyonCertificate.findOne({
        $or: [
            { publicId: identifier },
            { certificateNumber: identifier }
        ]
    })
        .select('certificateNumber studentSnapshot issuedAt expiresAt')
        .lean();
    if (!certificate) throw new ApiError(404, 'প্রত্যয়ন পত্রটি সার্ভারে পাওয়া যায়নি।');

    const isExpired = certificate.expiresAt < new Date();
    const snapshot = certificate.studentSnapshot || {};
    const authoritySnapshot = certificate.authoritySnapshot || await getCertificateAuthority();
    return res.status(200).json(new ApiResponse(200, 'প্রত্যয়ন পত্র যাচাই সম্পন্ন।', {
        certificateNumber: certificate.certificateNumber,
        issuedAt: certificate.issuedAt,
        expiresAt: certificate.expiresAt,
        verificationStatus: isExpired ? 'EXPIRED' : 'VALID',
        authority: authoritySnapshot,
        student: {
            studentCode: snapshot.studentCode,
            fullNameBng: snapshot.fullNameBng,
            fullNameEng: snapshot.fullNameEng,
            dateOfBirth: snapshot.dateOfBirth,
            gender: snapshot.gender,
            brnNumber: snapshot.brnNumber,
            classBn: snapshot.classBn,
            roll: snapshot.roll,
            session: snapshot.session,
            fathersNameBng: snapshot.fathersNameBng,
            mothersNameBng: snapshot.mothersNameBng,
            permanentAddress: snapshot.permanentAddress || {},
            profilePicture: snapshot.profilePicture || {}
        }
    }));
});

const deleteProtoyonCertificate = asyncHandler(async (req, res) => {
    const certificate = await ProtoyonCertificate.findById(req.params.id);
    if (!certificate) throw new ApiError(404, 'মুছে ফেলার জন্য প্রত্যয়ন পত্র পাওয়া যায়নি।');
    await assertStudentActionPermission(req.user, 'delete', certificate.classBn);
    await certificate.deleteOne();

    return res.status(200).json(new ApiResponse(200, 'প্রত্যয়ন পত্রটি ডিলিট করা হয়েছে।', {
        deletedId: certificate._id
    }));
});

const deleteProtoyonCertificatesBulk = asyncHandler(async (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    if (ids.length === 0 || ids.length > 500) {
        throw new ApiError(400, 'ডিলিট করার জন্য ১ থেকে ৫০০টি বৈধ পত্র নির্বাচন করুন।');
    }

    const certificates = await ProtoyonCertificate.find({ _id: { $in: ids } });
    if (certificates.length === 0) {
        throw new ApiError(404, 'ডিলিট করার জন্য কোনো প্রত্যয়ন পত্র পাওয়া যায়নি।');
    }
    for (const certificate of certificates) {
        await assertStudentActionPermission(req.user, 'delete', certificate.classBn);
    }

    const deleteResult = await ProtoyonCertificate.deleteMany({
        _id: { $in: certificates.map((certificate) => certificate._id) }
    });
    return res.status(200).json(new ApiResponse(200, `${deleteResult.deletedCount}টি প্রত্যয়ন পত্র ডিলিট করা হয়েছে।`, {
        deletedCount: deleteResult.deletedCount
    }));
});

module.exports = {
    createProtoyonCertificates,
    getProtoyonCertificates,
    getPublicProtoyonCertificate,
    deleteProtoyonCertificate,
    deleteProtoyonCertificatesBulk
};
