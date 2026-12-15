const mongoose = require('mongoose');

const loginEventSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Teacher',
        default: null,
        index: true
    },
    identifier: { type: String, default: '' },
    result: {
        type: String,
        enum: ['success', 'failed', 'locked', 'inactive'],
        required: true,
        index: true
    },
    sessionId: { type: String, default: null },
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
    reason: { type: String, default: '' }
}, {
    timestamps: true,
    versionKey: false
});

loginEventSchema.index({ user: 1, createdAt: -1 });
loginEventSchema.index({ createdAt: -1 });

module.exports = mongoose.model('LoginEvent', loginEventSchema);
