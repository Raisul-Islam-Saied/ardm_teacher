const mongoose = require('mongoose');
const Student = require('../models/Student');
const AuditLog = require('../models/AuditLog');
const SystemSettings = require('../models/SystemSettings');
const {
    ROLES,
    BLOOD_GROUPS,
    STUDENT_CLASSES,
    STUDENT_GROUPS,
    FEE_CATEGORIES,
    STUDENT_STATUSES
} = require('../constants/system.constants');
const {
    generateTenDigitStudentId,
    getNextAvailableStudentBiometricId,
    fetchLegacyStudentFromSheet,
    findStudentSiblings,
    generateStudentTokens
} = require('../services/student.service');
const { assertK40IdentifierAvailable } = require('../services/k40Identity.service');
const { escapeRegex } = require('../utils/regex.util');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const { sendAdmissionSms, sendStudentEditSms, sendPromotionSms } = require('../services/studentSms.service');

const normalizeClassBn = (s) => String(s || '').replace(/\u09DF/g, '\u09AF\u09BC').trim();
const getClassBnVariants = (classBn) => {
    const canonical = normalizeClassBn(classBn);
    const legacy = canonical
        .replace(/\u09AF\u09BC/g, '\u09DF');
    return [...new Set([canonical, legacy].filter(Boolean))];
};

