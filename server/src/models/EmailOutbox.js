const mongoose = require('mongoose');

const emailOutboxSchema = new mongoose.Schema({
    eventType: {
        type: String,
        enum: ['teacher_registration', 'teacher_profile_update', 'teacher_approval'],
        required: true
    },
    to: { type: String, required: true, trim: true },
    subject: { type: String, required: true },
    text: { type: String, required: true },
    html: { type: String, required: true },
    status: {
        type: String,
        enum: ['pending', 'processing', 'sent', 'failed'],
        default: 'pending',
        index: true
    },
    attempts: { type: Number, default: 0 },
    nextAttemptAt: { type: Date, default: Date.now },
    lockedAt: { type: Date, default: null },
    sentAt: { type: Date, default: null },
    lastError: { type: String, default: null },
    expiresAt: { type: Date, default: null }
}, {
    timestamps: true,
    versionKey: false
});

emailOutboxSchema.index({ status: 1, nextAttemptAt: 1, createdAt: 1 });
emailOutboxSchema.index({ status: 1, lockedAt: 1, createdAt: 1 });
emailOutboxSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('EmailOutbox', emailOutboxSchema);
