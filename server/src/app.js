const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoSanitize = require('express-mongo-sanitize');
const hpp = require('hpp');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');
const ApiError = require('./utils/ApiError');
const errorHandler = require('./middlewares/error.middleware');

const authRoutes = require('./routes/auth.routes');
const teacherRoutes = require('./routes/teacher.routes');
const studentRoutes = require('./routes/student.routes');
const attendanceRoutes = require('./routes/attendance.routes');
const payrollRoutes = require('./routes/payroll.routes');
const uploadRoutes = require('./routes/upload.routes');
const systemRoutes = require('./routes/system.routes');
const resultsRoutes = require('./routes/results.routes');
const integrationRoutes = require('./routes/integration.routes');
const analyticsRoutes = require('./routes/analytics.routes');
const protoyonCertificateRoutes = require('./routes/protoyonCertificate.routes');
const { zkTecoHandshake, zkTecoReceiveLogs } = require('./controllers/attendance.controller');
const crypto = require('crypto');

const app = express();
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173,http://localhost:5174,http://127.0.0.1:5173,http://127.0.0.1:5174')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin) || /^https?:\/\//i.test(origin)) {
            callback(null, true);
            return;
        }

        callback(new Error('CORS policy denied this origin.'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
}));

const apiLimiter = rateLimit({
    windowMs: 150 * 60 * 1000,
    max: 3000,
    message: {
        success: false,
        statusCode: 429,
        message: 'অতিরিক্ত রিকোয়েস্ট পাঠানো হয়েছে! ১৫ মিনিট পর চেষ্টা করুন।'
    },
    standardHeaders: true,
    legacyHeaders: false,
});
app.use('/api', apiLimiter);
app.use(express.json({ limit: '50kb' }));
app.use(express.urlencoded({ extended: true, limit: '50kb' }));
app.use(express.text({ type: ['text/plain', 'application/octet-stream'], limit: '5mb' }));
app.use(cookieParser());
app.use(mongoSanitize());
app.use(hpp());
app.use(
    '/api/v1/results',
    express.text({ type: ['text/plain', 'application/json'], limit: '5mb' }),
    resultsRoutes
);

const getK40BridgeSecret = () => (
    process.env.K40_BRIDGE_SECRET
    || process.env.BIOMETRIC_DEVICE_SECRET
    || process.env.ADMS_SECRET
);

const k40BridgeGuard = (req, res, next) => {
    const secret = getK40BridgeSecret();
    if (!secret) {
        return res.status(503).type('text/plain').send('K40_BRIDGE_SECRET is not configured');
    }

    const providedSecret = req.get('x-device-secret');
    if (typeof providedSecret !== 'string' || providedSecret.length === 0) {
        return res.status(401).type('text/plain').send('Missing device secret');
    }

    const providedBuffer = Buffer.from(providedSecret);
    const secretBuffer = Buffer.from(secret);
    const secretMatches = providedBuffer.length === secretBuffer.length
        && crypto.timingSafeEqual(providedBuffer, secretBuffer);
    if (!secretMatches) {
        return res.status(401).type('text/plain').send('Invalid device secret');
    }

    // POST requests from the production bridge are HMAC-signed to prevent replay.
    if (req.method === 'POST') {
        const timestamp = req.get('x-bridge-timestamp');
        const signature = req.get('x-bridge-signature');
        if (!timestamp || !signature) {
            return res.status(401).type('text/plain').send('Missing bridge signature');
        }

        const timestampValue = Number(timestamp);
        if (!Number.isSafeInteger(timestampValue) || Math.abs(Date.now() - timestampValue) > 5 * 60 * 1000) {
            return res.status(401).type('text/plain').send('Bridge timestamp expired');
        }

        const body = typeof req.body === 'string' ? req.body : '';
        const expectedSignature = crypto.createHmac('sha256', secret)
            .update(`${timestamp}\n${body}`)
            .digest('hex');
        if (
            signature.length !== expectedSignature.length
            || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))
        ) {
            return res.status(401).type('text/plain').send('Invalid bridge signature');
        }
    }

    return next();
};

if (process.env.NODE_ENV === 'development') {
    app.use(morgan('dev'));
}

app.get('/health', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'ARDM Zero-Maintenance Enterprise ERP Server is healthy 🛡️',
        activeRoutes: [
            '/api/v1/auth',
            '/api/v1/teachers',
            '/api/v1/students',
            '/api/v1/attendance',
            '/api/v1/payroll',
            '/api/v1/upload',
            '/api/v1/system',
            '/api/v1/integrations',
            '/api/v1/results',
            '/api/v1/analytics',
            '/api/v1/certificates',
            '/iclock/cdata'
        ],
        timezone: process.env.TIMEZONE,
        serverTime: new Date().toLocaleString('en-US', { timeZone: process.env.TIMEZONE })
    });
});

// ZKTeco K40 Native ADMS Routes
app.get('/iclock/cdata', k40BridgeGuard, zkTecoHandshake);
app.post('/iclock/cdata', k40BridgeGuard, zkTecoReceiveLogs);
app.get('/iclock/getrequest', (req, res) => {
    res.status(200).type('text/plain').send('OK');
});

// Enterprise API v1 Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/teachers', teacherRoutes);
app.use('/api/v1/students', studentRoutes);
app.use('/api/v1/attendance', attendanceRoutes);
app.use('/api/v1/payroll', payrollRoutes);
app.use('/api/v1/upload', uploadRoutes);
app.use('/api/v1/system', systemRoutes);
app.use('/api/v1/integrations', integrationRoutes);
app.use('/api/v1/analytics', analyticsRoutes);
app.use('/api/v1/certificates', protoyonCertificateRoutes);

app.all('*', (req, res, next) => {
    next(new ApiError(404, 'অনুরোধ করা সেবাটি পাওয়া যায়নি। ঠিকানা যাচাই করে আবার চেষ্টা করুন।'));
});

app.use(errorHandler);

module.exports = app;
