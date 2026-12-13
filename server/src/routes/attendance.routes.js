const express = require('express');
const crypto = require('crypto');
const multer = require('multer');
const router = express.Router();
const {
    setSpecialDateConfig,
    getSpecialDates,
    getDailyAttendance,
    recordPunch,
    uploadUsbAttendanceLogs,
    excuseTeacherLateOrDuty,
    adminOverrideAttendance,
    getBulkAttendanceForDate,
    saveBulkAttendanceForDate,
    getTeacherMonthlySummary,
    deleteSpecialDate,
    triggerEndOfDayAuditManually
} = require('../controllers/attendance.controller');
const { protect, restrictTo } = require('../middlewares/auth.middleware');
const validateRequest = require('../middlewares/validate.middleware');
const {
    specialDateValidationRules,
    manualPunchValidationRules,
    overrideAttendanceValidationRules
} = require('../validators/attendance.validator');
const { ROLES } = require('../constants/system.constants');
const {
    getStudentDailyAttendance,
    overrideStudentAttendance,
    saveBulkStudentAttendance,
    recordStudentPunch,
    uploadStudentUsbAttendance,
    reconcileStudentAttendance,
    setStudentClassWorkingDay,
    getStudentAttendanceRangeReport,
    getStudentMonthlyAttendance,
    getPublicStudentAttendance
} = require('../controllers/studentAttendance.controller');

// পেনড্রাইভের .dat / .txt ফাইল রিড করার জন্য মেমোরি স্টোরেজ
const usbUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

router.post(
    '/punch',
    protect,
    restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN),
    manualPunchValidationRules,
    validateRequest,
    recordPunch
);
const studentPunchAuth = (req, res, next) => {
    const configuredSecret = process.env.BIOMETRIC_DEVICE_SECRET || process.env.ADMS_SECRET;
    const providedSecret = req.get('x-device-secret');
    if (configuredSecret && typeof providedSecret === 'string' && providedSecret.length > 0) {
        const configuredBuffer = Buffer.from(configuredSecret);
        const providedBuffer = Buffer.from(providedSecret);
        const secretMatches = configuredBuffer.length === providedBuffer.length
            && crypto.timingSafeEqual(configuredBuffer, providedBuffer);
        if (secretMatches) return next();
    }
    return protect(req, res, (err) => {
        if (err) return next(err);
        return restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN)(req, res, next);
    });
};
router.post('/student-punch', studentPunchAuth, recordStudentPunch);
router.get('/students/public/:studentCode', getPublicStudentAttendance);

router.use(protect);
router.get('/daily', restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.TEACHER), getDailyAttendance);
router.get('/bulk', restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN), getBulkAttendanceForDate);
router.put('/bulk', restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN), saveBulkAttendanceForDate);
router.get('/my-summary', restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.TEACHER), getTeacherMonthlySummary);

router.get(
    '/students/daily',
    restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.TEACHER),
    getStudentDailyAttendance
);
router.get(
    '/students/monthly',
    restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.TEACHER),
    getStudentMonthlyAttendance
);
router.get(
    '/students/report',
    restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.TEACHER),
    getStudentAttendanceRangeReport
);
router.put(
    '/students/class-working-day',
    restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.TEACHER),
    setStudentClassWorkingDay
);
router.put(
    '/students/override',
    restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.TEACHER),
    overrideStudentAttendance
);
router.put(
    '/students/bulk',
    restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.TEACHER),
    saveBulkStudentAttendance
);
router.post(
    '/students/upload-usb',
    restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN),
    usbUpload.single('file'),
    uploadStudentUsbAttendance
);
router.post(
    '/students/reconcile',
    restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN),
    reconcileStudentAttendance
);

// পেনড্রাইভে এক্সপোর্ট করা ফাইল (.dat/.txt) ফ্রন্টএন্ড থেকে আপলোড করার রাউট
router.post(
    '/upload-usb-logs',
    restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN),
    usbUpload.single('file'),
    uploadUsbAttendanceLogs
);

// কেউ কল করে বলে দেরি হবে বা সকালে মাদ্রাসার কাজে গেলে লেট মওকুফ করার রাউট
router.post(
    '/excuse-late',
    restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN),
    excuseTeacherLateOrDuty
);

router.post('/special-date', restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN), specialDateValidationRules, validateRequest, setSpecialDateConfig);
router.get('/special-date', restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN), getSpecialDates);
router.delete('/special-date/:date', restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN), deleteSpecialDate);
router.put('/override', restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN), overrideAttendanceValidationRules, validateRequest, adminOverrideAttendance);
router.post('/run-daily-audit', restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN), triggerEndOfDayAuditManually);

module.exports = router;
