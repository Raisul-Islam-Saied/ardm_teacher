const express = require('express');
const router = express.Router();
const {
    createProtoyonCertificates,
    getProtoyonCertificates,
    getPublicProtoyonCertificate,
    deleteProtoyonCertificate,
    deleteProtoyonCertificatesBulk
} = require('../controllers/protoyonCertificate.controller');
const { protect, restrictTo } = require('../middlewares/auth.middleware');
const { ROLES } = require('../constants/system.constants');

router.get('/public/verify/:publicId', getPublicProtoyonCertificate);
router.use(protect, restrictTo(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.TEACHER));
router.get('/', getProtoyonCertificates);
router.post('/', createProtoyonCertificates);
router.delete('/bulk', deleteProtoyonCertificatesBulk);
router.delete('/:id', deleteProtoyonCertificate);

module.exports = router;
