const EmailOutbox = require('../models/EmailOutbox');
const {
    sendGmailMessage,
    getSafeGmailFailureMessage
} = require('../services/gmailApi.service');

const POLL_INTERVAL_MS = 5000;
const MAX_JOBS_PER_TICK = 5;
const MAX_ATTEMPTS = 2;
const STALE_LOCK_MS = 2 * 60 * 1000;
const TERMINAL_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
let workerTimer;
let isProcessing = false;

const claimNextEmail = (now = new Date()) => EmailOutbox.findOneAndUpdate(
    {
        $or: [
            { status: 'pending', nextAttemptAt: { $lte: now } },
            { status: 'processing', lockedAt: { $lte: new Date(now.getTime() - STALE_LOCK_MS) } }
        ]
    },
    {
        $set: { status: 'processing', lockedAt: now },
        $inc: { attempts: 1 }
    },
    { new: true, sort: { createdAt: 1 } }
);

const isPermanentGmailFailure = (error) => {
    const code = String(error?.code || '').toUpperCase();
    const responseCode = Number(error?.responseCode) || 0;
    return responseCode >= 400
        && responseCode < 500
        && ![401, 403, 429].includes(responseCode)
        && code !== 'INVALID_GRANT';
};

const markEmailFailedOrRetry = async (job, error) => {
    const lastError = getSafeGmailFailureMessage(error);
    const terminal = isPermanentGmailFailure(error) || Number(job.attempts) >= MAX_ATTEMPTS;
    const delayMs = Math.min(30000 * (2 ** Math.min(Math.max(0, job.attempts - 1), 6)), 30 * 60 * 1000);
    const update = terminal
        ? {
            $set: {
                status: 'failed',
                lastError,
                lockedAt: null,
                expiresAt: new Date(Date.now() + TERMINAL_RETENTION_MS)
            }
        }
        : {
            $set: {
                status: 'pending',
                lastError,
                lockedAt: null,
                nextAttemptAt: new Date(Date.now() + delayMs)
            }
        };

    await EmailOutbox.updateOne({ _id: job._id, status: 'processing' }, update);
    console.error(terminal ? '[EMAIL_OUTBOX_FAILED]' : '[EMAIL_OUTBOX_RETRY_SCHEDULED]', {
        id: String(job._id),
        eventType: job.eventType,
        attempts: job.attempts,
        error: lastError
    });
};

const processEmailOutbox = async () => {
    if (isProcessing) return;
    isProcessing = true;
    try {
        for (let count = 0; count < MAX_JOBS_PER_TICK; count += 1) {
            const job = await claimNextEmail();
            if (!job) break;

            try {
                await sendGmailMessage({
                    to: job.to,
                    subject: job.subject,
                    text: job.text,
                    html: job.html
                });
            } catch (error) {
                try {
                    await markEmailFailedOrRetry(job, error);
                } catch (updateError) {
                    console.error('[EMAIL_OUTBOX_STATUS_UPDATE_FAILED]', {
                        id: String(job._id),
                        errorName: String(updateError?.name || 'Error').slice(0, 60),
                        errorCode: String(updateError?.code || 'UNKNOWN').slice(0, 60)
                    });
                }
                continue;
            }

            try {
                await EmailOutbox.updateOne(
                    { _id: job._id, status: 'processing' },
                    {
                        $set: {
                            status: 'sent',
                            sentAt: new Date(),
                            lockedAt: null,
                            expiresAt: new Date(Date.now() + TERMINAL_RETENTION_MS)
                        },
                        $unset: { lastError: 1 }
                    }
                );
                console.info('[EMAIL_OUTBOX_SENT]', {
                    id: String(job._id),
                    eventType: job.eventType,
                    attempts: job.attempts
                });
            } catch (error) {
                console.error('[EMAIL_OUTBOX_SENT_STATUS_SAVE_FAILED]', {
                    id: String(job._id),
                    errorName: String(error?.name || 'Error').slice(0, 60),
                    errorCode: String(error?.code || 'UNKNOWN').slice(0, 60)
                });
            }
        }
    } finally {
        isProcessing = false;
    }
};

const initEmailOutboxJob = () => {
    if (workerTimer) return;
    workerTimer = setInterval(() => {
        processEmailOutbox().catch((error) => {
            console.error('[EMAIL_OUTBOX_WORKER_ERROR]', {
                errorName: String(error?.name || 'Error').slice(0, 60),
                errorCode: String(error?.code || 'UNKNOWN').slice(0, 60)
            });
        });
    }, POLL_INTERVAL_MS);
    workerTimer.unref();
    processEmailOutbox().catch((error) => {
        console.error('[EMAIL_OUTBOX_WORKER_ERROR]', {
            errorName: String(error?.name || 'Error').slice(0, 60),
            errorCode: String(error?.code || 'UNKNOWN').slice(0, 60)
        });
    });
    console.info(`[EMAIL_OUTBOX_WORKER_STARTED] Poll interval: ${POLL_INTERVAL_MS}ms`);
};

module.exports = {
    initEmailOutboxJob,
    processEmailOutbox,
    isPermanentGmailFailure
};
