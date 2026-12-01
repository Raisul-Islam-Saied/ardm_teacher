const assert = require('assert');
const {
    calculateTeacherRankingMetrics,
    compareTeachersByRank
} = require('./src/utils/teacherRanking');

const metricsFor = (designation, degreeLevel, gpa, resultType = 'GPA') => (
    calculateTeacherRankingMetrics({
        designation,
        academicQualifications: [{
            degreeLevel,
            resultType,
            gpaOrCgpa: gpa,
            scale: 5
        }]
    })
);

const passedMastersMetrics = metricsFor(
    'Assistant Teacher',
    'Masters / Equivalent Level',
    undefined,
    'Passed'
);
assert.strictEqual(passedMastersMetrics.highestDegreeWeight, 5);
assert.strictEqual(passedMastersMetrics.highestDegreeNormalizedGpa, 0);

const ranked = [
    {
        name: 'other lower degree',
        designation: 'Assistant Teacher',
        rankingMetrics: { highestDegreeWeight: 3, highestDegreeNormalizedGpa: 5 },
        joiningDate: '2000-01-01',
        teacherCode: '1000000004'
    },
    {
        name: 'assistant superintendent',
        designation: 'Assistant Superintendent',
        rankingMetrics: { highestDegreeWeight: 3, highestDegreeNormalizedGpa: 2 },
        joiningDate: '2000-01-01',
        teacherCode: '1000000003'
    },
    {
        name: 'superintendent',
        designation: 'Superintendent',
        rankingMetrics: { highestDegreeWeight: 2, highestDegreeNormalizedGpa: 1 },
        joiningDate: '2000-01-01',
        teacherCode: '1000000002'
    },
    {
        name: 'other higher GPA',
        designation: 'Assistant Moulvi',
        rankingMetrics: { highestDegreeWeight: 5, highestDegreeNormalizedGpa: 4.5 },
        joiningDate: '2000-01-01',
        teacherCode: '1000000001'
    },
    {
        name: 'other earlier joining',
        designation: 'Assistant Teacher',
        rankingMetrics: { highestDegreeWeight: 5, highestDegreeNormalizedGpa: 4.5 },
        joiningDate: '1999-01-01',
        teacherCode: '1000000005'
    }
];

ranked.sort(compareTeachersByRank);
assert.deepStrictEqual(ranked.map((teacher) => teacher.name), [
    'superintendent',
    'assistant superintendent',
    'other earlier joining',
    'other higher GPA',
    'other lower degree'
]);

console.log('Teacher ranking tests passed.');
