const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const StateStore = require('../src/stateStore');

test('persists and reloads acknowledged keys atomically', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ardm-k40-'));
    const file = path.join(directory, 'state.json');
    const first = new StateStore(file);
    first.markSynced(['12|2026-11-30 14:41:22']);

    const second = new StateStore(file);
    assert.equal(second.has('12|2026-11-30 14:41:22'), true);
});
