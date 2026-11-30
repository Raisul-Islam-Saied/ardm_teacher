const test = require('node:test');
const assert = require('node:assert/strict');
const { loadConfig } = require('../src/config');

test('requires the server URL and a strong bridge secret', () => {
    assert.throws(
        () => loadConfig({ SERVER_URL: 'http://localhost:5000/iclock/cdata', DEVICE_IP: '192.168.1.101', K40_BRIDGE_SECRET: 'short' }),
        /at least 32/
    );
});

test('loads safe defaults', () => {
    const config = loadConfig({
        SERVER_URL: 'http://127.0.0.1:5000/iclock/cdata',
        DEVICE_IP: '192.168.1.101',
        K40_BRIDGE_SECRET: 'a'.repeat(32)
    });
    assert.equal(config.devicePort, 4370);
    assert.equal(config.pollIntervalMs, 5000);
    assert.equal(config.batchSize, 200);
    assert.equal(config.timezone, 'Asia/Dhaka');
});
