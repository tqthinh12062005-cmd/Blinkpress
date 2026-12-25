// Capture a second, purpose-built canvas. Its only inputs are the illustration,
// studio labels and the SDK event stream. No page, audio or camera track enters it.
(() => {
  'use strict';
  // A second switch consumes only samples from this take. Compare its
  // decisions with the artwork after each sample. Store no history of times.
  // This checks application behavior. It cannot authenticate a physical camera.
  class TakeCheck {
    constructor(Switch, { windowMs, minMs }) {
      this.input = new Switch(windowMs, minMs);
      this.last = -Infinity;
      this.panels = 0;
      this.shown = -1;
      this.failed = false;
      this.endAt = null;
      this.complete = null;
    }
    invalidate() {
      this.input.reset();
      this.endAt = null;
      // If the last pair was never rendered, recovering later cannot show
      // its effect. A subsequent clean take is needed.
      if (this.panels === 3 && !this.complete) this.failed = true;
    }
    sample(at, closed, state) {
      if (this.failed || this.complete) return;
      if (!state.live || !state.ready || !Number.isFinite(at) ||
          at <= this.last || typeof closed !== 'boolean') {
        this.failed = true;
        return;
      }
      this.last = at;
      if (this.panels === 3) return;
      const action = this.input.accept(at, closed);
      const delta = state.prints - this.panels;
      const paired = action === 'choose';
      const validMove = delta === 1 || (this.panels > 0 && delta === -1);
      if ((paired ? !validMove : delta !== 0) || state.armed !== (this.input.first !== null)) {
        this.failed = true;
        return;
      }
      this.panels = state.prints;
    }
    frame(now, state, hasTrace) {
      if (this.complete || this.failed) return;
      if (state.live && state.ready && hasTrace && state.prints === this.panels) {
        // A burst must not skip an illustration in the recorded walkthrough.
        if (this.panels > this.shown + 1) this.failed = true;
        else this.shown = this.panels;
      }
      if (this.failed || this.panels !== 3) return;
      if (!state.live || !state.ready || !hasTrace || !state.finished ||
          state.prints !== 3 || state.blinks < 6 || state.samples < 12) {
        this.failed = true;
        return;
      }
      if (this.endAt === null) {
        this.endAt = now;
        this.endSamples = state.samples;
      }
      if (now - this.endAt >= 1000 && state.samples > this.endSamples) {
        this.complete = { samples: state.samples, blinks: state.blinks, prints: 3 };
      }
    }
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = { TakeCheck };
    return;
  }
  const W = 1600,
    H = 900,
    FPS = 24,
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
    label(state.samples.toLocaleString('en-US') + ' samples', 1110, 355, 22, white, 700);
    label(
      state.blinks + (state.blinks === 1 ? ' blink' : ' blinks'),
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
      !ready ? 'Waiting for a stable signal.' : state.headline || (state.finished ? 'Your story is ready.' : 'Watch the highlight.');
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

  function checkFirstFrame(url) {
    return new Promise((resolve) => {
      const video = document.createElement('video');
      function done(ok) {
        clearTimeout(timeout);
        video.onloadeddata = video.onerror = null;
        video.removeAttribute('src');
        video.load();
        resolve(ok);
      }
      const timeout = setTimeout(() => done(false), 5000);
      video.muted = true;
      video.preload = 'auto';
      video.onloadeddata = () => done(video.videoWidth === W && video.videoHeight === H);
      video.onerror = () => done(false);
      video.src = url;
    });
  }

  window.makeRecorder = ({ canvas, read, notify }) => {
    let session = null;

    function stop() {
      const s = session;
      if (!s || s.ending) return;
      s.ending = true;
      clearInterval(s.loop);
      clearTimeout(s.limit);
      if (s.writer.state !== 'inactive') s.writer.stop();
      s.stream.getTracks().forEach((track) => track.stop());
    }

    async function finish(s) {
      if (s !== session) return;
      stop();
      if (s.error || !s.chunks.length) {
        session = null;
        notify('No video saved. Try a recent desktop Chrome or Edge browser.', false);
        return;
      }
      if (!s.received || !s.rendered) {
        session = null;
        notify('No live blink samples reached the video. Wait for a signal and try again.', false);
        return;
      }
      const format = s.chunks[0].type || s.writer.mimeType;
      const blob = new Blob(s.chunks, { type: format });
      const url = URL.createObjectURL(blob);
      // End capture and drop the lease before loading a local blob. Until
      // review finishes, a second session must not take over this recorder.
      notify('Camera off. Checking the recording…', false);
      const decodes = await checkFirstFrame(url).catch(() => false);
      const complete = decodes && s.check.complete;
      session = null;
      const link = document.createElement('a');
      link.href = url;
      link.download =
        (complete ? 'Blinkpress-Paired-' : 'Blinkpress-Partial-') +
        new Date().toISOString().replace(/[:.]/g, '-') +
        (format.includes('mp4') ? '.mp4' : '.webm');
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      const result = complete
        ? 'Three paired choices and the ending were shown. The first frame decoded.'
        : !decodes
          ? 'Partial take. The first frame could not be checked. Try another browser.'
          : 'Partial take. Record three paired choices and keep the signal steady through the ending.';
      notify(result + ' Review the file in Downloads. It contains blink data.', false);
      if (complete) {
        window.dispatchEvent(new CustomEvent('blinkpress:completed', { detail: { blob, ...complete } }));
      }
    }

    function start() {
      if (session) return;
      if (!read().live) {
        notify('Start a live SmartSpectra session before recording.', false);
        return;
      }
      const sheet = document.createElement('canvas');
      sheet.width = W;
      sheet.height = H;
      let stream;
      try {
        const ctx = sheet.getContext('2d', { alpha: false });
        const mimeType = ['video/mp4;codecs=avc1.42E028', 'video/webm;codecs=vp8', 'video/webm'].find(
          (type) => MediaRecorder.isTypeSupported(type),
        );
        if (!mimeType || !ctx) throw new Error('Unsupported recording format');
        stream = sheet.captureStream(FPS);
        const writer = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4500000 });
        const s = { writer, stream, trace: [], chunks: [], started: performance.now(),
          check: new TakeCheck(window.BlinkSwitch, read()) };
        const render = () => {
          const state = read();
          if (!state.live || s.ending) return stop();
          if (!state.ready) s.trace.length = 0;
          drawFrame(ctx, canvas, state, s.trace, performance.now() - s.started);
          if (state.ready && s.trace.length) s.rendered = true;
          s.check.frame(performance.now(), state, s.trace.length > 0);
        };
        writer.ondataavailable = (event) => {
          if (event.data.size) s.chunks.push(event.data);
        };
        writer.onerror = () => {
          s.error = true;
          stop();
        };
        writer.onstop = () => finish(s);
        writer.start(1000);
        session = s;
        if (!read().live) return stop();
        render();
        s.loop = setInterval(render, 1000 / FPS);
        s.limit = setTimeout(stop, 120000);
      } catch {
        if (session) {
          session.error = true;
          return stop();
        }
        stream?.getTracks().forEach((track) => track.stop());
        notify('Video capture is unavailable. Try desktop Chrome or Edge.', false);
        return;
      }
      notify('Recording artwork and live blink data. Stop to save, or wait up to 2 minutes.', true);
    }

    function invalidate() {
      if (!session || session.ending) return;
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
      start, stop, sample, invalidate,
      isRecording: () => Boolean(session && !session.ending),
      isFinalizing: () => Boolean(session?.ending),
    };
  };
})();