const assertStudentActionPermission = async (user, action, targetClassBn = null) => {
    if (!user) {
        throw new ApiError(401, 'লগইন সেশন পাওয়া যায়নি!');
    }
    if ([ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(user.role)) {
        return true;
    }

    if (user.role === ROLES.TEACHER) {
        const settings = await SystemSettings.getSettings();
        const sp = settings?.studentPortal || {};
        const assignedClass = normalizeClassBn(user.assignedClass);
        const normalizedTarget = normalizeClassBn(targetClassBn);

        // ১. সাধারণ শিক্ষক (যার কোনো শ্রেণি অ্যাসাইন করা নেই)
        if (!assignedClass) {
            const allowed = Boolean(sp.nonClassTeacherPermissions?.[action]);
            if (!allowed) {
                throw new ApiError(403, 'সাধারণ শিক্ষকদের জন্য এই কার্যক্রমের প্রশাসনিক অনুমতি বন্ধ রাখা হয়েছে!');
            }
            return true;
        }

        // ২. ক্লাস টিচার (নিজের শ্রেণি বনাম অন্যের শ্রেণি)
        const isOwnClass = !normalizedTarget || assignedClass === normalizedTarget;
        const scopeKey = isOwnClass ? 'ownClass' : 'otherClass';
        const scopeAllowed = Boolean(sp.classTeacherPermissions?.[scopeKey]?.[action]);
        const teacherAllowed = !isOwnClass || Boolean(user.canEditAssignedClass);
        const allowed = scopeAllowed && teacherAllowed;

        if (!allowed) {
            throw new ApiError(
                403,
                isOwnClass
                    ? (!user.canEditAssignedClass
                        ? `আপনার অ্যাকাউন্টে নিজের নির্ধারিত শ্রেণির (${user.assignedClass}) তথ্য ব্যবস্থাপনার অনুমতি সক্রিয় নেই!`
                        : `আপনার নিজের শ্রেণির (${user.assignedClass}) ক্ষেত্রে এই কার্যক্রমের অনুমতি বন্ধ রাখা হয়েছে!`)
                    : `আপনি শুধুমাত্র আপনার নির্ধারিত শ্রেণির (${user.assignedClass}) শিক্ষার্থীর তথ্য ব্যবস্থাপনা করতে পারবেন!`
            );
        }
        return true;
    }

    throw new ApiError(403, 'অননুমোদিত অ্যাক্সেস!');
};

const verifySiblingExistsIfWaiver = async (feeDetails, selfStudentCode = null) => {
    if (feeDetails?.feeCategory === 'Sibling Waiver') {
        const sibCode = String(feeDetails.siblingStudentCode || '').trim();
        if (!sibCode) {
            throw new ApiError(400, 'Sibling Waiver ক্যাটাগরির জন্য ভাই/বোনের স্টুডেন্ট আইডি আবশ্যক!', [{ field: 'feeDetails.siblingStudentCode', message: 'ভাই/বোনের ১০ ডিজিটের স্টুডেন্ট আইডি দিন' }]);
        }
        if (selfStudentCode && sibCode === selfStudentCode) {
            throw new ApiError(400, 'নিজের আইডি ভাই/বোনের রেফারেন্স হিসেবে দেওয়া যাবে না!', [{ field: 'feeDetails.siblingStudentCode', message: 'অন্য ভাই/বোনের আইডি দিন' }]);
        }
        const siblingDoc = await Student.findOne({
            studentCode: sibCode,
            status: 'Active'
        }).select('studentCode fullNameBng classBn').lean();

        if (!siblingDoc) {
            throw new ApiError(404, `ভাই/বোনের স্টুডেন্ট আইডি (${sibCode}) পাওয়া যায়নি!`, [{ field: 'feeDetails.siblingStudentCode', message: 'সক্রিয় ভাই/বোনের সঠিক আইডি দিন' }]);
        }
    }
};

const getStudentMetadata = asyncHandler(async (req, res) => {
    const nextBioId = await getNextAvailableStudentBiometricId();
    res.status(200).json(new ApiResponse(200, 'স্টুডেন্ট মেটাডাটা পাওয়া গেছে', {
        classes: STUDENT_CLASSES,
        groups: STUDENT_GROUPS.filter(Boolean),
        feeCategories: FEE_CATEGORIES,
        statuses: STUDENT_STATUSES,
        bloodGroups: BLOOD_GROUPS,
        nextSuggestedBiometricDeviceId: nextBioId
    }));
});

const lookupLegacyStudentById = asyncHandler(async (req, res) => {
    const { studentCode } = req.params;

    // পূর্বে ডিলিট করা (status: 'Deleted') কোনো রেকর্ড থাকলে স্থায়ীভাবে পরিষ্কার করা
    await Student.deleteMany({ studentCode: String(studentCode).trim(), status: 'Deleted' });

    const result = await fetchLegacyStudentFromSheet(studentCode);

    if (result.alreadyMigrated) {
        return res.status(200).json(new ApiResponse(
            200,
            `এই শিক্ষার্থী (${result.existingStudent.fullNameBng}) ইতিমধ্যে নতুন ডাটাবেজে যুক্ত আছেন!`,
            result
        ));
    }

    return res.status(200).json(new ApiResponse(
        200,
        'পুরনো গুগল শিট থেকে শিক্ষার্থীর তথ্য পাওয়া গেছে! এখন নতুন ফিল্ডগুলো পূরণ করে সংরক্ষণ করুন।',
        result
    ));
});

const registerStudent = asyncHandler(async (req, res) => {
    const {
        studentCode,
        migratedFromSheet = false,
        legacyAcademicRecord,
        session,
        classBn,
        roll,
        brnNumber,
        boardRegNo,
        dateOfBirth,
        biometricDeviceId,
        feeDetails
    } = req.body;

    await assertStudentActionPermission(req.user, 'add', classBn);
    await verifySiblingExistsIfWaiver(feeDetails, studentCode);

    const uniqueOr = [{ brnNumber }];
    if (boardRegNo) uniqueOr.push({ boardRegNo });
    if (studentCode) uniqueOr.push({ studentCode });

    // আগে ডিলিট করা কোনো রেকর্ডে একই ID/BRN/BoardReg থাকলে তা স্থায়ীভাবে মুছে ফেলা
    await Student.deleteMany({
        status: 'Deleted',
        $or: uniqueOr
    });

    const duplicateIdentity = await Student.findOne({
        status: { $ne: 'Deleted' },
        $or: uniqueOr
    }).lean();

    if (duplicateIdentity) {
        if (studentCode && duplicateIdentity.studentCode === studentCode) {
            throw new ApiError(409, `স্টুডেন্ট আইডি (${studentCode}) ইতিমধ্যে নিবন্ধিত আছে!`, [{ field: 'studentCode', message: 'এই স্টুডেন্ট আইডি ইতিমধ্যে ব্যবহৃত হয়েছে' }]);
        }
        if (duplicateIdentity.brnNumber === brnNumber) {
            throw new ApiError(409, `জন্ম নিবন্ধন নম্বর (${brnNumber}) ইতিমধ্যে নিবন্ধিত!`, [{ field: 'brnNumber', message: `ইতিমধ্যে '${duplicateIdentity.fullNameBng}'-এর নামে নিবন্ধিত` }]);
        }
        throw new ApiError(409, 'বোর্ড রেজিস্ট্রেশন নম্বরটি ইতিমধ্যে ব্যবহৃত হয়েছে!', [{ field: 'boardRegNo', message: 'এই বোর্ড রেজিস্ট্রেশন নম্বর আগে ব্যবহৃত হয়েছে' }]);
    }

    const duplicateRoll = await Student.findOne({
        session,
        classBn,
        roll: Number(roll),
        status: { $in: ['Active', 'Inactive'] }
    }).lean();

    if (duplicateRoll) {
        throw new ApiError(409, `${classBn} শ্রেণিতে রোল ${roll} ইতিমধ্যে বরাদ্দ আছে!`, [{ field: 'roll', message: `'${duplicateRoll.fullNameBng}'-এর রোল ইতিমধ্যে ${roll}` }]);
    }

    const finalStudentCode = studentCode
        ? String(studentCode).trim()
        : await generateTenDigitStudentId(session, dateOfBirth, classBn, roll);

    const finalBiometricId = biometricDeviceId
        ? Number(biometricDeviceId)
        : await getNextAvailableStudentBiometricId();
    await assertK40IdentifierAvailable(finalStudentCode, 'student');
    await assertK40IdentifierAvailable(finalBiometricId, 'student');

    const { uid, editToken } = generateStudentTokens();
    const permanentAddress = req.body.permanentAddress?.houseNameBn
        ? req.body.permanentAddress
        : req.body.presentAddress;

    const studentPayload = { ...req.body };
    delete studentPayload.legacyAcademicRecord;
    const studentData = {
        ...studentPayload,
        studentCode: finalStudentCode,
        migratedFromSheet: Boolean(migratedFromSheet),
        biometricDeviceId: finalBiometricId,
        uid,
        editToken,
        permanentAddress,
        createdBy: req.user._id
    };

    if (migratedFromSheet && legacyAcademicRecord) {
        const sourceClassBn = normalizeClassBn(legacyAcademicRecord.classBn);
        const sourceClass = STUDENT_CLASSES.find((item) => normalizeClassBn(item.classBn) === sourceClassBn);
        const currentClass = STUDENT_CLASSES.find((item) => normalizeClassBn(item.classBn) === normalizeClassBn(classBn));
        const sourceSession = String(legacyAcademicRecord.session || '').trim();
        const sourceRoll = Number(legacyAcademicRecord.roll);
        const sameSourceRecord =
            sourceSession === String(session)
            && sourceClass?.classBn === currentClass?.classBn;

        if (!sourceClass || !currentClass || !/^20\d{2}$/.test(sourceSession) || !Number.isInteger(sourceRoll) || sourceRoll < 1 || sourceRoll > 500) {
            throw new ApiError(400, 'পুরনো শিক্ষার্থীর সেশন, শ্রেণি ও রোল সঠিক নয়।');
        }

        if (!sameSourceRecord) {
            studentData.academicHistory = [
                {
                    session: sourceSession,
                    classBn: sourceClass.classBn,
                    classEn: sourceClass.classEn,
                    roll: sourceRoll,
                    group: '',
                    resultStatus: currentClass.order > sourceClass.order ? 'Promoted' : 'Failed'
                },
                {
                    session: String(session),
                    classBn: currentClass.classBn,
                    classEn: currentClass.classEn,
                    roll: Number(roll),
                    group: req.body.group || '',
                    resultStatus: 'Studying'
                }
            ];
        }
    }

    const student = await Student.create(studentData);

    await AuditLog.recordLog({
        req,
        action: migratedFromSheet ? 'MIGRATE_LEGACY_STUDENT' : 'REGISTER_STUDENT',
        module: 'Student',
        targetId: String(student._id),
        description: `${migratedFromSheet ? 'পুরনো শিট থেকে মাইগ্রেট' : 'নতুন শিক্ষার্থী ভর্তি'}: ${student.fullNameBng} (ID: ${student.studentCode}, শ্রেণি: ${student.classBn}, রোল: ${student.roll})`
    });
    sendAdmissionSms(student).catch((error) => {
    console.error('STUDENT_ADMISSION_SMS_FAILED:', error.message);
});

    return res.status(201).json(new ApiResponse(
        201,
        migratedFromSheet
            ? 'পুরনো শিক্ষার্থীর তথ্য সফলভাবে নতুন ডাটাবেজে সংরক্ষিত হয়েছে!'
            : 'নতুন শিক্ষার্থী সফলভাবে ভর্তি নিবন্ধিত হয়েছে!',
        student
    ));
});

const getAllStudents = asyncHandler(async (req, res) => {
    const {
        session,
        classBn,
        status,
        gender,
        bloodGroup,
        feeCategory,
        search,
        includeDeleted
    } = req.query;

    const filter = {};
    const shouldIncludeDeleted = includeDeleted === 'true';
    const portalSettings = shouldIncludeDeleted
        ? {}
        : (await SystemSettings.getSettings()).studentPortal || {};
    const requestedStatus = String(status || '').trim();

    if (!shouldIncludeDeleted) {
        if (!requestedStatus || requestedStatus === 'All') {
            const excludedStatuses = ['Deleted'];
            if (portalSettings.includeInactiveStudents === false) {
                excludedStatuses.push('Inactive');
            }
            filter.status = { $nin: excludedStatuses };
        } else {
            filter.status = requestedStatus;
        }
    } else if (requestedStatus && requestedStatus !== 'All') {
        filter.status = requestedStatus;
    }

    const requestedSession = String(session || '').trim();
    if (requestedSession && requestedSession !== 'All') {
        filter.session = requestedSession;
    } else if (
        !shouldIncludeDeleted &&
        !requestedSession &&
        portalSettings.activeSession &&
        String(portalSettings.activeSession).trim() !== 'All'
    ) {
        filter.session = String(portalSettings.activeSession).trim();
    }
    if (classBn && classBn !== 'All') {
        const variants = getClassBnVariants(classBn);
        filter.classBn = variants.length > 1 ? { $in: variants } : variants[0];
    }
    if (gender) filter.gender = gender;
    if (bloodGroup) filter.bloodGroup = bloodGroup;
    if (feeCategory) filter['feeDetails.feeCategory'] = feeCategory;

    if (search) {
        const safeRegex = escapeRegex(search.trim());
        const regex = { $regex: safeRegex, $options: 'i' };
        filter.$or = [
            { fullNameBng: regex },
            { fullNameEng: regex },
            { studentCode: regex },
            { phone: regex },
            { brnNumber: regex },
            { fathersNameBng: regex },
            ...(/^\d+$/.test(search.trim()) ? [{ roll: Number(search.trim()) }] : [])
        ];
    }

    const students = await Student.find(filter)
        .sort({ classOrder: 1, roll: 1, createdAt: -1 })
        .lean();

    return res.status(200).json(new ApiResponse(200, 'শিক্ষার্থীদের তালিকা পাওয়া গেছে', {
        totalCount: students.length,
        students
    }));
});

const getStudentById = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const query = mongoose.Types.ObjectId.isValid(id)
        ? { _id: id }
        : { studentCode: id };

    const student = await Student.findOne(query).lean();
    if (!student || student.status === 'Deleted') {
        throw new ApiError(404, 'শিক্ষার্থীর তথ্য খুঁজে পাওয়া যায়নি!');
    }

    const siblings = await findStudentSiblings(student);

    return res.status(200).json(new ApiResponse(200, 'শিক্ষার্থীর প্রোফাইল পাওয়া গেছে', {
        student,
        siblings
    }));
});

