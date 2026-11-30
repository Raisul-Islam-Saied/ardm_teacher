const crypto = require('crypto');

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

class HttpClient {
    constructor(config) {
        this.config = config;
    }

    async push(lines) {
        const body = lines.join('\n');
        const timestamp = String(Date.now());
        const signature = crypto.createHmac('sha256', this.config.secret)
            .update(`${timestamp}\n${body}`)
            .digest('hex');
        const idempotencyKey = crypto.createHash('sha256').update(body).digest('hex');

        let lastError;
        for (let attempt = 0; attempt <= this.config.maxHttpRetries; attempt++) {
            const abortController = new AbortController();
            const timer = setTimeout(() => abortController.abort(), this.config.httpTimeoutMs);
            try {
                const response = await fetch(this.config.serverUrl, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'text/plain; charset=utf-8',
                        'x-bridge-format': 'json',
                        'x-device-secret': this.config.secret,
                        'x-bridge-timestamp': timestamp,
                        'x-bridge-signature': signature,
                        'x-idempotency-key': idempotencyKey
                    },
                    body,
                    signal: abortController.signal
                });
                const text = await response.text();
                if (!response.ok) {
                    throw new Error(`HTTP ${response.status}: ${text.slice(0, 500)}`);
                }
                const parsed = JSON.parse(text);
                if (!parsed || parsed.ok !== true || !Array.isArray(parsed.items)) {
                    throw new Error(`Invalid server response: ${text.slice(0, 500)}`);
                }
                return parsed;
            } catch (error) {
                lastError = error;
                if (attempt < this.config.maxHttpRetries) {
                    const baseDelay = 1000 * (2 ** attempt);
                    const jitter = Math.floor(Math.random() * 250);
                    await sleep(baseDelay + jitter);
                }
            } finally {
                clearTimeout(timer);
            }
        }
        throw lastError || new Error('Push failed');
    }
}

module.exports = HttpClient;
