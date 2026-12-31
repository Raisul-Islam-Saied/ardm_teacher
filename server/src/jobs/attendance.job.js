const cron = require('node-cron');
const moment = require('moment-timezone');
const {
    runDailyEndOfDayAudit,
    recoverMissedDailyAuditsOnBoot
} = require('../services/attendance.service');
const { reconcileStudentDay } = require('../services/studentAttendance.service');
const Student = require('../models/Student');
const StudentAttendance = require('../models/StudentAttendance');
const SystemSettings = require('../models/SystemSettings');
const { getStudentSmsSettings, sendAbsentSms } = require('../services/studentSms.service');

const SCHEDULE_TIMEZONE = process.env.TIMEZONE || 'Asia/Dhaka';

const sendScheduledAbsentSms = async () => {
    const { masterEnabled, student: policy } = await getStudentSmsSettings();
    if (!masterEnabled || !policy.onAbsentSms) return;

    const now = moment.tz(SCHEDULE_TIMEZONE);
    const cutoff = String(policy.absentSmsTime || '10:05');
    const [cutoffHour, cutoffMinute] = cutoff.split(':').map((value) => Number(value));
    if (
        !Number.isInteger(cutoffHour)
        || !Number.isInteger(cutoffMinute)
        || now.hour() * 60 + now.minute() < cutoffHour * 60 + cutoffMinute
    ) return;

    const date = now.format('YYYY-MM-DD');
    const records = await StudentAttendance.find({
        date,
        status: 'Absent',
        absentSmsSent: { $ne: true }
    }).lean();
    if (!records.length) return;

    const studentIds = records.map((record) => record.studentId);
    const students = await Student.find({ _id: { $in: studentIds }, status: 'Active', isActive: true })
        .lean();
    const studentMap = new Map(students.map((student) => [String(student._id), student]));

    for (const record of records) {
        const student = studentMap.get(String(record.studentId));
        if (!student) continue;
        const sent = await sendAbsentSms(student, date).catch(() => false);
        if (sent) {
            await StudentAttendance.updateOne(
                { _id: record._id },
                { $set: { absentSmsSent: true } }
            ).catch(() => {});
        }
    }
};

const initAttendanceCronJobs = () => {
    let attendanceRecoveryComplete = false;
    const bootReconciliation = (async () => {
        try {
            attendanceRecoveryComplete = await recoverMissedDailyAuditsOnBoot();
        } catch (error) {
            console.error('⚠️ [ATTENDANCE BOOT RECOVERY ERROR]:', error.message);
        }

        try {
            const bootDate = moment.tz(SCHEDULE_TIMEZONE).format('YYYY-MM-DD');
            await reconcileStudentDay({ date: bootDate });
            for (let offset = 1; offset <= 31; offset++) {
                const missedDate = moment.tz(SCHEDULE_TIMEZONE).subtract(offset, 'days').format('YYYY-MM-DD');
                await reconcileStudentDay({ date: missedDate });
            }
        } catch (error) {
            console.error('❌ [STUDENT BOOT RECONCILE ERROR]:', error.message);
        }
    })();

    cron.schedule(
        '*/5 * * * *',
        async () => {
            try {
                await bootReconciliation;
                const today = moment.tz(SCHEDULE_TIMEZONE).format('YYYY-MM-DD');
                await reconcileStudentDay({ date: today });
                await sendScheduledAbsentSms();
            } catch (error) {
                console.error('❌ [STUDENT ABSENT CRON ERROR]:', error.message);
            }
        },
        { scheduled: true, timezone: SCHEDULE_TIMEZONE }
    );

    // ২. প্রতিদিন রাত ১১:৫৯ মিনিটে স্বয়ংক্রিয়ভাবে রান হবে
    cron.schedule(
        '59 23 * * *',
        async () => {
            const auditDate = moment.tz(SCHEDULE_TIMEZONE).format('YYYY-MM-DD');
            console.log(`⏰ [CRON 11:59 PM] Starting automatic attendance audit for ${auditDate}...`);
            try {
                await bootReconciliation;
                if (!attendanceRecoveryComplete) {
                    attendanceRecoveryComplete = await recoverMissedDailyAuditsOnBoot();
                }
                const result = await runDailyEndOfDayAudit(auditDate);
                if (attendanceRecoveryComplete) {
                    await SystemSettings.updateOne(
                        { key: 'GLOBAL_SETTINGS' },
                        { $max: { lastCronAuditDate: auditDate } }
                    );
                }
                console.log(`✅ [CRON RESULT]: ${result.message}`);
                await reconcileStudentDay({ date: auditDate });
                for (let offset = 1; offset <= 7; offset++) {
                    const missedDate = moment.tz(auditDate, 'YYYY-MM-DD', SCHEDULE_TIMEZONE)
                        .subtract(offset, 'days')
                        .format('YYYY-MM-DD');
                    await reconcileStudentDay({ date: missedDate });
                }
            } catch (error) {
                console.error('❌ [CRON ERROR]:', error.message);
            }
        },
        { scheduled: true, timezone: SCHEDULE_TIMEZONE }
    );

    console.log(`⏱️ Attendance cron jobs scheduled (23:59 and every 5 minutes; ${SCHEDULE_TIMEZONE}). Boot recovery is running.`);
    return bootReconciliation;
};

module.exports = initAttendanceCronJobs;