const getPublicStudentVerification = asyncHandler(async (req, res) => {
    const { studentCode } = req.params;
    if (!/^\d{10}$/.test(studentCode)) {
        throw new ApiError(400, 'সঠিক ১০ ডিজিটের স্টুডেন্ট আইডি প্রদান করুন।');
    }

    const student = await Student.findOne({
        studentCode,
        status: { $ne: 'Deleted' }
    })
        .select('studentCode fullNameBng fullNameEng classBn classEn roll session group fourthSubject admissionDate religion gender bloodGroup dateOfBirth fathersNameBng fathersNameEng mothersNameBng mothersNameEng presentAddress profilePicture.url status')
        .lean();

    if (!student) {
        throw new ApiError(404, 'এই আইডি নম্বরে কোনো বৈধ শিক্ষার্থী নিবন্ধিত নেই!');
    }

    return res.status(200).json(new ApiResponse(200, 'শিক্ষার্থীর পরিচয় যাচাই সফল', student));
});

const updateStudent = asyncHandler(async (req, res) => {
    const student = await Student.findById(req.params.id);
    if (!student || student.status === 'Deleted') {
        throw new ApiError(404, 'শিক্ষার্থী খুঁজে পাওয়া যায়নি!');
    }
    const smsRelevantBefore = JSON.stringify({
        fullNameEng: student.fullNameEng,
        fullNameBng: student.fullNameBng,
        admissionDate: student.admissionDate,
        dateOfBirth: student.dateOfBirth,
        gender: student.gender,
        religion: student.religion,
        bloodGroup: student.bloodGroup,
        brnNumber: student.brnNumber,
        medicalNote: student.medicalNote,
        boardRegNo: student.boardRegNo,
        group: student.group,
        fourthSubject: student.fourthSubject,
        fathersNameBng: student.fathersNameBng,
        fathersNameEng: student.fathersNameEng,
        fatherNid: student.fatherNid,
        fatherOccupation: student.fatherOccupation,
        mothersNameBng: student.mothersNameBng,
        mothersNameEng: student.mothersNameEng,
        motherNid: student.motherNid,
        motherOccupation: student.motherOccupation,
        annualIncome: student.annualIncome,
        biometricDeviceId: student.biometricDeviceId,
        status: student.status,
        statusReason: student.statusReason,
        session: student.session,
        classBn: student.classBn,
        roll: student.roll,
        phone: student.phone,
        feeDetails: student.feeDetails?.toObject?.() || student.feeDetails,
        localGuardian: student.localGuardian?.toObject?.() || student.localGuardian,
        emergencyContact: student.emergencyContact?.toObject?.() || student.emergencyContact,
        presentAddress: student.presentAddress?.toObject?.() || student.presentAddress,
        permanentAddress: student.permanentAddress?.toObject?.() || student.permanentAddress,
        profilePicture: student.profilePicture?.toObject?.() || student.profilePicture
    });

    await assertStudentActionPermission(req.user, 'edit', student.classBn);
    if (req.body.classBn && req.body.classBn !== student.classBn) {
        await assertStudentActionPermission(req.user, 'edit', req.body.classBn);
    }

    const nextFeeDetails = req.body.feeDetails
        ? { ...student.feeDetails.toObject(), ...req.body.feeDetails }
        : student.feeDetails.toObject();
    await verifySiblingExistsIfWaiver(nextFeeDetails, student.studentCode);

    const nextSession = req.body.session || student.session;
    const nextClass = req.body.classBn || student.classBn;
    const nextRoll = req.body.roll !== undefined ? Number(req.body.roll) : student.roll;
    const nextDob = req.body.dateOfBirth ? new Date(req.body.dateOfBirth) : student.dateOfBirth;
    const nextBrn = req.body.brnNumber || student.brnNumber;

    // আপডেটের সময়ও BRN-এর প্রথম ৪ ডিজিট ও জন্মসালের মিল নিশ্চিত করা
    if (String(nextBrn).slice(0, 4) !== String(nextDob.getFullYear())) {
        throw new ApiError(400, 'জন্ম নিবন্ধন নম্বর ও জন্মসাল মিলছে না!', [{ field: 'brnNumber', message: `BRN-এর প্রথম ৪ সংখ্যা জন্মসাল (${nextDob.getFullYear()}) হতে হবে` }]);
    }

    const rollConflict = await Student.findOne({
        _id: { $ne: student._id },
        session: nextSession,
        classBn: nextClass,
        roll: nextRoll,
        status: { $in: ['Active', 'Inactive'] }
    }).lean();

    if (rollConflict) {
        throw new ApiError(409, `${nextClass} শ্রেণিতে রোল ${nextRoll} ইতিমধ্যে আছে!`, [{ field: 'roll', message: `'${rollConflict.fullNameBng}'-এর রোল ইতিমধ্যে ${nextRoll}` }]);
    }

    if (req.body.brnNumber && req.body.brnNumber !== student.brnNumber) {
        await Student.deleteMany({ status: 'Deleted', brnNumber: req.body.brnNumber });
        const brnConflict = await Student.findOne({
            _id: { $ne: student._id },
            status: { $ne: 'Deleted' },
            brnNumber: req.body.brnNumber
        }).lean();
        if (brnConflict) {
            throw new ApiError(409, 'এই জন্ম নিবন্ধন নম্বরটি ইতিমধ্যে ব্যবহৃত হয়েছে!', [{ field: 'brnNumber', message: 'অন্য শিক্ষার্থীর প্রোফাইলে ব্যবহৃত' }]);
        }
    }

    if (
        Object.prototype.hasOwnProperty.call(req.body, 'biometricDeviceId') &&
        req.body.biometricDeviceId !== null &&
        req.body.biometricDeviceId !== ''
    ) {
        const parsedBiometricId = Number(req.body.biometricDeviceId);
        if (!Number.isInteger(parsedBiometricId) || parsedBiometricId < 1) {
            throw new ApiError(400, 'বায়োমেট্রিক ডিভাইস আইডি অবশ্যই ১ বা তার বেশি পূর্ণসংখ্যা হতে হবে।');
        }
        await assertK40IdentifierAvailable(parsedBiometricId, 'student', student._id);
    }

    const editableFields = [
        'admissionDate', 'session', 'fullNameBng', 'fullNameEng', 'dateOfBirth',
        'gender', 'religion', 'bloodGroup', 'brnNumber', 'medicalNote',
        'classBn', 'roll', 'group', 'fourthSubject', 'boardRegNo',
        'fathersNameBng', 'fathersNameEng', 'fatherNid', 'fatherOccupation',
        'mothersNameBng', 'mothersNameEng', 'motherNid', 'motherOccupation',
        'annualIncome', 'phone', 'biometricDeviceId', 'status', 'statusReason'
    ];

    editableFields.forEach((field) => {
        if (Object.prototype.hasOwnProperty.call(req.body, field)) {
            student.set(
                field,
                field === 'biometricDeviceId' && req.body[field] !== null && req.body[field] !== ''
                    ? Number(req.body[field])
                    : req.body[field]
            );
        }
    });

    if (req.body.localGuardian) {
        student.localGuardian = { ...student.localGuardian.toObject(), ...req.body.localGuardian };
    }
    if (req.body.emergencyContact) {
        student.emergencyContact = { ...student.emergencyContact.toObject(), ...req.body.emergencyContact };
    }
    if (req.body.presentAddress) {
        student.presentAddress = { ...student.presentAddress.toObject(), ...req.body.presentAddress };
    }
    if (req.body.permanentAddress) {
        student.permanentAddress = { ...student.permanentAddress.toObject(), ...req.body.permanentAddress };
    }
    if (req.body.feeDetails) {
        student.feeDetails = nextFeeDetails;
    }
    if (req.body.profilePicture?.url) {
        student.profilePicture = {
            url: req.body.profilePicture.url,
            publicId: req.body.profilePicture.publicId ?? student.profilePicture.publicId
        };
    }

    student.updatedBy = req.user._id;
    await student.save({ validateModifiedOnly: true });
    const smsRelevantAfter = JSON.stringify({
        fullNameEng: student.fullNameEng,
        fullNameBng: student.fullNameBng,
        admissionDate: student.admissionDate,
        dateOfBirth: student.dateOfBirth,
        gender: student.gender,
        religion: student.religion,
        bloodGroup: student.bloodGroup,
        brnNumber: student.brnNumber,
        medicalNote: student.medicalNote,
        boardRegNo: student.boardRegNo,
        group: student.group,
        fourthSubject: student.fourthSubject,
        fathersNameBng: student.fathersNameBng,
        fathersNameEng: student.fathersNameEng,
        fatherNid: student.fatherNid,
        fatherOccupation: student.fatherOccupation,
        mothersNameBng: student.mothersNameBng,
        mothersNameEng: student.mothersNameEng,
        motherNid: student.motherNid,
        motherOccupation: student.motherOccupation,
        annualIncome: student.annualIncome,
        biometricDeviceId: student.biometricDeviceId,
        status: student.status,
        statusReason: student.statusReason,
        session: student.session,
        classBn: student.classBn,
        roll: student.roll,
        phone: student.phone,
        feeDetails: student.feeDetails?.toObject?.() || student.feeDetails,
        localGuardian: student.localGuardian?.toObject?.() || student.localGuardian,
        emergencyContact: student.emergencyContact?.toObject?.() || student.emergencyContact,
        presentAddress: student.presentAddress?.toObject?.() || student.presentAddress,
        permanentAddress: student.permanentAddress?.toObject?.() || student.permanentAddress,
        profilePicture: student.profilePicture?.toObject?.() || student.profilePicture
    });
    const informationChanged = smsRelevantBefore !== smsRelevantAfter;

    await AuditLog.recordLog({
        req,
        action: 'UPDATE_STUDENT',
        module: 'Student',
        targetId: String(student._id),
        description: `শিক্ষার্থীর তথ্য হালনাগাদ: ${student.fullNameBng} (ID: ${student.studentCode})`
    });
    if (informationChanged) {
    sendStudentEditSms(student).catch((error) => {
        console.error('STUDENT_EDIT_SMS_FAILED:', error.message);
    });
}

    return res.status(200).json(new ApiResponse(200, 'শিক্ষার্থীর তথ্য সফলভাবে হালনাগাদ হয়েছে!', student));
});

