const crypto = require('crypto');
const ApiError = require('../utils/ApiError');

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GMAIL_SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
const REQUEST_TIMEOUT_MS = 15000;

let cachedAccessToken = null;
let cachedTokenKey = null;
let tokenRequest = null;

const getGmailConfig = () => {
    const config = {
        clientId: process.env.GMAIL_CLIENT_ID,
        clientSecret: process.env.GMAIL_CLIENT_SECRET,
        refreshToken: process.env.GMAIL_REFRESH_TOKEN,
        senderEmail: process.env.GMAIL_SENDER_EMAIL,
        senderName: process.env.GMAIL_SENDER_NAME || 'আবদুর রাজ্জাক দাখিল মাদ্রাসা'
    };

    if (Object.values(config).some((value) => !value)) {
        throw new ApiError(503, 'Gmail API কনফিগারেশন অসম্পূর্ণ। GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN এবং GMAIL_SENDER_EMAIL সেট করুন।');
    }

    if (!/^[^\s@<>]+@[^\s@<>]+$/.test(config.senderEmail)) {
        throw new ApiError(503, 'GMAIL_SENDER_EMAIL-এ বৈধ Gmail ঠিকানা সেট করুন।');
    }

    return config;
};

const assertGmailConfigured = () => {
    getGmailConfig();
};

