const {
    DEGREE_LEVEL_WEIGHTS,
    DESIGNATION_DETAILS,
    normalizeDegreeLevel
} = require('../constants/system.constants');

const calculateTeacherRankingMetrics = (teacher) => {
    const designation = DESIGNATION_DETAILS.find((item) => item.titleEng === teacher.designation)
        || DESIGNATION_DETAILS[DESIGNATION_DETAILS.length - 1];

    let highestDegreeWeight = 0;
    let highestDegreeNormalizedGpa = 0;
    let totalNormalizedGpa = 0;
    let rankedQualificationCount = 0;

    for (const qualification of teacher.academicQualifications || []) {
        const degreeLevel = normalizeDegreeLevel(qualification.degreeLevel);
        const degreeWeight = DEGREE_LEVEL_WEIGHTS[degreeLevel] || 0;
        const hasGpa = ['GPA', 'CGPA'].includes(qualification.resultType || 'GPA')
            && Number.isFinite(qualification.gpaOrCgpa);
        const normalizedGpa = hasGpa
            ? qualification.scale === 4
                ? Number(((qualification.gpaOrCgpa / 4) * 5).toFixed(3))
                : Number(qualification.gpaOrCgpa.toFixed(3))
            : null;

        if (normalizedGpa !== null) {
            totalNormalizedGpa += normalizedGpa;
            rankedQualificationCount += 1;
        }

        if (degreeWeight > highestDegreeWeight) {
            highestDegreeWeight = degreeWeight;
            highestDegreeNormalizedGpa = normalizedGpa || 0;
        } else if (
            degreeWeight === highestDegreeWeight
            && normalizedGpa !== null
            && normalizedGpa > highestDegreeNormalizedGpa
        ) {
            highestDegreeNormalizedGpa = normalizedGpa;
        }
    }

    const averageNormalizedGpa = rankedQualificationCount > 0
        ? Number((totalNormalizedGpa / rankedQualificationCount).toFixed(3))
        : 0;

    return {
        designationPriority: designation.rankPriority,
        highestDegreeWeight,
        highestDegreeNormalizedGpa,
        averageNormalizedGpa,
        compositeRankScore: Number((
            ((16 - designation.rankPriority) * 1000)
            + (highestDegreeWeight * 50)
            + (highestDegreeNormalizedGpa * 10)
            + averageNormalizedGpa
        ).toFixed(3))
    };
};

const getRankDesignationPriority = (designation) => {
    if (designation === 'Superintendent') return 0;
    if (designation === 'Assistant Superintendent') return 1;
    return 2;
};

const compareTeachersByRank = (first, second) => {
    const designationDifference = getRankDesignationPriority(first.designation)
        - getRankDesignationPriority(second.designation);
    if (designationDifference !== 0) return designationDifference;

    const firstMetrics = first.rankingMetrics || {};
    const secondMetrics = second.rankingMetrics || {};
    const degreeDifference = (secondMetrics.highestDegreeWeight ?? 0)
        - (firstMetrics.highestDegreeWeight ?? 0);
    if (degreeDifference !== 0) return degreeDifference;

    const gpaDifference = (secondMetrics.highestDegreeNormalizedGpa ?? 0)
        - (firstMetrics.highestDegreeNormalizedGpa ?? 0);
    if (gpaDifference !== 0) return gpaDifference;

    const getJoiningTimestamp = (value) => {
        if (!value) return Infinity;
        const timestamp = new Date(value).getTime();
        return Number.isNaN(timestamp) ? Infinity : timestamp;
    };
    const firstJoiningDate = getJoiningTimestamp(first.joiningDate);
    const secondJoiningDate = getJoiningTimestamp(second.joiningDate);
    const joiningDateDifference = firstJoiningDate === secondJoiningDate
        ? 0
        : firstJoiningDate - secondJoiningDate;
    if (joiningDateDifference !== 0) return joiningDateDifference;

    const teacherCodeDifference = String(first.teacherCode || '')
        .localeCompare(String(second.teacherCode || ''), undefined, { numeric: true });
    if (teacherCodeDifference !== 0) return teacherCodeDifference;

    return String(first._id || '').localeCompare(String(second._id || ''));
};

module.exports = {
    calculateTeacherRankingMetrics,
    compareTeachersByRank
};
