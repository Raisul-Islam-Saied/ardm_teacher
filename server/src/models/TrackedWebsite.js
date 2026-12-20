const mongoose = require('mongoose');

const trackedWebsiteSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 100 },
    url: { type: String, required: true, trim: true, maxlength: 500 },
    key: { type: String, required: true, unique: true, trim: true, lowercase: true },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', default: null }
}, { timestamps: true, versionKey: false });

module.exports = mongoose.model('TrackedWebsite', trackedWebsiteSchema);
