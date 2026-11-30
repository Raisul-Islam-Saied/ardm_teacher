const fs = require('fs');
const path = require('path');

class StateStore {
    constructor(filePath) {
        this.filePath = path.resolve(filePath);
        this.data = {
            version: 2,
            syncedKeys: [],
            lastPollAt: null,
            lastSuccessfulPushAt: null,
            lastError: null
        };
        this.load();
    }

    load() {
        fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
        if (!fs.existsSync(this.filePath)) return;

        try {
            const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
            if (!parsed || typeof parsed !== 'object') throw new Error('Invalid state root');
            const keys = Array.isArray(parsed.syncedKeys)
                ? parsed.syncedKeys
                : (Array.isArray(parsed) ? parsed : []);
            this.data = {
                version: 2,
                syncedKeys: [...new Set(keys.filter((key) => typeof key === 'string'))],
                lastPollAt: parsed.lastPollAt || null,
                lastSuccessfulPushAt: parsed.lastSuccessfulPushAt || null,
                lastError: parsed.lastError || null
            };
        } catch (error) {
            const backupPath = `${this.filePath}.corrupt-${Date.now()}`;
            fs.copyFileSync(this.filePath, backupPath);
            this.data.syncedKeys = [];
        }
    }

    save() {
        const tempPath = `${this.filePath}.tmp-${process.pid}-${Date.now()}`;
        fs.writeFileSync(tempPath, `${JSON.stringify(this.data, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
        fs.renameSync(tempPath, this.filePath);
    }

    has(key) {
        return this.data.syncedKeys.includes(key);
    }

    markSynced(keys) {
        this.data.syncedKeys = [...new Set([...this.data.syncedKeys, ...keys])];
        this.data.lastSuccessfulPushAt = new Date().toISOString();
        this.save();
    }

    setLastPoll(error = null) {
        this.data.lastPollAt = new Date().toISOString();
        this.data.lastError = error;
        this.save();
    }
}

module.exports = StateStore;
