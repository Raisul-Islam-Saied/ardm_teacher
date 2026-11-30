const test = require('node:test');
const assert = require('node:assert/strict');
const { readDeviceLogsWithRetry } = require('../src/device');

test('retries a transient device read failure and succeeds', async () => {
    const config = { deviceReadRetries: 2, deviceReadRetryDelayMs: 1 };
    const warnings = [];
    let calls = 0;
    const rows = await readDeviceLogsWithRetry(
        config,
        { warn: (...args) => warnings.push(args) },
        async () => {
            calls++;
            if (calls === 1) throw new Error('device timeout');
            return [{ pin: '1' }];
        },
        async () => {}
    );

    assert.equal(calls, 2);
    assert.equal(warnings.length, 1);
    assert.deepEqual(rows, [{ pin: '1' }]);
});

test('reports the final device read failure after retry limit', async () => {
    const config = { deviceReadRetries: 1, deviceReadRetryDelayMs: 1 };
    let calls = 0;
    await assert.rejects(
        readDeviceLogsWithRetry(
            config,
            { warn: () => {} },
            async () => {
                calls++;
                throw new Error('device timeout');
            },
            async () => {}
        ),
        /device timeout/
    );
    assert.equal(calls, 2);
});
