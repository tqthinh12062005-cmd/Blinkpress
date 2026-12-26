'use strict';

// Real loopback HTTP, disposable port, fake worker. No live SDK session or device access.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { EventEmitter, once } = require('node:events');
const { createServer } = require('./server.cjs');

const key = 'test-key-never-return';
const grant = { consent: true, key: '  ' + key + '  ' };

class Stub extends EventEmitter {
  connected = true;
  messages = [];
  send(message, done) {
    this.messages.push(message);
    if (message.type === 'stop') this.emit('stopping');
    done();
  }
  close() {
    if (!this.connected) return;
    this.connected = false;
    this.emit('close');
  }
  kill() {
    this.close();
  }
}

async function studio(t, options = {}) {
  const workers = [];
  const server = createServer(() => {
    const worker = new Stub();
    workers.push(worker);
    return worker;
  }, options);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    server.endSession();
    for (const worker of workers) worker.close();
    const closed = new Promise((resolve) => server.close(resolve));
    server.closeAllConnections();
    await closed;
  });
  const port = server.address().port;
  const origin = 'http://127.0.0.1:' + port;
  function request(path, body, headers) {
    return new Promise((resolve, reject) => {
      const post = body !== undefined;
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port,
          path,
          method: post ? 'POST' : 'GET',
          agent: false,
          headers: {
            ...(post ? { Origin: origin, 'Content-Type': 'application/json' } : {}),
            ...headers,
          },
        },
        resolve,
      );
      req.on('error', reject);
      req.setTimeout(4500, () => req.destroy(new Error('Local response timed out')));
      req.end(typeof body === 'string' ? body : JSON.stringify(body));
    });
  }
  async function expect(path, code, body, headers) {
    const response = await request(path, body, headers);
    assert.equal(response.statusCode, code, path);
    assert.equal(response.headers['cache-control'], 'no-store');
    let text = '';
    for await (const chunk of response) text += chunk;
    assert.ok(!text.includes(key) && !JSON.stringify(response.headers).includes(key));
    return { headers: response.headers, text };
  }
  async function capture(options = {}) {
    const stream = await request('/capture', { ...grant, ...options });
    assert.equal(stream.statusCode, 200);
    assert.match(stream.headers['content-type'], /^application\/x-ndjson/);
    assert.equal(stream.headers['cache-control'], 'no-store');
    assert.ok(!JSON.stringify(stream.headers).includes(key));
    stream.setEncoding('utf8');
    const chunks = stream[Symbol.asyncIterator]();
    const initial = (await chunks.next()).value;
    assert.ok(!initial.includes(key));
    const event = JSON.parse(initial);
    assert.equal(event.type, 'session');
    assert.ok(typeof event.id === 'string' && event.id.length > 0);
    assert.deepEqual(Object.keys(event).sort(), ['id', 'type']);
    async function readRest() {
      let text = '';
      for await (const chunk of chunks) text += chunk;
      assert.ok(!text.includes(key));
      return text.trim()
        ? text
            .trim()
            .split('\n')
            .map((line) => JSON.parse(line))
        : [];
    }
    return { stream, id: event.id, worker: workers.at(-1), readRest };
  }
  return { expect, capture, workers };
}

test('serves only public app assets and restricts browser camera, framing and caching', async (t) => {
  const { expect, workers } = await studio(t);
  const { headers, text } = await expect('/art.js', 200);
  assert.ok(text.length > 0);
  assert.match(headers['content-type'], /^application\/javascript/);
  assert.match(headers['content-security-policy'], /frame-ancestors 'none'/);
  assert.match(headers['permissions-policy'], /camera=\(\)/);
  assert.equal(headers['x-content-type-options'], 'nosniff');
  for (const path of ['/server.cjs', '/sensor.cjs', '/node_modules/', '/package.json', '/capture']) {
    await expect(path, 404);
  }
  assert.equal(workers.length, 0);
});

test('only an exact local host and origin with JSON can request capture', async (t) => {
  const { expect, workers } = await studio(t);
  await expect('/art.js', 403, undefined, { Host: 'example.invalid' });
  await expect('/capture', 403, grant, { Host: 'example.invalid' });
  await expect('/capture', 403, grant, { Origin: 'https://example.invalid' });
  await expect('/capture', 403, grant, { Origin: 'null' });
  await expect('/capture', 403, grant, { 'Content-Type': 'text/plain' });
  assert.equal(workers.length, 0);
});

test('requires explicit boolean consent and a non-empty key before creating a worker', async (t) => {
  const { expect, workers } = await studio(t);
  for (const bad of [
    null,
    {},
    { key },
    { consent: 'true', key },
    { consent: false, key },
    { consent: true },
    { consent: true, key: 42 },
    { consent: true, key: '  ' },
    '{',
  ]) {
    await expect('/capture', 400, bad);
  }
  await expect('/capture', 413, { ...grant, extra: 'x'.repeat(4096) });
  assert.equal(workers.length, 0);
});

