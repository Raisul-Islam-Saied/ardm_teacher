const mongoose = require('mongoose');

const protoyonCertificateSchema = new mongoose.Schema({
    publicId: { type: String, required: true, unique: true, immutable: true, index: true },
    certificateNumber: { type: String, required: true, unique: true, immutable: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
    studentCode: { type: String, required: true, index: true },
    classBn: { type: String, required: true, index: true },
    studentSnapshot: { type: mongoose.Schema.Types.Mixed, required: true },
    authoritySnapshot: { type: mongoose.Schema.Types.Mixed, default: null },
    issuedAt: { type: Date, required: true, default: Date.now, index: true },
    expiresAt: { type: Date, required: true, index: true },
    issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', required: true }
}, { timestamps: true, versionKey: false });

module.exports = mongoose.model('ProtoyonCertificate', protoyonCertificateSchema);
