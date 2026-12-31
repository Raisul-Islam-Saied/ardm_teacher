const assert = require('assert');
const moment = require('moment-timezone');
const Attendance = require('./src/models/Attendance');
const AttendanceDay = require('./src/models/AttendanceDay');
const SpecialDate = require('./src/models/SpecialDate');
const SystemSettings = require('./src/models/SystemSettings');
const Teacher = require('./src/models/Teacher');
const { recoverMissedDailyAuditsOnBoot } = require('./src/services/attendance.service');

const originalNow = moment.now;
const originals = {
    attendanceFind: Attendance.find,
    attendanceCountDocuments: Attendance.countDocuments,
    attendanceBulkWrite: Attendance.bulkWrite,
    attendanceDayFindOne: AttendanceDay.findOne,
    attendanceDayFindOneAndUpdate: AttendanceDay.findOneAndUpdate,
    specialDateFindOne: SpecialDate.findOne,
    settingsGetSettings: SystemSettings.getSettings,
    settingsUpdateOne: SystemSettings.updateOne,
    teacherFind: Teacher.find
};

const makeQuery = (read) => ({
    select() {
        return this;
    },
    lean: read
});

const run = async () => {
    moment.now = () => new Date('2026-12-28T05:00:00.000Z').valueOf();

    const dates = Array.from({ length: 10 }, (_, index) =>
        moment.tz('2026-12-18', 'YYYY-MM-DD', 'Asia/Dhaka')
            .add(index, 'days')
            .format('YYYY-MM-DD')
    );
    const dayFlags = new Map();
    const attendanceByDate = new Map();
    const attendanceCounts = new Map(dates.map((date) => [date, 17]));

    dates.forEach((date) => {
        if (date === '2026-12-24') return;
        dayFlags.set(date, {
            date,
            dayType: date === '2026-12-25' || date === '2026-12-26' ? 'HOLIDAY' : 'WORKDAY',
            activeTeacherCount: 17,
            isAutoResolved: true
        });
    });

    const activeTeachers = Array.from({ length: 17 }, (_, index) => ({
        _id: `teacher-${index + 1}`,
        biometricDeviceId: index + 1,
        fullNameBng: `শিক্ষক ${index + 1}`
    }));
    const partialPunchRows = (date) => activeTeachers.slice(0, 16).map((teacher) => ({
        teacherId: teacher._id,
        punchTime: new Date(`${date}T03:00:00.000Z`)
    }));

    for (const date of ['2026-12-23', '2026-12-24']) {
        attendanceByDate.set(date, partialPunchRows(date));
        attendanceCounts.set(date, 16);
    }

    const recoveredDates = [];
    Attendance.find = async ({ date }) => attendanceByDate.get(date) || [];
    Attendance.countDocuments = async ({ date }) => attendanceCounts.get(date) || 0;
    Attendance.bulkWrite = async (operations) => {
        const inserts = operations.filter(({ updateOne }) => updateOne.update.$setOnInsert);
        if (inserts.length) {
            recoveredDates.push(inserts[0].updateOne.filter.date || null);
            for (const { updateOne } of inserts) {
                const { filter, update } = updateOne;
                const rows = attendanceByDate.get(filter.date) || [];
                rows.push({
                    teacherId: filter.teacherId,
                    punchTime: update.$setOnInsert.punchTime
                });
                attendanceByDate.set(filter.date, rows);
                attendanceCounts.set(filter.date, rows.length);
            }
        }
    };
    AttendanceDay.findOne = ({ date }) => makeQuery(async () => dayFlags.get(date) || null);
    AttendanceDay.findOneAndUpdate = async ({ date }, update) => {
        dayFlags.set(date, { ...(dayFlags.get(date) || {}), ...update.$set });
    };
    SpecialDate.findOne = () => makeQuery(async () => null);
    SystemSettings.getSettings = async () => ({
        lastCronAuditDate: '2026-12-18',
        attendancePolicy: {
            defaultInTime: '09:00',
            defaultLateLimit: '10:00',
            lateDeductionWeight: 0.5,
            leaveDeductionWeight: 1,
            autoIgnoreThresholdPercent: 30,
            weekendDays: [5]
        }
    });
    const checkpointDates = [];
    SystemSettings.updateOne = async (_filter, update) => {
        if (update.$max?.lastCronAuditDate) checkpointDates.push(update.$max.lastCronAuditDate);
    };
    Teacher.find = () => ({
        select() {
            return this;
        },
        lean: async () => activeTeachers
    });

    try {
        await recoverMissedDailyAuditsOnBoot();

        assert.deepStrictEqual(recoveredDates, ['2026-12-23', '2026-12-24']);
        assert.strictEqual(attendanceCounts.get('2026-12-23'), 17);
        assert.strictEqual(attendanceCounts.get('2026-12-24'), 17);
        assert.strictEqual(dayFlags.get('2026-12-24').dayType, 'WORKDAY');
        assert.strictEqual(checkpointDates[checkpointDates.length - 1], '2026-12-27');
        console.log('Attendance audit recovery tests passed.');
    } finally {
        moment.now = originalNow;
        Attendance.find = originals.attendanceFind;
        Attendance.countDocuments = originals.attendanceCountDocuments;
        Attendance.bulkWrite = originals.attendanceBulkWrite;
        AttendanceDay.findOne = originals.attendanceDayFindOne;
        AttendanceDay.findOneAndUpdate = originals.attendanceDayFindOneAndUpdate;
        SpecialDate.findOne = originals.specialDateFindOne;
        SystemSettings.getSettings = originals.settingsGetSettings;
        SystemSettings.updateOne = originals.settingsUpdateOne;
        Teacher.find = originals.teacherFind;
    }
};

run().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
