const mongoose = require('mongoose');

const visitorSessionSchema = new mongoose.Schema({
    website: { type: mongoose.Schema.Types.ObjectId, ref: 'TrackedWebsite', required: true, index: true },
    visitorId: { type: String, required: true, trim: true, maxlength: 100 },
    sessionId: { type: String, required: true, trim: true, maxlength: 100 },
    ipHash: { type: String, default: '', maxlength: 128 },
    pageViews: { type: Number, default: 1, min: 1 },
    path: { type: String, default: '/', maxlength: 1000 },
    referrer: { type: String, default: '', maxlength: 1000 },
    device: { type: String, default: 'Unknown', maxlength: 30 },
    browser: { type: String, default: 'Unknown', maxlength: 50 },
    isOnline: { type: Boolean, default: true, index: true },
    firstSeenAt: { type: Date, required: true, default: Date.now },
    lastSeenAt: { type: Date, required: true, default: Date.now, index: true }
}, { timestamps: true, versionKey: false });

visitorSessionSchema.index({ website: 1, visitorId: 1, sessionId: 1 }, { unique: true });
visitorSessionSchema.index({ website: 1, lastSeenAt: -1 });

module.exports = mongoose.model('VisitorSession', visitorSessionSchema);
