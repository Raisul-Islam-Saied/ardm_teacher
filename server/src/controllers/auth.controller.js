const Teacher = require('../models/Teacher');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { ROLES } = require('../constants/system.constants');
const {
    signAccessToken,
    setAccessTokenCookie,
    clearAccessTokenCookie
} = require('../services/authSession.service');
const {
    createLoginSession,
    recordLoginEvent,
    revokeSession,
    revokeUserSessions
} = require('../services/authActivity.service');
const AuthSession = require('../models/AuthSession');
const LoginEvent = require('../models/LoginEvent');
const {
    requestPasswordReset: sendPasswordResetRequest,
    resetPasswordWithToken
} = require('../services/passwordReset.service');

const setupInitialSuperAdmin = asyncHandler(async (req, res) => {
    const existingCount = await Teacher.countDocuments();
    if (existingCount > 0) {
        throw new ApiError(403, 'সিস্টেমে ইতিমধ্যে ইউজার রয়েছে! প্রাথমিক সুপার অ্যাডমিন সেটআপ রাউটটি স্থায়ীভাবে লক করা হয়েছে।');
    }

    const superAdmin = await Teacher.create({
        ...req.body,
        role: ROLES.SUPER_ADMIN,
        isActive: true
    });

    const { sessionId } = await createLoginSession({ req, user: superAdmin, loginMethod: 'password' });
    const token = signAccessToken(superAdmin._id, superAdmin.role, sessionId);
    setAccessTokenCookie(res, token);
    const adminResponse = superAdmin.toObject();
    delete adminResponse.password;

    return res.status(201).json(
        new ApiResponse(201, 'আলহামদুলিল্লাহ! সিস্টেমের প্রথম সুপার অ্যাডমিন সফলভাবে তৈরি হয়েছে।', { token, user: adminResponse })
    );
});

const login = asyncHandler(async (req, res) => {
    const { identifier, password } = req.body;
    const normalizedIdentifier = String(identifier).trim();
    const userQuery = normalizedIdentifier.includes('@')
        ? { email: normalizedIdentifier.toLowerCase() }
        : {
            $or: [
                { phone: normalizedIdentifier },
                { teacherCode: normalizedIdentifier.toUpperCase() }
            ]
        };

    const user = await Teacher.findOne(userQuery)
        .select('+password +failedLoginAttempts +lockUntil');

    if (!user) {
        await recordLoginEvent({ req, result: 'failed', reason: 'unknown_user' });
        throw new ApiError(401, 'ভুল ইমেইল/মোবাইল নম্বর/আইডি অথবা পাসওয়ার্ড!');
    }

    if (user.lockUntil && user.lockUntil > Date.now()) {
        await recordLoginEvent({ req, user, result: 'locked', reason: 'account_locked' });
        const retryAfterSeconds = Math.max(1, Math.ceil((user.lockUntil - Date.now()) / 1000));
        const remainingMinutes = Math.floor(retryAfterSeconds / 60);
        const remainingSeconds = retryAfterSeconds % 60;
        throw new ApiError(
            423,
            `অ্যাকাউন্টটি সাময়িকভাবে লক আছে। আবার চেষ্টা করতে ${remainingMinutes} মিনিট ${remainingSeconds} সেকেন্ড অপেক্ষা করুন।`,
            [],
            true,
            '',
            { retryAfterSeconds }
        );
    }
    if (user.lockUntil) {
        user.lockUntil = null;
        user.failedLoginAttempts = 0;
    }

    if (!user.isActive) {
        await recordLoginEvent({ req, user, result: 'inactive', reason: 'account_inactive' });
        throw new ApiError(403, 'আপনার অ্যাকাউন্টটি নিষ্ক্রিয় করা হয়েছে।');
    }

    const isPasswordCorrect = await user.comparePassword(password);
    if (!isPasswordCorrect) {
        user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
        if (user.failedLoginAttempts >= 5) {
            const retryAfterSeconds = 15 * 60;
            user.lockUntil = new Date(Date.now() + retryAfterSeconds * 1000);
            await user.save({ validateBeforeSave: false });
            await recordLoginEvent({ req, user, result: 'locked', reason: 'too_many_failed_attempts' });
            throw new ApiError(
                423,
                'পরপর ৫ বার ভুল পাসওয়ার্ড দেওয়ায় অ্যাকাউন্টটি ১৫ মিনিটের জন্য সাময়িকভাবে লক করা হয়েছে।',
                [],
                true,
                '',
                { retryAfterSeconds }
            );
        }
        await user.save({ validateBeforeSave: false });
        await recordLoginEvent({ req, user, result: 'failed', reason: 'wrong_password' });
        throw new ApiError(401, `ভুল পাসওয়ার্ড! আর ${5 - user.failedLoginAttempts} বার চেষ্টার সুযোগ রয়েছে।`);
    }

    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    const { sessionId } = await createLoginSession({ req, user, loginMethod: 'password' });
    const token = signAccessToken(user._id, user.role, sessionId);
    setAccessTokenCookie(res, token);

    const userObj = user.toObject();
    delete userObj.password;
    delete userObj.failedLoginAttempts;
    delete userObj.lockUntil;

    return res.status(200).json(new ApiResponse(200, 'লগইন সফল হয়েছে!', { token, user: userObj }));
});

