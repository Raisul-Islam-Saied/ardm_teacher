const Teacher = require('../models/Teacher');
const Student = require('../models/Student');
const ApiError = require('../utils/ApiError');

const assertK40IdentifierAvailable = async (identifier, ownerType, ownerId = null) => {
    const rawIdentifier = String(identifier || '').trim();
    if (!/^\d+$/.test(rawIdentifier)) {
        throw new ApiError(400, 'K40 User ID অবশ্যই সংখ্যাসূচক হতে হবে।');
    }

    const numericIdentifier = Number(rawIdentifier);
    const teacherFilter = ownerType === 'teacher' && ownerId
        ? { _id: { $ne: ownerId } }
        : {};
    const studentFilter = ownerType === 'student' && ownerId
        ? { _id: { $ne: ownerId } }
        : {};
    const [teacher, student] = await Promise.all([
        Teacher.findOne({
            ...teacherFilter,
            biometricDeviceId: numericIdentifier
        }).select('_id').lean(),
        Student.findOne({
            ...studentFilter,
            $or: [
                { biometricDeviceId: numericIdentifier },
                { studentCode: rawIdentifier }
            ]
        }).select('_id').lean()
    ]);

    if (teacher || student) {
        throw new ApiError(409, `K40 User ID (${rawIdentifier}) অন্য শিক্ষক বা শিক্ষার্থীর জন্য ব্যবহৃত হচ্ছে।`);
    }
};

const resolveK40PunchOwners = async (devicePins) => {
    const identifiers = [...new Set(devicePins.map((pin) => String(pin || '').trim()))]
        .filter((identifier) => /^\d+$/.test(identifier));
    if (!identifiers.length) return new Map();

    const numericIdentifiers = identifiers.map(Number);
    const [teachers, students] = await Promise.all([
        Teacher.find({ biometricDeviceId: { $in: numericIdentifiers } })
            .select('_id biometricDeviceId fullNameEng fullNameBng designation')
            .lean(),
        Student.find({
            status: 'Active',
            isActive: true,
            $or: [
                { studentCode: { $in: identifiers } },
                { biometricDeviceId: { $in: numericIdentifiers } }
            ]
        })
            .select('_id studentCode biometricDeviceId fullNameEng fullNameBng classBn roll')
            .lean()
    ]);

    const ownersByIdentifier = new Map(identifiers.map((identifier) => [identifier, []]));
    teachers.forEach((teacher) => {
        ownersByIdentifier.get(String(teacher.biometricDeviceId))?.push({
            type: 'teacher',
            record: teacher
        });
    });
    students.forEach((student) => {
        identifiers.forEach((identifier) => {
            if (
                student.studentCode === identifier ||
                Number(student.biometricDeviceId) === Number(identifier)
            ) {
                ownersByIdentifier.get(identifier).push({ type: 'student', record: student });
            }
        });
    });

    return new Map(
        [...ownersByIdentifier.entries()].map(([identifier, owners]) => [
            identifier,
            owners.length === 1 ? owners[0] : null
        ])
    );
};

module.exports = {
    assertK40IdentifierAvailable,
    resolveK40PunchOwners
};
