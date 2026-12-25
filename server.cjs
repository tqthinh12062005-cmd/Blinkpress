'use strict';
const http = require('node:http'),
  path = require('node:path'),
  fs = require('node:fs');
const { fork, spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const pages = new Map(
  ['index.html', 'style.css', 'input.js', 'timing.js', 'art.js', 'recorder.js', 'app.js'].map((f) => ['/' + f, f]),
);
pages.set('/', 'index.html');
function launchWorker() {
  return fork(path.join(__dirname, 'worker.cjs'), [], {
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    windowsHide: true,
  });
}
function createServer(openWorker = launchWorker) {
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
    if (req.method !== 'POST' || !['/capture', '/lease', '/stop'].includes(req.url))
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
    if (req.url !== '/capture') {
      if (!active || body?.id !== active.id || active.stopping) return end(409, 'Session ended.');
      if (req.url === '/stop') active.stop();
      else active.ping = Date.now();
      return end(200, 'OK');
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
    const now = Date.now();
    const slot = (active = { id: randomUUID(), ping: now, stopping: false, stop });
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8' });
    function write(event) {
      if (res.destroyed || res.writableEnded || slot.stopping) return;
      if (!res.write(JSON.stringify(event) + '\n')) stop();
    }
    const check = setInterval(() => {
      if (Date.now() - slot.ping > 8000 || Date.now() - now > 300000) {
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
      clearInterval(check);
      if (!res.writableEnded) res.end();
      if (child.connected) child.send({ type: 'stop' }, () => {});
      kill = setTimeout(() => child.kill('SIGKILL'), 3200);
      kill.unref();
    }
    res.on('close', stop);
    child.on('message', (message) => {
      if (!message) return;
      const { type, closed, at, ok } = message;
      if (type === 'sample' && typeof closed === 'boolean' && Number.isFinite(at))
        write({ type, closed, at });
      else if (type === 'status')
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
    child.send({ type: 'start', key: body.key.trim() }, (err) => {
      if (err) stop();
    });
    body.key = '';
  });
  server.endSession = () => active?.stop();
  return server;
}
module.exports = { createServer };
if (require.main === module) {
  const server = createServer();
  const port = Number(process.env.BLINKPRESS_PORT || 4173);
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') return server.listen(0, '127.0.0.1');
    console.error('Local server unavailable. ' + e.code);
    process.exit(1);
  });
  server.once('listening', () => {
    const url = 'http://127.0.0.1:' + server.address().port;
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
