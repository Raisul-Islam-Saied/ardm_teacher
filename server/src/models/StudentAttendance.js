const mongoose = require('mongoose');

const studentAttendanceSchema = new mongoose.Schema({
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
    studentCode: { type: String, required: true, trim: true, index: true },
    classBn: { type: String, trim: true, default: '', index: true },
    biometricDeviceId: { type: Number, default: null, index: true },
    date: { type: String, required: true, trim: true, index: true },
    punchTime: { type: Date, default: null },
    appliedInTime: { type: String, default: '08:00', trim: true },
    absentAfterTime: { type: String, default: '09:00', trim: true },
    status: {
        type: String,
        enum: ['Present', 'Absent', 'Holiday', 'Unmarked'],
        default: 'Unmarked',
        required: true,
        index: true
    },
    source: {
        type: String,
        enum: ['ZKTeco_Device', 'USB_Pendrive_Upload', 'Admin_Manual', 'Admin_Bulk_Manual', 'Auto_Cron_Job'],
        default: 'ZKTeco_Device'
    },
    isManuallyEdited: { type: Boolean, default: false, index: true },
    isAutoMarked: { type: Boolean, default: false, index: true },
    presentSmsSent: { type: Boolean, default: false, index: true },
    absentSmsSent: { type: Boolean, default: false, index: true },
    lastImportedAt: { type: Date, default: null },
    modifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', default: null },
    remarks: { type: String, trim: true, default: null, maxlength: 500 }
}, { timestamps: true, versionKey: false });

studentAttendanceSchema.index({ studentId: 1, date: 1 }, { unique: true });
studentAttendanceSchema.index({ date: 1, status: 1 });

module.exports = mongoose.model('StudentAttendance', studentAttendanceSchema);
