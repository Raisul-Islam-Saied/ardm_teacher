const moment = require('moment-timezone');
const SystemSettings = require('../models/SystemSettings');
const { normalizeBangladeshPhone, sendSinglePayrollSms } = require('./payrollSms.service');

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

const sendStudentSms = async ({ phone, message }) => {
    const normalizedPhone = normalizeBangladeshPhone(phone);
    if (!normalizedPhone || !message) return false;
    try {
        await sendSinglePayrollSms({ phone: normalizedPhone, message });
        return true;
    } catch (error) {
        console.error(`SMS_SEND_FAILED: ${error.message}`);
        return false;
    }
};

const sendAdmissionSms = async (student) => {
    const { masterEnabled, student: policy } = await getStudentSmsSettings();
    if (!masterEnabled || !policy.onRegisterSms) return false;
    return sendStudentSms({
        phone: student.phone,
        message: `Welcome! ${toSmsStudentName(student)} is admitted. 
        ID: ${student.studentCode}
        Class: ${student.classEn || student.classBn}
        Roll: ${student.roll}
        Session: ${student.session}
        Bio ID: #${student.biometricDeviceId}
    	Verify: ardm.netlify.app/${student.studentCode}
        -${INSTITUTION_NAME}`
    });
};

const sendStudentEditSms = async (student) => {
    const { masterEnabled, student: policy } = await getStudentSmsSettings();

    if (!masterEnabled || !policy.onEditSms) return false;

    return sendStudentSms({
        phone: student.phone,
        message: `Profile Updated: ${toSmsStudentName(student)}, 
        ID: ${student.studentCode}
        Class: ${student.classEn || student.classBn}
        Roll: ${student.roll}
        Verify: https://ardm.netlify.app/${student.studentCode} 
        -${INSTITUTION_NAME}`
    });
};
const sendPromotionSms = async (student, targetSession, resultStatus = 'Promoted') => {
    const { masterEnabled, student: policy } = await getStudentSmsSettings();
    if (!masterEnabled || !policy.onPromoteSms) return false;

    if (resultStatus === 'Transferred') {
        return sendStudentSms({
            phone: student.phone,
            message: `TC issued: ${toSmsStudentName(student)} (ID:${student.studentCode}), Class:${student.classEn || student.classBn}, on ${formatDhakaDate()}. Best wishes. -${INSTITUTION_NAME}`
        });
    }

    return sendStudentSms({
        phone: student.phone,
        message: `Congratulations! ${toSmsStudentName(student)} (ID:${student.studentCode}) is promoted to Class:${student.classEn || student.classBn}, Roll:${student.roll}, Session:${targetSession}. -${INSTITUTION_NAME}`
    });
};

const sendPresentSms = async (student, punchTime) => {
    const { masterEnabled, student: policy } = await getStudentSmsSettings();
    if (!masterEnabled || !policy.onPresentSms) return false;
    return sendStudentSms({
        phone: student.phone,
        message: `${toSmsStudentName(student)} entered the Madrasah at ${formatAmPmTime(punchTime)}, ${formatDhakaDate(punchTime)}. -${INSTITUTION_NAME}`
    });
};

const sendAbsentSms = async (student, date) => {
    const { masterEnabled, student: policy } = await getStudentSmsSettings();
    if (!masterEnabled || !policy.onAbsentSms) return false;
    return sendStudentSms({
        phone: student.phone,
        message: `${toSmsStudentName(student)} (Class:${student.classEn || student.classBn}, Roll:${student.roll}) is ABSENT today, ${formatDhakaDate(date)}. Please inform office of the reason. -${INSTITUTION_NAME}`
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
