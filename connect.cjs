'use strict';

// A single read-only SmartSpectra connection. No credentials, authorization
// responses, MCP output or request URLs are logged or written to disk.
const { randomBytes } = require('node:crypto');
const { auth } = require('@modelcontextprotocol/sdk/client/auth.js');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const issuer = 'https://mcp.presagetech.com';
const endpoint = issuer + '/mcp';
const scope = 'api_keys:read';
function check(ok) {
  if (!ok) throw Error('SmartSpectra connection could not be confirmed.');
}
function validKey(value) {
  return typeof value === 'string' && /^[!-~]{8,2048}$/.test(value.trim());
}
// MCP clients may receive structuredContent, a JSON text block or a string.
// Reject ambiguous or error results rather than using arbitrary prose as a key.
function readKey(result) {
  check(result && !result.isError);
  const candidates = new Set();
  function visit(v, depth = 0) {
    if (v == null || depth > 4) return;
    if (typeof v === 'object') {
      if (Array.isArray(v)) { for (const part of v) visit(part, depth + 1); return; }
      for (const [name, item] of Object.entries(v)) {
        if (/^(?:(?:smart_?spectra|presage)_?)?(?:api_?)?key$/i.test(name) && validKey(item)) {
          candidates.add(item.trim());
        } else if (/^(data|result|structuredContent|content|current)$/i.test(name)) {
          visit(item, depth + 1);
        }
      }
      return;
    }
    if (typeof v !== 'string' || v.length > 65536) return;
    const t = v.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1');
    if (/^[{["]/.test(t)) {
      try { visit(JSON.parse(t), depth + 1); } catch {}
      return;
    }
    const match = t.match(/^(?:(?:your|current|smartspectra|presage)\s+)*(?:api[ _-]?)?key\s*[:=]\s*`?([A-Za-z0-9._+~\/-]{8,}=*)`?$/i);
    if (match && validKey(match[1])) candidates.add(match[1]);
    else if (/^[A-Za-z0-9._+~\/-]{16,}=*$/.test(t) && validKey(t)) candidates.add(t);
  }
  visit(result.structuredContent);
  if (!candidates.size) for (const item of result.content || []) if (item.type === 'text') visit(item.text);
  check(candidates.size === 1);
  return [...candidates][0];
}
async function begin(callback, send = fetch) {
  const back = new URL(callback);
  check(back.origin === 'http://127.0.0.1:' + back.port && back.pathname === '/oauth/callback'
    && !back.username && !back.password && !back.search && !back.hash && back.port);
  const state = randomBytes(32).toString('base64url');
  const lifetime = new AbortController();
  let registration, verifier, token, jump, discovery, used = false;
  const guardedFetch = async (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : input);
    check(url.origin === issuer && !url.username && !url.password && !url.hash);
    check(url.pathname.startsWith('/.well-known/') ||
      ['/register', '/token', '/mcp'].includes(url.pathname));
    if (new Headers(init.headers).has('authorization')) check(url.href === endpoint);
    return send(input, { ...init, redirect: 'error', signal: AbortSignal.any(
      [init.signal, lifetime.signal, AbortSignal.timeout(18000)].filter(Boolean)) });
  };
  const provider = {
    redirectUrl: back.href,
    clientMetadata: {
      client_name: 'Blinkpress local recorder',
      redirect_uris: [back.href], token_endpoint_auth_method: 'none',
      response_types: ['code'], grant_types: ['authorization_code'], scope
    },
    state: () => state,
    clientInformation: () => registration,
    saveClientInformation: info => { registration = info; },
    tokens: () => token,
    saveTokens: value => { token = value; },
    saveCodeVerifier: value => { verifier = value; },
    codeVerifier: () => { check(verifier); return verifier; },
    discoveryState: () => discovery,
    saveDiscoveryState: data => { discovery = data; },
    invalidateCredentials: () => { token = undefined; },
    redirectToAuthorization: url => {
      check(url.origin === issuer && url.pathname === '/authorize' && !url.username && !url.password);
      for (const [name, expected] of Object.entries({
        state, scope, response_type: 'code', redirect_uri: back.href, code_challenge_method: 'S256'
      })) check(url.searchParams.get(name) === expected && url.searchParams.getAll(name).length === 1);
      check(url.searchParams.get('code_challenge'));
      jump = url.href;
    }
  };
  const options = { serverUrl: new URL(endpoint), scope, fetchFn: guardedFetch };
  async function close() {
    lifetime.abort();
    verifier = registration = token = jump = discovery = undefined;
  }
  try {
    check(await auth(provider, options) === 'REDIRECT' && jump && registration && verifier);
    return {
      url: jump, state, close,
      async finish(code) {
        check(!used && !lifetime.signal.aborted && typeof code === 'string' && code);
        used = true;
        let client;
        try {
          check(await auth(provider, { ...options, authorizationCode: code }) === 'AUTHORIZED');
          check(token?.access_token && (!token.scope || token.scope.trim() === scope));
          // No MCP tools other than api_keys.get are ever requested. No
          // model, prompt, camera data or authorization to rotate a key.
          client = new Client({ name: 'blinkpress', version: '1.0.0' }, { capabilities: {} });
          const transport = new StreamableHTTPClientTransport(new URL(endpoint), {
            fetch: guardedFetch,
            requestInit: { headers: { Authorization: 'Bearer ' + token.access_token } },
            reconnectionOptions: { maxRetries: 0 }
          });
          await client.connect(transport, { timeout: 18000 });
          const result = await client.callTool({ name: 'api_keys.get', arguments: {} },
            undefined, { timeout: 18000 });
          return readKey(result);
        } finally {
          await client?.close().catch(() => {});
          await close();
        }
      }
    };
  } catch {
    await close();
    throw Error('Could not start SmartSpectra sign-in.');
  }
}
module.exports = { begin, readKey, validKey };
