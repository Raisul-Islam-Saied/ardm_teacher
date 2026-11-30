require('dotenv').config();
const moment = require('moment-timezone');
const app = require('./src/app');
const connectDB = require('./src/config/db');
const initAttendanceCronJobs = require('./src/jobs/attendance.job');
const { initEmailOutboxJob } = require('./src/jobs/emailOutbox.job');

process.on('uncaughtException', (err) => {
    console.error('💥 UNCAUGHT EXCEPTION! Shutting down immediately...');
    console.error(err.name, err.message, err.stack);
    process.exit(1);
});

const SERVER_TIMEZONE = process.env.TIMEZONE || 'Asia/Dhaka';
moment.tz.setDefault(SERVER_TIMEZONE);

const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/ardm_enterprise_db';
let server;

connectDB(MONGO_URI).then(() => {
    initAttendanceCronJobs();
    initEmailOutboxJob();

    server = app.listen(PORT, () => {
        console.log(`🚀 ARDM Enterprise Server running in ${process.env.NODE_ENV} mode on port ${PORT}`);
        console.log(`🕒 System Timezone locked to: ${SERVER_TIMEZONE} (${moment().format('YYYY-MM-DD hh:mm:ss A')})`);
    });
});

process.on('unhandledRejection', (err) => {
    console.error('💥 UNHANDLED REJECTION! Shutting down gracefully...');
    console.error(err.name, err.message);
    if (server) {
        server.close(() => {
            process.exit(1);
        });
    } else {
        process.exit(1);
    }
});
