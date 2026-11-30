const fs = require('fs');
const http = require('http');
const path = require('path');
const { loadConfig } = require('./config');
const Logger = require('./logger');
const StateStore = require('./stateStore');
const { readDeviceLogsWithRetry } = require('./device');
const HttpClient = require('./httpClient');

let config;
let logger;
let state;
let pollTimer;
let isPolling = false;
let stopping = false;
let lastIdleLogAt = 0;
const IDLE_LOG_INTERVAL_MS = 60 * 1000;
let healthStatus = {
    ok: true,
    service: 'ARDM K40 Bridge',
    startedAt: new Date().toISOString(),
    lastPollAt: null,
    lastPushAt: null,
    lastError: null
};

const mergeStatus = (update) => {
    healthStatus = { ...healthStatus, ...update };
};

const startHealthServer = () => {
    if (!config.healthPort) return null;
    const server = http.createServer((_request, response) => {
        response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify(healthStatus));
    });
    server.once('error', (error) => {
        logger.warn(
            `Health endpoint unavailable on 127.0.0.1:${config.healthPort}; sync will continue`,
            error.message
        );
    });
    server.listen(config.healthPort, '127.0.0.1', () => {
        logger.info(`Health endpoint listening on 127.0.0.1:${config.healthPort}`);
    });
    return server;
};

const pollOnce = async () => {
    if (isPolling || stopping) return false;
    isPolling = true;
    const pollStartedAt = new Date();
    mergeStatus({ lastPollAt: pollStartedAt.toISOString(), ok: true, lastError: null });
    let hasUnacknowledgedRows = false;

    try {
        const rows = await readDeviceLogsWithRetry(config, logger);
        const newRows = [];
        const seenKeys = new Set();
        for (const row of rows) {
            if (!seenKeys.has(row.key) && !state.has(row.key)) {
                seenKeys.add(row.key);
                newRows.push(row);
            }
        }

        if (newRows.length === 0) {
            state.setLastPoll(null);
            mergeStatus({ lastError: null });
            const now = Date.now();
            if (now - lastIdleLogAt >= IDLE_LOG_INTERVAL_MS) {
                lastIdleLogAt = now;
                logger.info(`Device connected; no new punches (${rows.length} device logs checked)`);
            }
            return true;
        }

        logger.info(`Found ${newRows.length} unsent logs`);
        const client = new HttpClient(config);
        for (let offset = 0; offset < newRows.length; offset += config.batchSize) {
            if (stopping) break;
            const batch = newRows.slice(offset, offset + config.batchSize);
            const reply = await client.push(batch.map((row) => row.line));
            const acknowledged = new Map((reply.items || []).map((item) => [item.key, item]));
            const safelyConfirmed = [];

            for (const row of batch) {
                const item = acknowledged.get(row.key);
                if (
                    item?.status === 'saved'
                    || item?.status === 'duplicate'
                    || item?.status === 'skipped_terminal'
                ) {
                    safelyConfirmed.push(row.key);
                    if (item.status === 'saved') {
                        logger.info(`Saved: ${item.type || 'unknown'} ${item.id || row.pin} ${row.time}`, item.name);
                    }
                } else if (item) {
                    hasUnacknowledgedRows = true;
                    logger.warn(`Server skipped: ${row.pin} ${row.time}`, item.reason || item.status);
                } else {
                    hasUnacknowledgedRows = true;
                    logger.error(`Missing acknowledgement: ${row.pin} ${row.time}`);
                }
            }

            if (safelyConfirmed.length) {
                state.markSynced(safelyConfirmed);
                mergeStatus({ lastPushAt: new Date().toISOString(), lastError: null });
                logger.info(`Acknowledged ${safelyConfirmed.length}/${batch.length} logs`);
            }
        }
        const incompleteMessage = hasUnacknowledgedRows
            ? 'Some logs need ID mapping or acknowledgement'
            : null;
        state.setLastPoll(incompleteMessage);
        if (incompleteMessage) {
            mergeStatus({ ok: false, lastError: incompleteMessage });
            return false;
        }
        return true;
    } catch (error) {
        const message = error?.err?.message
            || error?.message
            || (error && typeof error === 'object' ? JSON.stringify(error) : String(error));
        state.setLastPoll(message);
        mergeStatus({ ok: false, lastError: message });
        logger.error('Poll failed', message);
        return false;
    } finally {
        isPolling = false;
    }
};

const shutdown = (healthServer) => {
    if (stopping) return;
    stopping = true;
    if (pollTimer) clearInterval(pollTimer);
    if (healthServer && healthServer.listening) healthServer.close();
    logger?.info('Bridge shutdown complete');
};

const main = () => {
    try {
        config = loadConfig();
        logger = new Logger(config.logFile);
        state = new StateStore(config.stateFile);
        const oneShot = process.argv.includes('--once');
        const healthServer = oneShot ? null : startHealthServer();

        logger.info(`K40 bridge started: ${config.deviceIp}:${config.devicePort} -> ${config.serverUrl}`);
        logger.info(`Timezone: ${config.timezone}; poll: ${config.pollIntervalMs}ms; batch: ${config.batchSize}`);
        if (oneShot) {
            pollOnce().then((success) => {
                logger.info(success
                    ? 'One-time sync finished successfully'
                    : 'One-time sync finished with unresolved logs or errors');
                process.exitCode = success ? 0 : 1;
            });
            return;
        }

        pollOnce();
        pollTimer = setInterval(pollOnce, config.pollIntervalMs);

        process.on('SIGINT', () => shutdown(healthServer));
        process.on('SIGTERM', () => shutdown(healthServer));
        process.on('uncaughtException', (error) => {
            logger.error('Uncaught exception', error?.stack || error?.message || String(error));
            shutdown(healthServer);
            process.exitCode = 1;
        });
        process.on('unhandledRejection', (error) => {
            logger.error('Unhandled rejection', error?.stack || error?.message || String(error));
        });
    } catch (error) {
        const fallback = new Logger(process.env.LOG_FILE || null);
        fallback.error('Bridge startup failed', error?.message || String(error));
        process.exitCode = 1;
    }
};

if (require.main === module) main();

module.exports = { pollOnce, main };
