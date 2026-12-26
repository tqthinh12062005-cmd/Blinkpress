// Capture a second, purpose-built canvas. Its only inputs are the illustration,
// studio labels and the SDK event stream. No page, audio or camera track enters it.
(() => {
  'use strict';
  // Local evidence thresholds. SDK time and performance.now() can have
  // different origins. Compare elapsed intervals only within each clock.
  const ENDING_MS = 1000, ENDING_GAP_MS = 500, ENDING_UPDATES = 4;
  // A second switch consumes only samples from this take. Compare its
  // decisions with the artwork after each sample. Store no history of times.
  // This checks application behavior. It cannot authenticate a physical camera.
  class TakeCheck {
    constructor(Switch, { windowMs, minMs }) {
      this.input = new Switch(windowMs, minMs);
      this.last = -Infinity;
      this.received = -Infinity;
      this.panels = 0;
      this.shown = -1;
      this.failed = false;
      this.failureReason = '';
      this.endAt = null;
      this.complete = null;
    }
    fail(reason) {
      if (this.failed || this.complete) return;
      this.failed = true;
      this.failureReason = reason;
    }
    invalidate() {
      this.input.reset();
      this.endAt = null;
      // Recovering the trace cannot retroactively verify the first second.
      if (this.panels === 3) this.fail('The signal paused during the one-second ending check. Stay in view until the camera stops.');
    }
    sample(at, closed, state, received = performance.now()) {
      if (this.failed || this.complete) return;
      if (!state.live || !state.ready || !Number.isFinite(at) ||
          !Number.isFinite(received) || received < this.received ||
          at <= this.last || typeof closed !== 'boolean') {
        this.fail('The sample stream could not be checked. Try a fresh recording.');
        return;
      }
      if (this.panels === 3) {
        // Cover the gap between the last choice and the first painted
        // ending too. A late batch cannot repair a pause on either clock.
        if (at - this.last > ENDING_GAP_MS || received - this.received > ENDING_GAP_MS)
          return this.invalidate();
        if (this.endAt !== null) this.endUpdates++;
      }
      this.last = at;
      this.received = received;
      if (this.panels === 3) return;
      const action = this.input.accept(at, closed);
      const delta = state.prints - this.panels;
      const paired = action === 'choose';
      const validMove = delta === 1 || (this.panels > 0 && delta === -1);
      if ((paired ? !validMove : delta !== 0) || state.armed !== (this.input.first !== null)) {
        this.fail('The blink pairs and story changes did not match. Try a fresh recording.');
        return;
      }
      this.panels = state.prints;
    }
    frame(now, state, hasTrace) {
      if (this.complete || this.failed) return;
      if (state.live && state.ready && hasTrace && state.prints === this.panels) {
        // A burst must not skip an illustration in the recorded walkthrough.
        if (this.panels > this.shown + 1) this.fail('The recording missed a panel. Wait for each illustration before the next pair.');
        else this.shown = this.panels;
      }
      if (this.failed || this.panels !== 3) return;
      if (!state.live || !state.ready || !hasTrace || !Number.isFinite(now) ||
          now < this.received || now - this.received > ENDING_GAP_MS) {
        this.invalidate();
        return;
      }
      if (!state.finished || state.prints !== 3 || state.blinks < 6 || state.samples < 12) {
        this.fail('The final panel or its blink counts could not be confirmed. Try a fresh recording.');
        return;
      }
      if (this.endAt === null) {
        this.endAt = now;
        this.endSource = this.last;
        this.endSamples = state.samples;
        this.endUpdates = 0;
      }
      // Check the actual stream, independently of the displayed counter.
      // A frozen trace or a burst already buffered at the first frame is
      // insufficient, even if the renderer continues to draw the page.
      if (state.samples !== this.endSamples + this.endUpdates) {
        this.fail('The ending sample count changed unexpectedly. Try a fresh recording.');
        return;
      }
      if (now - this.endAt >= ENDING_MS && this.received - this.endAt >= ENDING_MS &&
          this.last - this.endSource >= ENDING_MS && this.endUpdates >= ENDING_UPDATES) {
        this.complete = { samples: state.samples, blinks: state.blinks, prints: 3 };
      }
    }
  }
  // A completed story is distinct from a fully checked video. In particular,
  // the last choice can precede a tracking interruption or an encoding fault.
  function reportTake({ error, check, finalPrints }, decodes) {
    if (!error && decodes && finalPrints === 3 && !check.failed && check.complete) {
      return { status: 'Paired', reason: '' };
    }
    const reason = error || (!decodes
      ? 'The first frame could not be checked. Try another take in Chrome or Edge.'
      : finalPrints < 3
        ? 'Recording ended before three choices. Keep the tab open until it saves automatically.'
        : check.failureReason || 'The ending check did not finish. Stay in view until the automatic download.');
    return { status: 'Partial', reason };
  }
  // Measure what reached the WebM, separately from the blink-pair check.
  // A single frame cannot establish duration. Never extend the last frame
  // to the movie end or bridge a stall longer than half a second.
  const motionInputs = [
    ['breath', 'chest motion', 'Chest', 4], ['drift', 'breathing rate', 'Breathing rate', 3],
    ['glow', 'pulse rate', 'Pulse', 2],
  ];
  const inputCount = n => n === 2 || n === 3 ? n : 4;
  // Freeze the selected mode for the take. Only pass active illustration
  // coordinates to the renderer, even if an SDK packet includes extra fields.
  function activePose(state, inputs) {
    if (!state.live || !state.living || !state.ready || state.still ||
        (state.inputs != null && state.inputs !== inputs)) return null;
    let pose = null;
    for (const [key, , , minimum] of motionInputs) {
      if (inputs >= minimum && Number.isFinite(state.pose?.[key])) {
        pose ??= {};
        pose[key] = state.pose[key];
      }
    }
    return pose;
  }
  function channelLabels(state, ready) {
    return motionInputs.map(([key, , title, minimum]) => {
      const off = inputCount(state.inputs) < minimum;
      const active = !off && ready && !state.still && Number.isFinite(state.pose?.[key]);
      const status = off ? 'Off' : state.still ? 'Art paused' : active ? 'Live' : 'Waiting';
      return { text: title + ' · ' + status, active };
    });
  }
  class MotionOverlap {
    constructor(inputs = 4) {
      this.inputs = inputCount(inputs);
      this.shown = new Set();
      this.epoch = 0;
      this.last = null;
      this.longest = null;
    }
    interrupt() { this.epoch++; }
    capture(state, visible) {
      const pose = visible && activePose(state, this.inputs);
      const used = pose ? motionInputs.filter(([key]) => Number.isFinite(pose[key])) : [];
      // An interruption during async encoding belongs *after* this frame.
      return { epoch: this.epoch, used };
    }
    added(at, { epoch, used }) {
      for (const [, name] of used) this.shown.add(name);
      if (used.length !== this.inputs - 1) {
        this.last = null;
        return;
      }
      if (this.last === null || this.lastEpoch !== epoch || at - this.last > 500 || at <= this.last)
        this.since = at;
      this.last = at;
      this.lastEpoch = epoch;
      this.longest = Math.max(this.longest ?? 0, at - this.since);
    }
    note() {
      const names = motionInputs.map(([, name]) => name).filter(name => this.shown.has(name));
      const off = this.inputs === 3 ? ' Chest motion off.' :
        this.inputs === 2 ? ' Chest motion and breathing rate off.' : '';
      const used = off + ' Animation used ' + (names.join(', ') || 'no additional signals') + '.';
      const mode = this.inputs === 3 ? 'Trio' : this.inputs === 2 ? 'Duo' : 'Together';
      if (this.longest === null) return used + (this.inputs === 4
        ? ' No frame showed all three with a live blink trace.'
        : ' No frame showed all selected inputs with a live blink trace.');
      if (this.longest === 0) return used + ' ' + mode + ' with the blink trace in isolated frames only.';
      const seconds = this.longest < 100 ? 'under 0.1' : (Math.floor(this.longest / 100) / 10).toFixed(1);
      return used + ' ' + mode + ' for ' + seconds + ' s (longest recorded stretch with a live blink trace).';
    }
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = { TakeCheck, reportTake, MotionOverlap, activePose, channelLabels };
    return;
  }
  const W = 1600,
    H = 900,
    FPS = 10,
    HISTORY = 120;
  const ink = '#142e34',
    teal = '#155750',
    red = '#b73d24';
  const gold = '#ffd16e',
    paper = '#f7f2e5',
    white = '#fffdf6';
  const serif = 'Georgia, "Times New Roman", serif';
  const sans = 'Arial, sans-serif',
    mono = '"Courier New", monospace';

  function drawFrame(ctx, art, state, trace, elapsed) {
    const rect = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    };
    const label = (
      text,
      x,
      y,
      px,
      color = ink,
      weight = 500,
      family = sans,
      align = 'left',
      width = W,
    ) => {
      ctx.font = weight + ' ' + px + 'px ' + family;
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.fillText(text, x, y, width);
    };
    const ready = state.ready && trace.length > 0;
    const latest = ready ? trace.at(-1) : null;
    const length = Math.floor(elapsed / 1000);
    const time = [Math.floor(length / 60), length % 60].map((v) => String(v).padStart(2, '0')).join(':');
    rect(0, 0, W, H, paper);

    // An eye-shaped printer's mark.
    ctx.beginPath();
    ctx.moveTo(42, 60);
    ctx.bezierCurveTo(64, 29, 94, 29, 116, 60);
    ctx.bezierCurveTo(94, 91, 64, 91, 42, 60);
    ctx.fillStyle = red;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(79, 60, 11, 0, Math.PI * 2);
    ctx.fillStyle = white;
    ctx.fill();
    label('Blinkpress', 130, 77, 54, ink, 700, serif, 'left', 263);
    rect(413, 38, 2, 43, '#bfbaa9');
    label('One blink holds a choice. A second confirms it.', 442, 69, 28, ink, 500, sans, 'left', 656);
    rect(1165, 37, 260, 46, ready ? teal : ink);
    label(ready ? 'LIVE  /  CAMERA' : 'WAITING FOR SIGNAL', 1295, 68, 20, white, 700, sans, 'center');
    label(time, 1554, 71, 32, ink, 700, mono, 'right');

    // Fit the entire artboard, including the edges of every comic panel.
    rect(42, 115, 1016, 684, ink);
    rect(44, 117, 1012, 680, white);
    const k = Math.min(996 / art.width, 664 / art.height);
    const w = k * art.width,
      h = k * art.height;
    ctx.drawImage(art, 550 - w / 2, 457 - h / 2, w, h);

    rect(1086, 115, 470, 268, ink);
    label('SmartSpectra Node SDK 3.5.0', 1110, 155, 26, white, 700);
    label('face.blinking.detected', 1110, 193, 22, '#c0e3db', 600, mono, 'left', 298);
    label(ready ? (latest ? '1  Blink' : '0  No blink') : '—', 1532, 193, 21, gold, 700, sans, 'right');
    [229, 298].forEach((y, i) => {
      label(String(1 - i), 1110, y + 7, 19, white, 600, mono);
      rect(1138, y, 394, 1, '#668585');
    });
    // One column per incoming sample, independent of output video cadence.
    // A one-sample true value survives even between two rendered frames.
    if (ready) {
      const step = 394 / HISTORY;
      ctx.beginPath();
      trace.forEach((blink, i) => {
        const x = 1532 - (trace.length - i) * step,
          y = blink ? 229 : 298;
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
        ctx.lineTo(x + step, y);
      });
      ctx.lineWidth = 4;
      ctx.strokeStyle = gold;
      ctx.stroke();
    }
    label(state.samples.toLocaleString('en-US') + (state.samples === 1 ? ' sample' : ' samples'), 1110, 355, 22, white, 700);
    label(
      state.blinks + (state.blinks === 1 ? ' accepted blink' : ' accepted blinks'),
      1532,
      355,
      22,
      white,
      700,
      sans,
      'right',
    );

    const phase = state.finished
      ? 'STORY COMPLETE'
      : !ready
        ? 'PAUSED'
        : state.armed
          ? 'CHOICE HELD'
          : 'SCANNING';
    label(phase, 1086, 429, 22, state.armed ? red : teal, 700);
    label(state.prints + ' / 3 choices', 1556, 429, 21, ink, 700, sans, 'right');
    const headline =
      !ready ? (state.finished ? 'Page complete. Signal paused.' : 'Waiting for a stable signal.') :
        state.headline || (state.finished ? 'Your story is ready.' : 'Watch the highlight.');
    ctx.font = '700 31px ' + serif;
    const lines = [''];
    for (const word of headline.split(/\s+/)) {
      const line = (lines.at(-1) + ' ' + word).trim();
      if (lines.length === 1 && lines[0] && ctx.measureText(line).width > 470) lines.push(word);
      else lines[lines.length - 1] = line;
    }
    lines.forEach((line, i) =>
      label(line, 1086, 486 - (lines.length - 1) * 16 + 34 * i, 31, ink, 700, serif, 'left', 470),
    );
    const choices = state.choices;
    const stride = Math.min(72, 286 / Math.max(choices.length, 1));
    choices.forEach((text, i) => {
      const y = 521 + i * stride;
      const selected = i === state.focus;
      const fill = selected ? (state.armed ? red : teal) : '#eae5d5';
      rect(1086, y, 470, stride - 8, fill);
      const baseline = y + (stride - 8) / 2 + 9;
      if (selected) {
        ctx.fillStyle = gold;
        ctx.beginPath();
        ctx.moveTo(1113, baseline - 20);
        ctx.lineTo(1131, baseline - 9);
        ctx.lineTo(1113, baseline + 2);
        ctx.fill();
      } else {
        label(String(i + 1).padStart(2, '0'), 1120, baseline - 1, 21, teal, 700, sans, 'center');
      }
      label(
        text,
        1153,
        baseline,
        Math.min(27, stride * 0.5),
        selected ? white : ink,
        selected ? 700 : 500,
        sans,
        'left',
        384,
      );
    });
    if (state.finished && !choices.length) {
      label('The End', 1321, 680, 68, red, 700, serif, 'center');
    }
    rect(42, 824, 1514, 2, '#c9c3b4');
    if (state.living) {
      const mode = state.inputs === 3 ? 'TRIO · 3 INPUTS' : state.inputs === 2 ? 'DUO · 2 INPUTS' : 'LIVING COMICS';
      label(mode, 42, 870, 22, teal, 700, sans, 'left', 188);
      channelLabels(state, ready).forEach(({text, active}, index) => {
        label(text, [251, 491, 827][index], 870, 22, active ? teal : ink, active ? 700 : 500);
      });
      label('No face, audio or numeric rates saved.', 1556, 870, 21, ink, 500, sans, 'right', 467);
      return;
    }
    label('BLINKPRESS     /     HANDS-FREE STORY STUDIO', 42, 870, 20, teal, 700);
    label(
      'This video includes blink signals. No face or audio is recorded.',
      1556,
      870,
      22,
      ink,
      500,
      sans,
      'right',
    );
  }

  // Each frame is an independent VP8 picture, extracted from a lossy WebP.
  // This path never creates camera/audio tracks or starts MediaRecorder.
  const outputWidth = 1280, outputHeight = 720;
  const soft = { alpha: false, willReadFrequently: true };
  function surface(w, h) {
    const el = document.createElement('canvas');
    el.width = w;
    el.height = h;
    const ctx = el.getContext('2d', soft);
    if (!ctx) throw Error('No canvas');
    return { el, ctx };
  }
  function picture(el) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('WebP timeout')), 4200);
      el.toBlob(blob => {
        clearTimeout(timer);
        if (!blob || blob.type !== 'image/webp' || !blob.size) return reject(Error('WebP unavailable'));
        blob.arrayBuffer().then(data => resolve(new Uint8Array(data)), reject);
      }, 'image/webp', 0.83);
    });
  }
  // Read a small area of the artwork, not merely a paper border or label.
  function showsArt(ctx, x, y, w, h) {
    if (ctx.isContextLost?.()) return false;
    // At least two colors in the central part of the comic.
    const pix = ctx.getImageData(Math.floor(x + w * .17), Math.floor(y + h * .39),
      Math.max(2, Math.floor(w * .64)), 3).data;
    let low = 765, high = 0;
    for (let i = 0; i < pix.length; i += 4) {
      const sum = pix[i] + pix[i + 1] + pix[i + 2];
      low = Math.min(low, sum);
      high = Math.max(high, sum);
    }
    return high > 72 && high - low > 14;
  }
  function playable(url, probe = false) {
    return new Promise(resolve => {
      const video = document.createElement('video');
      const done = ok => {
        clearTimeout(timer);
        video.onloadeddata = video.onerror = null;
        video.removeAttribute('src');
        video.load();
        resolve(ok);
      };
      const timer = setTimeout(() => done(false), 5500);
      video.preload = 'auto';
      video.muted = true;
      video.onerror = () => done(false);
      video.onloadeddata = () => {
        try {
          if (video.videoWidth !== outputWidth || video.videoHeight !== outputHeight) return done(false);
          const { ctx } = surface(160, 90);
          ctx.drawImage(video, 0, 0, 160, 90);
          done(probe ? showsArt(ctx, 0, 0, 160, 90) : showsArt(ctx, 5, 12, 99, 66));
        } catch { done(false); }
      };
      video.src = url;
    });
  }
  async function selfTest() {
    const { el, ctx } = surface(outputWidth, outputHeight);
    const mux = new window.BlinkWebM(outputWidth, outputHeight);
    for (let i = 0; i < 2; i++) {
      const art = surface(1008, 672);
      window.NightPost.draw(art.el, i ? [1] : []);
      if (!showsArt(art.ctx, 0, 0, 1008, 672)) return false;
      ctx.fillStyle = ink;
      ctx.fillRect(0, 0, el.width, el.height);
      ctx.drawImage(art.el, 136, 24);
      mux.add(await picture(el), i * 200);
    }
    const url = URL.createObjectURL(mux.finish(400));
    try { return await playable(url, true); }
    finally { URL.revokeObjectURL(url); }
  }

  window.makeRecorder = ({ canvas, read, notify }) => {
    let session = null;
    function stop() {
      const s = session;
      if (!s || s.ending) return;
      s.ending = true;
      const final = read();
      s.finalPrints = final.prints;
      s.finalRoute = final.route.slice();
      clearTimeout(s.loop);
      clearTimeout(s.limit);
      s.duration = Math.max(1, Math.round(performance.now() - s.started));
      // Release the live lease even if an encoder callback is still pending.
      queueMicrotask(() => finish(s));
    }
    async function finish(s) {
      if (session !== s) return;
      notify('Camera off. Checking your WebM recording…', false);
      try {
        await s.writing;
        if (!s.mux.count || !s.received || !s.rendered) {
          session = null;
          notify(s.error || 'Recording stopped before the first frame. Wait for REC and keep the tab visible.', false);
          return;
        }
        const blob = s.mux.finish(Math.max(s.duration, s.lastTime + 100));
        const url = URL.createObjectURL(blob);
        const decodes = await playable(url).catch(() => false);
        const { status, reason } = reportTake(s, decodes);
        const complete = status === 'Paired';
        const link = document.createElement('a');
        link.href = url;
        link.download = 'Blinkpress-' + status + '-' +
          new Date().toISOString().replace(/[:.]/g, '-') + '.webm';
        document.body.appendChild(link);
        try { link.click(); } finally { link.remove(); }
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        session = null;
        const motionNote = s.motion?.note() || '';
        const message = complete
          ? 'Three paired choices and the ending were shown. Check Downloads or save another copy.'
          : 'Partial take · ' + s.finalPrints + ' / 3 choices. ' + reason;
        notify(message + motionNote, false, complete ? null : { n: s.finalPrints, reason });
        if (decodes && s.finalPrints === 3) {
          // A partial review never dispatches the success event.
          const detail = { blob, living: s.living, inputs: s.inputs, motionNote, route: s.finalRoute, filename: link.download, reason, ...s.check.complete };
          window.dispatchEvent(new CustomEvent(complete ? 'blinkpress:completed' : 'blinkpress:partial', { detail }));
        }
      } catch {
        session = null;
        notify('Could not assemble the WebM file. Close other tabs, then reopen the recorder in Edge or Chrome.', false);
      }
    }

    // Rendering uses an independent, memory-backed comic. The visible browser
    // canvas can lose its graphics context without blanking the recording.
    function paint(s, state, elapsed) {
      const key = state.route.join('.');
      const pose = state.living && state.ready && !state.still ? state.pose : null;
      if (!s.art || s.art.ctx.isContextLost?.()) {
        s.art = s.efficient ? surface(840, 560) : surface(1008, 672);
        s.key = null;
      }
      if (key !== s.key || pose || s.wasAnimated) {
        window.NightPost.draw(s.art.el, state.route, pose || undefined);
        s.wasAnimated = !!pose;
        if (!showsArt(s.art.ctx, 0, 0, s.art.el.width, s.art.el.height)) throw Error('Missing artwork');
        s.key = key;
      }
      if (s.sheet.ctx.isContextLost?.()) s.sheet = surface(outputWidth, outputHeight);
      const ctx = s.sheet.ctx;
      ctx.setTransform(outputWidth / W, 0, 0, outputHeight / H, 0, 0);
      drawFrame(ctx, s.art.el, state, s.trace, elapsed);
      if (!showsArt(ctx, 40, 100, 796, 531)) throw Error('Blank frame');
      // The preview only receives a copy. A missing or lost visible context
      // must not change the recorded frame or trigger a second art render.
      if (s.efficient && canvas && !canvas.hidden) {
        try {
          const preview = canvas.getContext('2d', soft);
          if (preview && !preview.isContextLost?.())
            preview.drawImage(s.art.el, 0, 0, canvas.width, canvas.height);
        } catch { /* Independent video output remains available. */ }
      }
      return s.sheet.el;
    }
    async function frame(s) {
      const source = read();
      const state = { ...source, inputs: s.inputs, pose: s.living ? activePose(source, s.inputs) : null };
      if (!state.live || s.ending || session !== s) return stop();
      const now = performance.now();
      const at = s.mux.count ? Math.max(s.lastTime + 1, Math.round(now - s.started)) : 0;
      const visible = state.ready && !!s.trace.length;
      const motionFrame = s.motion?.capture(state, visible && !document.hidden);
      if (!state.ready) s.trace.length = 0;
      try {
        let shot;
        try { shot = paint(s, state, at); }
        catch {
          s.key = null;
          s.sheet = surface(outputWidth, outputHeight);
          shot = paint(s, state, at);
        }
        // Validate the frame's state at capture time. Any encoding error
        // forces a partial file, including an error on the very last frame.
        s.check.frame(now, state, visible);
        const bytes = await picture(shot);
        s.mux.add(bytes, at);
        s.motion?.added(at, motionFrame);
        s.lastTime = at;
        if (visible) s.rendered = true;
        if (s.mux.bytes > 140 * 1024 * 1024) {
          s.error = 'Local video memory limit reached. Try a shorter take.';
          return stop();
        }
      } catch {
        s.error = 'A canvas frame could not be saved. Close other tabs and reopen Blinkpress in Chrome or Edge.';
        return stop();
      }
      if (!s.ending) s.loop = setTimeout(() => { s.writing = frame(s); },
        Math.max(2, 1000 / (s.efficient ? 6 : FPS) - (performance.now() - now)));
    }
    function start() {
      if (session) return;
      const initial = read();
      if (!initial.live) return notify('Start a live SmartSpectra session before recording.', false);
      try {
        const living = initial.living, inputs = living ? inputCount(initial.inputs) : 1;
        const s = session = {
          sheet: surface(outputWidth, outputHeight), key: null, art: null,
          inputs, efficient: !!living && initial.efficient === true,
          living, motion: living ? new MotionOverlap(inputs) : null, wasAnimated: false,
          mux: new window.BlinkWebM(outputWidth, outputHeight), trace: [], started: performance.now(),
          check: new TakeCheck(window.BlinkSwitch, initial), lastTime: 0,
        };
        // Defer until the triggering sample has reached both switches.
        s.loop = setTimeout(() => { s.writing = frame(s); }, 0);
        s.limit = setTimeout(stop, 120000);
        notify('Recording WebM. Keep this tab visible until the story ends.', true);
      } catch {
        if (session) stop();
        notify('The WebM recorder could not start. Reload Blinkpress and check video support.', false);
      }
    }
    function pauseMotion() { session?.motion?.interrupt(); }
    function invalidate() {
      if (!session || session.ending) return;
      pauseMotion();
      session.trace.length = 0;
      session.check.invalidate();
    }
    function sample(at, closed) {
      if (!session || session.ending || typeof closed !== 'boolean' || !read().live) return;
      session.check.sample(at, closed, read());
      session.received = true;
      session.trace.push(closed);
      if (session.trace.length > HISTORY) session.trace.shift();
    }
    return {
      start, stop, sample, invalidate, selfTest, pauseMotion,
      isRecording: () => Boolean(session && !session.ending),
      isFinalizing: () => Boolean(session?.ending),
    };
  };
})();
