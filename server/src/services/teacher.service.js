const crypto = require('crypto');
const moment = require('moment-timezone');
const Teacher = require('../models/Teacher');
const Student = require('../models/Student');
const { DESIGNATION_DETAILS } = require('../constants/system.constants');
const {
    calculateTeacherRankingMetrics,
    compareTeachersByRank
} = require('../utils/teacherRanking');

/**
 * ১. ১০ সংখ্যার ইউনিক টিচার আইডি জেনারেটর (অপশন ক অনুযায়ী)
 * ফরম্যাট: 10 (টিচার প্রিফিক্স) + YY (যোগদানের সাল) + BB (জন্মসাল) + DD (পদবী কোড 01-15) + SS (সিরিয়াল 01-99)
 * উদাহরণ: 1026030301 (১০ ডিজিট)
 */
const generateTenDigitTeacherId = async (joiningDate, dateOfBirth, designation) => {
    const prefix = '10'; // স্টুডেন্ট ২০ দিয়ে শুরু হয়, তাই টিচার ১০ দিয়ে শুরু
    const joinYear2D = joiningDate
        ? moment.tz(joiningDate, 'Asia/Dhaka').format('YY')
        : moment.tz('Asia/Dhaka').format('YY');
    const birthYear2D = dateOfBirth
        ? moment.tz(dateOfBirth, 'Asia/Dhaka').format('YY')
        : '00';

    const desigInfo = DESIGNATION_DETAILS.find(d => d.titleEng === designation)
        || DESIGNATION_DETAILS[DESIGNATION_DETAILS.length - 1];
    const desigCode2D = desigInfo.code; // '01' to '15'

    const base8Digits = `${prefix}${joinYear2D}${birthYear2D}${desigCode2D}`;

    // ওই একই বেসের অধীনে কতজন আছেন তা খুঁজে পরবর্তী ২ ডিজিট সিরিয়াল (01, 02...) বসানো
    const existingTeachers = await Teacher.find({
        teacherCode: { $regex: `^${base8Digits}\\d{2}$` }
    }).select('teacherCode').lean();

    let maxSerial = 0;
    for (const t of existingTeachers) {
        const serialNum = parseInt(t.teacherCode.slice(-2), 10);
        if (!isNaN(serialNum) && serialNum > maxSerial) {
            maxSerial = serialNum;
        }
    }

    let nextSerial = maxSerial + 1;
    let candidateId = `${base8Digits}${String(nextSerial).padStart(2, '0')}`;

    // শতভাগ ইউনিক নিশ্চিত করা
    while (await Teacher.exists({ teacherCode: candidateId })) {
        nextSerial++;
        candidateId = `${base8Digits}${String(nextSerial % 100).padStart(2, '0')}`;
    }

    return candidateId;
};

/**
 * ২. পরবর্তী খালি থাকা বায়োমেট্রিক ডিভাইস আইডি (1, 2, 3...) স্বয়ংক্রিয়ভাবে বের করা
 */
const getNextAvailableBiometricId = async () => {
    const [teachers, students] = await Promise.all([
        Teacher.find().select('biometricDeviceId').lean(),
        Student.find().select('studentCode biometricDeviceId').lean()
    ]);
    const usedIds = new Set([
        ...teachers.map((teacher) => Number(teacher.biometricDeviceId)),
        ...students.flatMap((student) => [
            Number(student.biometricDeviceId),
            Number(student.studentCode)
        ])
    ]);
    let candidate = 1;
    while (usedIds.has(candidate)) {
        candidate++;
    }
    return candidate;
};

/**
 * ৩. সমগ্র মাদ্রাসার শিক্ষকদের র‍্যাংকিং (1, 2, 3...) স্বয়ংক্রিয়ভাবে সাজানো
 * নিয়ম: সুপার, সহকারী সুপার, এরপর অন্য পদগুলো; প্রতিটি পর্যায়ে সর্বোচ্চ ডিগ্রি,
 * সেই ডিগ্রির GPA/CGPA, যোগদানের তারিখ, তারপর শিক্ষক কোড দিয়ে সাজানো হয়।
 */
const recalculateAllTeachersRank = async () => {
    const activeTeachers = await Teacher.find({ isActive: true, registrationStatus: 'Approved' }).lean();

    const rankedTeachers = activeTeachers.map((teacher) => ({
        ...teacher,
        rankingMetrics: calculateTeacherRankingMetrics(teacher)
    }));
    rankedTeachers.sort(compareTeachersByRank);

    const bulkOps = rankedTeachers.map((teacher, index) => ({
        updateOne: {
            filter: { _id: teacher._id },
            update: {
                $set: {
                    'rankingMetrics.designationPriority': teacher.rankingMetrics.designationPriority,
                    'rankingMetrics.highestDegreeWeight': teacher.rankingMetrics.highestDegreeWeight,
                    'rankingMetrics.highestDegreeNormalizedGpa': teacher.rankingMetrics.highestDegreeNormalizedGpa,
                    'rankingMetrics.averageNormalizedGpa': teacher.rankingMetrics.averageNormalizedGpa,
                    'rankingMetrics.compositeRankScore': teacher.rankingMetrics.compositeRankScore,
                    'rankingMetrics.overallMadrasahRank': index + 1
                }
            }
        }
    }));

    if (bulkOps.length > 0) {
        await Teacher.bulkWrite(bulkOps);
    }

    return rankedTeachers.length;
};

const generateRegistryTokens = () => ({
    uid: crypto.randomUUID(),
    editToken: crypto.randomBytes(16).toString('hex')
});

module.exports = {
    generateTenDigitTeacherId,
    getNextAvailableBiometricId,
    recalculateAllTeachersRank,
    generateRegistryTokens
};