test('one lease at a time, trims key for worker only, and rejects stale controls', async (t) => {
  const { expect, capture, workers } = await studio(t);
  const first = await capture();
  assert.deepEqual(first.worker.messages, [{ type: 'start', key }]);
  await expect('/capture', 409, grant);
  await expect('/lease', 409, { id: 'wrong' });
  await expect('/stop', 409, {});
  await expect('/lease', 200, { id: first.id });
  await expect('/stop', 403, { id: first.id }, { Origin: 'https://example.invalid' });
  const sample = { type: 'sample', closed: true, at: 123.4 };
  first.worker.emit('message', sample);
  await expect('/stop', 200, { id: first.id });
  first.worker.emit('message', { ...sample, at: 456 });
  assert.deepEqual(await first.readRest(), [sample]);
  assert.deepEqual(first.worker.messages.slice(1), [{ type: 'stop' }]);
  await expect('/lease', 409, { id: first.id });
  await expect('/capture', 409, grant); // Old worker still draining.
  assert.equal(workers.length, 1);
  first.worker.close();
  const second = await capture();
  assert.notEqual(first.id, second.id);
  await expect('/stop', 409, { id: first.id });
  await expect('/stop', 200, { id: second.id });
  assert.deepEqual(await second.readRest(), []);
});

test('losing the response stream requests camera shutdown exactly once', async (t) => {
  const { capture, expect } = await studio(t);
  const { stream, worker, id } = await capture();
  const stopping = once(worker, 'stopping', { signal: AbortSignal.timeout(2500) });
  stream.destroy();
  await stopping;
  assert.deepEqual(worker.messages.slice(1), [{ type: 'stop' }]);
  await expect('/lease', 409, { id });
});

test('an expired lease ends a connected session without another client request', async (t) => {
  const { capture } = await studio(t);
  const { worker, readRest } = await capture();
  const now = Date.now();
  t.mock.method(Date, 'now', () => now + 10000);
  const events = await readRest(); // The server checks once per second.
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'error');
  assert.match(events[0].message, /timed out/);
  assert.deepEqual(worker.messages.slice(1), [{ type: 'stop' }]);
});

test('worker errors end the stream without echoing private exception details', async (t) => {
  const { capture } = await studio(t);
  const { worker, readRest } = await capture();
  worker.emit('error', new Error(key));
  const events = await readRest();
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'error');
  assert.deepEqual(worker.messages.slice(1), [{ type: 'stop' }]);
});

test('the local bridge requires explicit motion consent and strips unrequested fields', async (t) => {
  const { expect, capture, workers } = await studio(t);
  for (const living of [1, null, 'true']) await expect('/capture', 400, { ...grant, living });
  assert.equal(workers.length, 0);
  const rhythm = { type: 'rhythm', kind: 'pulse', at: 1500, value: 72 };
  const first = await capture();
  first.worker.emit('message', rhythm);
  await expect('/stop', 200, { id: first.id });
  assert.deepEqual(await first.readRest(), []);
  first.worker.close();
  const second = await capture({ living: true });
  assert.deepEqual(second.worker.messages, [{ type: 'start', key, living: true }]);
  for (const edit of [
    { kind: 'unknown' }, { value: Infinity }, { value: -1 }, { at: 0 }, { at: NaN }, { key },
  ]) second.worker.emit('message', { ...rhythm, ...edit });
  await expect('/stop', 200, { id: second.id });
  assert.deepEqual(await second.readRest(), [rhythm]);
});

test('the bridge forwards only known motion verdicts with consent, discarding all extra fields', async (t) => {
  const { capture, expect } = await studio(t);
  const states = ['clock', 'late', 'view', 'unstable', 'weak', 'invalid', 'accepted'];
  const valid = states.map((state, i) =>
    ({ type: 'check', kind: ['breath', 'rate', 'pulse'][i % 3], state }));
  for (const living of [false, true]) {
    const { worker, id, readRest } = await capture({ living });
    for (const event of valid)
      worker.emit('message', { ...event, key, message: key, value: 72, at: 1500 });
    for (const edit of [
      { kind: 'extra' }, { kind: '__proto__' }, { kind: ['pulse'] },
      { state: 'unverified' }, { state: key }, { state: ['accepted'] }, { state: null },
    ]) worker.emit('message', { ...valid[0], ...edit });
    await expect('/stop', 200, { id });
    assert.deepEqual(await readRest(), living ? valid : []);
    worker.close();
  }
});

