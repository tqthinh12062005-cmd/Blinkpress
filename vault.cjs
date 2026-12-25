'use strict';
// This app uses a single named entry in the current OS user's credential
// store. There is no file, browser or plaintext fallback.
const service = 'Blinkpress.SmartSpectra';
const account = 'local-recorder-v1';

function credentialStore(load = () => require('@napi-rs/keyring')) {
  const entry = () => {
    const { AsyncEntry } = load();
    return new AsyncEntry(service, account, { linux: { store: 'secret-service' } });
  };
  return {
    read: () => entry().getPassword(AbortSignal.timeout(9000)),
    save: (key) => entry().setPassword(key, AbortSignal.timeout(12000)),
    forget: () => entry().deleteCredential(AbortSignal.timeout(12000)),
  };
}

// Serialize writes and deletion. A late save must never undo a Forget action.
function remembered(raw) {
  let pending = Promise.resolve();
  const serial = (fn) => {
    const next = pending.then(fn);
    pending = next.catch(() => {});
    return next;
  };
  const valid = require('./connect.cjs').validKey;
  const read = async () => {
    const value = await raw.read();
    if (value == null) return null;
    if (!valid(value)) throw Error('Unreadable app entry');
    return value.trim();
  };
  return {
    state: () => serial(async () => {
      try { return (await read()) ? 'saved' : 'empty'; }
      catch { return 'unavailable'; }
    }),
    read: () => serial(read),
    save: (key) => serial(async () => {
      if (!valid(key)) return false;
      // Do not replace a different saved account. Forget it first.
      try {
        const old = await read();
        if (old && old !== key) return false;
        if (!old) await raw.save(key);
        return (await read()) === key;
      } catch { return false; }
    }),
    forget: () => serial(async () => {
      try {
        await raw.forget();
        return (await read()) === null;
      } catch { return false; }
    }),
  };
}
module.exports = { credentialStore, remembered };
