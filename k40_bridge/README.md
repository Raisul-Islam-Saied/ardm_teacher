# ARDM K40 Bridge

এই bridge ZKTeco K40-এর TCP API পড়ার জন্য স্থানীয় Windows PC-তে চলে। এটি HTTPS backend-এ একই payload পাঠায়। K40-কে ADMS সামর্থ্য দিতে হয় না।

## Quick start

1. Node.js 18 বা নতুন install করুন।
2. `.env.example`-কে `.env` নামে copy করুন।
3. `DEVICE_IP`, `SERVER_URL`, এবং কমপক্ষে 32-character দৈর্ঘ্যের `K40_BRIDGE_SECRET` সেট করুন।
4. Backend-এর environment-এ একই `K40_BRIDGE_SECRET` সেট করুন।
5. Bridge folder-এ চালান:

```bat
npm install
npm start
```

### One-click daily sync on Windows

Double-click `SYNC-K40.bat`. It reads device logs once, sends all batches, saves acknowledged keys, and stops. The window waits at the end so you can review the result; press any key to close it.

### Live sync on Windows

Double-click `LIVE-K40.bat` to poll the device continuously at the configured interval. Keep the window open; press `Ctrl+C` to stop. Use this instead of `SYNC-K40.bat` when you want ongoing sync. Do not run both bridge modes at once.

GitHub backup is manual and separate from sync. Whenever you want, double-click `PUSH-K40-BACKUP.bat` to push `data/synced-state.json` to the private repository `Raisul-Islam-Saied/attendence_bridge`. Install GitHub CLI (`gh`), run `gh auth login` once, and make sure you have access to that private repository. The script verifies that GitHub reports the repository as private before uploading, pulls the latest backup first, then commits and pushes the state file. It never uploads `.env` or logs. If GitHub is unreachable or backup fails, the local state remains saved.

The state file contains device IDs and punch timestamps, so grant repository access only to trusted accounts. To restore on another computer, clone/download the private backup repository and copy its `data/synced-state.json` into this bridge folder's `data` directory before running a sync.

If `SERVER_URL` is `127.0.0.1`, the backend must already be running on the same computer. With a Render URL, no local backend startup is needed. Unresolved K40 IDs or network/server errors are reported in the window; fix the issue and run the file again.

Windows PC reboot-এর পর auto-start পেতে:

```bat
install-windows.bat
```

## Security

- প্রতিটি push HMAC-SHA256 signed।
- Timestamp 5 মিনিটের বেশি পুরোনো হলে server reject করবে।
- Server shared secret ছাড়া reject করবে।
- Device এবং bridge Server URL-এ TLS/HTTPS ব্যবহার করুন।
- Secret file বা git repository-তে commit করবেন না।

## Reliability

- Unsent logs 200 লাইনের batch-এ পাঠায়।
- HTTP timeout এবং exponential retry আছে।
- K40 পড়ার transient timeout হলে bounded retry আছে।
- State file atomic rename দিয়ে লেখা হয়।
- Server individual punch acknowledgement ছাড়া state-এ mark করবে না।
- Duplicate acknowledgement server ইদempotently process করে।

## Files

- `.env`: configuration
- `data/synced-state.json`: confirmed keys
- `logs/bridge.log`: operational log
- `127.0.0.1:<HEALTH_PORT>`: optional health endpoint
