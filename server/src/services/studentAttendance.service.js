const moment = require('moment-timezone');
const Student = require('../models/Student');
const StudentAttendance = require('../models/StudentAttendance');
const StudentClassWorkingDay = require('../models/StudentClassWorkingDay');
const SpecialDate = require('../models/SpecialDate');
const SystemSettings = require('../models/SystemSettings');
const ApiError = require('../utils/ApiError');

const normalizeClassBn = (value) => String(value || '').replace(/\u09DF/g, '\u09AF\u09BC').trim();

const timeToMinutes = (value) => {
    if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(String(value || '').trim())) {
        return null;
    }
    const [hours, minutes] = String(value).trim().split(':').map(Number);
    return (hours * 60) + minutes;
};

const validateDate = (date) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return false;
    return moment.tz(date, 'YYYY-MM-DD', 'Asia/Dhaka').isValid();
};

const getStudentAttendancePolicy = async () => {
    const settings = await SystemSettings.getSettings();
    const policy = settings.studentAttendancePolicy || {};
    return {
        defaultInTime: /^([01]\d|2[0-3]):([0-5]\d)$/.test(policy.defaultInTime || '')
            ? policy.defaultInTime
            : '08:00',
        absentAfterTime: /^([01]\d|2[0-3]):([0-5]\d)$/.test(policy.absentAfterTime || '')
            ? policy.absentAfterTime
            : '09:00',
        weekendDays: Array.isArray(policy.weekendDays) && policy.weekendDays.length
            ? policy.weekendDays.map(Number)
            : [5],
        autoAbsentEnabled: policy.autoAbsentEnabled !== false,
        defaultWorkingDayMinimumPresent: Number(policy.defaultWorkingDayMinimumPresent) >= 1
            ? Number(policy.defaultWorkingDayMinimumPresent)
            : 3,
        classWorkingDayMinimumPresent: policy.classWorkingDayMinimumPresent
            ? Object.fromEntries(
                Object.entries(policy.classWorkingDayMinimumPresent instanceof Map
                    ? Object.fromEntries(policy.classWorkingDayMinimumPresent)
                    : policy.classWorkingDayMinimumPresent
                ).map(([className, value]) => [normalizeClassBn(className), Number(value)])
            )
            : {}
    };
};

const getDayState = async (date) => {
    const target = moment.tz(date, 'YYYY-MM-DD', 'Asia/Dhaka');
    if (!target.isValid()) throw new ApiError(400, 'তারিখ YYYY-MM-DD ফরম্যাটে হতে হবে।');

    const [specialDate, policy] = await Promise.all([
        SpecialDate.findOne({ date }).lean(),
        getStudentAttendancePolicy()
    ]);

    const configuredWeekend = policy.weekendDays.includes(target.day()) && !specialDate;
    const isHoliday = specialDate ? Boolean(specialDate.isHoliday) : configuredWeekend;
    return {
        target,
        policy,
        specialDate,
        isHoliday,
        isOpenOverride: Boolean(specialDate && !specialDate.isHoliday)
    };
};

const buildActiveStudentQuery = (targetMoment, filters = {}) => {
    const query = {
        status: 'Active',
        isActive: true,
        admissionDate: { $lte: targetMoment.clone().endOf('day').toDate() }
    };
    if (filters.session) query.session = String(filters.session);
    if (filters.classBn) query.classBn = normalizeClassBn(filters.classBn);
    return query;
};

const getClassMinimumPresent = (policy, classBn) => {
    const thresholds = policy.classWorkingDayMinimumPresent || {};
    const normalizedClass = normalizeClassBn(classBn);
    const matched = thresholds[normalizedClass]
        ?? thresholds[String(classBn)]
        ?? policy.defaultWorkingDayMinimumPresent;
    return Number(matched) >= 1 ? Number(matched) : 3;
};

const evaluateStudentPunch = (punchMoment, policy) => {
    const punchMinutes = (punchMoment.hours() * 60) + punchMoment.minutes();
    const absentAfterMinutes = timeToMinutes(policy.absentAfterTime);
    return punchMinutes <= absentAfterMinutes
        ? { status: 'Present', remarks: 'বায়োমেট্রিক Punch-এর ভিত্তিতে Present' }
        : { status: 'Absent', remarks: `নির্ধারিত সময় (${policy.absentAfterTime}) অতিক্রম করায় Absent` };
};

