const crypto = require('crypto');
const mongoose = require('mongoose');
const TrackedWebsite = require('../models/TrackedWebsite');
const VisitorSession = require('../models/VisitorSession');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');

const DAY_MS = 24 * 60 * 60 * 1000;
const LIVE_WINDOW_MS = 30 * 1000;

const makeKey = (name) => {
    const base = String(name || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40);
    return `${base || 'site'}-${crypto.randomBytes(4).toString('hex')}`;
};

const hashValue = (value) => crypto.createHash('sha256')
    .update(String(value || 'unknown'))
    .digest('hex');

const getIp = (req) => (
    String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()
    || req.ip
    || req.socket?.remoteAddress
    || ''
);

const detectDevice = (ua = '') => {
    if (/mobile|android|iphone|ipad/i.test(ua)) return 'Mobile';
    if (/tablet/i.test(ua)) return 'Tablet';
    return 'Desktop';
};

const detectBrowser = (ua = '') => {
    if (/edg\//i.test(ua)) return 'Edge';
    if (/opr\/|opera/i.test(ua)) return 'Opera';
    if (/chrome|chromium/i.test(ua)) return 'Chrome';
    if (/firefox/i.test(ua)) return 'Firefox';
    if (/safari/i.test(ua)) return 'Safari';
    return 'Other';
};

const normalizeWebsiteUrl = (value) => {
    let url = String(value || '').trim();
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
    try {
        const parsed = new URL(url);
        return parsed.origin;
    } catch {
        throw new ApiError(400, 'সঠিক ও বৈধ ওয়েবসাইট URL দিন।');
    }
};

const trackVisitor = asyncHandler(async (req, res) => {
    const payload = req.method === 'GET' ? req.query : (req.body || {});
    const { websiteKey, visitorId, sessionId, path, referrer } = payload;
    if (!websiteKey || !visitorId || !sessionId) {
        throw new ApiError(400, 'websiteKey, visitorId এবং sessionId প্রয়োজন।');
    }
    const website = await TrackedWebsite.findOne({ key: String(websiteKey).trim().toLowerCase(), isActive: true });
    if (!website) throw new ApiError(404, 'ট্র্যাকিং সাইট পাওয়া যায়নি।');

    const ua = req.get('user-agent') || '';
    const now = new Date();
    const activeSessionWindow = new Date(now.getTime() - 30 * 60 * 1000);
    const session = await VisitorSession.findOne({
        website: website._id,
        visitorId: String(visitorId).slice(0, 100),
        sessionId: String(sessionId).slice(0, 100),
        lastSeenAt: { $gte: activeSessionWindow }
    });

    if (session) {
        session.pageViews += 1;
        session.path = String(path || '/').slice(0, 1000);
        session.referrer = String(referrer || '').slice(0, 1000);
        session.device = detectDevice(ua);
        session.browser = detectBrowser(ua);
        session.isOnline = true;
        session.lastSeenAt = now;
        await session.save();
    } else {
        await VisitorSession.create({
            website: website._id,
            visitorId: String(visitorId).slice(0, 100),
            sessionId: String(sessionId).slice(0, 100),
            ipHash: hashValue(getIp(req)),
            pageViews: 1,
            path: String(path || '/').slice(0, 1000),
            referrer: String(referrer || '').slice(0, 1000),
            device: detectDevice(ua),
            browser: detectBrowser(ua),
            isOnline: true,
            firstSeenAt: now,
            lastSeenAt: now
        });
    }

    return res.status(200).json(new ApiResponse(200, 'Visitor tracked', { live: true }));
});

const heartbeatVisitor = asyncHandler(async (req, res) => {
    const payload = req.method === 'GET' ? req.query : (req.body || {});
    const { websiteKey, visitorId, sessionId, path } = payload;
    if (!websiteKey || !visitorId || !sessionId) {
        throw new ApiError(400, 'Heartbeat তথ্য অসম্পূর্ণ।');
    }
    const website = await TrackedWebsite.findOne({ key: String(websiteKey).trim().toLowerCase(), isActive: true });
    if (!website) throw new ApiError(404, 'ট্র্যাকিং সাইট পাওয়া যায়নি।');

    const updated = await VisitorSession.findOneAndUpdate(
        {
            website: website._id,
            visitorId: String(visitorId).slice(0, 100),
            sessionId: String(sessionId).slice(0, 100)
        },
        { $set: { isOnline: true, lastSeenAt: new Date(), path: String(path || '/').slice(0, 1000) } },
        { sort: { lastSeenAt: -1 }, new: true }
    );
    if (!updated) throw new ApiError(404, 'Visitor session পাওয়া যায়নি।');
    return res.status(200).json(new ApiResponse(200, 'Heartbeat received', { live: true }));
});

const leaveVisitor = asyncHandler(async (req, res) => {
    const payload = req.method === 'GET' ? req.query : (req.body || {});
    const { websiteKey, visitorId, sessionId } = payload;
    if (!websiteKey || !visitorId || !sessionId) {
        throw new ApiError(400, 'Leave তথ্য অসম্পূর্ণ।');
    }
    const website = await TrackedWebsite.findOne({ key: String(websiteKey).trim().toLowerCase() });
    if (!website) throw new ApiError(404, 'ট্র্যাকিং সাইট পাওয়া যায়নি।');

    await VisitorSession.findOneAndUpdate(
        {
            website: website._id,
            visitorId: String(visitorId).slice(0, 100),
            sessionId: String(sessionId).slice(0, 100)
        },
        { $set: { isOnline: false } },
        { sort: { lastSeenAt: -1 } }
    );
    return res.status(200).json(new ApiResponse(200, 'Visitor left'));
});

const listWebsites = asyncHandler(async (req, res) => {
    const websites = await TrackedWebsite.find().sort({ createdAt: -1 }).lean();
    return res.status(200).json(new ApiResponse(200, 'Tracked websites', { websites }));
});

const createWebsite = asyncHandler(async (req, res) => {
    const name = String(req.body?.name || '').trim();
    if (!name) throw new ApiError(400, 'ওয়েবসাইটের নাম দিন।');
    const url = normalizeWebsiteUrl(req.body?.url);
    const key = makeKey(name);
    const website = await TrackedWebsite.create({
        name,
        url,
        key,
        isActive: req.body?.isActive !== false,
        createdBy: req.user._id
    });
    return res.status(201).json(new ApiResponse(201, 'ওয়েবসাইট যোগ হয়েছে।', { website }));
});

const updateWebsite = asyncHandler(async (req, res) => {
    const updates = {};
    if (typeof req.body?.name === 'string') {
        updates.name = req.body.name.trim();
        if (!updates.name) throw new ApiError(400, 'ওয়েবসাইটের নাম খালি রাখা যাবে না।');
    }
    if (typeof req.body?.url === 'string') updates.url = normalizeWebsiteUrl(req.body.url);
    if (typeof req.body?.isActive === 'boolean') updates.isActive = req.body.isActive;

    const website = await TrackedWebsite.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true, runValidators: true });
    if (!website) throw new ApiError(404, 'ওয়েবসাইট পাওয়া যায়নি।');
    return res.status(200).json(new ApiResponse(200, 'ওয়েবসাইট আপডেট হয়েছে।', { website }));
});

