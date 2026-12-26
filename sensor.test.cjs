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
    cameras = [],
    listeners = {};
  class Camera {
    constructor(options) {
      calls.push(options);
      this.index = cameras.length;
      this.callbacks = {};
      this.options = options;
      cameras.push(this);
    }
    on(name, cb) {
      this.callbacks[name] = listeners[name] = cb;
    }
    useCamera(selection, settings) {
      this.settings = settings;
      calls.push(selection);
    }
    async checkDeviceReadiness() {
      calls.push('check');
      return hooks.check?.(this.index) ?? {verdict:'ready'};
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
      await hooks.destroy?.(this.index);
    }
  }
  const sensor = createSensor({ apiKey: 'unit-test-secret', living: hooks.living, precheck: hooks.precheck, minimum: hooks.minimum, emit: (e) => events.push(e) }, () => ({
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
    cameras,
    calls,
    listeners,
    send,
    metrics: (data, ts) => listeners.metrics(Metrics.encode(data).finish(), ts),
    checks: () => events.filter((x) => x.type === 'check'),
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
  await new Promise((resolve) => setTimeout(resolve, 550));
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
    assert.deepEqual(f.checks(), []);
    assert.equal(f.samples().length, 1);
    await f.stop();
  }
});

test('motion checks are state changes per channel, with no raw measurements or clocks', async () => {
  const f = fixture({ living: true });
  await f.start();
  f.metrics({ breathing: {}, cardio: {} }, epoch);
  assert.deepEqual(f.checks(), []);
  const pulse = (measurement, packetUs) =>
    f.metrics({ cardio: { pulseRate: [measurement] } }, packetUs);
  pulse(reading(70), epoch);
  f.listeners.validationStatus(V.kOk, epoch + 1, '');
  pulse(reading(70, 1), undefined);
  pulse(reading(70, 2), NaN);
  pulse({ stable: true, value: 70, confidence: 95 }, epoch + 2);
  pulse(reading(70, 600000), epoch + 3);
  pulse(reading(70, 3), epoch + 9000000);
  const base = 9000000;
  for (const m of [
    reading(0, base), reading(70, base + 1, 101),
    { ...reading(70, base + 2, 33), stable: false }, reading(70, base + 3, 39),
    { ...reading(70, base + 4), stable: false },
    reading(70, base + 5), reading(72, base + 6),
    reading(0, base + 6), // A replay cannot replace the last verdict.
  ]) pulse(m, epoch + base + 10);
  assert.deepEqual(f.checks(),
    ['view', 'clock', 'late', 'invalid', 'weak', 'unstable', 'accepted']
      .map(state => ({ type: 'check', kind: 'pulse', state })));
  assert.deepEqual(f.rhythms().map(e => e.value), [70, 72]);
  assert.deepEqual(f.events.slice(-3).map(e => e.type), ['check', 'rhythm', 'rhythm']);
  f.metrics({ breathing: {
    upperTrace: [reading(0, base + 20)],
    rate: [reading(16, base + 20, 45)],
  } }, epoch + base + 20);
  assert.deepEqual(f.events.slice(-4).map(e => [e.kind, e.type]), [
    ['breath', 'check'], ['breath', 'rhythm'], ['rate', 'check'], ['rate', 'rhythm'],
  ]);
  const beforeStop = f.events.length;
  await f.stop();
  pulse(reading(0, base + 30), epoch + base + 30);
  assert.equal(f.events.length, beforeStop);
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

test('Living validation supplies framing advice only if a safe SDK hint is missing', async () => {
  const f = fixture({ living: true });
  await f.start();
  const validate = f.listeners.validationStatus;
  validate(V.kChestNotVisible, epoch, '  ');
  validate(V.kFrameRateTooLow, epoch + 1, null);
  validate(V.kFaceTooClose, epoch + 2, 'unit-test-secret');
  validate(V.kExcessiveMotion, epoch + 3);
  validate(V.kFaceTooClose, epoch + 4, '  Move away from the camera  ');
  validate(undefined, epoch + 5);
  assert.match(f.events[0].message, /chest/);
  assert.match(f.events[1].message, /close other/);
  assert.match(f.events[2].message, /Move back/);
  assert.match(f.events[3].message, /steady/);
  assert.equal(f.events[4].message, 'Move away from the camera');
  assert.equal(f.events[5].message, 'Center one face in steady light.');
  assert.ok(f.events.every(e => e.type === 'status' && e.ok === false));
  assert.doesNotMatch(JSON.stringify(f.events), /unit-test-secret/);
  await f.stop();

  const blink = fixture();
  await blink.start();
  blink.listeners.validationStatus(V.kChestNotVisible, epoch, '');
  assert.equal(blink.events[0].message, 'Center one face in steady light.');
  await blink.stop();
});

test('native error arriving 15 ms after processingStatus wins, terminal blocks input at once', async () => {
  const f = fixture({living:true});
  await f.start();
  f.listeners.processingStatus(P.kRunning);
  f.listeners.processingStatus(P.kError);
  f.listeners.validationStatus(V.kOk, epoch, '');
  f.metrics(fullFrame, epoch);
  await new Promise(r => setTimeout(r, 15));
  assert.deepEqual(f.events, []);
  f.listeners.error(E.kSustainedLowFrameRate,'unit-test-secret',true);
  await f.stop();
  assert.equal(f.events.length,1);
  assert.match(f.events[0].message,/^\[SDK-14 \/ RUN\] Frame rate stayed too low/);
  assert.doesNotMatch(JSON.stringify(f.events),/unit-test-secret/);
  assert.equal(f.calls.filter(x=>x==='start').length,1);
});

test('every declared 3.5.0 error maps to its own numeric diagnostic, unknown error details never escape', async () => {
  for (const code of [...Object.values(E).filter(v=>v!==0), 98765, 'unit-test-secret', null]) {
    const f = fixture({ start(){ throw Object.assign(Error('unit-test-secret'), {code}); } });
    await f.start();
    await f.stop();
    assert.equal(f.events.length,1);
    const expected = Object.values(E).includes(code) ? code : 'UNKNOWN';
    assert.ok(f.events[0].message.startsWith('[SDK-'+expected+' / START] '),JSON.stringify(f.events));
    assert.ok(f.events[0].message.length <= 180);
    assert.doesNotMatch(JSON.stringify(f.events),/unit-test-secret|98765/);
  }
});

test('status alone produces a distinct bounded fallback, stop cancels an outstanding timer', async () => {
  const f = fixture(), cancelled = fixture();
  await Promise.all([f.start(),cancelled.start()]);
  for(const x of [f,cancelled]) {
    x.listeners.processingStatus(P.kStarting);
    x.listeners.processingStatus(P.kError);
  }
  await cancelled.stop();
  await new Promise(r => setTimeout(r,550));
  assert.deepEqual(cancelled.events,[]);
  assert.equal(f.events.length,1);
  assert.match(f.events[0].message,/^\[STATUS-ERROR \/ START\]/);
  await f.stop();
});

test('readiness uses the configured camera before start, ignoring any samples during the check',async()=>{
  let release;
  const f=fixture({living:true, precheck:true, check:()=>new Promise(r=>{release=r;})});
  const starting=f.start();
  await new Promise(r=>setImmediate(r));
  f.listeners.validationStatus(V.kOk, epoch,'');
  f.metrics(fullFrame,epoch);
  assert.deepEqual(f.events,[{type:'device',state:'checking'}]);
  assert.deepEqual(f.calls.slice(1),[binding.CameraSelection.default,'check']);
  assert.equal(f.calls[0].enableTelemetry,false);
  release({verdict:'ready',reason:'unit-test-secret'});
  await starting;
  assert.deepEqual(f.calls.slice(2),['check','start']);
  assert.deepEqual(f.events,[{type:'device',state:'checking'},{type:'device',state:'ready'}]);
  await f.stop();
});

test('hard failures and unrecognized device checks prevent start without exposing a reason, raw SDK diagnostics or credentials', async()=>{
  for (const [verdict,reason,tag,tip] of [
    ['limited','capacity','LIMITED',/sustain/],
    ['blocked','desktop camera permission','BLOCKED / ACCESS',/permission/],
    ['blocked','authentication failed','BLOCKED / AUTH',/Presage key/],
    ['inconclusive','network unavailable','INCONCLUSIVE / NETWORK',/network/],
    ['inconclusive','camera permission required','INCONCLUSIVE / ACCESS',/permission/],
    ['inconclusive','authentication failed','INCONCLUSIVE / AUTH',/Presage key/],
    ['inconclusive','Camera unavailable','INCONCLUSIVE / INPUT',/webcam/],
    ['inconclusive','Cancelled','INCONCLUSIVE / BUSY',/previous session/],
    ['inconclusive','too slow','INCONCLUSIVE / LOAD',/busy apps/],
    ['unknown','unreported','UNKNOWN',/not established/],
    ['ready ','rejected','UNKNOWN',/not established/],
  ]) {
    const f=fixture({living:true,precheck:true,check:()=>({verdict,reason:reason+' unit-test-secret',diagnostics:'unit-test-secret'})});
    await f.start();
    await f.stop();
    assert.deepEqual(f.calls.slice(2),['check','destroy']);
    assert.deepEqual(f.events.map(e=>e.type),['device','error']);
    assert.ok(f.events[1].message.startsWith('[CHECK-'+tag+'] '));
    assert.match(f.events[1].message,tip);
    assert.ok(f.events[1].message.length <=180);
    assert.doesNotMatch(JSON.stringify(f.events),/unit-test-secret/);
  }
});

test('cancelling a pending check cannot start measurement or destroy an in-use SDK',async()=>{
  let release;
  const f=fixture({living:true,precheck:true,check:()=>new Promise(r=>{release=r;})});
  const starting=f.start();
  await new Promise(r=>setImmediate(r));
  const stopping=f.stop();
  await new Promise(r=>setImmediate(r));
  assert.equal(f.calls.at(-1),'check');
  release({verdict:'ready'});
  await Promise.all([starting,stopping]);
  assert.deepEqual(f.calls.slice(2),['check','destroy']);
  assert.deepEqual(f.events,[{type:'device',state:'checking'}]);
});

test('blink-only skips device probe and a rejected check is torn down without calling start',async()=>{
  const b=fixture({precheck:true,living:false});
  await b.start();
  await b.stop();
  assert.ok(!b.calls.includes('check'));
  const f=fixture({precheck:true,living:true,check(){throw Object.assign(Error('unit-test-secret'),{code:E.kInputUnavailable});}});
  await f.start();
  await f.stop();
  assert.deepEqual(f.calls.slice(2),['check','destroy']);
  assert.match(f.events[1].message,/^\[SDK-7 \/ CHECK\]/);
  assert.doesNotMatch(JSON.stringify(f.events),/unit-test-secret/);
});

test('plain inconclusive starts once with an explicit advisory, never providing its own live input',async()=>{
  for (const reason of ['',undefined,null,'Insufficient evidence','Not enough data to determine performance','unit-test-secret']) {
    const f=fixture({living:true,precheck:true,check:()=>({verdict:'inconclusive',reason,diagnostics:'unit-test-secret'})});
    await f.start();
    await f.start();
    assert.deepEqual(f.calls.slice(2),['check','start']);
    assert.deepEqual(f.events,[{type:'device',state:'checking'},{type:'device',state:'inconclusive'}]);
    assert.equal(f.calls[0].enableTelemetry,false);
    f.metrics(fullFrame,epoch); // No validation yet.
    assert.deepEqual(f.samples(),[]);
    assert.deepEqual(f.rhythms(),[]);
    await f.stop();
    assert.deepEqual(f.calls.slice(2),['check','start','stop','destroy']);
  }
});

test('indeterminate capacity cannot clear an SDK error, grant access, retry or release secrets', async()=>{
  for (const code of [E.kAuthenticationFailed,E.kInputUnavailable,E.kCreditExhausted,E.kMetricNotAuthorized,E.kSustainedLowFrameRate]) {
    const f=fixture({living:true,precheck:true,check:()=>({verdict:'inconclusive',reason:'Pending'})});
    await f.start();
    f.listeners.processingStatus(P.kRunning);
    f.listeners.processingStatus(P.kError);
    f.listeners.error(code,'unit-test-secret',true);
    f.listeners.validationStatus(V.kOk,epoch,'');
    f.metrics(fullFrame,epoch);
    await f.stop(); await f.start();
    assert.deepEqual(f.calls.slice(2),['check','start','stop','destroy']);
    assert.deepEqual(f.events.map(x=>x.type),['device','device','error']);
    assert.ok(f.events[2].message.startsWith('[SDK-'+code+' / RUN]'));
    assert.ok(!JSON.stringify(f.events).includes('unit-test-secret'));
  }
});

test('cancellation during an inconclusive device check never opens a session',async()=>{
  let release;
  const f=fixture({living:true,precheck:true,check:()=>new Promise(r=>{release=r;})});
  const work=f.start();
  await new Promise(r=>setImmediate(r));
  const closing=f.stop();
  release({verdict:'inconclusive',reason:'Insufficient evidence'});
  await Promise.all([work,closing]);
  assert.deepEqual(f.calls.slice(2),['check','destroy']);
  assert.deepEqual(f.events,[{type:'device',state:'checking'}]);
});

test('missing or malformed readiness verdict cannot accidentally enter live capture',async()=>{
  for (const response of [false,{},'inconclusive',{verdict:'unknown'},{verdict:'inconclusive',reason:{}}]) {
    const f=fixture({living:true,precheck:true,check:()=>response});
    await f.start();
    await f.stop();
    assert.deepEqual(f.calls.slice(2),['check','destroy']);
    assert.match(f.events.at(-1).message,/^\[CHECK-UNKNOWN\]/);
  }
});

const guided = {living:true,precheck:true};
const verdicts = (...states) => i => ({verdict:states[i], reason:'Test evidence'});
const limitedChecks = n => Array.from({length:5-n}, (_, i) => ({
  type:'device',state:'checking',...(i ? {inputs:4-i} : {})
}));
test('guided Living uses the lighter camera request on every workload, never changing manual or blink-only capture',async()=>{
  for (const opts of [guided, {living:true}, {living:false, precheck:true}]) {
    const f=fixture({...opts,minimum:2});
    await f.start();
    assert.equal(f.cameras.length,1);
    assert.deepEqual(f.cameras[0].settings, opts===guided ? {width:640,height:480,fps:30} : undefined);
    assert.equal(f.calls.filter(c=>c==='check').length,opts===guided ? 1 : 0);
    assert.equal(f.calls.filter(c=>c==='start').length,1);
    await f.stop();
  }
});

test('limited four-input check can select blink, breathing rate and pulse with no chest trace or retired callbacks', async()=>{
  const f=fixture({...guided,minimum:3,check:verdicts('limited','ready')});
  await f.start();
  assert.deepEqual(f.events,[...limitedChecks(3),{type:'device',state:'ready',inputs:3}]);
  assert.deepEqual(f.calls.filter(c=>typeof c==='string'),['check','destroy','check','start']);
  const M=binding.MetricType;
  assert.deepEqual(f.cameras.map(c=>c.options.requestedMetrics),[
    [M.BLINKING,M.CHEST_BREATHING,M.BREATHING_RATE,M.PULSE_RATE],
    [M.BLINKING,M.BREATHING_RATE,M.PULSE_RATE],
  ]);
  for (const c of f.cameras) {
    assert.deepEqual(c.settings,{width:640,height:480,fps:30});
    assert.equal(c.options.enableTelemetry,false);
    assert.equal(c.options.enableAccumulatedOutput,false);
  }
  const old=f.cameras[0].callbacks;
  old.validationStatus(V.kOk,epoch,'');
  old.metrics(Metrics.encode(fullFrame).finish(),epoch);
  old.processingStatus(P.kError);
  old.error(E.kConfigurationFailed,'unit-test-secret');
  assert.equal(f.events.length,3);
  f.listeners.validationStatus(V.kOk,epoch,'');
  f.metrics(fullFrame,epoch);
  assert.equal(f.samples().length,1);
  assert.deepEqual(f.checks().map(m=>m.kind),['rate','pulse']);
  assert.deepEqual(f.rhythms().map(m=>m.kind),['rate','pulse']);
  await f.stop();
  assert.deepEqual(f.calls.filter(c=>typeof c==='string'),['check','destroy','check','start','stop','destroy']);
});

test('the two-input alternative needs two limited checks and explicit permission, never forwarding unsolicited breathing data',async()=>{
  const f=fixture({...guided,minimum:2,check:verdicts('limited','limited','inconclusive')});
  await f.start();
  assert.deepEqual(f.calls.filter(c=>typeof c==='string'),['check','destroy','check','destroy','check','start']);
  assert.deepEqual(f.events,[...limitedChecks(2),{type:'device',state:'inconclusive',inputs:2}]);
  const M=binding.MetricType;
  assert.deepEqual(f.cameras[2].options.requestedMetrics,[M.BLINKING,M.PULSE_RATE]);
  assert.deepEqual(f.cameras[2].settings,{width:640,height:480,fps:30});
  f.listeners.validationStatus(V.kOk,epoch,'');
  f.metrics(fullFrame,epoch);
  assert.equal(f.samples().length,1);
  assert.deepEqual(f.checks().map(m=>m.kind),['pulse']);
  assert.deepEqual(f.rhythms().map(m=>m.kind),['pulse']);
  f.listeners.error(E.kSustainedLowFrameRate,'unit-test-secret',true);
  await f.stop();
  assert.equal(f.calls.filter(c=>c==='start').length,1);
  assert.equal(f.calls.filter(c=>c==='destroy').length,3);
  assert.match(f.events.at(-1).message,/SDK-14/);
});

test('only numeric authorized minima reduce the input set and a limited final check never starts',async()=>{
  for (const minimum of [undefined,'2',null,1,true,2.5,4,3,2]) {
    const floor=minimum===2||minimum===3 ? minimum : 4;
    const f=fixture({...guided,minimum,check:verdicts('limited','limited','limited')});
    await f.start();
    await f.stop();
    assert.deepEqual(f.events.slice(0,-1),limitedChecks(floor));
    assert.ok(f.events.at(-1).message.startsWith('[CHECK-LIMITED]'));
    assert.ok(f.events.at(-1).message.includes(floor+' inputs'));
    assert.ok(f.events.at(-1).message.length<=180);
    assert.equal(f.cameras.length,5-floor);
    assert.equal(f.calls.filter(c=>c==='destroy').length,5-floor);
    assert.ok(!f.calls.includes('start'));
  }
});

test('permission, network or unknown verdicts never reduce the workload, nor do failures after start',async()=>{
  for (const verdict of ['blocked','missing','inconclusive']) {
    const f=fixture({...guided,minimum:2,check:()=>({verdict,reason:'network unavailable'})});
    await f.start(); await f.stop();
    assert.equal(f.cameras.length,1);
    assert.deepEqual(f.calls.slice(2),['check','destroy']);
  }
  const f=fixture({...guided,minimum:2,check:verdicts('ready')});
  await f.start();
  f.listeners.error(E.kSustainedLowFrameRate,'unit-test-secret',true);
  await f.stop();
  assert.equal(f.cameras.length,1);
  assert.deepEqual(f.calls.slice(2),['check','start','stop','destroy']);
});

test('cancelling during an asynchronous handoff waits for cleanup and prevents the next camera instance',async()=>{
  let release;
  const f=fixture({...guided,minimum:2,check:verdicts('limited'),destroy:()=>new Promise(r=>{release=r;})});
  const starting=f.start();
  await new Promise(r=>setImmediate(r));
  assert.deepEqual(f.calls.slice(2),['check','destroy']);
  f.cameras[0].callbacks.error(E.kInputUnavailable,'unit-test-secret');
  let done=false;
  const closing=f.stop().then(()=>done=true);
  await new Promise(r=>setImmediate(r));
  assert.equal(done,false);
  release();
  await Promise.all([starting,closing]);
  assert.equal(done,true);
  assert.deepEqual(f.events,limitedChecks(4));
  assert.deepEqual(f.calls.slice(2),['check','destroy']);
});

test('failed handoff is not retried and a cancelled second check cannot start a reduced measurement',async()=>{
  const broken=fixture({...guided,minimum:2,check:verdicts('limited'),destroy:()=>{throw Error('unit-test-secret');}});
  await broken.start(); await broken.stop();
  assert.deepEqual(broken.calls.slice(2),['check','destroy']);
  assert.deepEqual(broken.events.map(e=>e.type),['device','error']);
  assert.doesNotMatch(JSON.stringify(broken.events),/unit-test-secret/);
  let release;
  const f=fixture({...guided,minimum:2,check:i=>i===0?{verdict:'limited'}:new Promise(r=>{release=r;})});
  const starting=f.start();
  await new Promise(r=>setImmediate(r));
  const closing=f.stop();
  release({verdict:'ready'});
  await Promise.all([starting,closing]);
  assert.deepEqual(f.events,limitedChecks(3));
  assert.deepEqual(f.calls.filter(c=>typeof c==='string'),['check','destroy','check','destroy']);
});
