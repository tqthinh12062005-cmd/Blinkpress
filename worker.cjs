'use strict';
// One private process per consenting session. No key in argv, no native logs forwarded.
const { createSensor } = require('./sensor.cjs');
let sensor,
  ending = false;
function send(event) {
  if (process.connected && !ending)
    process.send(event, (err) => {
      if (err) shutdown();
    });
}
async function shutdown() {
  if (ending) return;
  ending = true;
  setTimeout(() => process.exit(1), 2500).unref();
  try {
    await sensor?.stop();
  } finally {
    process.exit(0);
  }
}
function failure() {
  send({ type: 'error', message: 'The camera session failed. Check SDK setup and camera access.' });
  setImmediate(shutdown);
}
process.on('disconnect', shutdown);
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('uncaughtException', failure);
process.on('unhandledRejection', failure);
process.on('message', async (msg) => {
  if (msg.type === 'stop') return shutdown();
  if (msg.type !== 'start' || ending || sensor) return;
  sensor = createSensor({ apiKey: msg.key, living: msg.living === true, precheck: msg.precheck === true, minimum: msg.minimum, emit: send });
  msg.key = '';
  await sensor.start();
});
