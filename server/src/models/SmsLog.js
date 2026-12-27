const mongoose = require('mongoose');

const smsLogSchema = new mongoose.Schema({
    eventType: {
        type: String,
        enum: ['Test', 'Admission', 'Profile Update', 'Promotion', 'TC', 'Present', 'Absent', 'Payroll'],
        default: 'Test',
        index: true
    },
    phone: { type: String, required: true, trim: true, index: true },
    message: { type: String, required: true, trim: true, maxlength: 1600 },
    status: {
        type: String,
        enum: ['Submitted', 'Failed'],
        required: true,
        index: true
    },
    gatewayResponseCode: { type: String, default: '', trim: true },
    gatewayResponse: { type: mongoose.Schema.Types.Mixed, default: null },
    errorMessage: { type: String, default: '', trim: true, maxlength: 1000 },
    studentCode: { type: String, default: '', trim: true, index: true },
    studentName: { type: String, default: '', trim: true },
    senderId: { type: String, default: '', trim: true },
    balanceBefore: { type: Number, default: null },
    balanceAfter: { type: Number, default: null },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', default: null },
    createdAt: { type: Date, default: Date.now, immutable: true, index: true }
}, {
    versionKey: false
});

smsLogSchema.index({ createdAt: -1, status: 1 });

module.exports = mongoose.model('SmsLog', smsLogSchema);
