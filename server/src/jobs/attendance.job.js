const cron = require('node-cron');
const moment = require('moment-timezone');
const {
    runDailyEndOfDayAudit,
    recoverMissedDailyAuditsOnBoot
} = require('../services/attendance.service');
const { reconcileStudentDay } = require('../services/studentAttendance.service');

const SCHEDULE_TIMEZONE = process.env.TIMEZONE || 'Asia/Dhaka';

const initAttendanceCronJobs = () => {
    const bootReconciliation = (async () => {
        try {
            await recoverMissedDailyAuditsOnBoot();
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
                const result = await runDailyEndOfDayAudit(auditDate);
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
