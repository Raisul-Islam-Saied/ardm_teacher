const test = require('node:test');
const assert = require('node:assert/strict');
const { formatDateTime } = require('../src/dateUtils');

test('formats UTC timestamp in Asia/Dhaka', () => {
    const result = formatDateTime('2026-11-30T08:41:22.000Z', 'Asia/Dhaka');
    assert.equal(result, '2026-11-30 14:41:22');
});

test('rejects invalid dates', () => {
    assert.equal(formatDateTime('not-a-date', 'Asia/Dhaka'), null);
});
