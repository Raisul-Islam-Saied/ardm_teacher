const mongoose = require('mongoose');

const authSessionSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Teacher',
        required: true,
        index: true
    },
    sessionId: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    status: {
        type: String,
        enum: ['active', 'revoked', 'expired'],
        default: 'active',
        index: true
    },
    ipAddress: { type: String, default: null },
    userAgent: { type: String, default: '', maxlength: 500 },
    deviceFingerprint: { type: String, default: null },
    deviceName: { type: String, default: 'Unknown device' },
    deviceType: {
        type: String,
        enum: ['desktop', 'mobile', 'tablet', 'unknown'],
        default: 'unknown'
    },
    browser: { type: String, default: 'Unknown browser' },
    loginMethod: { type: String, default: 'password' },
    lastSeenAt: { type: Date, default: Date.now },
    revokedAt: { type: Date, default: null },
    revokedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Teacher',
        default: null
    },
    revokeReason: { type: String, default: '' },
    expiresAt: { type: Date, required: true }
}, {
    timestamps: true,
    versionKey: false
});

authSessionSchema.index({ user: 1, status: 1, lastSeenAt: -1 });
authSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('AuthSession', authSessionSchema);
