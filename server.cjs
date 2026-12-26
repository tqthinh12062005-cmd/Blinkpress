'use strict';
const http = require('node:http'),
  path = require('node:path'),
  fs = require('node:fs');
const { fork, spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const pages = new Map(
  ['index.html', 'style.css', 'input.js', 'timing.js', 'art.js', 'motion.js', 'webm.js', 'recorder.js', 'app.js'].map((f) => ['/' + f, f]),
);
pages.set('/', 'index.html');
const checkKinds = new Set(['breath', 'rate', 'pulse']);
const checkStates = new Set(['clock', 'late', 'view', 'unstable', 'weak', 'invalid', 'accepted']);
function launchWorker() {
  return fork(path.join(__dirname, 'worker.cjs'), [], {
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    windowsHide: true,
    env: Object.fromEntries(Object.entries(process.env).filter(([k]) =>
      !/KEY|CREDENTIAL|TOKEN|PASSWORD|SECRET|NODE_OPTIONS|DEBUG/i.test(k))),
  });
}
function createServer(openWorker = launchWorker, options = {}) {
  const memory = options.quick && options.vault && require('./vault.cjs').remembered(options.vault);
  const broker = options.quick && require('./tickets.cjs').tickets(
    options.connect || require('./connect.cjs'), options.configuredKey, memory);
  let active = null;
  const server = http.createServer(async (req, res) => {
    const host = '127.0.0.1:' + server.address().port;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'",
    );
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    function end(code, msg) {
      res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(msg);
    }
    if (req.headers.host !== host) return end(403, 'Local address only.');
    if (broker && req.method === 'GET' && req.url.startsWith('/oauth/callback?')) {
      const result = broker.callback(new URLSearchParams(req.url.slice(req.url.indexOf('?') + 1)));
      res.writeHead(303, { Location: '/?quick=1&result=' + result });
      return res.end();
    }
    if (broker && /^\/\?quick=1(?:&result=(?:resume|cancelled|invalid))?$/.test(req.url)) req.url = '/';
    if (req.method === 'GET' && pages.has(req.url)) {
      const filename = pages.get(req.url);
      const mime = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html' }[
        path.extname(filename)
      ];
      return fs.readFile(path.join(__dirname, filename), (err, data) => {
        if (err) return end(404, 'File missing');
        res.writeHead(200, { 'Content-Type': mime + '; charset=utf-8' });
        res.end(data);
      });
    }
    if (req.method !== 'POST' || (!(broker && ['/quick/start', '/quick/state', '/quick/forget'].includes(req.url)) &&
        !['/capture', '/lease', '/stop'].includes(req.url)))
      return end(404, 'Unavailable');
    if (req.headers.origin !== 'http://' + host || req.headers['content-type'] !== 'application/json')
      return end(403, 'Local studio origin required.');
    let body;
    try {
      let raw = '';
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 4096) return end(413, 'Input too long.');
      }
      body = JSON.parse(raw);
    } catch {
      return end(400, 'Invalid input.');
    }
    if (broker && req.url === '/quick/state') {
      const mode = options.configuredKey ? 'configured' :
        memory ? await memory.state() : 'unavailable';
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ mode }));
    }
    if (broker && req.url === '/quick/forget') {
      if (active || broker.busy()) return end(409, 'End the session before disconnecting.');
      if (!memory || body?.forget !== true) return end(400, 'Choose Forget saved key to continue.');
      broker.clear();
      const removed = await memory.forget();
      return removed ? end(200, 'Local key removed.') : end(503, 'Cannot confirm removal. Check the OS credential store.');
    }
    if (broker && req.url === '/quick/start') {
      if (active) return end(409, 'Stop the active camera session first.');
      const ticket = await broker.start('http://' + host, body);
      if (!ticket) return end(400, 'Could not connect. Check your account or try a local key.');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(ticket));
    }
    if (req.url !== '/capture') {
      if (!active || body?.id !== active.id || active.stopping) return end(409, 'Session ended.');
      if (req.url === '/stop') active.stop();
      else active.ping = Date.now();
      return end(200, 'OK');
    }
    if (body?.living !== undefined && typeof body.living !== 'boolean')
      return end(400, 'Choose a signal mode and consent again.');
    const living = body?.living === true;
    // Guided sessions ask the native SDK to check the consented
    // configuration. The untrusted browser cannot request a separate probe.
    const precheck = !!(living && broker && body?.proof && body.record === true);
    if (body?.minimum !== undefined && (!precheck || ![2,3,4].includes(body.minimum)))
      return end(400, 'Select your minimum inputs in guided setup.');
    const minimum = body?.minimum ?? 4;
    let inputs = 4, assessing = precheck;
    let requestedSave = false;
    if (broker && body?.proof) {
      if (active) return end(409, 'Stop the active camera session first.');
      body.key = await broker.consume(body, () => { requestedSave = true; });
      if (!body.key) return end(401, 'Sign-in was not completed. Reconnect or use a local key.');
    }
    if (body?.consent !== true || typeof body.key !== 'string' || !body.key.trim())
      return end(400, 'Consent and a Presage key are required.');
    if (active) return end(409, 'A camera session is active or closing. Try again shortly.');
    if (res.destroyed) return;
    let child;
    try {
      child = openWorker();
    } catch {
      return end(500, 'Camera service could not start.');
    }
    // An approved key is eligible for storage only when the native worker
    // actually delivers the first stable sample in this camera session.
    let awaitingSample = requestedSave ? body.key.trim() : null;
    const now = Date.now();
    const slot = (active = { id: randomUUID(), ping: now, stopping: false, stop });
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8' });
    function write(event) {
      if (res.destroyed || res.writableEnded || slot.stopping) return;
      if (!res.write(JSON.stringify(event) + '\n')) stop();
    }
    // One minute per separately authorized workload. Only the first
    // successful configuration may enter a single live measurement.
    const lifetimeMs = 300000 + (4 - minimum) * 60000;
    const check = setInterval(() => {
      if (Date.now() - slot.ping > 8000 || Date.now() - now > lifetimeMs) {
        write({
          type: 'error',
          message: 'Camera session timed out. Start again to give fresh consent.',
        });
        stop();
      }
    }, 1000);
    let kill;
    function stop() {
      if (slot.stopping) return;
      slot.stopping = true;
      awaitingSample = null;
      clearInterval(check);
      if (!res.writableEnded) res.end();
      if (child.connected) child.send({ type: 'stop' }, () => {});
      kill = setTimeout(() => child.kill('SIGKILL'), 3200);
      kill.unref();
    }
    res.on('close', stop);
    child.on('message', (message) => {
      if (!message || slot.stopping) return;
      const { type, closed, at, ok } = message;
      if (type === 'device' && precheck) {
        const n = message.inputs === undefined ? 4 : message.inputs;
        const next = message.state === 'checking' && n === inputs - 1;
        if (!assessing || ![2,3,4].includes(n) || n < minimum ||
            (n !== inputs && !next) ||
            !['checking','ready','inconclusive'].includes(message.state)) {
          write({type:'error',message:'[CHECK-SELECTION] Input selection changed unexpectedly. Start a new session.'});
          return stop();
        }
        inputs = n;
        if (message.state !== 'checking') assessing = false;
        return write({type, state:message.state, ...(n < 4 ? {inputs:n} : {})});
      }
      if (assessing && type !== 'error') return;
      if ((type === 'check' || type === 'rhythm') &&
          ((inputs < 4 && message.kind === 'breath') || (inputs < 3 && message.kind === 'rate'))) return;
      if (type === 'sample' && typeof closed === 'boolean' && Number.isFinite(at)) {
        if (awaitingSample && !slot.stopping && !res.destroyed && !res.writableEnded) {
          const saving = memory.save(awaitingSample);
          awaitingSample = null;
          saving.then((saved) => write({ type: 'remembered', saved }));
        }
        write({ type, closed, at });
      } else if (type === 'check' && living) {
        const { kind, state } = message;
        if (checkKinds.has(kind) && checkStates.has(state)) write({ type, kind, state });
      } else if (type === 'rhythm' && living && Number.isFinite(at) && at > 0) {
        // Only forward the minimum animation fields. A rhythm packet can
        // neither unlock remembered credentials nor become a choice.
        const { kind, value } = message;
        if (Number.isFinite(value) &&
            (kind === 'breath' || ((kind === 'pulse' || kind === 'rate') && value > 0))) {
          write({ type, kind, at, value });
        }
      } else if (type === 'status')
        write({ type, ok: ok === true, message: String(message.message).slice(0, 180) });
      else if (type === 'error') {
        write({ type, message: String(message.message).slice(0, 180) });
        stop();
      }
    });
    child.on('error', () => {
      write({ type: 'error', message: 'Could not run the native camera service.' });
      stop();
    });
    child.once('close', () => {
      if (!slot.stopping)
        write({
          type: 'error',
          message: 'SDK process closed. Run npm run doctor and check your camera permissions.',
        });
      stop();
      clearTimeout(kill);
      if (active === slot) active = null;
    });
    write({ type: 'session', id: slot.id });
    child.send({ type: 'start', key: body.key.trim(), ...(living ? { living: true } : {}), ...(precheck ? { precheck: true, minimum } : {}) }, (err) => {
      if (err) stop();
    });
    body.key = '';
  });
  server.endSession = () => { active?.stop(); if (broker) broker.clear(); };
  server.once('close', () => { if (broker) broker.clear(); });
  return server;
}
module.exports = { createServer };
if (require.main === module) {
  const quick = process.argv.includes('--quick');
  const configuredKey = quick ? process.env.SMARTSPECTRA_API_KEY?.trim() : null;
  delete process.env.SMARTSPECTRA_API_KEY;
  const vault = quick ? require('./vault.cjs').credentialStore() : null;
  const server = createServer(launchWorker, { quick, configuredKey, vault });
  const port = Number(process.env.BLINKPRESS_PORT || (quick ? 0 : 4173));
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') return server.listen(0, '127.0.0.1');
    console.error('Local server unavailable. ' + e.code);
    process.exit(1);
  });
  server.once('listening', () => {
    const url = 'http://127.0.0.1:' + server.address().port + (quick ? '/?quick=1' : '');
    console.log(
      '\n  Blinkpress  /  The Night Post\n  Open ' +
        url +
        ' in Chrome or Edge.\n  Camera off. Press Ctrl+C to quit.\n',
    );
    if (process.argv.includes('--open')) {
      const [cmd, args] =
        process.platform === 'win32'
          ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
          : process.platform === 'darwin'
            ? ['open', [url]]
            : ['xdg-open', [url]];
      const p = spawn(cmd, args, { stdio: 'ignore', detached: true });
      p.on('error', () => {});
      p.unref();
    }
  });
  server.listen(port, '127.0.0.1');
  function quit() {
    server.endSession();
    server.close();
    setTimeout(() => process.exit(0), 3800).unref();
  }
  process.on('SIGINT', quit);
  process.on('SIGTERM', quit);
}