const encodeHeader = (value) => `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;

const encodeBody = (value) => {
    const encoded = Buffer.from(value, 'utf8').toString('base64');
    return encoded.match(/.{1,76}/g)?.join('\r\n') || '';
};

const toBase64Url = (value) => Buffer.from(value, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

const buildRawGmailMessage = ({ config, to, subject, text, html }) => {
    if (typeof to !== 'string' || !/^[^\s@<>]+@[^\s@<>]+$/.test(to) || /[\r\n]/.test(to)) {
        throw new ApiError(400, 'প্রাপকের ইমেইল ঠিকানাটি সঠিক নয়।');
    }
    if (typeof subject !== 'string' || /[\r\n]/.test(subject)) {
        throw new ApiError(400, 'ইমেইলের subject সঠিক নয়।');
    }
    if (typeof text !== 'string' && typeof html !== 'string') {
        throw new ApiError(400, 'ইমেইলের text অথবা HTML content দিতে হবে।');
    }

    const boundary = `ardm_${crypto.randomBytes(18).toString('hex')}`;
    const fromName = config.senderName.replace(/[\r\n]/g, ' ').trim();
    const parts = [];

    if (typeof text === 'string') {
        parts.push([
            `--${boundary}`,
            'Content-Type: text/plain; charset=UTF-8',
            'Content-Transfer-Encoding: base64',
            '',
            encodeBody(text)
        ].join('\r\n'));
    }

    if (typeof html === 'string') {
        parts.push([
            `--${boundary}`,
            'Content-Type: text/html; charset=UTF-8',
            'Content-Transfer-Encoding: base64',
            '',
            encodeBody(html)
        ].join('\r\n'));
    }

    const mimeMessage = [
        `From: ${encodeHeader(fromName)} <${config.senderEmail}>`,
        `To: ${to}`,
        `Subject: ${encodeHeader(subject)}`,
        'MIME-Version: 1.0',
        `Content-Type: multipart/alternative; boundary="${boundary}"`,
        '',
        ...parts,
        `--${boundary}--`,
        ''
    ].join('\r\n');

    return toBase64Url(mimeMessage);
};

const fetchJson = async (url, options, failurePrefix) => {
    let response;
    try {
        response = await fetch(url, {
            ...options,
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
        });
    } catch (error) {
        const wrapped = new Error(error?.name === 'TimeoutError'
            ? 'Gmail API request timed out'
            : 'Could not connect to Gmail API');
        wrapped.code = error?.name === 'TimeoutError'
            ? 'GMAIL_API_TIMEOUT'
            : 'GMAIL_API_CONNECTION_FAILED';
        throw wrapped;
    }

    const responseText = await response.text();
    let body = {};
    try {
        body = responseText ? JSON.parse(responseText) : {};
    } catch {
        body = {};
    }

    if (!response.ok) {
        const apiError = body.error;
        const error = new Error(typeof apiError === 'string'
            ? apiError
            : apiError?.message || `${failurePrefix} failed`);
        error.code = typeof apiError === 'object' ? apiError.status : apiError;
        error.responseCode = response.status;
        error.apiReason = apiError?.errors?.[0]?.reason;
        throw error;
    }

    return body;
};

const getAccessToken = async (config) => {
    const tokenKey = `${config.clientId}:${config.refreshToken}`;
    if (cachedAccessToken
        && cachedTokenKey === tokenKey
        && cachedAccessToken.expiresAt > Date.now() + 60000) {
        return cachedAccessToken.token;
    }
    cachedAccessToken = null;
    cachedTokenKey = null;
    if (tokenRequest) return tokenRequest;

    tokenRequest = (async () => {
        const form = new URLSearchParams({
            client_id: config.clientId,
            client_secret: config.clientSecret,
            refresh_token: config.refreshToken,
            grant_type: 'refresh_token'
        });
        const result = await fetchJson(GOOGLE_TOKEN_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: form
        }, 'Gmail OAuth token request');

        if (!result.access_token) {
            const error = new Error('Gmail OAuth did not return an access token');
            error.code = 'GMAIL_OAUTH_TOKEN_MISSING';
            throw error;
        }

        cachedTokenKey = tokenKey;
        cachedAccessToken = {
            token: result.access_token,
            expiresAt: Date.now() + (Number(result.expires_in) || 3600) * 1000
        };
        return cachedAccessToken.token;
    })();

    try {
        return await tokenRequest;
    } finally {
        tokenRequest = null;
    }
};

const sendGmailMessage = async ({ to, subject, text, html }) => {
    const config = getGmailConfig();
    const raw = buildRawGmailMessage({ config, to, subject, text, html });
    const accessToken = await getAccessToken(config);

    return fetchJson(GMAIL_SEND_URL, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ raw })
    }, 'Gmail send');
};

const getSafeGmailFailureMessage = (error) => {
    const code = String(error?.code || '').toUpperCase();
    const apiReason = String(error?.apiReason || '').toUpperCase();
    const responseCode = Number(error?.responseCode) || 0;

    if (code === 'INVALID_GRANT' || code === 'GMAIL_OAUTH_TOKEN_MISSING') {
        return 'Gmail OAuth refresh token কাজ করছে না। Google OAuth credentials ও refresh token পুনরায় যাচাই করুন।';
    }
    if (/RATE_LIMIT|QUOTA|RESOURCE_EXHAUSTED/.test(`${code} ${apiReason}`)) {
        return 'Gmail sending quota অতিক্রম হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।';
    }
    if (responseCode === 401 || responseCode === 403) {
        return 'Gmail API অনুমতি নেই। Gmail API চালু, gmail.send permission অনুমোদিত এবং sender account সঠিক কি না যাচাই করুন।';
    }
    if (responseCode === 429) {
        return 'Gmail sending quota অতিক্রম হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।';
    }
    if (code === 'GMAIL_API_TIMEOUT' || code === 'GMAIL_API_CONNECTION_FAILED' || responseCode >= 500) {
        return 'Gmail API-তে সংযোগ করা যায়নি। Render-এর outbound HTTPS connection বা Google API status যাচাই করুন।';
    }
    return 'Gmail API ইমেইল গ্রহণ করেনি। Google OAuth credentials, permission ও API response যাচাই করুন।';
};

const logGmailFailure = (event, error, teacherId = null) => {
    console.error(event, {
        ...(teacherId ? { teacherId } : {}),
        code: String(error?.code || 'UNKNOWN').slice(0, 60),
        responseCode: Number(error?.responseCode) || null
    });
};

module.exports = {
    assertGmailConfigured,
    buildRawGmailMessage,
    sendGmailMessage,
    getSafeGmailFailureMessage,
    logGmailFailure
};
