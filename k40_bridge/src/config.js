require('dotenv').config();

const positiveInteger = (value, fallback, minimum = 1) => {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed >= minimum ? parsed : fallback;
};

const requireString = (value, name) => {
    if (typeof value !== 'string' || !value.trim()) {
        throw new Error(`${name} is required`);
    }
    return value.trim();
};

const loadConfig = (env = process.env) => {
    const serverUrl = requireString(env.SERVER_URL, 'SERVER_URL');
    const secret = requireString(env.K40_BRIDGE_SECRET, 'K40_BRIDGE_SECRET');
    if (secret.length < 32) {
        throw new Error('K40_BRIDGE_SECRET must be at least 32 characters');
    }

    return {
        deviceIp: requireString(env.DEVICE_IP, 'DEVICE_IP'),
        devicePort: positiveInteger(env.DEVICE_PORT, 4370),
        pollIntervalMs: positiveInteger(env.POLL_INTERVAL_MS, 5000),
        deviceTimeoutMs: positiveInteger(env.DEVICE_TIMEOUT_MS, 10000),
        deviceReceiveTimeoutMs: positiveInteger(env.DEVICE_RECEIVE_TIMEOUT_MS, 4000),
        deviceReadRetries: positiveInteger(env.DEVICE_READ_RETRIES, 2, 0),
        deviceReadRetryDelayMs: positiveInteger(env.DEVICE_READ_RETRY_DELAY_MS, 1500),
        timezone: env.TIMEZONE || 'Asia/Dhaka',
        serverUrl,
        secret,
        httpTimeoutMs: positiveInteger(env.HTTP_TIMEOUT_MS, 30000),
        maxHttpRetries: positiveInteger(env.MAX_HTTP_RETRIES, 5, 0),
        batchSize: positiveInteger(env.BATCH_SIZE, 200),
        stateFile: env.STATE_FILE || './data/synced-state.json',
        logFile: env.LOG_FILE || './logs/bridge.log',
        healthPort: env.HEALTH_PORT ? positiveInteger(env.HEALTH_PORT, 5100) : null
    };
};

module.exports = { loadConfig, positiveInteger, requireString };
