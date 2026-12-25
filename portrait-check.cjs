'use strict';
// Offline contract test only. No camera, account, live detection or network.
// The input is a fixed MediaPipe trace from a fictional portrait. This checks the
// SmartSpectra protobuf format and Blinkpress logic, not Presage detection.
// Run from the repository root after npm ci --ignore-scripts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const sdk = require('@smartspectra/node-sdk');
const { Metrics } = require('@smartspectra/node-sdk/messages');
const { createSensor } = require('./sensor.cjs');
const { BlinkSwitch } = require('./input.js');

function readFixture() {
  assert.equal(process.argv.length, 2, 'Only the bundled portrait-trace.json is supported.');
  const file = path.join(__dirname, 'portrait-trace.json');
  const stat = fs.lstatSync(file);
  assert(stat.isFile() && stat.size < 1024 * 1024, 'Expected a small regular JSON file.');
  const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert(Array.isArray(rows) && rows.length > 0, 'Expected an array of frames.');
  for (const [i, row] of rows.entries()) {
    assert(row && typeof row === 'object' && !Array.isArray(row) &&
      Object.keys(row).length === 2 && row.at === 1000 + 40 * i &&
      typeof row.closed === 'boolean', 'Malformed frame or timestamp at index ' + i);
    // Each true bin is a single pulse when the animated eyes reopen.
    if (row.closed) assert(i > 0 && !rows[i - 1].closed, 'Expected a low baseline before each pulse.');
  }
  return rows;
}

async function check() {
  const rows = readFixture();
  const events = [], received = [];
  const input = new BlinkSwitch();
  // Inject a callback harness through the same test seam as sensor.test.cjs.
  // Only the codec and constants come from the installed SmartSpectra SDK.
  const callbacks = new EventEmitter();
  class FixtureSource {
    on(name, fn) { callbacks.on(name, fn); }
    useCamera() {} // Intentionally inert. Never instantiate a native session.
    start() {}
    async stopAsync() {}
    async destroy() { callbacks.removeAllListeners(); }
  }
  const sensor = createSensor({
    apiKey: 'OFFLINE-TEST-PLACEHOLDER',
    emit(event) {
      if (event.type === 'error') throw new Error('Adapter rejected the fixture.');
      if (event.type !== 'sample') return;
      const { at, closed } = event;
      received.push({ at, closed });
      const action = input.accept(at, closed);
      if (action !== 'none') events.push({ at, action });
    },
  }, () => ({ ...sdk, SmartSpectraSDK: FixtureSource }));
  try {
    await sensor.start();
    // Validation and stability are test assumptions, not observations.
    callbacks.emit('validationStatus', sdk.ValidationCode.kOk, rows[0].at * 1000, '');
    for (const { at, closed } of rows) {
      const timestamp = at * 1000; // Fixture ms to protobuf microseconds.
      const blinking = [{ timestamp, stable: true, detected: closed }];
      const bytes = Metrics.encode({ face: { blinking } }).finish();
      // The production adapter decodes these bytes with the SDK's decodeMetrics.
      callbacks.emit('metrics', bytes, timestamp);
    }
  } finally {
    await sensor.stop();
  }
  assert.deepEqual(received, rows, 'Every frame must survive encoding and decoding.');
  const pulseMs = rows.filter(row => row.closed).map(row => row.at);
  assert.equal(pulseMs.length, 6, 'Expected exactly six isolated synthetic pulses.');
  assert.deepEqual(events, pulseMs.map((at, i) => ({ at, action: i % 2 ? 'choose' : 'hold' })),
    'Expected three hold/choose pairs with no dropped or extra actions.');
  const times = action => events.filter(e => e.action === action).map(e => e.at);
  return {
    source: 'MediaPipe on a fictional portrait, fixed synthetic fixture',
    check: 'SmartSpectra protobuf codec and Blinkpress adapter + switch',
    cameraUsed: false, liveSmartSpectraDetection: false,
    sampleCount: received.length, pulseMs, holdMs: times('hold'), chooseMs: times('choose'),
  };
}

check().then(result => console.log(JSON.stringify(result, null, 2))).catch(error => {
  console.error('Offline fixture check failed. ' + error.message.slice(0, 260));
  process.exitCode = 1;
});
