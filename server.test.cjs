'use strict';

// Real loopback HTTP, disposable port, fake worker. No SDK, API calls or device access.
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

async function studio(t) {
  const workers = [];
  const server = createServer(() => {
    const worker = new Stub();
    workers.push(worker);
    return worker;
  });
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
  async function capture() {
    const stream = await request('/capture', grant);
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
