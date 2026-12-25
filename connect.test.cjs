'use strict';
// Use the installed MCP SDK for OAuth, PKCE and streamable HTTP. The remote
// service is a local function. No user accounts, actual keys or network I/O.
const { test, after, mock } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const outside = mock.method(globalThis, 'fetch', async () => {
  throw new Error('The test must use the injected transport.');
});
after(() => {
  const attempts = outside.mock.callCount();
  outside.mock.restore();
  assert.equal(attempts, 0);
});
const { begin, readKey, validKey } = require('./connect.cjs');

const issuer = 'https://mcp.presagetech.com';
const callback = 'http://127.0.0.1:4123/oauth/callback';
const scope = 'api_keys:read';
const fixtureKey = 'mock-blinkpress-key-for-local-test';
const text = value => ({ type: 'text', text: value });
function service({ metadata = {}, token = {}, result, tokenFailure = false } = {}) {
  const calls = [], messages = [];
  let registration, exchange;
  async function fakeFetch(input, init) {
    const req = new Request(input, init);
    const url = new URL(req.url);
    calls.push({ origin: url.origin, path: url.pathname, method: req.method,
      redirect: req.redirect, auth: req.headers.get('authorization') });
    req.signal.throwIfAborted();
    if (url.origin !== issuer) throw new Error('Unexpected host');
    const json = Response.json.bind(Response);
    switch (url.pathname) {
      case '/.well-known/oauth-protected-resource/mcp':
      case '/.well-known/oauth-protected-resource':
        return json({ resource: issuer + '/mcp', authorization_servers: [issuer],
          scopes_supported: [scope, 'api_keys:write'] });
      case '/.well-known/oauth-authorization-server':
        return json({
          issuer, registration_endpoint: issuer + '/register',
          token_endpoint: issuer + '/token', authorization_endpoint: issuer + '/authorize',
          response_types_supported: ['code'], grant_types_supported: ['authorization_code'],
          code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'],
          ...metadata,
        });
      case '/register':
        registration = await req.json();
        return json({ ...registration, client_id: 'local-test-client' }, { status: 201 });
      case '/token':
        exchange = new URLSearchParams(await req.text());
        if (tokenFailure) return json({ error: 'invalid_grant' }, { status: 400 });
        return json({ access_token: 'local-test-token', token_type: 'Bearer',
          expires_in: 300, scope, ...token });
      case '/mcp': {
        if (req.method === 'GET') return new Response(null, { status: 405 });
        const message = await req.json();
        messages.push(message);
        const reply = value => json({ jsonrpc: '2.0', id: message.id, result: value });
        if (message.method === 'initialize') return reply({
          protocolVersion: message.params.protocolVersion, capabilities: { tools: {} },
          serverInfo: { name: 'mock-smartspectra', version: '1' },
        });
        if (message.method === 'notifications/initialized') return new Response(null, { status: 202 });
        if (message.method === 'tools/call') return reply(result ?? {
          structuredContent: { api_key: fixtureKey }, content: [],
        });
        throw new Error('Unexpected MCP request');
      }
      default: throw new Error('Unexpected path');
    }
  }
  return { calls, messages, fakeFetch, registration: () => registration, exchange: () => exchange };
}

test('the MCP SDK registers a public client, performs S256 and calls only api_keys.get', async () => {
  const s = service();
  const flow = await begin(callback, s.fakeFetch);
  const redirect = new URL(flow.url);
  const query = redirect.searchParams;
  const reg = s.registration();
  assert.deepEqual(reg.redirect_uris, [callback]);
  assert.equal(reg.token_endpoint_auth_method, 'none');
  assert.deepEqual(reg.grant_types, ['authorization_code']);
  assert.equal(reg.scope, scope);
  assert.equal(redirect.origin + redirect.pathname, issuer + '/authorize');
  assert.equal(query.get('client_id'), 'local-test-client');
  assert.equal(query.get('redirect_uri'), callback);
  assert.equal(query.get('state'), flow.state);
  assert.match(flow.state, /^[A-Za-z0-9_-]{43}$/);
  assert.deepEqual(query.getAll('scope'), [scope]);
  assert.equal(query.get('response_type'), 'code');
  assert.equal(query.get('code_challenge_method'), 'S256');
  assert.equal(query.has('code_verifier'), false);
  assert.equal(s.exchange(), undefined);
  assert.deepEqual(s.messages, []);
  assert.equal(await flow.finish('mock-code'), fixtureKey);
  const fields = s.exchange();
  assert.equal(fields.get('redirect_uri'), callback);
  assert.equal(fields.get('client_id'), 'local-test-client');
  assert.equal(fields.has('client_secret'), false);
  assert.equal(fields.get('grant_type'), 'authorization_code');
  assert.equal(fields.get('code'), 'mock-code');
  const verifier = fields.get('code_verifier');
  assert.match(verifier, /^[A-Za-z0-9._~-]{43,128}$/);
  assert.equal(createHash('sha256').update(verifier).digest('base64url'), query.get('code_challenge'));
  assert.deepEqual(s.messages.map(m => m.method), ['initialize', 'notifications/initialized', 'tools/call']);
  assert.equal(s.messages[2].params.name, 'api_keys.get');
  assert.deepEqual(s.messages[2].params.arguments, {});
  for (const request of s.calls) {
    assert.equal(request.origin, issuer);
    assert.equal(request.redirect, 'error');
    assert.equal(request.auth, request.path === '/mcp' ? 'Bearer local-test-token' : null);
  }
  await assert.rejects(flow.finish('mock-code'));
  assert.equal(s.calls.filter(c => c.path === '/token').length, 1);
});