for (const capacity of ['ready','inconclusive']) test('a guided grant with ' + capacity + ' capacity carries real codec test packets into four channels', async (t) => {
  const sdk = require('@smartspectra/node-sdk');
  const { Metrics } = require('@smartspectra/node-sdk/messages');
  const { createSensor } = require('./sensor.cjs');
  const { LivingMotion } = require('./motion.js');
  const { BlinkSwitch } = require('./input.js');
  const { capture, expect } = await studio(t, { quick: true, configuredKey: key });
  const approval = { consent: true, adult: true, record: true, living: true };
  const { proof } = JSON.parse((await expect('/quick/start', 200, approval)).text);
  await expect('/capture', 401, { ...approval, proof, living: false });
  const { id, worker, readRest } = await capture({ ...approval, key: undefined, proof });
  const { key: apiKey, living, precheck } = worker.messages[0];
  assert.equal(precheck, true);
  assert.equal(living, true);
  const camera = new EventEmitter();
  class Camera {
    on(...args) { camera.on(...args); }
    useCamera() {}
    async checkDeviceReadiness() { return {verdict:capacity,reason:'Insufficient evidence. '+key}; }
    start() {}
    async stopAsync() {}
    async destroy() {}
  }
  const sensor = createSensor({ apiKey, living, precheck, emit: event => worker.emit('message', event) },
    () => ({ ...sdk, SmartSpectraSDK: Camera }));
  t.after(() => sensor.stop());
  const epoch = 1_800_000_000_000_000;
  await sensor.start();
  camera.emit('validationStatus', sdk.ValidationCode.kOk, epoch, '');
  const events = readRest();
  // Generate controlled values at 20 Hz through the vendor's actual codec.
  for (let i = 0; i < 150; i++) {
    const timestamp = epoch + i * 50_000;
    const m = value => ({ value, stable: true, timestamp, confidence: 80 });
    const detected = [8, 18, 52, 62, 96, 106].includes(i);
    const bytes = Metrics.encode({
      breathing: { upperTrace: [m(Math.sin(i / 12))], rate: [m(15)] },
      cardio: { pulseRate: [m(72)] },
      face: { blinking: [{ stable: true, detected, timestamp }] },
    }).finish();
    camera.emit('metrics', bytes, timestamp);
    if (i % 10 === 0) await new Promise(resolve => setImmediate(resolve));
  }
  await expect('/stop', 200, { id });
  const motion = new LivingMotion(), sw = new BlinkSwitch();
  const ranges = { breath: [], glow: [], drift: [] };
  let samples = 0, rhythms = 0, choices = 0;
  const output = await events;
  assert.deepEqual(output.slice(0,2), [{type:'device',state:'checking'},{type:'device',state:capacity}]);
  assert.ok(!JSON.stringify(output).includes(key));
  for (const event of output) {
    if (event.type === 'sample') {
      samples++;
      if (sw.accept(event.at, event.closed) === 'choose') choices++;
    } else if (event.type === 'rhythm') {
      rhythms++;
      motion.push(event, event.at);
      const frame = motion.frame(event.at);
      for (const k of Object.keys(ranges)) if (frame[k] !== null) ranges[k].push(frame[k]);
    }
  }
  assert.deepEqual([samples, rhythms, choices], [150, 450, 3]);
  for (const values of Object.values(ranges)) assert.ok(Math.max(...values) - Math.min(...values) > 0.9);
  assert.deepEqual(motion.frame(epoch / 1000 + 15000),
    { pulse: null, rate: null, glow: null, breath: null, drift: null });
});

for (const minimum of [2,3]) test('the bridge enforces ' + minimum + ' inputs from consent to the delivered stream', async t=>{
  const {capture,expect}=await studio(t,{quick:true,configuredKey:key});
  const approval={consent:true,adult:true,record:true,living:true,minimum};
  const {proof}=JSON.parse((await expect('/quick/start',200,approval)).text);
  await expect('/capture',401,{...approval,proof,minimum:4});
  const {worker,id,readRest}=await capture({...approval,proof,key:undefined});
  assert.equal(worker.messages[0].minimum,minimum);
  const post = evt=>worker.emit('message',{...evt,untrusted:key});
  post({type:'device',state:'checking'});
  post({type:'sample',closed:true,at:123}); // no preflight samples
  post({type:'rhythm',kind:'pulse',at:123,value:100});
  for(let n=3;n>=minimum;n--) post({type:'device',state:'checking',inputs:n});
  post({type:'device',state:'ready',inputs:minimum});
  for(const kind of ['breath','rate','pulse']) {
    post({type:'check',kind,state:'accepted'});
    post({type:'rhythm',kind,at:1000,value:1});
  }
  await expect('/stop',200,{id});
  const records=await readRest();
  assert.deepEqual(records.filter(x=>x.kind).map(x=>x.kind),
    minimum===3 ? ['rate','rate','pulse','pulse'] : ['pulse','pulse']);
  assert.equal(records.filter(x=>x.type==='sample').length,0);
  assert.equal(records.filter(x=>x.type==='device').length,6-minimum);
  assert.ok(!JSON.stringify(records).includes(key));
});
test('a missing tier check or unauthorized device change stops the worker before any measurement',async t=>{
  const {capture,expect}=await studio(t,{quick:true,configuredKey:key});
  for(const [minimum,state,inputs] of [[4,'checking',3],[3,'ready',3],[2,'checking',2],[3,'checking','3']]) {
    const approval={consent:true,adult:true,record:true,living:true,minimum};
    const {proof}=JSON.parse((await expect('/quick/start',200,approval)).text);
    const {worker,readRest}=await capture({...approval,proof,key:undefined});
    worker.emit('message',{type:'device',state,inputs});
    worker.emit('message',{type:'sample',closed:false,at:1100});
    const events=await readRest();
    assert.equal(events.length,1);
    assert.match(events[0].message,/CHECK-SELECTION/);
    assert.equal(worker.messages.at(-1).type,'stop');
    worker.close();
  }
});
