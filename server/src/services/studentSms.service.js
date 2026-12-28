
const moment = require('moment-timezone');
const SystemSettings = require('../models/SystemSettings');
const {
    normalizeBangladeshPhone,
    sendSinglePayrollSms
} = require('./payrollSms.service');

const INSTITUTION_NAME = 'Abdur Razzak Dakhil Madrasah';

const formatDhakaDate = (date = new Date(), includeTime = false) => {
    const value = moment.tz(date, 'Asia/Dhaka');

    return includeTime
        ? value.format('DD/MM/YYYY, hh:mm A')
        : value.format('DD/MM/YYYY');
};

const formatAmPmTime = (date = new Date()) =>
    moment.tz(date, 'Asia/Dhaka').format('hh:mm A');

const toSmsStudentName = (student) => (
    String(student.fullNameEng || student.fullNameBng || '')
        .trim()
        .toUpperCase()
);

const getStudentSmsSettings = async () => {
    const settings = await SystemSettings.getSettings();
    const notificationPolicy = settings.notificationPolicy || {};

    return {
        masterEnabled: notificationPolicy.smsEnabled === true,
        student: notificationPolicy.student || {}
    };
};

// Common SMS sender
const sendStudentSms = async ({ phone, message }) => {
    const normalizedPhone = normalizeBangladeshPhone(phone);

    if (!normalizedPhone || !message) return false;

    try {
        await sendSinglePayrollSms({
            phone: normalizedPhone,
            message: String(message).trim()
        });

        return true;
    } catch (error) {
        console.error(`SMS_SEND_FAILED: ${error.message}`);
        return false;
    }
};

// 1. Admission SMS
const sendAdmissionSms = async (student) => {
    const { masterEnabled, student: policy } =
        await getStudentSmsSettings();

    if (!masterEnabled || !policy.onRegisterSms) return false;

    const message = [
        `${toSmsStudentName(student)} is admitted.`,
        `ID: ${student.studentCode}`,
        `Class: ${student.classEn || student.classBn}`,
        `Roll: ${student.roll}`,
        `Bio ID: #${student.biometricDeviceId}`,
        `Details: ardm.netlify.app/${student.studentCode}`,
        `-${INSTITUTION_NAME}`
    ].join('\n');

    return sendStudentSms({
        phone: student.phone,
        message
    });
};

// 2. Student Profile Edit SMS
const sendStudentEditSms = async (student) => {
    const { masterEnabled, student: policy } =
        await getStudentSmsSettings();

    if (!masterEnabled || !policy.onEditSms) return false;

    const message = [
        `Profile Updated: ${toSmsStudentName(student)}`,
        `ID: ${student.studentCode}`,
        `Class: ${student.classEn || student.classBn}`,
        `Roll: ${student.roll}`,
        `Verify: https://ardm.netlify.app/${student.studentCode}`,
        `-${INSTITUTION_NAME}`
    ].join('\n');

    return sendStudentSms({
        phone: student.phone,
        message
    });
};

// 3. Promotion / Transfer SMS
const sendPromotionSms = async (
    student,
    targetSession,
    resultStatus = 'Promoted'
) => {
    const { masterEnabled, student: policy } =
        await getStudentSmsSettings();

    if (!masterEnabled || !policy.onPromoteSms) return false;

    let message;

    if (resultStatus === 'Transferred') {
        message = [
            `TC issued: ${toSmsStudentName(student)}`,
            `ID: ${student.studentCode}`,
            `Class: ${student.classEn || student.classBn}`,
            `Date: ${formatDhakaDate()}`,
            `Best wishes.`,
            `-${INSTITUTION_NAME}`
        ].join('\n');
    } else {
        message = [
            `Congratulations! ${toSmsStudentName(student)} is promoted.`,
            `ID: ${student.studentCode}`,
            `Class: ${student.classEn || student.classBn}`,
            `Roll: ${student.roll}`,
            `Session: ${targetSession}`,
            `-${INSTITUTION_NAME}`
        ].join('\n');
    }

    return sendStudentSms({
        phone: student.phone,
        message
    });
};

// 4. Present / Attendance SMS
const sendPresentSms = async (student, punchTime) => {
    const { masterEnabled, student: policy } =
        await getStudentSmsSettings();

    if (!masterEnabled || !policy.onPresentSms) return false;

    const message = [
        `${toSmsStudentName(student)} entered the Madrasah.`,
        `Time: ${formatAmPmTime(punchTime)}`,
        `Date: ${formatDhakaDate(punchTime)}`,
        `-${INSTITUTION_NAME}`
    ].join('\n');

    return sendStudentSms({
        phone: student.phone,
        message
    });
};

// 5. Absent SMS
const sendAbsentSms = async (student, date) => {
    const { masterEnabled, student: policy } =
        await getStudentSmsSettings();

    if (!masterEnabled || !policy.onAbsentSms) return false;

    const message = [
        `${toSmsStudentName(student)} is ABSENT today.`,
        `Class: ${student.classEn || student.classBn}`,
        `Roll: ${student.roll}`,
        `Date: ${formatDhakaDate(date)}`,
        `Please inform office of the reason.`,
        `-${INSTITUTION_NAME}`
    ].join('\n');

    return sendStudentSms({
        phone: student.phone,
        message
    });
};

module.exports = {
    getStudentSmsSettings,
    sendAdmissionSms,
    sendStudentEditSms,
    sendPromotionSms,
    sendPresentSms,
    sendAbsentSms
};
