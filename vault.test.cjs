'use strict';
// Tests use only isolated in-memory credentials. Never touch the user's OS entries.
const test = require('node:test');
const assert = require('node:assert/strict');
const { credentialStore, remembered } = require('./vault.cjs');
const { tickets } = require('./tickets.cjs');
const { createServer } = require('./server.cjs');
const { once, EventEmitter } = require('node:events');
const value = 'private-fixture-918234';
const consent = { consent: true, adult: true, record: true };
const base = 'http://127.0.0.1:39999';
function raw() {
  let key = null;
  return {
    async read() { return key; },
    async save(v) { key = v; },
    async forget() { key = null; }
  };
}
test('uses only the named Blinkpress entry and selects Secret Service on Linux', async () => {
  const calls = [];
  const data = raw();
  class AsyncEntry {
    constructor(service, account, options) {
      calls.push([service, account, options]);
    }
    getPassword() { return data.read(); }
    setPassword(key) { return data.save(key); }
    deleteCredential() { return data.forget(); }
  }
  const store = remembered(credentialStore(() => ({ AsyncEntry })));
  assert.equal(await store.state(), 'empty');
  assert.equal(await store.save(value), true);
  assert.equal(await store.state(), 'saved');
  assert.equal(await store.forget(), true);
  assert.equal(await store.state(), 'empty');
  for (const args of calls) assert.deepEqual(args,
    ['Blinkpress.SmartSpectra','local-recorder-v1',{ linux: { store: 'secret-service' } }]);
});
test('a missing native store cannot fall back to files or falsely report success', async () => {
  const store = remembered(credentialStore(() => { throw Error(value); }));
  assert.equal(await store.state(), 'unavailable');
  assert.equal(await store.save(value), false);
  assert.equal(await store.forget(), false);
});
test('readback verifies both persistence and removal without overwriting a different account', async () => {
  const data = raw();
  const store = remembered(data);
  data.save = async () => {};
  assert.equal(await store.save(value), false);
  const second = raw();
  await second.save(value);
  const existing = remembered(second);
  assert.equal(await existing.save('unrelated-key-7854'), false);
  assert.equal(await existing.read(), value);
  second.forget = async () => {};
  assert.equal(await existing.forget(), false);
});
test('forget requested during a slow write cannot leave the key behind', async () => {
  const data = raw(), initial = data.save;
  const release = Promise.withResolvers();
  data.save = async (key) => { await release.promise; await initial(key); };
  const store = remembered(data);
  const saving = store.save(value);
  const forgetting = store.forget();
  release.resolve();
  assert.equal(await saving, true);
  assert.equal(await forgetting, true);
  assert.equal(await store.state(), 'empty');
});
test('reopening the app with a saved key avoids OAuth and requires one fresh consent', async () => {
  const data = raw();
  await data.save(value);
  const connect = { async begin() { assert.fail('unexpected OAuth call'); } };
  for (let i = 0; i < 2; i++) {
    const session = tickets(connect, null, remembered(data));
    const input = { ...consent, useSaved: true, remember: true };
    assert.equal(await session.start(base, { ...input, consent: false }), null);
    const grant = await session.start(base, input);
    assert.equal(grant.redirect, null);
    assert.equal(JSON.stringify(grant).includes(value), false);
    const request = { ...consent, proof: grant.proof };
    assert.equal(await session.consume(request, () => assert.fail('unexpected save')), value);
    assert.equal(await session.consume(request), undefined);
  }
  await data.forget();
  assert.equal(await tickets(connect, null, remembered(data)).start(base, { ...consent, useSaved: true }), null);
});
test('the original checkbox, never a later capture request, controls saving', async () => {
  for (const optIn of [true, false, 'true', 1, undefined]) {
    const broker = tickets({}, null, remembered(raw()));
    const grant = await broker.start(base, { ...consent, key: value, remember: optIn });
    let save = false;
    const key = await broker.consume({ ...consent, proof: grant.proof, remember: !optIn }, () => { save = true; });
    assert.equal(key, value);
    assert.equal(save, optIn === true);
  }
});
test('local HTTP keeps credentials private, waits for stable input and rejects foreign deletion', async t => {
  const data = raw();
  let w, saves = 0;
  const store = { ...data, async save(key) { saves++; await data.save(key); } };
  const server = createServer(() => {
    w = new EventEmitter();
    w.connected = true;
    w.send = (msg, cb) => {
      if (msg.type === 'stop') { w.connected = false; setImmediate(() => w.emit('close')); }
      cb();
    };
    return w;
  }, { quick: true, vault: store, connect: {} });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.endSession(); server.close(); server.closeAllConnections(); });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const post = (path, body = {}, from = origin) => fetch(origin + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: from },
    body: JSON.stringify(body),
  });
  const info = async () => (await post('/quick/state')).json();
  assert.deepEqual(await info(), { mode: 'empty' });
  const grant = await (await post('/quick/start', { ...consent, key: value, remember: true })).json();
  assert.equal(JSON.stringify(grant).includes(value), false);
  const capture = await post('/capture', { ...consent, proof: grant.proof });
  const reader = capture.body.getReader();
  const initial = new TextDecoder().decode((await reader.read()).value);
  assert.ok(!initial.includes(value));
  const id = JSON.parse(initial).id;
  w.emit('message', { type:'status', ok:true, message:'ready' });
  w.emit('message', { type:'sample', closed:'no', at: 1 });
  assert.equal(saves, 0);
  w.emit('message', { type:'sample', closed:false, at: 10 });
  w.emit('message', { type:'sample', closed:true, at: 20 });
  assert.deepEqual(await info(), { mode:'saved' });
  assert.equal(saves, 1);
  assert.equal((await post('/quick/forget', { forget:true })).status, 409);
  const closed = once(w, 'close');
  await post('/stop', { id });
  await closed;
  let rest = '';
  for (;;) {
    const result = await reader.read();
    if (result.done) break;
    rest += new TextDecoder().decode(result.value);
  }
  assert.ok(!rest.includes(value));
  assert.match(rest, /"remembered","saved":true/);
  assert.equal((await post('/quick/forget', {forget:true}, 'https://example.invalid')).status, 403);
  assert.equal((await post('/quick/forget', {})).status, 400);
  assert.deepEqual(await info(), { mode:'saved' });
  assert.equal((await post('/quick/forget', {forget:true})).status, 200);
  assert.deepEqual(await info(), { mode:'empty' });
});