const logout = asyncHandler(async (req, res) => {
    if (req.authSessionId) {
        await revokeSession({
            sessionId: req.authSessionId,
            revokedBy: req.user._id,
            reason: 'user_logout'
        });
    }
    clearAccessTokenCookie(res);
    return res.status(200).json(new ApiResponse(200, 'সফলভাবে লগআউট করা হয়েছে।'));
});

const getMe = asyncHandler(async (req, res) => {
    return res.status(200).json(new ApiResponse(200, 'প্রোফাইল তথ্য', req.user));
});

const changePassword = asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    const user = await Teacher.findById(req.user._id)
        .select('+password +passwordResetTokenHash +passwordResetExpires');
    if (!(await user.comparePassword(currentPassword))) {
        throw new ApiError(401, 'আপনার বর্তমান পাসওয়ার্ডটি সঠিক নয়!');
    }
    user.password = newPassword;
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpires = undefined;
    await user.save();
    await revokeUserSessions({
        userId: user._id,
        revokedBy: user._id,
        reason: 'password_changed'
    });
    const { sessionId } = await createLoginSession({ req, user, loginMethod: 'password_change' });
    const token = signAccessToken(user._id, user.role, sessionId);
    setAccessTokenCookie(res, token);
    return res.status(200).json(new ApiResponse(200, 'পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে!', { token }));
});

const requestPasswordReset = asyncHandler(async (req, res) => {
    await sendPasswordResetRequest(req.body.email);
    return res.status(200).json(new ApiResponse(
        200,
        'ইমেইলটি কোনো পোর্টাল অ্যাকাউন্টের সঙ্গে মিললে পাসওয়ার্ড রিসেটের নির্দেশনা পাঠানো হবে।'
    ));
});

const resetPassword = asyncHandler(async (req, res) => {
    const teacher = await resetPasswordWithToken({
        token: req.body.token,
        newPassword: req.body.newPassword
    });
    await revokeUserSessions({
        userId: teacher._id,
        revokedBy: teacher._id,
        reason: 'password_reset'
    });
    return res.status(200).json(new ApiResponse(
        200,
        'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে। নতুন পাসওয়ার্ড দিয়ে লগইন করুন।'
    ));
});

const getMySessions = asyncHandler(async (req, res) => {
    const [sessions, loginEvents] = await Promise.all([
        AuthSession.find({ user: req.user._id })
            .sort({ lastSeenAt: -1, createdAt: -1 })
            .limit(100)
            .lean(),
        LoginEvent.find({ user: req.user._id })
            .sort({ createdAt: -1 })
            .limit(100)
            .lean()
    ]);

    const successfulLogins = loginEvents.filter((event) => event.result === 'success').length;
    const devices = new Set(
        sessions
            .filter((session) => session.deviceFingerprint || session.deviceName)
            .map((session) => session.deviceFingerprint || `${session.deviceName}:${session.browser}:${session.ipAddress}`)
    );

    return res.status(200).json(new ApiResponse(200, 'আপনার সেশন ও লগইন হিস্টরি', {
        sessions,
        loginEvents,
        summary: {
            loginCount: successfulLogins,
            deviceCount: devices.size,
            activeSessionCount: sessions.filter((session) => session.status === 'active').length
        }
    }));
});