const deleteStudent = asyncHandler(async (req, res) => {
    const student = await Student.findById(req.params.id).lean();
    if (!student || student.status === 'Deleted') {
        throw new ApiError(404, 'শিক্ষার্থী খুঁজে পাওয়া যায়নি!');
    }

    await assertStudentActionPermission(req.user, 'delete', student.classBn);

    const reason = req.body?.statusReason || 'প্রশাসনিকভাবে মুছে ফেলা হয়েছে';

    await Student.findByIdAndUpdate(
        student._id,
        {
            $set: {
                status: 'Deleted',
                isActive: false,
                statusReason: reason,
                updatedBy: req.user._id
            }
        },
        { runValidators: false }
    );

    await AuditLog.recordLog({
        req,
        action: 'DELETE_STUDENT',
        module: 'Student',
        targetId: String(student._id),
        description: `শিক্ষার্থী ডিলিট: ${student.fullNameBng} (ID: ${student.studentCode}) — কারণ: ${reason}`
    });

    return res.status(200).json(new ApiResponse(200, 'শিক্ষার্থীর রেকর্ড সফলভাবে ডিলিট করা হয়েছে।'));
});

const promoteStudentsBulk = asyncHandler(async (req, res) => {
    const { promotions, targetSession } = req.body;
    const cleanSession = String(targetSession || '').trim();

    if (!Array.isArray(promotions) || promotions.length === 0 || !/^20\d{2}$/.test(cleanSession)) {
        throw new ApiError(400, 'সঠিক সেশন (যেমন: 2027) এবং প্রমোশন তালিকা প্রদান করুন।');
    }

    const findClassMeta = (cls) => {
        const norm = normalizeClassBn(cls);
        return STUDENT_CLASSES.find((c) => normalizeClassBn(c.classBn) === norm);
    };

    // ১. পেলোডের ভেতরেই একই ক্লাস ও সেশনে ডুপ্লিকেট রোল আছে কি না যাচাই
    const seenKeys = new Set();
    for (const item of promotions) {
        if (item.resultStatus === 'Transferred') continue;
        const meta = findClassMeta(item.nextClassBn);
        if (!meta) {
            throw new ApiError(400, `অবৈধ শ্রেণি: ${item.nextClassBn}`);
        }
        const rollNum = Number(item.nextRoll);
        if (!Number.isInteger(rollNum) || rollNum < 1 || rollNum > 500) {
            throw new ApiError(400, `অবৈধ রোল নম্বর (${item.nextRoll}) — রোল ১ থেকে ৫০০-এর মধ্যে হতে হবে।`);
        }
        const key = `${cleanSession}__${meta.classBn}__${rollNum}`;
        if (seenKeys.has(key)) {
            throw new ApiError(409, `${meta.classBn} শ্রেণিতে রোল ${rollNum} একাধিকবার দেওয়া হয়েছে!`);
        }
        seenKeys.add(key);
    }

    const promotingIds = promotions
        .map((p) => p.studentId)
        .filter((id) => mongoose.Types.ObjectId.isValid(id));

    // ২. ডাটাবেজে টার্গেট সেশন ও শ্রেণিতে অন্য কোনো শিক্ষার্থীর সাথে রোল সংঘর্ষ আছে কি না যাচাই
    for (const item of promotions) {
        if (item.resultStatus === 'Transferred') continue;
        const meta = findClassMeta(item.nextClassBn);
        const conflict = await Student.findOne({
            _id: { $nin: promotingIds },
            session: cleanSession,
            classBn: meta.classBn,
            roll: Number(item.nextRoll),
            status: { $in: ['Active', 'Inactive'] }
        }).select('fullNameBng studentCode').lean();

        if (conflict) {
            throw new ApiError(
                409,
                `${cleanSession} সেশনের ${meta.classBn} শ্রেণিতে রোল ${item.nextRoll} ইতিমধ্যে '${conflict.fullNameBng}' (${conflict.studentCode})-এর নামে বরাদ্দ আছে!`
            );
        }
    }

    // ৩. প্রতিটি শিক্ষার্থী আপডেট ও academicHistory সংরক্ষণ
    let promotedCount = 0;
    let failedCount = 0;
    let transferredCount = 0;

    for (const item of promotions) {
        const student = await Student.findById(item.studentId).lean();
        if (!student || student.status === 'Deleted') continue;

        await assertStudentActionPermission(req.user, 'edit', student.classBn);

        const nextStatus = ['Promoted', 'Failed', 'Transferred'].includes(item.resultStatus)
            ? item.resultStatus
            : 'Promoted';

        const nextHistory = Array.isArray(student.academicHistory)
            ? student.academicHistory.map((h) => ({ ...h }))
            : [];

        // আগের সেশনের হিস্ট্রি আপডেট (না থাকলে তৈরি করে নেওয়া)
        const currentHist = nextHistory.find(
            (h) => h.session === student.session && normalizeClassBn(h.classBn) === normalizeClassBn(student.classBn)
        );
        if (currentHist) {
            currentHist.resultStatus = nextStatus;
        } else {
            const oldMeta = findClassMeta(student.classBn);
            nextHistory.push({
                session: student.session,
                classBn: oldMeta ? oldMeta.classBn : student.classBn,
                classEn: oldMeta ? oldMeta.classEn : (student.classEn || 'N/A'),
                roll: student.roll,
                group: student.group || '',
                resultStatus: nextStatus,
                recordedAt: new Date()
            });
        }

        if (nextStatus === 'Transferred') {
            await Student.findByIdAndUpdate(
                student._id,
                {
                    $set: {
                        status: 'Transferred',
                        isActive: false,
                        statusReason: item.statusReason || `${student.session} সেশন শেষে ট্রান্সফার / পাস-আউট`,
                        academicHistory: nextHistory,
                        updatedBy: req.user._id
                    }
                },
                { runValidators: false }
            );
            sendPromotionSms(student, cleanSession, 'Transferred').catch((error) => {
    console.error('STUDENT_TRANSFER_SMS_FAILED:', error.message);
});
            transferredCount++;
            continue;
        }

        const nextMeta = findClassMeta(item.nextClassBn);
        await assertStudentActionPermission(req.user, 'edit', nextMeta.classBn);

        const nextGroup = ['৯ম', '১০ম'].includes(nextMeta.classBn) ? (item.nextGroup || student.group || 'General') : '';

        // নতুন সেশনের হিস্ট্রি এন্ট্রি যোগ করা (ডুপ্লিকেট এড়িয়ে)
        const existingNextHist = nextHistory.find(
            (h) => h.session === cleanSession && normalizeClassBn(h.classBn) === normalizeClassBn(nextMeta.classBn)
        );
        if (existingNextHist) {
            existingNextHist.roll = Number(item.nextRoll);
            existingNextHist.group = nextGroup;
            existingNextHist.resultStatus = 'Studying';
            existingNextHist.recordedAt = new Date();
        } else {
            nextHistory.push({
                session: cleanSession,
                classBn: nextMeta.classBn,
                classEn: nextMeta.classEn,
                roll: Number(item.nextRoll),
                group: nextGroup,
                resultStatus: 'Studying',
                recordedAt: new Date()
            });
        }

        await Student.findByIdAndUpdate(
            student._id,
            {
                $set: {
                    session: cleanSession,
                    classBn: nextMeta.classBn,
                    classEn: nextMeta.classEn,
                    classOrder: nextMeta.order,
                    roll: Number(item.nextRoll),
                    group: nextGroup,
                    status: 'Active',
                    isActive: true,
                    academicHistory: nextHistory,
                    updatedBy: req.user._id
                }
            },
            { runValidators: false }
        );
        sendPromotionSms({
    ...student,
    classBn: nextMeta.classBn,
    classEn: nextMeta.classEn,
    roll: Number(item.nextRoll)
}, cleanSession, nextStatus).catch((error) => {
    console.error('STUDENT_PROMOTION_SMS_FAILED:', error.message);
});
        if (nextStatus === 'Failed') failedCount++;
        else promotedCount++;
    }
    const totalUpdated = promotedCount + failedCount + transferredCount;

    await AuditLog.recordLog({
        req,
        action: 'BULK_PROMOTE_STUDENTS',
        module: 'Student',
        targetId: null,
        description: `সেশন ${cleanSession}-এ বাল্ক প্রমোশন সম্পন্ন: উত্তীর্ণ ${promotedCount}, অকৃতকার্য ${failedCount}, ট্রান্সফার ${transferredCount} (মোট ${totalUpdated} জন)`
    }).catch(() => {});

    return res.status(200).json(new ApiResponse(
        200,
        `মোট ${totalUpdated} জন শিক্ষার্থীর তথ্য ${cleanSession} সেশনে সফলভাবে আপডেট হয়েছে! (উত্তীর্ণ: ${promotedCount}, অকৃতকার্য: ${failedCount}, টিসি: ${transferredCount})`,
        { promotedCount, failedCount, transferredCount, totalUpdated }
    ));
});

