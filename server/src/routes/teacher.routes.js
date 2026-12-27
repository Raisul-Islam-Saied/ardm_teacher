const express = require('express');
const rateLimit = require('express-rate-limit');
const {
    getRegistrationMetadata,
    registerTeacher,
    publicSelfRegisterTeacher,
    getPublicRegistryCardByUid,
    getPublicTeacherByCode,
    approvePendingTeacher,
    deletePendingTeacher,
    getAllTeachers,
    triggerRankRecalculation,
    getTeacherById,
    resetTeacherPassword,
    updateTeacher,
    toggleTeacherActiveStatus,
    getMyPortalDashboard
} = require('../controllers/teacher.controller');
const {
    createTeacherValidator,
    publicSelfRegisterValidator,
    updateTeacherValidator,
    approvePendingTeacherValidator
} = require('../validators/teacher.validator');
const validateRequest = require('../middlewares/validate.middleware');
const { protect, restrictTo } = require('../middlewares/auth.middleware');
const { ROLES } = require('../constants/system.constants');

const router = express.Router();

const publicSelfRegisterLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        statusCode: 429,
        message: 'এই আইপি থেকে অতিরিক্ত স্ব-নিবন্ধন অনুরোধ পাঠানো হয়েছে। পরে আবার চেষ্টা করুন।'
    }
});

// পাবলিক রাউট (শিক্ষক নিজে ফর্ম পূরণ ও ডিজিটাল রেজিস্ট্রি কার্ড দেখার জন্য)
router.get('/public/metadata', getRegistrationMetadata);
router.post('/public/self-register', publicSelfRegisterLimiter, publicSelfRegisterValidator, validateRequest, publicSelfRegisterTeacher);
router.get('/public/registry-card/:uid', getPublicRegistryCardByUid);
router.get('/public/verify/:teacherCode', getPublicTeacherByCode);

// প্রোটেক্টেড রাউট (লগইন আবশ্যক)
router.use(protect);

// শিক্ষক নিজে লগইন করে নিজের ড্যাশবোর্ড ও হিসাব দেখার রাউট
router.get('/my-portal/dashboard', getMyPortalDashboard);

// অ্যাডমিন কন্ট্রোল রাউটসমূহ
router.post('/recalculate-ranks', restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN), triggerRankRecalculation);
router.patch(
    '/:id/approve',
    restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN),
    approvePendingTeacherValidator,
    validateRequest,
    approvePendingTeacher
);
router.patch('/:id/reset-password', restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN), resetTeacherPassword);

router
    .route('/')
    .get(restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.TEACHER), getAllTeachers)
    .post(
        restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN),
        createTeacherValidator,
        validateRequest,
        registerTeacher
    );

router
    .route('/:id')
    .get(getTeacherById)
    .patch(
        restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN),
        updateTeacherValidator,
        validateRequest,
        updateTeacher
    )
    .delete(
        restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN),
        deletePendingTeacher
    );

router.patch(
    '/:id/toggle-status',
    restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN),
    toggleTeacherActiveStatus
);

module.exports = router;
