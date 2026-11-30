require('dotenv').config();
const assert = require('node:assert/strict');
const {
    buildRawGmailMessage,
    sendGmailMessage,
    getSafeGmailFailureMessage
} = require('./src/services/gmailApi.service');

const main = async () => {
    const envKeys = [
        'GMAIL_CLIENT_ID',
        'GMAIL_CLIENT_SECRET',
        'GMAIL_REFRESH_TOKEN',
        'GMAIL_SENDER_EMAIL',
        'GMAIL_SENDER_NAME'
    ];
    const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
    const originalFetch = global.fetch;

    try {
        Object.assign(process.env, {
            GMAIL_CLIENT_ID: 'test-client-id',
            GMAIL_CLIENT_SECRET: 'test-client-secret',
            GMAIL_REFRESH_TOKEN: 'test-refresh-token',
            GMAIL_SENDER_EMAIL: 'school@gmail.com',
            GMAIL_SENDER_NAME: 'আবদুর রাজ্জাক দাখিল মাদ্রাসা'
        });

        const config = {
            senderEmail: 'school@gmail.com',
            senderName: 'আবদুর রাজ্জাক দাখিল মাদ্রাসা'
        };
        const raw = buildRawGmailMessage({
            config,
            to: 'teacher@example.com',
            subject: 'পোর্টাল পাসওয়ার্ড রিসেট',
            text: 'বাংলা reset link',
            html: '<p>বাংলা reset link</p>'
        });
        const mime = Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
        assert.match(mime, /From: =\?UTF-8\?B\?/);
        assert.match(mime, /To: teacher@example\.com/);
        assert.match(mime, /Subject: =\?UTF-8\?B\?/);
        assert.match(mime, /Content-Type: text\/html; charset=UTF-8/);
        assert.throws(() => buildRawGmailMessage({
            config,
            to: 'teacher@example.com\r\nBcc: other@example.com',
            subject: 'test',
            text: 'test'
        }), /প্রাপকের ইমেইল/);

        const requests = [];
        global.fetch = async (url, options) => {
            requests.push({ url, options });
            if (url.includes('oauth2.googleapis.com')) {
                return new Response(JSON.stringify({
                    access_token: 'test-access-token',
                    expires_in: 3600
                }), { status: 200 });
            }
            return new Response(JSON.stringify({ id: 'gmail-message-id' }), { status: 200 });
        };

        const result = await sendGmailMessage({
            to: 'teacher@example.com',
            subject: 'বেতন বিবরণী',
            text: 'নমুনা',
            html: '<p>নমুনা</p>'
        });
        assert.equal(result.id, 'gmail-message-id');
        assert.equal(requests.length, 2);
        assert.match(requests[0].url, /oauth2\.googleapis\.com\/token/);
        assert.equal(requests[1].options.headers.Authorization, 'Bearer test-access-token');
        assert.match(requests[1].url, /gmail\.googleapis\.com\/gmail\/v1\/users\/me\/messages\/send/);
        assert.match(getSafeGmailFailureMessage({ code: 'invalid_grant' }), /refresh token/);
    } finally {
        global.fetch = originalFetch;
        for (const key of envKeys) {
            if (originalEnv[key] === undefined) delete process.env[key];
            else process.env[key] = originalEnv[key];
        }
    }

    console.log('Gmail API tests passed: MIME encoding, header validation, OAuth token exchange, and HTTPS send.');
};

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
