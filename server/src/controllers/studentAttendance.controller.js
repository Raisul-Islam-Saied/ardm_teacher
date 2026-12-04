const moment = require('moment-timezone');
const multer = require('multer');
const Student = require('../models/Student');
const StudentAttendance = require('../models/StudentAttendance');
const StudentClassWorkingDay = require('../models/StudentClassWorkingDay');
const SpecialDate = require('../models/SpecialDate');
const {
    validateDate,
    getDayState,
    buildActiveStudentQuery,
    evaluateStudentPunch,
    reconcileStudentDay,
    getStudentAttendancePolicy,
    getClassMinimumPresent,
    normalizeClassBn,
    syncClassWorkingDayForDate
} = require('../services/studentAttendance.service');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { ROLES } = require('../constants/system.constants');
const { resolveK40PunchOwners } = require('../services/k40Identity.service');
const { escapeRegex } = require('../utils/regex.util');

const usbUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 }
});

const assertTeacherClassScope = async (req, targetClassBn = null, { requireWrite = false } = {}) => {
    if ([ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(req.user.role)) return;
    if (req.user.role !== ROLES.TEACHER) throw new ApiError(403, 'অননুমোদিত অ্যাক্সেস!');

    const assignedClass = normalizeClassBn(req.user.assignedClass);
    if (!assignedClass) throw new ApiError(403, 'কোনো শ্রেণি অ্যাসাইন না থাকা শিক্ষকদের হাজিরা পরিবর্তন বা শ্রেণি-বাইপাসের অনুমতি নেই!');
    const targetClass = normalizeClassBn(targetClassBn);

    if (assignedClass && targetClass && assignedClass !== targetClass) {
        throw new ApiError(403, `আপনি শুধুমাত্র আপনার নির্ধারিত শ্রেণি (${assignedClass})-এর হাজিরা পরিচালনা করতে পারবেন।`);
    }
    if (requireWrite && !req.user.canEditAssignedClass) {
        throw new ApiError(403, 'আপনার অ্যাকাউন্টে নির্ধারিত শ্রেণির হাজিরা সম্পাদনার অনুমতি নেই!');
    }
};

const parseClassFilter = (value) => {
    if (!value || value === 'All') return [];
    return [...new Set(String(value)
        .split(',')
        .map((item) => item.trim().replace(/\u09DF/g, '\u09AF\u09BC'))
        .filter(Boolean))];
};

const applyTeacherClassScope = (req, requestedClasses) => {
    if (req.user.role !== ROLES.TEACHER) return requestedClasses;
    const assignedClass = normalizeClassBn(req.user.assignedClass);
    if (!assignedClass) throw new ApiError(403, 'কোনো শ্রেণি অ্যাসাইন না থাকা শিক্ষকদের শ্রেণি-বাইপাসের অনুমতি নেই!');
    if (requestedClasses.length > 0 && !requestedClasses.includes(assignedClass)) {
        throw new ApiError(403, `আপনি শুধুমাত্র আপনার নির্ধারিত শ্রেণি (${assignedClass}) দেখতে পারবেন।`);
    }
    return [assignedClass];
};

const getStudentDailyAttendance = asyncHandler(async (req, res) => {
    const date = req.query.date || moment.tz('Asia/Dhaka').format('YYYY-MM-DD');
    if (!validateDate(date)) throw new ApiError(400, 'তারিখ YYYY-MM-DD ফরম্যাটে হতে হবে।');

    const requestedClasses = applyTeacherClassScope(
        req,
        parseClassFilter(req.query.classBns || req.query.classBn)
    );
    for (const classBn of requestedClasses) await assertTeacherClassScope(req, classBn, { requireWrite: false });
    if (req.user.role === ROLES.TEACHER) await assertTeacherClassScope(req, null, { requireWrite: false });

    const dayState = await getDayState(date);
    const target = dayState.target;
    const studentQuery = buildActiveStudentQuery(target, {
        session: req.query.session
    });
    if (requestedClasses.length === 1) studentQuery.classBn = requestedClasses[0];
    else if (requestedClasses.length > 1) studentQuery.classBn = { $in: requestedClasses };

    if (req.user.role === ROLES.TEACHER && !req.query.classBn && !req.query.classBns) {
        studentQuery.classBn = normalizeClassBn(req.user.assignedClass);
    }

    if (req.query.studentId) studentQuery._id = req.query.studentId;
    if (req.query.studentCode) studentQuery.studentCode = String(req.query.studentCode).trim();
    if (req.query.search) {
        const safeRegex = escapeRegex(req.query.search.trim());
        const regex = { $regex: safeRegex, $options: 'i' };
        studentQuery.$or = [
            { fullNameBng: regex },
            { fullNameEng: regex },
            { studentCode: regex }
        ];
    }

    const students = await Student.find(studentQuery)
        .select('studentCode uid fullNameBng fullNameEng dateOfBirth gender bloodGroup session classBn classEn classOrder roll group biometricDeviceId phone status fathersNameBng fathersNameEng mothersNameBng mothersNameEng profilePicture admissionDate')
        .sort({ classOrder: 1, roll: 1, studentCode: 1 })
        .lean();

    const records = await StudentAttendance.find({
        studentId: { $in: students.map((student) => student._id) },
        date
    }).lean();
    const recordMap = new Map(records.map((record) => [String(record.studentId), record]));
    const classWorkingDays = await StudentClassWorkingDay.find({ date }).lean();
    const classWorkingDayMap = new Map(classWorkingDays.map((record) => [
        normalizeClassBn(record.classBn),
        record
    ]));
    const now = moment.tz('Asia/Dhaka');
    const cutoffReached = target.isSame(now, 'day')
        ? ((now.hours() * 60) + now.minutes()) >= ((dayState.policy.absentAfterTime.split(':')[0] * 60) + Number(dayState.policy.absentAfterTime.split(':')[1]))
        : target.isBefore(now, 'day');

    const rows = students.map((student) => {
        const record = recordMap.get(String(student._id));
        let status = record?.status || 'Unmarked';
        let remarks = record?.remarks || '';

        if (dayState.isHoliday) {
            status = 'Holiday';
            remarks = dayState.specialDate?.title || 'সাপ্তাহিক/ঘোষিত ছুটি';
        } else if (
            !record &&
            cutoffReached &&
            dayState.policy.autoAbsentEnabled &&
            classWorkingDayMap.get(normalizeClassBn(student.classBn))?.status !== 'CLOSED'
        ) {
            status = 'Absent';
            remarks = 'নির্ধারিত সময় অতিক্রম করায় স্বয়ংক্রিয় Absent';
        }

        return {
            studentId: student._id,
            studentCode: student.studentCode,
            uid: student.uid || null,
            fullNameBng: student.fullNameBng,
            fullNameEng: student.fullNameEng,
            dateOfBirth: student.dateOfBirth || null,
            admissionDate: student.admissionDate || null,
            gender: student.gender || null,
            bloodGroup: student.bloodGroup || null,
            session: student.session,
            classBn: student.classBn,
            classEn: student.classEn,
            classOrder: student.classOrder,
            roll: student.roll,
            group: student.group || '',
            phone: student.phone || null,
            fathersNameBng: student.fathersNameBng || null,
            fathersNameEng: student.fathersNameEng || null,
            mothersNameBng: student.mothersNameBng || null,
            mothersNameEng: student.mothersNameEng || null,
            profilePicture: student.profilePicture || null,
            studentStatus: student.status,
            biometricDeviceId: student.biometricDeviceId || null,
            punchTime: record?.punchTime || null,
            status,
            remarks,
            source: record?.source || null,
            isManuallyEdited: record?.isManuallyEdited || false
        };
    });

    const statusFilter = req.query.status;
    const filteredRows = statusFilter
        ? rows.filter((row) => String(row.status).toLowerCase() === String(statusFilter).toLowerCase())
        : rows;

    const summary = rows.reduce((acc, row) => {
        acc[row.status] = (acc[row.status] || 0) + 1;
        return acc;
    }, { Present: 0, Absent: 0, Holiday: 0, Unmarked: 0 });

    const classSummary = [...new Set(rows.map((row) => row.classBn).filter(Boolean))]
        .map((classBn) => {
            const classRows = rows.filter((row) => row.classBn === classBn);
            return {
                classBn,
                classEn: classRows[0]?.classEn || '',
                totalStudents: classRows.length,
                Present: classRows.filter((row) => row.status === 'Present').length,
                Absent: classRows.filter((row) => row.status === 'Absent').length,
                Holiday: classRows.filter((row) => row.status === 'Holiday').length,
                Unmarked: classRows.filter((row) => row.status === 'Unmarked').length
            };
        });

    return res.status(200).json(new ApiResponse(200, 'শিক্ষার্থীদের দৈনিক হাজিরা', {
        date,
        isHoliday: dayState.isHoliday,
        isSpecialHoliday: Boolean(dayState.specialDate?.isHoliday),
        isOpenOverride: dayState.isOpenOverride,
        holidayTitle: dayState.specialDate?.title || '',
        policy: dayState.policy,
        summary,
        classSummary,
        records: filteredRows
    }));
});

const overrideStudentAttendance = asyncHandler(async (req, res) => {
    const { studentId, date, status, punchTime, remarks = '' } = req.body;

    if (!validateDate(date)) throw new ApiError(400, 'তারিখ YYYY-MM-DD ফরম্যাটে হতে হবে।');
    if (!studentId) throw new ApiError(400, 'Student ID আবশ্যক।');
    if (!['Present', 'Absent', 'Holiday', 'Unmarked'].includes(status)) {
        throw new ApiError(400, 'Status Present, Absent, Holiday অথবা Unmarked হতে হবে।');
    }

    const [student, dayState] = await Promise.all([
        Student.findOne({ _id: studentId, status: 'Active', isActive: true }).lean(),
        getDayState(date)
    ]);
    if (!student) throw new ApiError(404, 'সক্রিয় শিক্ষার্থী পাওয়া যায়নি!');
    await assertTeacherClassScope(req, student.classBn, { requireWrite: true });

    if (dayState.isHoliday && status !== 'Holiday') {
        throw new ApiError(400, 'ছুটির দিনে অন্য কোনো হাজিরা স্ট্যাটাস দেওয়া যাবে না।');
    }

    let normalizedPunchTime = null;
    if (status === 'Present') {
        if (!punchTime) throw new ApiError(400, 'Present দিতে punchTime আবশ্যক।');
        const punchMoment = moment.tz(punchTime, 'Asia/Dhaka');
        if (!punchMoment.isValid() || punchMoment.format('YYYY-MM-DD') !== date) {
            throw new ApiError(400, 'Punch time নির্বাচিত তারিখের সঙ্গে মিলছে না।');
        }
        if (evaluateStudentPunch(punchMoment, dayState.policy).status !== 'Present') {
            throw new ApiError(400, `এই punchTime-এ Present দেওয়া যাবে না। Absent cutoff: ${dayState.policy.absentAfterTime}`);
        }
        normalizedPunchTime = punchMoment.toDate();
    }

    const record = await StudentAttendance.findOneAndUpdate(
        { studentId: student._id, date },
        {
            $set: {
                studentId: student._id,
                studentCode: student.studentCode,
                classBn: student.classBn || '',
                biometricDeviceId: student.biometricDeviceId || null,
                date,
                punchTime: normalizedPunchTime,
                appliedInTime: dayState.policy.defaultInTime,
                absentAfterTime: dayState.policy.absentAfterTime,
                status,
                source: 'Admin_Manual',
                isManuallyEdited: true,
                isAutoMarked: false,
                lastImportedAt: null,
                modifiedBy: req.user._id,
                remarks: remarks.trim() || (status === 'Present'
                    ? 'ম্যানুয়াল Punch দিয়ে Present'
                    : status === 'Absent'
                        ? 'ম্যানুয়ালি Absent'
                        : status)
            }
        },
        { upsert: true, new: true, runValidators: true }
    );
    await syncClassWorkingDayForDate(date, student.classBn, req.user._id);
    await reconcileStudentDay({ date, modifiedBy: req.user._id });

    return res.status(200).json(new ApiResponse(200, 'শিক্ষার্থীর হাজিরা আপডেট হয়েছে', record));
});

const saveBulkStudentAttendance = asyncHandler(async (req, res) => {
    const { date, records = [] } = req.body;
    if (!validateDate(date)) throw new ApiError(400, 'তারিখ YYYY-MM-DD ফরম্যাটে হতে হবে।');
    if (!Array.isArray(records)) throw new ApiError(400, 'records একটি array হতে হবে।');
    await assertTeacherClassScope(req, req.body.classBn, { requireWrite: true });

    const dayState = await getDayState(date);
    if (dayState.isHoliday) {
        throw new ApiError(400, 'সাপ্তাহিক বা ঘোষিত ছুটির দিনে বাল্ক হাজিরা দেওয়া যাবে না।');
    }

    const target = dayState.target;
    const activeStudents = await Student.find(buildActiveStudentQuery(target, {
        session: req.body.session,
        classBn: req.body.classBn
    })).lean();

    if (req.user.role === ROLES.TEACHER && req.user.assignedClass && !req.body.classBn) {
        activeStudents.splice(0, activeStudents.length, ...(await Student.find({
            ...buildActiveStudentQuery(target),
            classBn: normalizeClassBn(req.user.assignedClass)
        }).lean()));
    }

    const activeIds = new Set(activeStudents.map((student) => String(student._id)));
    const selectedById = new Map();
    for (const record of records) {
        if (!record?.studentId) throw new ApiError(400, 'বাল্ক রেকর্ডে studentId আবশ্যক।');
        if (!activeIds.has(String(record.studentId))) {
            throw new ApiError(400, 'বাল্ক হাজিরায় নিষ্ক্রিয় বা অন্য শ্রেণির শিক্ষার্থী আছেন।');
        }
        if (selectedById.has(String(record.studentId))) {
            throw new ApiError(400, 'একজন শিক্ষার্থী একাধিকবার পাঠানো হয়েছে।');
        }
        if (!['Present', 'Absent'].includes(record.status)) {
            throw new ApiError(400, 'বাল্ক হাজিরার status Present অথবা Absent হতে হবে।');
        }
        selectedById.set(String(record.studentId), record);
    }

    const ops = [];
    let presentCount = 0;
    let absentCount = 0;

    for (const student of activeStudents) {
        const selected = selectedById.get(String(student._id));
        let status = 'Absent';
        let punchTime = null;
        let remarks = 'ম্যানুয়ালি বাল্ক এন্ট্রি: Absent';

        if (selected?.status === 'Present') {
            if (selected.punchTime) {
                const punchMoment = moment.tz(selected.punchTime, 'Asia/Dhaka');
                if (!punchMoment.isValid() || punchMoment.format('YYYY-MM-DD') !== date) {
                    throw new ApiError(400, 'বাল্ক হাজিরার punchTime নির্বাচিত তারিখের সঙ্গে মিলছে না।');
                }
                if (evaluateStudentPunch(punchMoment, dayState.policy).status !== 'Present') {
                    throw new ApiError(400, `এই punchTime (${punchMoment.format('HH:mm')}) Absent cutoff অতিক্রম করেছে।`);
                }
                punchTime = punchMoment.toDate();
            }
            status = 'Present';
            remarks = selected.remarks?.trim() || 'ম্যানুয়ালি বাল্ক এন্ট্রি: Present';
            presentCount++;
        } else {
            absentCount++;
        }

        ops.push({
            updateOne: {
                filter: { studentId: student._id, date },
                update: {
                    $set: {
                        studentId: student._id,
                        studentCode: student.studentCode,
                        classBn: student.classBn || '',
                        biometricDeviceId: student.biometricDeviceId || null,
                        date,
                        punchTime,
                        appliedInTime: dayState.policy.defaultInTime,
                        absentAfterTime: dayState.policy.absentAfterTime,
                        status,
                        source: 'Admin_Bulk_Manual',
                        isManuallyEdited: true,
                        isAutoMarked: false,
                        modifiedBy: req.user._id,
                        remarks
                    }
                },
                upsert: true
            }
        });
    }

    if (ops.length) await StudentAttendance.bulkWrite(ops);
    await syncClassWorkingDayForDate(date, req.body.classBn || null, req.user._id);
    await reconcileStudentDay({ date, modifiedBy: req.user._id });
    return res.status(200).json(new ApiResponse(200, 'শিক্ষার্থীদের বাল্ক হাজিরা সেভ হয়েছে', {
        date,
        present: presentCount,
        absent: absentCount,
        total: activeStudents.length
    }));
});

const recordStudentPunch = asyncHandler(async (req, res) => {
    const { studentId, studentCode, biometricDeviceId, punchTime } = req.body;
    if (!studentId && !studentCode && !biometricDeviceId) {
        throw new ApiError(400, 'studentId, studentCode অথবা biometricDeviceId আবশ্যক।');
    }

    const query = {};
    if (studentId) query._id = studentId;
    if (studentCode) query.studentCode = String(studentCode).trim();
    if (biometricDeviceId) query.biometricDeviceId = Number(biometricDeviceId);

    const student = await Student.findOne({
        ...query,
        status: 'Active',
        isActive: true
    }).lean();
    if (!student) throw new ApiError(404, 'সক্রিয় শিক্ষার্থী পাওয়া যায়নি!');

    const normalizedPunchTime = punchTime
        ? moment.tz(punchTime, 'Asia/Dhaka')
        : moment.tz('Asia/Dhaka');
    if (!normalizedPunchTime.isValid()) throw new ApiError(400, 'সঠিক punchTime দিন।');

    const date = normalizedPunchTime.format('YYYY-MM-DD');
    const dayState = await getDayState(date);
    if (dayState.isHoliday) {
        throw new ApiError(400, 'আজ ছুটির দিন। হাজিরা সংরক্ষণ করা হয়নি।');
    }

    const evaluation = evaluateStudentPunch(normalizedPunchTime, dayState.policy);
    const existing = await StudentAttendance.findOne({ studentId: student._id, date }).lean();
    if (existing?.isManuallyEdited) {
        return res.status(200).json(new ApiResponse(200, 'ম্যানুয়াল attendance record protected', existing));
    }
    if (existing?.status === 'Present' && evaluation.status === 'Absent') {
        return res.status(200).json(new ApiResponse(200, 'Existing Present attendance preserved', existing));
    }
    const punchTimeToSave = existing?.status === 'Present' && evaluation.status === 'Present'
        ? (existing.punchTime
            ? moment(existing.punchTime).isBefore(normalizedPunchTime) ? existing.punchTime : normalizedPunchTime.toDate()
            : normalizedPunchTime.toDate())
        : normalizedPunchTime.toDate();
    const record = await StudentAttendance.findOneAndUpdate(
        { studentId: student._id, date },
        {
            $set: {
                studentId: student._id,
                studentCode: student.studentCode,
                classBn: student.classBn || '',
                biometricDeviceId: student.biometricDeviceId || (biometricDeviceId ? Number(biometricDeviceId) : null),
                date,
                punchTime: punchTimeToSave,
                appliedInTime: dayState.policy.defaultInTime,
                absentAfterTime: dayState.policy.absentAfterTime,
                status: evaluation.status,
                source: 'ZKTeco_Device',
                isManuallyEdited: false,
                isAutoMarked: false,
                lastImportedAt: new Date(),
                remarks: evaluation.remarks
            }
        },
        { upsert: true, new: true, runValidators: true }
    );
    await syncClassWorkingDayForDate(date, student.classBn, req.user?._id || null);
    await reconcileStudentDay({ date, modifiedBy: req.user?._id || null });

    return res.status(201).json(new ApiResponse(201, `${student.fullNameBng}-এর হাজিরা ${evaluation.status} হিসেবে সংরক্ষিত`, record));
});

const uploadStudentUsbAttendance = asyncHandler(async (req, res) => {
    const rawContent = req.file?.buffer
        ? req.file.buffer.toString('utf8')
        : (typeof req.body?.rawLogsText === 'string' ? req.body.rawLogsText : '');

    if (!rawContent.trim()) {
        throw new ApiError(400, 'USB attendance data পাওয়া যায়নি।');
    }

    let imported = 0;
    let skipped = 0;
    const affectedDates = new Set();
    const duplicateKeys = new Set();
    const parsedEntries = [];

    for (const line of rawContent.split(/\r?\n/).map((item) => item.trim()).filter(Boolean)) {
        if (/^(PIN|ID|No\.?|Card|Date|Time)/i.test(line) && /date|time|punch/i.test(line)) {
            continue;
        }

        const parts = line.split(/[\t,; ]+/).filter(Boolean);
        if (parts.length < 2) {
            skipped++;
            continue;
        }

        const deviceOrCode = parts.find((part) => /^\d+$/.test(part));
        const dateTimeMatch = line.match(/(20\d{2}[/-]\d{1,2}[/-]\d{1,2})[ T,]+(\d{1,2}:\d{2}(?::\d{2})?)/);
        if (!deviceOrCode || !dateTimeMatch) {
            skipped++;
            continue;
        }

        const date = dateTimeMatch[1].replace(/\//g, '-');
        const time = dateTimeMatch[2];
        const dateParts = date.split('-');
        const isoDate = `${dateParts[0]}-${String(dateParts[1]).padStart(2, '0')}-${String(dateParts[2]).padStart(2, '0')}`;
        const timeParts = time.split(':');
        const normalizedTime = `${String(timeParts[0]).padStart(2, '0')}:${String(timeParts[1]).padStart(2, '0')}`;
        const punchMoment = moment.tz(`${isoDate} ${normalizedTime}`, 'YYYY-MM-DD HH:mm', true, 'Asia/Dhaka');
        if (!punchMoment.isValid()) {
            skipped++;
            continue;
        }
        const key = `${deviceOrCode}-${punchMoment.format('YYYY-MM-DD HH:mm')}`;
        if (duplicateKeys.has(key)) {
            skipped++;
            continue;
        }
        duplicateKeys.add(key);
        parsedEntries.push({ deviceOrCode: String(deviceOrCode), punchMoment });
    }
    parsedEntries.sort((a, b) => a.punchMoment.valueOf() - b.punchMoment.valueOf());
    const ownerMap = await resolveK40PunchOwners(
        parsedEntries.map(({ deviceOrCode }) => deviceOrCode)
    );

    for (const { deviceOrCode, punchMoment } of parsedEntries) {
        const owner = ownerMap.get(deviceOrCode);
        if (owner?.type !== 'student') {
            skipped++;
            continue;
        }
        const student = owner.record;

        const dayState = await getDayState(punchMoment.format('YYYY-MM-DD'));
        if (dayState.isHoliday) {
            skipped++;
            continue;
        }
        const evaluation = evaluateStudentPunch(punchMoment, dayState.policy);
        const existing = await StudentAttendance.findOne({
            studentId: student._id,
            date: punchMoment.format('YYYY-MM-DD')
        }).lean();
        if (existing?.isManuallyEdited) {
            skipped++;
            continue;
        }
        if (existing?.status === 'Present' && evaluation.status === 'Absent') {
            skipped++;
            continue;
        }
        const punchTimeToSave = existing?.status === 'Present' && evaluation.status === 'Present'
            ? (existing.punchTime
                ? (moment(existing.punchTime).isBefore(punchMoment) ? existing.punchTime : punchMoment.toDate())
                : punchMoment.toDate())
            : punchMoment.toDate();
        await StudentAttendance.findOneAndUpdate(
            { studentId: student._id, date: punchMoment.format('YYYY-MM-DD') },
            {
                $set: {
                    studentId: student._id,
                    studentCode: student.studentCode,
                    classBn: student.classBn || '',
                    biometricDeviceId: student.biometricDeviceId || Number(deviceOrCode),
                    date: punchMoment.format('YYYY-MM-DD'),
                    punchTime: punchTimeToSave,
                    appliedInTime: dayState.policy.defaultInTime,
                    absentAfterTime: dayState.policy.absentAfterTime,
                    status: evaluation.status,
                    source: 'USB_Pendrive_Upload',
                    isManuallyEdited: false,
                    isAutoMarked: false,
                    lastImportedAt: new Date(),
                    modifiedBy: req.user._id,
                    remarks: evaluation.remarks
                }
            },
            { upsert: true, new: true, runValidators: true }
        );
        imported++;
        affectedDates.add(punchMoment.format('YYYY-MM-DD'));
    }

    for (const affectedDate of affectedDates) {
        await syncClassWorkingDayForDate(affectedDate, null, req.user?._id || null);
        await reconcileStudentDay({ date: affectedDate, modifiedBy: req.user._id });
    }

    return res.status(200).json(new ApiResponse(200, 'Student USB attendance import সম্পন্ন', {
        imported,
        skipped,
        affectedDates: Array.from(affectedDates).sort()
    }));
});

const reconcileStudentAttendance = asyncHandler(async (req, res) => {
    const date = req.query.date || req.body?.date || moment.tz('Asia/Dhaka').format('YYYY-MM-DD');
    const result = await reconcileStudentDay({
        date,
        force: Boolean(req.query.force === 'true' || req.body?.force),
        modifiedBy: req.user._id
    });
    return res.status(200).json(new ApiResponse(200, 'শিক্ষার্থী হাজিরা reconciliation সম্পন্ন', result));
});

const setStudentClassWorkingDay = asyncHandler(async (req, res) => {
    const { date, classBn, status, minimumPresentRequired, reason = '' } = req.body;
    if (!validateDate(date)) throw new ApiError(400, 'তারিখ YYYY-MM-DD ফরম্যাটে দিন।');
    if (!classBn) throw new ApiError(400, 'classBn আবশ্যক।');
    if (!['WORKING', 'CLOSED', 'PENDING', 'HOLIDAY'].includes(status)) {
        throw new ApiError(400, 'status WORKING, CLOSED, PENDING অথবা HOLIDAY হতে হবে।');
    }
    const normalizedClassBn = normalizeClassBn(classBn);
    await assertTeacherClassScope(req, normalizedClassBn, { requireWrite: true });

    const policy = await getStudentAttendancePolicy();
    const activeCount = await Student.countDocuments({
        status: 'Active',
        isActive: true,
        classBn: normalizedClassBn,
        admissionDate: { $lte: moment.tz(date, 'YYYY-MM-DD', 'Asia/Dhaka').endOf('day').toDate() }
    });
    const presentCount = await StudentAttendance.countDocuments({
        date,
        classBn: normalizedClassBn,
        status: 'Present'
    });
    const threshold = Number(minimumPresentRequired) >= 1
        ? Number(minimumPresentRequired)
        : getClassMinimumPresent(policy, normalizedClassBn);

    const record = await StudentClassWorkingDay.findOneAndUpdate(
        { date, classBn: normalizedClassBn },
        {
            $set: {
                date,
                classBn: normalizedClassBn,
                status,
                minimumPresentRequired: threshold,
                presentCount,
                activeStudentCount: activeCount,
                reason: reason.trim() || null,
                isAutoResolved: false,
                resolvedAt: new Date(),
                updatedBy: req.user._id
            }
        },
        { upsert: true, new: true, runValidators: true }
    );

    return res.status(200).json(new ApiResponse(200, 'ক্লাসের working day status আপডেট হয়েছে', record));
});

const getStudentAttendanceRangeReport = asyncHandler(async (req, res) => {
    const { startDate, endDate, classBn, classBns, studentId, studentCode, search, includeClosedDays = 'false' } = req.query;
    if (!validateDate(startDate) || !validateDate(endDate)) {
        throw new ApiError(400, 'startDate ও endDate YYYY-MM-DD ফরম্যাটে দিন।');
    }
    if (startDate > endDate) {
        throw new ApiError(400, 'startDate endDate-এর আগে হতে হবে।');
    }
    const requestedClasses = applyTeacherClassScope(
        req,
        parseClassFilter(classBns || classBn)
    );
    for (const requestedClass of requestedClasses) await assertTeacherClassScope(req, requestedClass, { requireWrite: false });
    if (req.user.role === ROLES.TEACHER) await assertTeacherClassScope(req, null, { requireWrite: false });

    const start = moment.tz(startDate, 'YYYY-MM-DD', 'Asia/Dhaka');
    const end = moment.tz(endDate, 'YYYY-MM-DD', 'Asia/Dhaka');
    const maxDays = end.diff(start, 'days') + 1;
    if (maxDays > 366) throw new ApiError(400, 'এক রিপোর্টে সর্বোচ্চ 366 দিন ব্যবহার করুন।');

    const studentQuery = {
        status: 'Active',
        isActive: true,
        admissionDate: { $lte: end.clone().endOf('day').toDate() }
    };
    if (requestedClasses.length === 1) studentQuery.classBn = requestedClasses[0];
    else if (requestedClasses.length > 1) studentQuery.classBn = { $in: requestedClasses };
    if (studentId) studentQuery._id = studentId;
    if (studentCode) studentQuery.studentCode = String(studentCode).trim();
    if (search) {
        const safeRegex = escapeRegex(search.trim());
        const regex = { $regex: safeRegex, $options: 'i' };
        studentQuery.$or = [
            { fullNameBng: regex },
            { fullNameEng: regex },
            { studentCode: regex }
        ];
    }

    if (req.user.role === ROLES.TEACHER && !classBn && !classBns) {
        studentQuery.classBn = normalizeClassBn(req.user.assignedClass);
    }

    const students = await Student.find(studentQuery)
        .select('studentCode uid fullNameBng fullNameEng dateOfBirth admissionDate gender bloodGroup session classBn classEn classOrder roll group biometricDeviceId phone status fathersNameBng fathersNameEng mothersNameBng mothersNameEng profilePicture')
        .sort({ classBn: 1, classOrder: 1, roll: 1, studentCode: 1 })
        .lean();
    if (!students.length) throw new ApiError(404, 'শর্তমতো কোনো সক্রিয় শিক্ষার্থী পাওয়া যায়নি।');

    const studentIds = students.map((student) => student._id);
    const [records, workingDayRecords, specialDates, studentAttendancePolicy] = await Promise.all([
        StudentAttendance.find({
            studentId: { $in: studentIds },
            date: { $gte: startDate, $lte: endDate }
        }).lean(),
        StudentClassWorkingDay.find({
            date: { $gte: startDate, $lte: endDate },
            ...(requestedClasses.length === 1
                ? { classBn: requestedClasses[0] }
                : requestedClasses.length > 1
                    ? { classBn: { $in: requestedClasses } }
                    : {})
        }).lean(),
        SpecialDate.find({ date: { $gte: startDate, $lte: endDate } }).lean(),
        getStudentAttendancePolicy()
    ]);

    const recordMap = new Map();
    records.forEach((record) => {
        if (!recordMap.has(String(record.studentId))) recordMap.set(String(record.studentId), new Map());
        recordMap.get(String(record.studentId)).set(record.date, record);
    });

    const classDayMap = new Map();
    workingDayRecords.forEach((record) => {
        if (!classDayMap.has(record.classBn)) classDayMap.set(record.classBn, new Map());
        classDayMap.get(record.classBn).set(record.date, record);
    });

    const distinctClasses = [...new Set(students.map((student) => String(student.classBn || '').replace(/\u09DF/g, '\u09AF\u09BC')))];
    const classSummary = [];
    const studentRows = [];
    const specialDateMap = new Map(specialDates.map((record) => [record.date, record]));
    const presentCountByClassAndDate = new Map();
    for (const student of students) {
        const normalizedClass = String(student.classBn || '').replace(/\u09DF/g, '\u09AF\u09BC').trim();
        const studentRecords = recordMap.get(String(student._id)) || new Map();
        for (let offset = 0; offset < maxDays; offset++) {
            const date = start.clone().add(offset, 'days').format('YYYY-MM-DD');
            if (student.admissionDate) {
                const admissionDate = moment.tz(student.admissionDate, 'Asia/Dhaka').format('YYYY-MM-DD');
                if (date < admissionDate) continue;
            }
            if (studentRecords.get(date)?.status !== 'Present') continue;
            const classKey = `${normalizedClass}|${date}`;
            presentCountByClassAndDate.set(classKey, (presentCountByClassAndDate.get(classKey) || 0) + 1);
        }
    }

    for (const student of students) {
        const normalizedClass = String(student.classBn || '').replace(/\u09DF/g, '\u09AF\u09BC').trim();
        const studentRecords = recordMap.get(String(student._id)) || new Map();
        let workingDays = 0;
        let present = 0;
        let absent = 0;
        let holiday = 0;
        let closed = 0;
        let unmarked = 0;
        const daily = [];

        for (let offset = 0; offset < maxDays; offset++) {
            const date = start.clone().add(offset, 'days').format('YYYY-MM-DD');
            if (student.admissionDate) {
                const admissionDate = moment.tz(student.admissionDate, 'Asia/Dhaka').format('YYYY-MM-DD');
                if (date < admissionDate) continue;
            }
            const savedDay = classDayMap.get(normalizedClass)?.get(date);
            let dayStatus = savedDay?.status || null;
            const record = studentRecords.get(date);

            if (!dayStatus) {
                const specialDate = specialDateMap.get(date);
                const targetMoment = moment.tz(date, 'YYYY-MM-DD', 'Asia/Dhaka');
                const configuredWeekend = studentAttendancePolicy.weekendDays.includes(targetMoment.day()) && !specialDate;
                const isHoliday = specialDate ? Boolean(specialDate.isHoliday) : configuredWeekend;
                if (isHoliday) dayStatus = 'HOLIDAY';
                else dayStatus = 'PENDING';
            }

            if (dayStatus === 'HOLIDAY') {
                holiday++;
                if (includeClosedDays === 'true') daily.push({ date, status: 'Holiday' });
            } else if (dayStatus === 'CLOSED') {
                closed++;
                if (includeClosedDays === 'true') daily.push({ date, status: 'Closed' });
            } else if (dayStatus === 'WORKING') {
                workingDays++;
                if (record?.status === 'Present') present++;
                else if (record?.status === 'Absent') absent++;
                else unmarked++;
                daily.push({
                    date,
                    status: record?.status || 'Unmarked',
                    punchTime: record?.punchTime || null
                });
            } else if (dayStatus === 'PENDING') {
                const classPresentCount = presentCountByClassAndDate.get(`${normalizedClass}|${date}`) || 0;
                const isWorkingDay = classPresentCount >= getClassMinimumPresent(studentAttendancePolicy, normalizedClass);
                if (isWorkingDay) {
                    workingDays++;
                    if (record?.status === 'Present') {
                    present++;
                    daily.push({ date, status: 'Present', punchTime: record.punchTime || null });
                    } else if (record?.status === 'Absent') {
                        absent++;
                        daily.push({ date, status: 'Absent' });
                    } else {
                        unmarked++;
                        daily.push({ date, status: 'Unmarked' });
                    }
                } else {
                    closed++;
                    if (includeClosedDays === 'true') daily.push({ date, status: 'Closed' });
                }
            }
        }

        const attendancePercentage = workingDays > 0
            ? Number(((present / workingDays) * 100).toFixed(2))
            : 0;
        studentRows.push({
            studentId: student._id,
            studentCode: student.studentCode,
            uid: student.uid || null,
            fullNameBng: student.fullNameBng,
            fullNameEng: student.fullNameEng,
            dateOfBirth: student.dateOfBirth || null,
            admissionDate: student.admissionDate || null,
            gender: student.gender || null,
            bloodGroup: student.bloodGroup || null,
            session: student.session,
            classBn: student.classBn,
            classEn: student.classEn,
            classOrder: student.classOrder,
            roll: student.roll,
            group: student.group || '',
            biometricDeviceId: student.biometricDeviceId || null,
            phone: student.phone || null,
            fathersNameBng: student.fathersNameBng || null,
            fathersNameEng: student.fathersNameEng || null,
            mothersNameBng: student.mothersNameBng || null,
            mothersNameEng: student.mothersNameEng || null,
            profilePicture: student.profilePicture || null,
            studentStatus: student.status,
            workingDays,
            present,
            absent,
            holiday,
            closed,
            unmarked,
            attendancePercentage,
            daily
        });
    }

    for (const normalizedClass of distinctClasses) {
        const classStudents = studentRows.filter((row) =>
            String(row.classBn || '').replace(/\u09DF/g, '\u09AF\u09BC').trim() === normalizedClass
        );
        let workingDays = 0;
        let holidayDays = 0;
        let closedDays = 0;
        for (let offset = 0; offset < maxDays; offset++) {
            const date = start.clone().add(offset, 'days').format('YYYY-MM-DD');
            const earliestAdmission = classStudents.length
                ? classStudents.reduce((earliest, row) => {
                    if (!row.admissionDate) return earliest;
                    const value = moment.tz(row.admissionDate, 'Asia/Dhaka').format('YYYY-MM-DD');
                    return !earliest || value < earliest ? value : earliest;
                }, '')
                : '';
            if (earliestAdmission && date < earliestAdmission) continue;
            const savedDay = classDayMap.get(normalizedClass)?.get(date);
            if (savedDay?.status === 'WORKING') workingDays++;
            else if (savedDay?.status === 'CLOSED') closedDays++;
            else if (savedDay?.status === 'HOLIDAY') holidayDays++;
            else {
                const specialDate = specialDateMap.get(date);
                const targetMoment = moment.tz(date, 'YYYY-MM-DD', 'Asia/Dhaka');
                const configuredWeekend = studentAttendancePolicy.weekendDays.includes(targetMoment.day()) && !specialDate;
                const isHoliday = specialDate ? Boolean(specialDate.isHoliday) : configuredWeekend;
                if (isHoliday) {
                    holidayDays++;
                } else {
                    const presentCount = classStudents.filter((row) => {
                        const recordsForStudent = recordMap.get(String(row.studentId));
                        return recordsForStudent?.get(date)?.status === 'Present';
                    }).length;
                    if (presentCount >= getClassMinimumPresent(studentAttendancePolicy, normalizedClass)) workingDays++;
                    else closedDays++;
                }
            }
        }

        const ranked = [...classStudents].sort((a, b) =>
            b.attendancePercentage - a.attendancePercentage ||
            b.present - a.present ||
            a.roll - b.roll
        );
        ranked.forEach((row, index) => { row.rankWithinClass = index + 1; });

        classSummary.push({
            classBn: normalizedClass,
            totalStudents: classStudents.length,
            workingDays,
            holidayDays,
            closedDays,
            averageAttendancePercentage: classStudents.length
                ? Number((classStudents.reduce((sum, row) => sum + row.attendancePercentage, 0) / classStudents.length).toFixed(2))
                : 0
        });
    }

    const overallRanked = [...studentRows].sort((a, b) =>
        b.attendancePercentage - a.attendancePercentage ||
        b.present - a.present ||
        String(a.classBn).localeCompare(String(b.classBn), 'bn') ||
        a.roll - b.roll
    );
    overallRanked.forEach((row, index) => { row.rankOverall = index + 1; });

    return res.status(200).json(new ApiResponse(200, 'শিক্ষার্থীদের তারিখ-ভিত্তিক হাজিরা রিপোর্ট', {
        period: { startDate, endDate, totalCalendarDays: maxDays },
        classSummary,
        records: studentRows,
        awards: overallRanked.slice(0, Number(req.query.awardLimit) || 10)
    }));
});

const getStudentMonthlyAttendance = asyncHandler(async (req, res) => {
    const now = moment.tz('Asia/Dhaka');
    const month = Number(req.query.month) || (now.month() + 1);
    const year = Number(req.query.year) || now.year();
    if (month < 1 || month > 12 || year < 2000 || year > 2100) {
        throw new ApiError(400, 'সঠিক month ও year দিন।');
    }
    const requestedClasses = applyTeacherClassScope(
        req,
        parseClassFilter(req.query.classBns || req.query.classBn)
    );
    for (const classBn of requestedClasses) await assertTeacherClassScope(req, classBn, { requireWrite: false });
    if (req.user.role === ROLES.TEACHER) await assertTeacherClassScope(req, null, { requireWrite: false });

    const monthStart = moment.tz(`${year}-${String(month).padStart(2, '0')}-01`, 'Asia/Dhaka');
    const daysInMonth = monthStart.daysInMonth();
    const monthEnd = monthStart.clone().date(daysInMonth).endOf('day');
    const studentQuery = buildActiveStudentQuery(monthEnd, { session: req.query.session });
    if (requestedClasses.length === 1) studentQuery.classBn = requestedClasses[0];
    else if (requestedClasses.length > 1) studentQuery.classBn = { $in: requestedClasses };
    if (req.user.role === ROLES.TEACHER && !req.query.classBn && !req.query.classBns) {
        studentQuery.classBn = normalizeClassBn(req.user.assignedClass);
    }

    if (req.query.studentId) studentQuery._id = req.query.studentId;
    if (req.query.studentCode) studentQuery.studentCode = String(req.query.studentCode).trim();

    const students = await Student.find(studentQuery)
        .select('studentCode uid fullNameBng fullNameEng dateOfBirth gender bloodGroup session classBn classEn classOrder roll group biometricDeviceId phone status fathersNameBng fathersNameEng mothersNameBng mothersNameEng profilePicture')
        .sort({ classOrder: 1, roll: 1, studentCode: 1 })
        .lean();

    const startDate = monthStart.format('YYYY-MM-DD');
    const endDate = monthEnd.format('YYYY-MM-DD');
    const records = await StudentAttendance.find({
        studentId: { $in: students.map((student) => student._id) },
        date: { $gte: startDate, $lte: endDate }
    }).lean();
    const classWorkingDayRecords = await StudentClassWorkingDay.find({
        date: { $gte: startDate, $lte: endDate },
        ...(requestedClasses.length === 1
            ? { classBn: requestedClasses[0] }
            : requestedClasses.length > 1
                ? { classBn: { $in: requestedClasses } }
                : {})
    }).lean();
    const [specialDates, monthlyPolicy] = await Promise.all([
        SpecialDate.find({ date: { $gte: startDate, $lte: endDate } }).lean(),
        getStudentAttendancePolicy()
    ]);
    const specialDateMap = new Map(specialDates.map((record) => [record.date, record]));

    const recordMap = new Map();
    records.forEach((record) => {
        if (!recordMap.has(String(record.studentId))) recordMap.set(String(record.studentId), new Map());
        recordMap.get(String(record.studentId)).set(record.date, record);
    });

    const rows = [];
    let workingDays = 0;
    let holidayDays = 0;
    const dayStates = [];

    for (let day = 1; day <= daysInMonth; day++) {
        const date = monthStart.clone().date(day).format('YYYY-MM-DD');
        const specialDate = specialDateMap.get(date);
        const targetMoment = moment.tz(date, 'YYYY-MM-DD', 'Asia/Dhaka');
        const configuredWeekend = monthlyPolicy.weekendDays.includes(targetMoment.day()) && !specialDate;
        const isHoliday = specialDate ? Boolean(specialDate.isHoliday) : configuredWeekend;
        dayStates.push({ date, isHoliday });
        if (isHoliday) holidayDays++;
        else workingDays++;
    }

    for (const student of students) {
        const studentRecords = recordMap.get(String(student._id)) || new Map();
        let present = 0;
        let absent = 0;
        let holiday = 0;
        let unmarked = 0;
        const daily = dayStates.map(({ date, isHoliday }) => {
            const record = studentRecords.get(date);
            const status = isHoliday ? 'Holiday' : (record?.status || 'Unmarked');
            if (status === 'Present') present++;
            else if (status === 'Absent') absent++;
            else if (status === 'Holiday') holiday++;
            else unmarked++;
            return { date, status, punchTime: record?.punchTime || null };
        });
        rows.push({
            studentId: student._id,
            studentCode: student.studentCode,
            uid: student.uid || null,
            fullNameBng: student.fullNameBng,
            fullNameEng: student.fullNameEng,
            dateOfBirth: student.dateOfBirth || null,
            gender: student.gender || null,
            bloodGroup: student.bloodGroup || null,
            session: student.session,
            classBn: student.classBn,
            classEn: student.classEn,
            classOrder: student.classOrder,
            roll: student.roll,
            group: student.group || '',
            biometricDeviceId: student.biometricDeviceId || null,
            phone: student.phone || null,
            studentStatus: student.status,
            present,
            absent,
            holiday,
            unmarked,
            daily
        });
    }

    const classSummary = [...new Set(rows.map((row) => row.classBn).filter(Boolean))]
        .map((classBn) => {
            const classRows = rows.filter((row) => row.classBn === classBn);
            const classDayMap = new Map(
                classWorkingDayRecords
                    .filter((record) => record.classBn === classBn)
                    .map((record) => [record.date, record])
            );
            return {
                classBn,
                classEn: classRows[0]?.classEn || '',
                totalStudents: classRows.length,
                presentRecords: classRows.reduce((sum, row) => sum + row.present, 0),
                absentRecords: classRows.reduce((sum, row) => sum + row.absent, 0),
                holidayRecords: classRows.reduce((sum, row) => sum + row.holiday, 0),
                unmarkedRecords: classRows.reduce((sum, row) => sum + row.unmarked, 0),
                workingDays: [...classDayMap.values()].filter((record) => record.status === 'WORKING').length,
                closedDays: [...classDayMap.values()].filter((record) => record.status === 'CLOSED').length,
                holidayDays: [...classDayMap.values()].filter((record) => record.status === 'HOLIDAY').length
            };
        });

    return res.status(200).json(new ApiResponse(200, 'শিক্ষার্থীদের মাসিক হাজিরা', {
        period: { month, year, startDate, endDate },
        workingDays,
        holidayDays,
        totalStudents: students.length,
        classSummary,
        classes: classSummary.map((item) => item.classBn),
        records: rows
    }));
});

const buildPublicMonthBlock = ({ year, month, attendanceMap, specialDateMap, weekendDays, todayIso }) => {
    const monthStart = moment.tz(`${year}-${String(month).padStart(2, '0')}-01`, 'Asia/Dhaka');
    const daysInMonth = monthStart.daysInMonth();
    const daily = [];
    let present = 0;
    let absent = 0;
    let holiday = 0;
    let unmarked = 0;
    let workingDays = 0;
    let holidayDays = 0;

    for (let day = 1; day <= daysInMonth; day++) {
        const dateIso = monthStart.clone().date(day).format('YYYY-MM-DD');
        const specialDate = specialDateMap.get(dateIso);
        const targetMoment = moment.tz(dateIso, 'YYYY-MM-DD', 'Asia/Dhaka');
        const configuredWeekend = weekendDays.includes(targetMoment.day()) && !specialDate;
        const isHoliday = specialDate ? Boolean(specialDate.isHoliday) : configuredWeekend;

        if (isHoliday) holidayDays++;
        else if (dateIso <= todayIso) workingDays++;

        const rec = attendanceMap.get(dateIso);
        const status = isHoliday ? 'Holiday' : (rec?.status || 'Unmarked');

        if (status === 'Present') present++;
        else if (status === 'Absent') absent++;
        else if (status === 'Holiday') holiday++;
        else unmarked++;

        daily.push({
            date: dateIso,
            status,
            punchTime: rec?.punchTime || null,
            isManuallyEdited: Boolean(rec?.isManuallyEdited)
        });
    }

    return {
        month,
        year,
        workingDays,
        holidayDays,
        record: { present, absent, holiday, unmarked, daily }
    };
};

const getPublicStudentAttendance = asyncHandler(async (req, res) => {
    const rawCode = String(req.params.studentCode || '').trim();
    if (!rawCode || !/^[A-Za-z0-9_-]{4,24}$/.test(rawCode)) {
        throw new ApiError(400, 'সঠিক স্টুডেন্ট আইডি প্রদান করুন।');
    }

    const student = await Student.findOne({ studentCode: rawCode })
        .select('_id studentCode fullNameBng fullNameEng classBn classEn roll session profilePicture status')
        .lean();

    if (!student) {
        throw new ApiError(404, 'এই আইডিতে কোনো শিক্ষার্থী পাওয়া যায়নি।');
    }

    const now = moment.tz('Asia/Dhaka');
    const todayIso = now.format('YYYY-MM-DD');
    const mode = req.query.mode === 'yearly' ? 'yearly' : 'monthly';
    const year = Math.min(2100, Math.max(2020, Number(req.query.year) || now.year()));
    const month = Math.min(12, Math.max(1, Number(req.query.month) || (now.month() + 1)));

    const startDate = mode === 'yearly'
        ? `${year}-01-01`
        : `${year}-${String(month).padStart(2, '0')}-01`;
    const endDate = mode === 'yearly'
        ? `${year}-12-31`
        : moment.tz(`${year}-${String(month).padStart(2, '0')}-01`, 'Asia/Dhaka').endOf('month').format('YYYY-MM-DD');

    const [rangeLogs, todayLog, todayDayState, todayClassWorkingDay, specialDates, policy] = await Promise.all([
        StudentAttendance.find({
            studentId: student._id,
            date: { $gte: startDate, $lte: endDate }
        })
            .select('date status punchTime isManuallyEdited')
            .lean(),
        StudentAttendance.findOne({
            studentId: student._id,
            date: todayIso
        })
            .select('date status punchTime isManuallyEdited')
            .lean(),
        getDayState(todayIso),
        StudentClassWorkingDay.findOne({
            date: todayIso,
            classBn: normalizeClassBn(student.classBn)
        }).lean(),
        SpecialDate.find({
            date: { $gte: startDate, $lte: endDate }
        })
            .select('date title isHoliday')
            .lean(),
        getStudentAttendancePolicy()
    ]);

    const attendanceMap = new Map(rangeLogs.map((log) => [log.date, log]));
    const specialDateMap = new Map(specialDates.map((sd) => [sd.date, sd]));
    const weekendDays = Array.isArray(policy?.weekendDays) ? policy.weekendDays : [5];

    // আজকের লাইভ স্ট্যাটাস (ডেইলি কন্ট্রোলারের সাথে ১০০% সামঞ্জস্যপূর্ণ)
    const [cutH, cutM] = String(todayDayState.policy.absentAfterTime || '09:30').split(':').map(Number);
    const cutoffReached = ((now.hours() * 60) + now.minutes()) >= ((cutH * 60) + cutM);

    let todayStatus = todayLog?.status || 'Unmarked';
    if (todayDayState.isHoliday) {
        todayStatus = 'Holiday';
    } else if (
        !todayLog &&
        cutoffReached &&
        todayDayState.policy.autoAbsentEnabled &&
        todayClassWorkingDay?.status !== 'CLOSED'
    ) {
        todayStatus = 'Absent';
    }

    const today = {
        date: todayIso,
        status: todayStatus,
        punchTime: todayLog?.punchTime || null,
        isHoliday: todayDayState.isHoliday,
        holidayTitle: todayDayState.specialDate?.title || (todayDayState.isHoliday ? 'সাপ্তাহিক ছুটি' : '')
    };

    const safeStudent = {
        studentCode: student.studentCode,
        fullNameBng: student.fullNameBng || '',
        fullNameEng: student.fullNameEng || '',
        classBn: student.classBn || '',
        classEn: student.classEn || '',
        roll: student.roll ?? '',
        session: student.session || '',
        photoUrl: student.profilePicture?.url || ''
    };

    if (mode === 'yearly') {
        const months = [];
        for (let m = 1; m <= 12; m++) {
            months.push(
                buildPublicMonthBlock({ year, month: m, attendanceMap, specialDateMap, weekendDays, todayIso })
            );
        }
        return res.status(200).json(new ApiResponse(200, 'শিক্ষার্থীর বার্ষিক হাজিরা (পাবলিক)', {
            mode: 'yearly',
            year,
            student: safeStudent,
            today,
            months
        }));
    }

    const monthly = buildPublicMonthBlock({ year, month, attendanceMap, specialDateMap, weekendDays, todayIso });

    return res.status(200).json(new ApiResponse(200, 'শিক্ষার্থীর মাসিক হাজিরা (পাবলিক)', {
        mode: 'monthly',
        student: safeStudent,
        today,
        month: monthly.month,
        year: monthly.year,
        workingDays: monthly.workingDays,
        holidayDays: monthly.holidayDays,
        record: monthly.record
    }));
});

module.exports = {
    usbUpload,
    getStudentDailyAttendance,
    overrideStudentAttendance,
    saveBulkStudentAttendance,
    recordStudentPunch,
    uploadStudentUsbAttendance,
    reconcileStudentAttendance,
    setStudentClassWorkingDay,
    getStudentAttendanceRangeReport,
    getStudentMonthlyAttendance,
    getPublicStudentAttendance
};
