'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const binding = require('@smartspectra/node-sdk');
const { Metrics } = require('@smartspectra/node-sdk/messages');
const { createSensor } = require('./sensor.cjs');
const { ValidationCode: V, ProcessingStatus: P, SmartSpectraErrorCode: E } = binding;

// The SDK's real codec and constants, with no SDK session, camera or API calls.
function fixture(hooks = {}) {
  const events = [],
    calls = [],
    listeners = {};
  class Camera {
    constructor(options) {
      calls.push(options);
    }
    on(name, cb) {
      listeners[name] = cb;
    }
    useCamera(selection) {
      calls.push(selection);
    }
    start() {
      calls.push('start');
      hooks.start?.();
    }
    async stopAsync() {
      calls.push('stop');
      await hooks.stop?.();
    }
    async destroy() {
      calls.push('destroy');
    }
  }
  const sensor = createSensor({ apiKey: 'unit-test-secret', emit: (e) => events.push(e) }, () => ({
    ...binding,
    SmartSpectraSDK: Camera,
  }));
  function send(blinking, ts) {
    const bytes = Metrics.encode({ face: { blinking } }).finish();
    listeners.metrics(bytes, ts);
  }
  return {
    ...sensor,
    events,
    calls,
    listeners,
    send,
    samples: () => events.filter((x) => x.type === 'sample'),
  };
}

test('requests only blinking, never starts twice, and drains before destroy', async () => {
  let release;
  const f = fixture({
    stop: () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  });
  assert.deepEqual(f.calls, []);
  await f.start();
  await f.start();
  assert.deepEqual(f.calls, [
    {
      apiKey: 'unit-test-secret',
      requestedMetrics: [binding.MetricType.BLINKING],
      logLevel: binding.SmartSpectraLogLevel.kNone,
      enableTelemetry: false,
      enableAccumulatedOutput: false,
    },
    binding.CameraSelection.default,
    'start',
  ]);
  assert.deepEqual(Object.keys(f.listeners).sort(), [
    'error',
    'metrics',
    'processingStatus',
    'validationStatus',
  ]);
  const draining = f.stop();
  const again = f.stop();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(f.calls.at(-1), 'stop');
  f.listeners.validationStatus(V.kOk, 100, '');
  f.send([{ stable: true, detected: true }], 100);
  f.listeners.error(E.kInputUnavailable, 'late');
  release();
  await Promise.all([draining, again]);
  await f.start(); // A fresh grant needs a new instance.
  assert.deepEqual(f.events, []);
  assert.deepEqual(f.calls.slice(3), ['stop', 'destroy']);
});

test('decodes, orders and deduplicates stable samples including default false before validation', async () => {
  const f = fixture();
  await f.start();
  const t = 1800000000000000;
  const batch = [
    { stable: true, detected: true, timestamp: t + 33333 },
    { stable: true, timestamp: t },
    { stable: true, detected: false, timestamp: t + 99000 },
  ];
  f.send(batch, t + 100000);
  f.send(batch, t + 200000);
  f.send([], t + 300000);
  assert.deepEqual(f.samples(), [
    { type: 'sample', closed: false, at: t / 1000 },
    { type: 'sample', closed: true, at: (t + 33333) / 1000 },
    { type: 'sample', closed: false, at: (t + 99000) / 1000 },
  ]);
  assert.deepEqual(
    f.events.map((e) => e.type),
    ['status', 'sample', 'sample', 'sample'],
  );
  await f.stop();
});

test('falls back to a fresh packet timestamp only once, never to invented timing', async () => {
  const f = fixture();
  await f.start();
  const unknown = [{ stable: true }, { stable: true, detected: true }];
  f.send(unknown);
  f.send(unknown, 0);
  f.send(unknown, NaN);
  f.send(unknown, 210000);
  f.send(unknown, 210000);
  f.send(unknown, 209999);
  f.send([{ stable: true }], 220000);
  assert.deepEqual(f.samples(), [
    { type: 'sample', at: 210, closed: true },
    { type: 'sample', at: 220, closed: false },
  ]);
  await f.stop();
});