const reconcileStudentDay = async ({ date, force = false, modifiedBy = null } = {}) => {
    if (!validateDate(date)) throw new ApiError(400, 'তারিখ YYYY-MM-DD ফরম্যাটে হতে হবে।');

    const dayState = await getDayState(date);
    const now = moment.tz('Asia/Dhaka');
    const target = dayState.target;
    const isPastDate = target.isBefore(now.clone().startOf('day'), 'day');
    const absentAfterMinutes = timeToMinutes(dayState.policy.absentAfterTime);
    const nowMinutes = (now.hours() * 60) + now.minutes();
    const isTodayCutoffReached = target.isSame(now, 'day') && nowMinutes >= absentAfterMinutes;

    if (dayState.isHoliday) {
        const activeStudents = await Student.find(buildActiveStudentQuery(target)).select('_id studentCode biometricDeviceId classBn').lean();
        const activeIds = activeStudents.map((student) => student._id);
        const existing = activeIds.length
            ? await StudentAttendance.find({ studentId: { $in: activeIds }, date }).lean()
            : [];
        const existingByStudentId = new Map(existing.map((record) => [String(record.studentId), record]));
        const ops = [];
        for (const student of activeStudents) {
            const current = existingByStudentId.get(String(student._id));
            if (current?.isManuallyEdited === true || current?.status === 'Present' || current?.status === 'Holiday') continue;
            ops.push({
                updateOne: {
                    filter: { studentId: student._id, date },
                    update: {
                        $set: {
                            studentId: student._id,
                            studentCode: student.studentCode,
                            classBn: normalizeClassBn(student.classBn),
                            biometricDeviceId: student.biometricDeviceId || null,
                            date,
                            punchTime: current?.punchTime || null,
                            appliedInTime: dayState.policy.defaultInTime,
                            absentAfterTime: dayState.policy.absentAfterTime,
                            status: 'Holiday',
                            source: 'Auto_Cron_Job',
                            isManuallyEdited: false,
                            isAutoMarked: true,
                            modifiedBy,
                            remarks: dayState.specialDate?.title || 'সাপ্তাহিক বা ঘোষিত ছুটি'
                        }
                    },
                    upsert: true
                }
            });
        }
        if (ops.length) await StudentAttendance.bulkWrite(ops);
        const classMap = new Map();
        activeStudents.forEach((student) => {
            const classBn = normalizeClassBn(student.classBn);
            if (classBn) classMap.set(classBn, (classMap.get(classBn) || 0));
        });
        const classNames = Array.from(classMap.keys());
        const existingWorkingDays = classNames.length
            ? await StudentClassWorkingDay.find({ date, classBn: { $in: classNames } }).lean()
            : [];
        const existingWorkingDayMap = new Map(existingWorkingDays.map((record) => [record.classBn, record]));
        const classOps = classNames.map((classBn) => {
            const existingWorkingDay = existingWorkingDayMap.get(classBn);
            const manualStatus = existingWorkingDay?.isAutoResolved === false
                ? existingWorkingDay.status
                : 'HOLIDAY';
            const activeStudentCount = activeStudents.filter((student) =>
                normalizeClassBn(student.classBn) === classBn
            ).length;
            const presentCount = activeStudents.filter((student) =>
                normalizeClassBn(student.classBn) === classBn &&
                existingByStudentId.get(String(student._id))?.status === 'Present'
            ).length;
            return {
            updateOne: {
                filter: { date, classBn },
                update: {
                    $set: {
                        date,
                        classBn,
                        status: manualStatus,
                        minimumPresentRequired: getClassMinimumPresent(dayState.policy, classBn),
                        presentCount: existingWorkingDay?.isAutoResolved === false
                            ? existingWorkingDay.presentCount || presentCount
                            : presentCount,
                        activeStudentCount,
                        reason: dayState.specialDate?.title || 'সাপ্তাহিক বা ঘোষিত ছুটি',
                        isAutoResolved: existingWorkingDay?.isAutoResolved === false
                            ? false
                            : true,
                        resolvedAt: new Date(),
                        updatedBy: modifiedBy
                    }
                },
                upsert: true
            }
            };
        });
        if (classOps.length) await StudentClassWorkingDay.bulkWrite(classOps);
        return { date, action: 'HOLIDAY', reconciled: ops.length };
    }

    if (!force && !dayState.policy.autoAbsentEnabled) {
        return { date, action: 'AUTO_ABSENT_DISABLED', reconciled: 0 };
    }
    if (!force && !isPastDate && !isTodayCutoffReached) {
        return { date, action: 'CUT_OFF_NOT_REACHED', reconciled: 0 };
    }

    const activeStudents = await Student.find(buildActiveStudentQuery(target)).select('_id studentCode biometricDeviceId classBn').lean();
    const activeIds = activeStudents.map((student) => student._id);
    const existing = await StudentAttendance.find({
        studentId: { $in: activeIds },
        date
    }).lean();
    const existingByStudentId = new Map(existing.map((record) => [String(record.studentId), record]));
    const ops = [];

    const studentsByClass = new Map();
    activeStudents.forEach((student) => {
        const classBn = normalizeClassBn(student.classBn);
        if (!classBn) return;
        if (!studentsByClass.has(classBn)) studentsByClass.set(classBn, []);
        studentsByClass.get(classBn).push(student);
    });

    const classNames = Array.from(studentsByClass.keys());
    const existingWorkingDays = classNames.length
        ? await StudentClassWorkingDay.find({ date, classBn: { $in: classNames } }).lean()
        : [];
    const existingWorkingDayMap = new Map(existingWorkingDays.map((record) => [record.classBn, record]));
    const classStatusMap = new Map();
    const classOps = [];
    for (const [classBn, classStudents] of studentsByClass.entries()) {
        const presentCount = classStudents.filter((student) => {
            const record = existingByStudentId.get(String(student._id));
            return record?.status === 'Present';
        }).length;
        const minimumPresentRequired = getClassMinimumPresent(dayState.policy, classBn);
        const existingWorkingDay = existingWorkingDayMap.get(classBn);
        const status = existingWorkingDay?.isAutoResolved === false
            ? existingWorkingDay.status
            : (presentCount >= minimumPresentRequired ? 'WORKING' : 'CLOSED');
        classStatusMap.set(classBn, status);
        classOps.push({
            updateOne: {
                filter: { date, classBn },
                update: {
                    $set: {
                        date,
                        classBn,
                        status,
                        minimumPresentRequired,
                        presentCount,
                        activeStudentCount: classStudents.length,
                        reason: existingWorkingDay?.isAutoResolved === false
                            ? (existingWorkingDay.reason || 'ম্যানুয়াল Working Day override')
                            : (status === 'WORKING'
                                ? `Present count (${presentCount}) met the minimum (${minimumPresentRequired})`
                                : `Present count (${presentCount}) is below the minimum (${minimumPresentRequired})`),
                        isAutoResolved: existingWorkingDay?.isAutoResolved === false
                            ? false
                            : true,
                        resolvedAt: new Date(),
                        updatedBy: modifiedBy
                    }
                },
                upsert: true
            }
        });
    }
    if (classOps.length) await StudentClassWorkingDay.bulkWrite(classOps);

    for (const student of activeStudents) {
        const current = existingByStudentId.get(String(student._id));
        if (current?.status === 'Present' || current?.isManuallyEdited) continue;
        const classBn = normalizeClassBn(student.classBn);
        if (classBn && classStatusMap.get(classBn) === 'CLOSED') {
            if (current?.isAutoMarked && current?.status !== 'Unmarked') {
                ops.push({
                    updateOne: {
                        filter: { studentId: student._id, date },
                        update: {
                            $set: {
                                studentId: student._id,
                                studentCode: student.studentCode,
                                classBn,
                                biometricDeviceId: student.biometricDeviceId || null,
                                date,
                                punchTime: current?.punchTime || null,
                                appliedInTime: dayState.policy.defaultInTime,
                                absentAfterTime: dayState.policy.absentAfterTime,
                                status: 'Unmarked',
                                source: 'Auto_Cron_Job',
                                isManuallyEdited: false,
                                isAutoMarked: true,
                                modifiedBy,
                                remarks: `ক্লাস বন্ধ: Present threshold (${getClassMinimumPresent(dayState.policy, classBn)}) পূরণ হয়নি`
                            }
                        },
                        upsert: true
                    }
                });
            }
            continue;
        }
        if (current?.status === 'Absent') continue;
        ops.push({
            updateOne: {
                filter: { studentId: student._id, date },
                update: {
                    $set: {
                        studentId: student._id,
                        studentCode: student.studentCode,
                        classBn: normalizeClassBn(student.classBn),
                        biometricDeviceId: student.biometricDeviceId || null,
                        date,
                        punchTime: current?.punchTime || null,
                        appliedInTime: dayState.policy.defaultInTime,
                        absentAfterTime: dayState.policy.absentAfterTime,
                        status: 'Absent',
                        source: 'Auto_Cron_Job',
                        isManuallyEdited: false,
                        isAutoMarked: true,
                        modifiedBy,
                        remarks: 'নির্ধারিত অনুপস্থিতির সময় অতিক্রম করায় স্বয়ংক্রিয় Absent'
                    }
                },
                upsert: true
            }
        });
    }

    if (ops.length) await StudentAttendance.bulkWrite(ops);
    return { date, action: 'ABSENT_RECONCILED', reconciled: ops.length };
};

