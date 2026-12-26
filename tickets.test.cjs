'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tickets } = require('./tickets.cjs');
const { createServer } = require('./server.cjs');
const { once, EventEmitter } = require('node:events');
const origin = 'http://127.0.0.1:37001';
const consent = { adult: true, record: true, consent: true };
const localKey = 'local-only-fixture-334268';
const returned = 'test-return-code';
function fixture(key, fail) {
  const calls = [];
  const connect = {
    async begin(url) {
      calls.push('begin');
      assert.equal(new URL(url).hostname, '127.0.0.1');
      assert.equal(new URL(url).pathname, '/oauth/callback');
      return {
        state: 'test-state', url: 'https://example.invalid/approval?state=test-state',
        async finish(code) {
          calls.push('finish');
          assert.equal(code, returned);
          if (fail) throw Error(localKey);
          return localKey;
        },
        async close() { calls.push('close'); },
      };
    },
  };
  return { connect, calls, broker: tickets(connect, key) };
}
function callback(params = {}) {
  return new URLSearchParams({ state: 'test-state', code: returned, ...params });
}
test('a missing or nonboolean permission never initiates an account request', async () => {
  const { calls, broker } = fixture();
  for (const name of Object.keys(consent)) {
    for (const value of [null, false, 1, 'true', undefined]) {
      assert.equal(await broker.start(origin, { ...consent, [name]: value }), null);
    }
  }
  assert.deepEqual(calls, []);
});
test('a valid callback still needs the original tab proof and fresh recording permission', async () => {
  const { calls, broker } = fixture();
  const { proof } = await broker.start(origin, consent);
  assert.equal(await broker.consume({ ...consent, proof }), undefined);
  assert.equal(broker.callback(callback({ state: 'mismatch' })), 'invalid');
  const duplicate = callback();
  duplicate.append('state', 'test-state');
  assert.equal(broker.callback(duplicate), 'invalid');
  assert.equal(broker.callback(callback()), 'resume');
  assert.equal(broker.callback(callback()), 'invalid');
  assert.equal(await broker.consume({ ...consent, proof: 'other-tab' }), undefined);
  assert.equal(await broker.consume({ ...consent, proof, record: false }), undefined);
  assert.deepEqual(calls, ['begin']);
  const use = () => broker.consume({ ...consent, proof });
  assert.deepEqual(await Promise.all([use(), use()]), [localKey, undefined]);
  assert.equal(await use(), undefined);
  assert.deepEqual(calls, ['begin', 'finish', 'close']);
});
test('denied, wrong issuer and malformed callbacks cannot be retried without fresh consent', async () => {
  for (const params of [{ error: 'access_denied' }, { iss: 'https://example.invalid' }, { code: '' }]) {
    const { calls, broker } = fixture();
    const { proof } = await broker.start(origin, consent);
    assert.equal(broker.callback(callback(params)), 'cancelled');
    assert.equal(broker.callback(callback()), 'invalid');
    assert.equal(await broker.consume({ ...consent, proof }), undefined);
    assert.deepEqual(calls, ['begin', 'close']);
  }
});
test('a configured key is never sent back and can only be consumed once per grant', async () => {
  const { calls, broker } = fixture(localKey);
  const t = await broker.start(origin, consent);
  assert.equal(t.redirect, null);
  assert.ok(!JSON.stringify(t).includes(localKey));
  const body = { ...consent, proof: t.proof };
  assert.equal(await broker.consume(body), localKey);
  assert.equal(await broker.consume(body), undefined);
  const manualKey = 'other-manual-test-key';
  const manual = await broker.start(origin, { ...consent, key: manualKey });
  assert.equal(await broker.consume({ ...body, proof: manual.proof }), manualKey);
  assert.deepEqual(calls, []);
});
test('callback grant expires and expires early on shutdown', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { calls, broker } = fixture();
  await broker.start(origin, consent);
  t.mock.timers.tick(300001);
  assert.equal(broker.callback(callback()), 'invalid');
  const { proof } = await broker.start(origin, consent);
  assert.equal(broker.callback(callback()), 'resume');
  t.mock.timers.tick(90001);
  assert.equal(await broker.consume({ ...consent, proof }), undefined);
  await broker.start(origin, consent);
  broker.clear();
  assert.deepEqual(calls, ['begin', 'close', 'begin', 'close', 'begin', 'close']);
});
test('local HTTP rejects a foreign origin, strips callback codes and suppresses key errors', async t => {
  const { connect, calls } = fixture(null, true);
  let workers = 0;
  const server = createServer(() => { workers++; return new EventEmitter(); }, { quick: true, connect });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.endSession(); server.close(); server.closeAllConnections(); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = (path, body, origin = base) => fetch(base + path, { method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const bad = await post('/quick/start', consent, 'https://example.invalid');
  assert.equal(bad.status, 403);
  await bad.text();
  assert.deepEqual(calls, []);
  const issued = await post('/quick/start', consent);
  const { proof } = await issued.json();
  const bounce = await fetch(base + '/oauth/callback?' + callback(), { redirect: 'manual' });
  assert.equal(bounce.status, 303);
  assert.equal(bounce.headers.get('location'), '/?quick=1&result=resume');
  assert.equal(bounce.headers.get('referrer-policy'), 'no-referrer');
  const failed = await post('/capture', { ...consent, proof });
  assert.equal(failed.status, 401);
  const detail = (await failed.text()) + JSON.stringify([...failed.headers]);
  assert.ok(!detail.includes(localKey) && !detail.includes(proof));
  assert.deepEqual(calls, ['begin', 'finish', 'close']);
  assert.equal(workers, 0);
});

test('a guided grant binds the chosen signals across OAuth or local key use', async () => {
  for (const source of [localKey, undefined]) {
    const { broker } = fixture(source);
    for (const value of ['true', 1, null]) {
      assert.equal(await broker.start(origin, { ...consent, living: value }), null);
    }
    for (const living of [undefined, true]) {
      const { proof } = await broker.start(origin, { ...consent, living });
      if (!source) assert.equal(broker.callback(callback()), 'resume');
      const body = { ...consent, proof, living };
      assert.equal(await broker.consume({ ...body, living: !living }), undefined);
      assert.equal(await broker.consume({ ...body, living: 'true' }), undefined);
      assert.equal(await broker.consume(body), localKey);
      assert.equal(await broker.consume(body), undefined);
    }
  }
});

test('a one-use grant binds the minimum across sign-in and never inherits it on the next visit', async () => {
  for (const source of [localKey,undefined]) {
    const {broker}=fixture(source);
    for (const minimum of [null,1,5,'3',true,{},[3]]) {
      assert.equal(await broker.start(origin,{...consent,living:true,minimum}),null);
    }
    assert.equal(await broker.start(origin,{...consent,minimum:2}),null);
    for (const minimum of [2,3,4,undefined]) {
      const selection={...consent,living:true,minimum};
      const {proof}=await broker.start(origin,selection);
      if (!source) assert.equal(broker.callback(callback()),'resume');
      for(const other of [2,3,4,undefined,'3']) if (other !== minimum)
        assert.equal(await broker.consume({...selection,proof,minimum:other}),undefined);
      assert.equal(await broker.consume({...selection,proof}),localKey);
      assert.equal(await broker.consume({...selection,proof}),undefined);
    }
  }
});