test('invalid framing, stale validation and unstable detections cannot pass the gate', async () => {
  const f = fixture();
  await f.start();
  const validate = f.listeners.validationStatus;
  validate(V.kMultipleFacesFound, 900, 'Only one face');
  validate(V.kMultipleFacesFound, 950, 'Only one face');
  validate(V.kOk, 800, '');
  f.send([{ timestamp: 1000, stable: true, detected: true }]);
  validate(V.kOk, 1100, '');
  f.send([{ timestamp: 1000, stable: true, detected: true }]);
  f.send([{ timestamp: 2000, stable: false, detected: true }]);
  validate(V.kOk, 2200, '');
  f.send([{ timestamp: 3000, stable: true }]);
  assert.deepEqual(f.samples(), [{ type: 'sample', at: 3, closed: false }]);
  assert.equal(f.events[0].message, 'Only one face');
  assert.deepEqual(
    f.events.filter((e) => e.type === 'status').map((e) => e.ok),
    [false, true, false, true],
  );
  await f.stop();
});

test('startup failure is sanitized and still tears down despite stop failure', async () => {
  const f = fixture({
    start() {
      throw Object.assign(new Error('unit-test-secret'), { code: E.kAuthenticationFailed });
    },
    stop() {
      throw new Error('unit-test-secret');
    },
  });
  await f.start();
  await f.stop();
  assert.deepEqual(f.calls.slice(3), ['stop', 'destroy']);
  assert.equal(f.events.length, 1);
  assert.equal(f.events[0].type, 'error');
  assert.match(f.events[0].message, /authentication/);
  assert.doesNotMatch(JSON.stringify(f.events), /unit-test-secret/);
});

test('typed errors take priority over generic status; no secret or late sample leaks', async () => {
  const f = fixture();
  await f.start();
  f.listeners.validationStatus(V.kNoFaceFound, 1, 'unit-test-secret');
  f.listeners.processingStatus(P.kError);
  f.listeners.error(E.kInputUnavailable, 'unit-test-secret');
  f.listeners.error(E.kInputUnavailable, 'duplicate');
  f.send([{ stable: true, detected: true }], 100);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(
    f.events.map((e) => e.type),
    ['status', 'error'],
  );
  assert.match(f.events.at(-1).message, /camera permission/i);
  assert.doesNotMatch(JSON.stringify(f.events), /unit-test-secret/);
  assert.equal(f.calls.at(-1), 'destroy');
});

test('malformed messages close the sensor safely', async () => {
  const f = fixture();
  await f.start();
  f.listeners.metrics(Buffer.from([0x22, 0x02, 0x80]), 123);
  await f.stop();
  assert.equal(f.events[0].type, 'error');
  assert.match(f.events[0].message, /decode/);
  assert.deepEqual(f.calls.slice(3), ['stop', 'destroy']);
});

test('unplanned camera shutdown blocks queued events even without an explicit error', async () => {
  const f = fixture();
  await f.start();
  f.listeners.processingStatus(P.kIdle); // initialization
  f.listeners.processingStatus(P.kRunning);
  f.listeners.processingStatus(P.kIdle);
  f.listeners.validationStatus(V.kOk, 10, '');
  f.send([{ stable: true, detected: true }], 200);
  await new Promise((resolve) => setImmediate(resolve));
  await f.stop();
  assert.deepEqual(
    f.events.map((e) => e.type),
    ['error'],
  );
  assert.deepEqual(f.calls.slice(3), ['stop', 'destroy']);
});

test('no key and a missing binding both fail closed without starting a camera', async () => {
  const events = [];
  let loads = 0;
  for (const apiKey of ['  ', 'unit-test-secret']) {
    const f = createSensor({ apiKey, emit: (event) => events.push(event) }, () => {
      loads++;
      throw new Error(apiKey);
    });
    await f.start();
    await f.stop();
  }
  assert.equal(loads, 1);
  assert.deepEqual(
    events.map((x) => x.type),
    ['error', 'error'],
  );
  assert.doesNotMatch(JSON.stringify(events), /unit-test-secret/);
});
