const crypto = require('crypto');
const AuthSession = require('../models/AuthSession');
const LoginEvent = require('../models/LoginEvent');
const { getJwtSessionMaxAgeMs } = require('./authSession.service');

const getRequestIp = (req) => {
    const forwarded = req?.headers?.['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
        return forwarded.split(',')[0].trim();
    }
    return req?.ip || req?.socket?.remoteAddress || null;
};

const detectDevice = (req) => {
    const ua = String(req?.headers?.['user-agent'] || '');
    let deviceType = 'unknown';
    if (/tablet|ipad/i.test(ua)) deviceType = 'tablet';
    else if (/mobile|android|iphone|ipod/i.test(ua)) deviceType = 'mobile';
    else if (ua) deviceType = 'desktop';

    let browser = 'Unknown browser';
    if (/edg\/|edge/i.test(ua)) browser = 'Microsoft Edge';
    else if (/opr\/|opera/i.test(ua)) browser = 'Opera';
    else if (/chrome|chromium/i.test(ua)) browser = 'Chrome';
    else if (/firefox/i.test(ua)) browser = 'Firefox';
    else if (/safari/i.test(ua)) browser = 'Safari';

    let deviceName = 'Unknown device';
    if (/android/i.test(ua)) deviceName = 'Android device';
    else if (/iphone/i.test(ua)) deviceName = 'iPhone';
    else if (/ipad/i.test(ua)) deviceName = 'iPad';
    else if (/windows/i.test(ua)) deviceName = 'Windows computer';
    else if (/macintosh/i.test(ua)) deviceName = 'Mac computer';
    else if (/linux/i.test(ua)) deviceName = 'Linux computer';

    return {
        ipAddress: getRequestIp(req),
        userAgent: ua.slice(0, 500),
        deviceFingerprint: String(req?.headers?.['x-device-fingerprint'] || '').trim().slice(0, 128) || null,
        deviceName,
        deviceType,
        browser
    };
};

const createLoginSession = async ({ req, user, loginMethod = 'password' }) => {
    const sessionId = crypto.randomUUID();
    const metadata = detectDevice(req);
    const session = await AuthSession.create({
        user: user._id,
        sessionId,
        status: 'active',
        ...metadata,
        loginMethod,
        lastSeenAt: new Date(),
        expiresAt: new Date(Date.now() + getJwtSessionMaxAgeMs())
    });

    await LoginEvent.create({
        user: user._id,
        identifier: String(req?.body?.identifier || req?.body?.phone || ''),
        result: 'success',
        sessionId,
        ...metadata
    });

    return { session, sessionId };
};

const recordLoginEvent = async ({ req, user, result, reason = '' }) => LoginEvent.create({
    user: user?._id || null,
    identifier: String(req?.body?.identifier || req?.body?.phone || ''),
    result,
    reason,
    ...detectDevice(req)
});

const revokeSession = async ({ sessionId, revokedBy, reason = 'revoked' }) => {
    const result = await AuthSession.findOneAndUpdate(
        { sessionId, status: 'active' },
        {
            status: 'revoked',
            revokedAt: new Date(),
            revokedBy: revokedBy || null,
            revokeReason: reason
        },
        { new: true }
    );
    return result;
};

const revokeUserSessions = async ({ userId, revokedBy, exceptSessionId = null, reason = 'revoked' }) => {
    const query = { user: userId, status: 'active' };
    if (exceptSessionId) query.sessionId = { $ne: exceptSessionId };
    return AuthSession.updateMany(query, {
        $set: {
            status: 'revoked',
            revokedAt: new Date(),
            revokedBy: revokedBy || null,
            revokeReason: reason
        }
    });
};

module.exports = {
    detectDevice,
    getRequestIp,
    createLoginSession,
    recordLoginEvent,
    revokeSession,
    revokeUserSessions
};
