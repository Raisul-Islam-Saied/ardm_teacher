const mongoose = require('mongoose');

const studentClassWorkingDaySchema = new mongoose.Schema({
    date: { type: String, required: true, trim: true, index: true },
    classBn: { type: String, required: true, trim: true, index: true },
    status: {
        type: String,
        enum: ['WORKING', 'CLOSED', 'HOLIDAY', 'PENDING'],
        required: true,
        default: 'PENDING',
        index: true
    },
    minimumPresentRequired: { type: Number, required: true, min: 1, default: 3 },
    presentCount: { type: Number, required: true, min: 0, default: 0 },
    activeStudentCount: { type: Number, required: true, min: 0, default: 0 },
    reason: { type: String, trim: true, default: null, maxlength: 300 },
    isAutoResolved: { type: Boolean, default: false },
    resolvedAt: { type: Date, default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', default: null }
}, { timestamps: true, versionKey: false });

studentClassWorkingDaySchema.index({ date: 1, classBn: 1 }, { unique: true });
studentClassWorkingDaySchema.index({ classBn: 1, date: 1, status: 1 });

module.exports = mongoose.model('StudentClassWorkingDay', studentClassWorkingDaySchema);
