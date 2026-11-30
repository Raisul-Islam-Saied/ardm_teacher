const assert = require('node:assert/strict');
const { parseBiometricPunchTime } = require('./src/services/attendance.service');

const deviceTime = parseBiometricPunchTime('2026-11-28 09:33:33');
assert.equal(deviceTime.isValid(), true);
assert.equal(deviceTime.format('YYYY-MM-DD HH:mm:ss'), '2026-11-28 09:33:33');
assert.equal(deviceTime.format('Z'), '+06:00');

const utcTime = parseBiometricPunchTime('2026-11-28T03:33:33.000Z');
assert.equal(utcTime.isValid(), true);
assert.equal(utcTime.format('YYYY-MM-DD HH:mm:ss'), '2026-11-28 09:33:33');

const invalidTime = parseBiometricPunchTime('not-a-date');
assert.equal(invalidTime.isValid(), false);

console.log('Biometric attendance timestamp parsing tests passed.');
