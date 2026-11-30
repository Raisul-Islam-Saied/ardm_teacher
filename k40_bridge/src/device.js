const ZKLib = require('node-zklib');
const { formatDateTime } = require('./dateUtils');

const readDeviceLogs = async (config) => {
    const zk = new ZKLib(
        config.deviceIp,
        config.devicePort,
        config.deviceTimeoutMs,
        config.deviceReceiveTimeoutMs
    );

    try {
        await zk.createSocket();
        const attendance = await zk.getAttendances();
        const rows = Array.isArray(attendance?.data) ? attendance.data : [];
        return rows.map((item) => {
            const pin = String(item.deviceUserId || item.userId || item.uid || '').trim();
            const time = formatDateTime(item.recordTime || item.attTime || item.timestamp, config.timezone);
            if (!pin || !time) return null;
            return { key: `${pin}|${time}`, pin, time, line: `${pin}\t${time}` };
        }).filter(Boolean);
    } finally {
        try { await zk.disconnect(); } catch {}
    }
};

const readDeviceLogsWithRetry = async (
    config,
    logger,
    readLogs = readDeviceLogs,
    wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))
) => {
    let lastError;
    for (let attempt = 0; attempt <= config.deviceReadRetries; attempt++) {
        try {
            return await readLogs(config);
        } catch (error) {
            lastError = error;
            if (attempt >= config.deviceReadRetries) break;

            const delay = config.deviceReadRetryDelayMs * (2 ** attempt);
            logger.warn(
                `K40 read failed; retry ${attempt + 1}/${config.deviceReadRetries} in ${delay}ms`,
                error?.err?.message || error?.message || String(error)
            );
            await wait(delay);
        }
    }

    throw lastError;
};

module.exports = { readDeviceLogs, readDeviceLogsWithRetry };
