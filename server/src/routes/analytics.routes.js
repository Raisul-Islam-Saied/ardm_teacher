const express = require('express');
const router = express.Router();
const {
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
} = require('../controllers/analytics.controller');
const { protect, restrictTo } = require('../middlewares/auth.middleware');
const { ROLES } = require('../constants/system.constants');

router.post('/track', trackVisitor);
router.post('/heartbeat', heartbeatVisitor);
router.post('/leave', leaveVisitor);
router.get('/track', trackVisitor);
router.get('/heartbeat', heartbeatVisitor);
router.get('/leave', leaveVisitor);

router.use(protect);
router.use(restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN));

router.get('/websites', listWebsites);
router.post('/websites', createWebsite);
router.patch('/websites/:id', updateWebsite);
router.delete('/websites/:id', deleteWebsite);
router.get('/stats', getAnalytics);
router.delete('/logs', clearAllLogs);
router.delete('/logs/:id', clearWebsiteLogs);

module.exports = router;
