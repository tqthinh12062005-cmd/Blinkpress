'use strict';
// One pending sign-in per studio. The tab retains a one-use local nonce in sessionStorage
// during the redirect. Credentials never have to come back through the page.
const { randomBytes } = require('node:crypto');
function tickets(connect, configuredKey, memory) {
  let pending;
  function clear() {
    const p = pending;
    if (!p) return;
    pending = undefined;
    clearTimeout(p.timer);
    p.code = p.key = p.proof = undefined;
    Promise.resolve(p.oauth?.close()).catch(() => {});
  }
  async function start(origin, body) {
    if (body?.consent !== true || body?.record !== true || body?.adult !== true) return null;
    if (body.living !== undefined && typeof body.living !== 'boolean') return null;
    if (body.minimum !== undefined && (body.living !== true || ![2,3,4].includes(body.minimum))) return null;
    if (pending?.busy) return null;
    clear();
    const proof = randomBytes(32).toString('base64url');
    // Tie optional signals to this consent grant, never to a remembered key.
    const p = pending = { proof, busy: true, living: body.living === true, minimum: body.minimum };
    p.timer = setTimeout(clear, 5 * 60 * 1000);
    p.timer.unref();
    try {
      const manual = typeof body.key === 'string' && body.key.trim();
      // A remembered session is explicitly selected by the local UI. Never
      // silently switch to someone else's account or replace its credential.
      const reconnect = body.useSaved === true;
      if (reconnect && (manual || !memory)) throw Error('Conflicting source');
      const key = reconnect ? await memory.read() : (manual || configuredKey);
      if (pending !== p || (reconnect && !key)) throw Error('Connect again');
      p.remember = !!memory && !reconnect && !configuredKey && body.remember === true;
      if (key) {
        if (!require('./connect.cjs').validKey(key)) throw Error('Invalid key');
        p.key = key.trim();
      } else {
        const oauth = await connect.begin(origin + '/oauth/callback');
        if (pending !== p) { await oauth.close(); return null; }
        p.oauth = oauth;
      }
      p.busy = false;
      return { proof, redirect: p.oauth?.url || null };
    } catch {
      if (pending === p) clear();
      return null;
    }
  }
  function callback(search) {
    const p = pending;
    if (!p?.oauth || p.busy || p.code || search.getAll('state').length !== 1 ||
        search.get('state') !== p.oauth.state) return 'invalid';
    const code = search.get('code');
    if (search.has('error') || !code || search.getAll('code').length !== 1 ||
        code.length > 4096 || (search.has('iss') && search.get('iss') !== 'https://mcp.presagetech.com')) {
      clear();
      return 'cancelled';
    }
    p.code = code;
    clearTimeout(p.timer);
    p.timer = setTimeout(clear, 90000);
    p.timer.unref();
    return 'resume';
  }
  async function consume(body, onRemember) {
    const p = pending;
    if (!p || p.busy || body?.consent !== true || body?.record !== true ||
        (body.living !== undefined && typeof body.living !== 'boolean') ||
        p.living !== (body.living === true) || p.minimum !== body.minimum ||
        !body.proof || p.proof !== body.proof || (!p.key && !p.code)) return;
    p.busy = true;
    try {
      const key = p.key || await p.oauth.finish(p.code);
      if (p === pending && require('./connect.cjs').validKey(key)) {
        if (p.remember) onRemember?.();
        return key.trim();
      }
    } catch {
      // Never propagate an authentication response to the tab or terminal.
    } finally {
      if (p === pending) clear();
    }
  }
  return { start, callback, consume, clear, busy: () => !!pending?.busy };
}
module.exports = { tickets };