const revokeMySession = asyncHandler(async (req, res) => {
    const isMongoId = /^[0-9a-f]{24}$/i.test(req.params.sessionId);
    const ownSession = isMongoId
        ? await AuthSession.findOne({ _id: req.params.sessionId, user: req.user._id }).select('_id sessionId')
        : await AuthSession.findOne({ sessionId: req.params.sessionId, user: req.user._id }).select('_id sessionId');
    if (!ownSession) {
        throw new ApiError(404, 'এই সেশনটি পাওয়া যায়নি!');
    }
    const revoked = await revokeSession({
        sessionId: ownSession.sessionId,
        revokedBy: req.user._id,
        reason: 'revoked_by_user'
    });
    if (!revoked || String(revoked.user) !== String(req.user._id)) {
        throw new ApiError(404, 'এই সেশনটি পাওয়া যায়নি!');
    }
    return res.status(200).json(new ApiResponse(200, 'নির্বাচিত সেশনটি সফলভাবে লগআউট করা হয়েছে।'));
});

const revokeMyOtherSessions = asyncHandler(async (req, res) => {
    await revokeUserSessions({
        userId: req.user._id,
        revokedBy: req.user._id,
        exceptSessionId: req.authSessionId,
        reason: 'revoked_all_other_sessions'
    });
    return res.status(200).json(new ApiResponse(200, 'অন্য সব সেশন সফলভাবে লগআউট করা হয়েছে।'));
});

const getUserSessions = asyncHandler(async (req, res) => {
    const [user, sessions, loginEvents] = await Promise.all([
        Teacher.findById(req.params.userId).select('teacherCode fullNameBng fullNameEng email phone role isActive lastLogin'),
        AuthSession.find({ user: req.params.userId })
            .sort({ lastSeenAt: -1, createdAt: -1 })
            .limit(200)
            .lean(),
        LoginEvent.find({ user: req.params.userId })
            .sort({ createdAt: -1 })
            .limit(200)
            .lean()
    ]);
    if (!user) throw new ApiError(404, 'ইউজারটি পাওয়া যায়নি!');

    const deviceKeys = new Set(sessions
        .filter((session) => session.deviceFingerprint || session.deviceName)
        .map((session) => session.deviceFingerprint || `${session.deviceName}:${session.browser}:${session.ipAddress}`));

    return res.status(200).json(new ApiResponse(200, 'ইউজার সেশন তথ্য', {
        user,
        sessions,
        loginEvents,
        summary: {
            loginCount: loginEvents.filter((event) => event.result === 'success').length,
            deviceCount: deviceKeys.size,
            activeSessionCount: sessions.filter((session) => session.status === 'active').length
        }
    }));
});

const revokeUserAllSessions = asyncHandler(async (req, res) => {
    const user = await Teacher.findById(req.params.userId).select('_id');
    if (!user) throw new ApiError(404, 'ইউজারটি পাওয়া যায়নি!');
    await revokeUserSessions({
        userId: user._id,
        revokedBy: req.user._id,
        reason: 'revoked_by_admin'
    });
    return res.status(200).json(new ApiResponse(200, 'ইউজারের সব সেশন সফলভাবে লগআউট করা হয়েছে।'));
});

const revokeAdminSession = asyncHandler(async (req, res) => {
    const isMongoId = /^[0-9a-f]{24}$/i.test(req.params.sessionId);
    const session = isMongoId
        ? await AuthSession.findById(req.params.sessionId)
        : await AuthSession.findOne({ sessionId: req.params.sessionId });
    if (!session) throw new ApiError(404, 'সেশনটি পাওয়া যায়নি!');
    await revokeSession({
        sessionId: session.sessionId,
        revokedBy: req.user._id,
        reason: 'revoked_by_admin'
    });
    return res.status(200).json(new ApiResponse(200, 'নির্বাচিত সেশনটি সফলভাবে লগআউট করা হয়েছে।'));
});

module.exports = {
    setupInitialSuperAdmin,
    login,
    logout,
    getMe,
    changePassword,
    requestPasswordReset,
    resetPassword,
    getMySessions,
    revokeMySession,
    revokeMyOtherSessions,
    getUserSessions,
    revokeUserAllSessions,
    revokeAdminSession
};