const restoreStudent = asyncHandler(async (req, res) => {
    const student = await Student.findById(req.params.id);
    if (!student || student.status !== 'Deleted') {
        throw new ApiError(404, 'ডিলিটকৃত শিক্ষার্থী খুঁজে পাওয়া যায়নি!');
    }

    // ১. আইডি / BRN / বোর্ড রেজিস্ট্রেশন সংঘর্ষ যাচাই
    const uniqueOr = [{ studentCode: student.studentCode }];
    if (student.brnNumber) uniqueOr.push({ brnNumber: student.brnNumber });
    if (student.boardRegNo) uniqueOr.push({ boardRegNo: student.boardRegNo });

    const identityConflict = await Student.findOne({
        _id: { $ne: student._id },
        status: { $ne: 'Deleted' },
        $or: uniqueOr
    }).select('fullNameBng studentCode brnNumber').lean();

    if (identityConflict) {
        throw new ApiError(
            409,
            `রিস্টোর করা সম্ভব নয়! একই আইডি বা জন্ম নিবন্ধন নম্বর ইতিমধ্যে '${identityConflict.fullNameBng}' (${identityConflict.studentCode})-এর নামে সক্রিয় আছে।`
        );
    }

    // ২. একই সেশন ও শ্রেণিতে রোল সংঘর্ষ যাচাই (চাইলে req.body.roll দিয়ে নতুন রোল পাঠানো যাবে)
    const targetRoll = req.body?.roll !== undefined && req.body?.roll !== ''
        ? Number(req.body.roll)
        : student.roll;

    if (!Number.isInteger(targetRoll) || targetRoll < 1 || targetRoll > 500) {
        throw new ApiError(400, 'রোল নম্বর ১ থেকে ৫০০-এর মধ্যে পূর্ণসংখ্যা হতে হবে।');
    }

    const rollConflict = await Student.findOne({
        _id: { $ne: student._id },
        session: student.session,
        classBn: student.classBn,
        roll: targetRoll,
        status: { $in: ['Active', 'Inactive'] }
    }).select('fullNameBng studentCode').lean();

    if (rollConflict) {
        throw new ApiError(
            409,
            `${student.session} সেশনের ${student.classBn} শ্রেণিতে রোল ${targetRoll} ইতিমধ্যে '${rollConflict.fullNameBng}'-এর নামে বরাদ্দ আছে! অনুগ্রহ করে নতুন রোল দিয়ে রিস্টোর করুন।`,
            [{ field: 'roll', message: 'রোল সংঘর্ষ হয়েছে' }]
        );
    }

    // ৩. বায়োমেট্রিক আইডি অন্য কেউ নিয়ে থাকলে নতুন খালি আইডি বরাদ্দ করা
    let nextBiometricId = student.biometricDeviceId;
    if (nextBiometricId) {
        try {
            await assertK40IdentifierAvailable(nextBiometricId, 'student', student._id);
        } catch {
            nextBiometricId = await getNextAvailableStudentBiometricId();
        }
    }

    const restored = await Student.findByIdAndUpdate(
        student._id,
        {
            $set: {
                status: 'Active',
                isActive: true,
                roll: targetRoll,
                biometricDeviceId: nextBiometricId,
                statusReason: '',
                updatedBy: req.user._id
            }
        },
        { new: true, runValidators: false }
    );

    await AuditLog.recordLog({
        req,
        action: 'RESTORE_STUDENT',
        module: 'Student',
        targetId: String(student._id),
        description: `ডিলিটকৃত শিক্ষার্থী রিস্টোর: ${student.fullNameBng} (ID: ${student.studentCode}, শ্রেণি: ${student.classBn}, রোল: ${targetRoll})`
    }).catch(() => {});

    return res.status(200).json(new ApiResponse(
        200,
        `${student.fullNameBng} সফলভাবে পুনরুদ্ধার (Restore) হয়েছে!`,
        restored
    ));
});