const deleteWebsite = asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'ভুল ওয়েবসাইট আইডি।');
    const website = await TrackedWebsite.findByIdAndDelete(req.params.id);
    if (!website) throw new ApiError(404, 'ওয়েবসাইট পাওয়া যায়নি।');
    await VisitorSession.deleteMany({ website: website._id });
    return res.status(200).json(new ApiResponse(200, 'ওয়েবসাইট ও তার লগ মুছে ফেলা হয়েছে।'));
});

const getAnalytics = asyncHandler(async (req, res) => {
    const websites = await TrackedWebsite.find().sort({ name: 1 }).lean();
    const now = new Date();
    const startToday = new Date(now);
    startToday.setHours(0, 0, 0, 0);
    const weekAgo = new Date(now.getTime() - 7 * DAY_MS);
    const monthAgo = new Date(now.getFullYear(), now.getMonth(), 1);
    const yearAgo = new Date(now.getFullYear(), 0, 1);
    const liveCutoff = new Date(now.getTime() - LIVE_WINDOW_MS);

    const websiteIds = websites.map((item) => item._id);
    const [live, today, week, month, year, all, recent] = await Promise.all([
        VisitorSession.countDocuments({ website: { $in: websiteIds }, isOnline: true, lastSeenAt: { $gte: liveCutoff } }),
        VisitorSession.countDocuments({ website: { $in: websiteIds }, lastSeenAt: { $gte: startToday } }),
        VisitorSession.countDocuments({ website: { $in: websiteIds }, lastSeenAt: { $gte: weekAgo } }),
        VisitorSession.countDocuments({ website: { $in: websiteIds }, firstSeenAt: { $gte: monthAgo } }),
        VisitorSession.countDocuments({ website: { $in: websiteIds }, firstSeenAt: { $gte: yearAgo } }),
        VisitorSession.countDocuments({ website: { $in: websiteIds } }),
        VisitorSession.find({ website: { $in: websiteIds } })
            .populate('website', 'name url')
            .sort({ lastSeenAt: -1 })
            .limit(30)
            .lean()
    ]);

    const totalsByWebsite = await Promise.all(websites.map(async (website) => {
        const [liveCount, todayCount, weekCount, monthCount, yearCount, allCount, pageViews, latest] = await Promise.all([
            VisitorSession.countDocuments({ website: website._id, isOnline: true, lastSeenAt: { $gte: liveCutoff } }),
            VisitorSession.countDocuments({ website: website._id, lastSeenAt: { $gte: startToday } }),
            VisitorSession.countDocuments({ website: website._id, lastSeenAt: { $gte: weekAgo } }),
            VisitorSession.countDocuments({ website: website._id, firstSeenAt: { $gte: monthAgo } }),
            VisitorSession.countDocuments({ website: website._id, firstSeenAt: { $gte: yearAgo } }),
            VisitorSession.countDocuments({ website: website._id }),
            VisitorSession.aggregate([
                { $match: { website: website._id } },
                { $group: { _id: null, views: { $sum: '$pageViews' } } }
            ]),
            VisitorSession.findOne({ website: website._id }).sort({ lastSeenAt: -1 }).lean()
        ]);
        return {
            ...website,
            live: liveCount,
            today: todayCount,
            week: weekCount,
            month: monthCount,
            year: yearCount,
            all: allCount,
            pageViews: pageViews[0]?.views || 0,
            latestAt: latest?.lastSeenAt || null
        };
    }));

    return res.status(200).json(new ApiResponse(200, 'Visitor analytics', {
        totals: { live, today, week, month, year, all },
        websites: totalsByWebsite,
        recent
    }));
});

const clearWebsiteLogs = asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'ভুল ওয়েবসাইট আইডি।');
    const result = await VisitorSession.deleteMany({ website: req.params.id });
    return res.status(200).json(new ApiResponse(200, 'সাইটের সব লগ মুছে ফেলা হয়েছে।', { deleted: result.deletedCount }));
});

const clearAllLogs = asyncHandler(async (_req, res) => {
    const result = await VisitorSession.deleteMany({});
    return res.status(200).json(new ApiResponse(200, 'সব সাইটের লগ মুছে ফেলা হয়েছে।', { deleted: result.deletedCount }));
});

module.exports = {
    trackVisitor,
    heartbeatVisitor,
    leaveVisitor,
    listWebsites,
    createWebsite,
    updateWebsite,
    deleteWebsite,
    getAnalytics,
    clearWebsiteLogs,
    clearAllLogs
};
