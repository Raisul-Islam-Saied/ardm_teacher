const assert = require('node:assert/strict');
const { isPermanentGmailFailure } = require('./src/jobs/emailOutbox.job');

assert.equal(isPermanentGmailFailure({ responseCode: 400, code: 'BAD_REQUEST' }), true);
assert.equal(isPermanentGmailFailure({ responseCode: 401, code: 'UNAUTHENTICATED' }), false);
assert.equal(isPermanentGmailFailure({ responseCode: 403, code: 'PERMISSION_DENIED' }), false);
assert.equal(isPermanentGmailFailure({ responseCode: 429, code: 'RATE_LIMIT_EXCEEDED' }), false);
assert.equal(isPermanentGmailFailure({ responseCode: 500, code: 'INTERNAL' }), false);
assert.equal(isPermanentGmailFailure({ responseCode: 400, code: 'invalid_grant' }), false);
assert.equal(isPermanentGmailFailure({ code: 'GMAIL_API_TIMEOUT' }), false);

console.log('Email outbox retry tests passed: temporary and fixable provider failures stay queued.');