const permanentlyDeleteStudent = asyncHandler(async (req, res) => {
    const student = await Student.findById(req.params.id).lean();
    if (!student || student.status !== 'Deleted') {
        throw new ApiError(404, 'শুধুমাত্র ডিলিটকৃত শিক্ষার্থীর রেকর্ড স্থায়ীভাবে মুছে ফেলা যাবে।');
    }

    await Student.findByIdAndDelete(student._id);

    await AuditLog.recordLog({
        req,
        action: 'PERMANENT_DELETE_STUDENT',
        module: 'Student',
        targetId: String(student._id),
        description: `শিক্ষার্থী স্থায়ীভাবে মুছে ফেলা হয়েছে: ${student.fullNameBng} (ID: ${student.studentCode})`
    }).catch(() => {});

    return res.status(200).json(new ApiResponse(
        200,
        `${student.fullNameBng}-এর রেকর্ড ডাটাবেজ থেকে স্থায়ীভাবে মুছে ফেলা হয়েছে।`
    ));
});

module.exports = {
    assertStudentActionPermission,
    getStudentMetadata,
    lookupLegacyStudentById,
    registerStudent,
    getAllStudents,
    getStudentById,
    getPublicStudentVerification,
    updateStudent,
    deleteStudent,
    restoreStudent,
    permanentlyDeleteStudent,
    promoteStudentsBulk
};