test('loopback callback is validated before any request', async () => {
  const s = service();
  for (const url of ['https://example.invalid/oauth/callback', 'http://127.0.0.1/oauth/callback',
    'http://127.0.0.1:4123/other', 'http://user@127.0.0.1:4123/oauth/callback',
    callback + '?extra=1', callback + '#fragment']) {
    await assert.rejects(begin(url, s.fakeFetch));
  }
  assert.deepEqual(s.calls, []);
});

test('untrusted OAuth endpoints are never visited or passed to the browser', async () => {
  for (const field of ['registration_endpoint', 'authorization_endpoint', 'token_endpoint']) {
    const s = service({ metadata: { [field]: 'https://example.invalid/' + field.split('_')[0] } });
    if (field === 'token_endpoint') {
      const flow = await begin(callback, s.fakeFetch);
      await assert.rejects(flow.finish('mock-code'));
    } else await assert.rejects(begin(callback, s.fakeFetch));
    assert.ok(s.calls.every(c => c.origin === issuer));
    assert.equal(s.exchange(), undefined);
    assert.deepEqual(s.messages, []);
  }
});

test('an overbroad or unrelated token scope cannot reach MCP', async () => {
  for (const allowed of [scope + ' api_keys:write', 'usage:read']) {
    const s = service({ token: { scope: allowed } });
    const flow = await begin(callback, s.fakeFetch);
    await assert.rejects(flow.finish('mock-code'));
    assert.equal(s.calls.some(c => c.path === '/mcp'), false);
  }
});

test('cancelled authorization cannot be resumed and a fresh attempt has independent state', async () => {
  const s = service();
  const first = await begin(callback, s.fakeFetch);
  await first.close();
  await assert.rejects(first.finish('mock-code'));
  assert.equal(s.exchange(), undefined);
  const next = await begin(callback, s.fakeFetch);
  assert.notEqual(first.state, next.state);
  assert.notEqual(new URL(first.url).searchParams.get('code_challenge'),
    new URL(next.url).searchParams.get('code_challenge'));
  await next.close();
});

test('an expired grant cannot reopen the callback or invoke the key tool', async () => {
  const s = service({ tokenFailure: true });
  const flow = await begin(callback, s.fakeFetch);
  await assert.rejects(flow.finish('expired'));
  // The installed MCP SDK can retry an invalid grant once inside auth().
  const attempts = s.calls.filter(c => c.path === '/token').length;
  assert.ok(attempts === 1 || attempts === 2);
  await assert.rejects(flow.finish('second-try'));
  assert.equal(s.calls.filter(c => c.path === '/token').length, attempts);
  assert.deepEqual(s.messages, []);
});

test('the MCP transport handles a key returned as a JSON text block', async () => {
  const s = service({ result: { content: [text(JSON.stringify({ data: { apiKey: fixtureKey } }))] } });
  const flow = await begin(callback, s.fakeFetch);
  assert.equal(await flow.finish('mock-code'), fixtureKey);
});

test('accepts recognizable structured, labeled, JSON and plain key results', () => {
  for (const result of [
    { structuredContent: { result: { smartSpectraApiKey: fixtureKey } } },
    { content: [text('Your API key: ' + fixtureKey)] },
    { content: [text(JSON.stringify({ key: fixtureKey }))] },
    { content: [text(fixtureKey)] },
  ]) assert.equal(readKey(result), fixtureKey);
});

test('invalid, ambiguous and error responses do not supply credentials', () => {
  for (const value of ['', 'short', 'some words here', '12345678\n12345678', 'a'.repeat(2049), null]) {
    assert.equal(validKey(value), false);
  }
  for (const result of [
    { isError: true, content: [text(fixtureKey)] },
    { structuredContent: { api_key: fixtureKey, current: { key: 'different-key-for-test' } } },
    { content: [text(fixtureKey), text('another-key-for-test')] },
    { content: [text('Please check your subscription.')] },
    { content: [text('{"api_key":')] },
    { structuredContent: { access_token: fixtureKey } }, {}, null,
  ]) assert.throws(() => readKey(result), /could not be confirmed/);
});
