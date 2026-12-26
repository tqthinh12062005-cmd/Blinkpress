'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const binding = require('@smartspectra/node-sdk');
const { Metrics } = require('@smartspectra/node-sdk/messages');
const { createSensor } = require('./sensor.cjs');
const { BlinkSwitch } = require('./input.js');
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
  const sensor = createSensor({ apiKey: 'unit-test-secret', living: hooks.living, emit: (e) => events.push(e) }, () => ({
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
    metrics: (data, ts) => listeners.metrics(Metrics.encode(data).finish(), ts),
    rhythms: () => events.filter((x) => x.type === 'rhythm'),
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

test('requires an explicit kOk and rejects delayed or repeated pre-validation samples', async () => {
  const f = fixture();
  await f.start();
  const t = 1800000000000000;
  const seen = { stable: true, detected: true, timestamp: t };
  f.listeners.processingStatus(P.kRunning);
  f.send([seen], t);
  assert.deepEqual(f.events, []);
  f.listeners.validationStatus(V.kOk, t + 100000, '');
  f.send([
    seen,
    { stable: true, detected: true, timestamp: t + 99999 },
    { stable: true, timestamp: t + 100000 },
  ], t + 110000);
  assert.deepEqual(f.samples(), [{ type: 'sample', at: t / 1000 + 100, closed: false }]);
  await f.stop();
});

test('decodes, orders and deduplicates stable samples including default false after validation', async () => {
  const f = fixture();
  await f.start();
  const t = 1800000000000000;
  f.listeners.validationStatus(V.kOk, t, '');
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
  f.listeners.validationStatus(V.kOk, 0, '');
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

test('unseen samples captured during invalid framing cannot choose a panel after recovery', async () => {
  const f = fixture();
  await f.start();
  const t = 1800000000000000;
  const validate = f.listeners.validationStatus;
  validate(V.kOk, t - 100000, '');
  validate(V.kMultipleFacesFound, t, 'Only one face');
  validate(V.kOk, t + 1100000, '');
  const stale = [false, true, false, true].map((detected, i) => ({
    timestamp: t + 50000 + i * 200000, stable: true, detected,
  }));
  f.send(stale, t + 1200000);
  assert.deepEqual(f.samples(), []);
  // Newer validation must not move the floor and starve delayed valid samples.
  validate(V.kOk, t + 1500000, '');
  f.send([...stale, { stable: true, timestamp: t + 1300000 }], t + 1600000);
  assert.deepEqual(f.samples(), [{ type: 'sample', at: t / 1000 + 1300, closed: false }]);
  await f.stop();
});

test('a kOk without a clock still permits fresh samples without reusing prior samples', async () => {
  const f = fixture();
  await f.start();
  f.listeners.validationStatus(V.kNoFaceFound, 0, '');
  f.send([{ stable: true, timestamp: 1000 }]);
  f.listeners.validationStatus(V.kOk, 0, '');
  f.send([{ stable: true, timestamp: 1000 }, { stable: true, timestamp: 2000 }]);
  assert.deepEqual(f.samples(), [{ type: 'sample', at: 2, closed: false }]);
  await f.stop();
});

test('synthetic SDK packets drive exactly three blink pairs through the production switch', async () => {
  const f = fixture();
  await f.start();
  const t = 1800000000000000;
  f.listeners.processingStatus(P.kRunning);
  f.listeners.validationStatus(V.kOk, t, '');
  for (let i = 0; i < 3; i++) {
    const base = t + i * 1800000;
    const batch = [false, true, false, true, false].map((detected, n) => ({
      stable: true, detected, timestamp: base + n * 200000,
    }));
    f.send(batch.slice(0, 3), base + 450000);
    f.send(batch.slice(2).reverse(), base + 850000);
  }
  const sw = new BlinkSwitch();
  const actions = f.samples().map(({ at, closed }) => sw.accept(at, closed));
  assert.equal(actions.length, 15);
  assert.deepEqual(actions.filter((a) => a !== 'none'), [
    'hold', 'choose', 'hold', 'choose', 'hold', 'choose',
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

const epoch = 1_800_000_000_000_000;
const reading = (value, us = 0, confidence = 82) =>
  ({ timestamp: epoch + us, stable: true, value, confidence });
const fullFrame = {
  breathing: { upperTrace: [reading(-0.25)], rate: [reading(15, 0, 45)] },
  cardio: { pulseRate: [reading(66, 0, 40)] },
  face: { blinking: [{ timestamp: epoch, detected: false, stable: true }] },
};

test('Living Comics requests exactly four metrics and keeps the four SDK fields separate', async () => {
  const f = fixture({ living: true });
  await f.start();
  const M = binding.MetricType;
  assert.deepEqual(f.calls[0].requestedMetrics,
    [M.BLINKING, M.CHEST_BREATHING, M.BREATHING_RATE, M.PULSE_RATE]);
  assert.equal(f.calls[0].enableTelemetry, false);
  assert.equal(f.calls[0].enableAccumulatedOutput, false);
  f.listeners.validationStatus(V.kOk, epoch, '');
  f.metrics(fullFrame, epoch);
  f.metrics(fullFrame, epoch + 15000);
  assert.deepEqual(f.samples(), [{ type: 'sample', closed: false, at: epoch / 1000 }]);
  assert.deepEqual(f.rhythms(), [
    { type: 'rhythm', kind: 'breath', value: -0.25, at: epoch / 1000 },
    { type: 'rhythm', kind: 'rate', value: 15, at: epoch / 1000 },
    { type: 'rhythm', kind: 'pulse', value: 66, at: epoch / 1000 },
  ]);
  await f.stop();
  f.metrics({ cardio: { pulseRate: [reading(80, 20000)] } }, epoch + 20000);
  assert.equal(f.rhythms().length, 3);
});

test('blink mode ignores all optional SDK payloads unless consent is the boolean true', async () => {
  for (const living of [undefined, null, false, 1, 'true']) {
    const f = fixture({ living });
    await f.start();
    assert.deepEqual(f.calls[0].requestedMetrics, [binding.MetricType.BLINKING]);
    f.listeners.validationStatus(V.kOk, epoch, '');
    f.metrics(fullFrame, epoch);
    assert.deepEqual(f.rhythms(), []);
    assert.equal(f.samples().length, 1);
    await f.stop();
  }
});

test('optional channels reject unstable, low confidence, invalid and absent measurements', async () => {
  const f = fixture({ living: true });
  await f.start();
  f.listeners.validationStatus(V.kOk, epoch, '');
  f.metrics({
    breathing: {
      upperTrace: [reading(NaN), { ...reading(1, 1000), stable: false }, reading(0, 2000)],
      lowerTrace: [reading(88, 3000)],
      rate: [reading(5, 0, 44), reading(-1, 1000), reading(0, 2000), reading(12, 3000, NaN)],
    },
    cardio: {
      pulseRate: [reading(80, 0, 39), reading(70, 1000, 101),
        { ...reading(76, 2000), stable: false }, reading(Infinity, 3000)],
      arterialPressureTrace: [reading(99, 4000)],
    },
  }, epoch + 5000);
  f.metrics({ breathing: {}, cardio: {} }, epoch + 7000);
  assert.deepEqual(f.rhythms(), [{ type: 'rhythm', kind: 'breath', value: 0, at: epoch / 1000 + 2 }]);
  assert.deepEqual(f.samples(), []);
  await f.stop();
});

test('each rhythm clock drops stale and future values, sorts a batch and never replays a broken view', async () => {
  const f = fixture({ living: true });
  await f.start();
  f.metrics(fullFrame, epoch);
  f.listeners.validationStatus(V.kOk, epoch + 1, '');
  f.listeners.validationStatus(V.kMultipleFacesFound, epoch + 2, '');
  f.metrics({ cardio: { pulseRate: [reading(80, 3000)] } }, epoch + 5000);
  f.listeners.validationStatus(V.kOk, epoch + 10000, '');
  f.metrics({ breathing: { upperTrace: [reading(1, 9500)] } }, epoch + 12000);
  f.metrics({
    breathing: { upperTrace: [reading(2, 11000), { value: 20, stable: true }] },
    cardio: { pulseRate: [reading(90, 13000), reading(91, 11000000)] },
  }, epoch + 10000000);
  assert.deepEqual(f.rhythms(), []);
  f.metrics({
    breathing: { upperTrace: [reading(0.5, 10000000), reading(0.25, 9900000), reading(1, 9900000)] },
    cardio: { pulseRate: [reading(74, 10000000)] },
  }, epoch + 10000000);
  f.metrics({ cardio: { pulseRate: [reading(81, 9970000)] } }, epoch + 10030000);
  assert.deepEqual(f.rhythms().map(e => [e.kind, e.value]), [
    ['breath', 0.25], ['breath', 0.5], ['pulse', 74],
  ]);
  assert.deepEqual(f.samples(), []);
  await f.stop();
});

test('missing permissions for optional metrics stop the sensor with a blink-only retry hint', async () => {
  const f = fixture({ living: true });
  await f.start();
  f.listeners.error(E.kMetricNotAuthorized, 'unit-test-secret');
  f.metrics(fullFrame, epoch);
  await f.stop();
  assert.deepEqual(f.events.map(x => x.type), ['error']);
  assert.match(f.events[0].message, /blink-only/);
  assert.doesNotMatch(JSON.stringify(f.events), /unit-test-secret/);
});
