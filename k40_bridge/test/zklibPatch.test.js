const test = require('node:test');
const assert = require('node:assert/strict');
const ZKLibTCP = require('node-zklib/zklibtcp');

test('propagates TCP response errors without dereferencing a null reply', async () => {
    const client = new ZKLibTCP('127.0.0.1', 4370, 1000);
    client.sessionId = 1;
    client.requestData = async () => {
        throw new Error('simulated device timeout');
    };

    await assert.rejects(
        client.readWithBuffer(Buffer.alloc(4)),
        /simulated device timeout/
    );
});