const syncClassWorkingDayForDate = async (date, classBn = null, modifiedBy = null) => {
    if (!validateDate(date)) throw new ApiError(400, 'তারিখ YYYY-MM-DD ফরম্যাটে হতে হবে।');
    const dayState = await getDayState(date);
    const activeQuery = buildActiveStudentQuery(dayState.target);
    if (classBn) activeQuery.classBn = normalizeClassBn(classBn);

    const activeStudents = await Student.find(activeQuery)
        .select('_id studentCode biometricDeviceId classBn')
        .lean();
    const activeIds = activeStudents.map((student) => student._id);
    const records = activeIds.length
        ? await StudentAttendance.find({ studentId: { $in: activeIds }, date }).lean()
        : [];
    const recordMap = new Map(records.map((record) => [String(record.studentId), record]));

    const studentsByClass = new Map();
    activeStudents.forEach((student) => {
        const normalizedClass = normalizeClassBn(student.classBn);
        if (!normalizedClass) return;
        if (!studentsByClass.has(normalizedClass)) studentsByClass.set(normalizedClass, []);
        studentsByClass.get(normalizedClass).push(student);
    });
    const classNames = Array.from(studentsByClass.keys());
    const existingWorkingDays = classNames.length
        ? await StudentClassWorkingDay.find({ date, classBn: { $in: classNames } }).lean()
        : [];
    const existingMap = new Map(existingWorkingDays.map((record) => [record.classBn, record]));
    const ops = [];

    for (const [normalizedClass, classStudents] of studentsByClass.entries()) {
        const presentCount = classStudents.filter((student) =>
            recordMap.get(String(student._id))?.status === 'Present'
        ).length;
        const minimumPresentRequired = getClassMinimumPresent(dayState.policy, normalizedClass);
        const existing = existingMap.get(normalizedClass);
        const now = moment.tz('Asia/Dhaka');
        const cutoffMinutes = timeToMinutes(dayState.policy.absentAfterTime);
        const nowMinutes = (now.hours() * 60) + now.minutes();
        const cutoffNotReached = dayState.target.isSame(now, 'day') && nowMinutes < cutoffMinutes;
        const status = dayState.isHoliday
            ? (existing?.isAutoResolved === false ? existing.status : 'HOLIDAY')
            : (existing?.isAutoResolved === false
                ? existing.status
                : (presentCount >= minimumPresentRequired
                    ? 'WORKING'
                    : cutoffNotReached ? 'PENDING' : 'CLOSED'));

        ops.push({
            updateOne: {
                filter: { date, classBn: normalizedClass },
                update: {
                    $set: {
                        date,
                        classBn: normalizedClass,
                        status,
                        minimumPresentRequired,
                        presentCount,
                        activeStudentCount: classStudents.length,
                        reason: existing?.isAutoResolved === false
                            ? (existing.reason || 'ম্যানুয়াল Working Day override')
                            : (dayState.isHoliday
                                ? (dayState.specialDate?.title || 'সাপ্তাহিক বা ঘোষিত ছুটি')
                                : `Present count (${presentCount}) against minimum (${minimumPresentRequired})`),
                        isAutoResolved: existing?.isAutoResolved === false ? false : true,
                        resolvedAt: new Date(),
                        updatedBy: modifiedBy
                    }
                },
                upsert: true
            }
        });
    }
    if (ops.length) await StudentClassWorkingDay.bulkWrite(ops);
    return { date, synchronizedClasses: ops.length };
};

module.exports = {
    normalizeClassBn,
    getClassMinimumPresent,
    validateDate,
    getStudentAttendancePolicy,
    getDayState,
    buildActiveStudentQuery,
    evaluateStudentPunch,
    reconcileStudentDay,
    syncClassWorkingDayForDate
};
