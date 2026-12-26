// Living Comics. Rates set the tempo of illustrations. They do not tell us
// the timing of individual heartbeats or the onset of an inhale. Only the
// SDK chest trace drives the direct up/down displacement. No blink input here.
(function (root) {
  'use strict';
  const limit = { breath: 1500, pulse: 6000, rate: 6000 };
  const clamp = x => Math.min(1, Math.max(-1, x));
  const phaseAt = (s, now) => (s.phase + (now - s.seen) * s.value / 60000) % 1;
  class LivingMotion {
    constructor() { this.reset(); }
    reset() {
      this.channels = Object.create(null);
      this.history = [];
      this.lift = null;
    }
    push(msg, now) {
      if (msg?.type !== 'rhythm' || !Number.isFinite(now)) return false;
      const { kind, at, value } = msg;
      if (typeof kind !== 'string' || !Object.hasOwn(limit, kind) ||
          !Number.isFinite(at) || at < 0 || !Number.isFinite(value) ||
          (kind !== 'breath' && (value <= 0 || value > 1000))) return false;
      const prev = this.channels[kind];
      if (prev && (at <= prev.at || now < prev.seen)) return false;
      const fresh = prev && !prev.rejected && now - prev.seen < limit[kind] && at - prev.at < limit[kind];
      let phase = 0;
      if (kind === 'breath') {
        if (!fresh) { this.history = []; this.lift = null; }
        // Smooth against source time even if several readings arrive together.
        const alpha = fresh ? -Math.expm1(-(at - prev.at) / 120) : 1;
        const filtered = fresh ? prev.filtered * (1 - alpha) + value * alpha : value;
        const h = this.history;
        h.push({ at, filtered });
        while (h.length > 480 || h[0].at < at - 10000) h.shift();
        // Require a baseline. Clip tail outliers when finding local contrast.
        // A flat trace never produces an invented breathing cycle.
        if (h.length >= 6 && at - h[0].at >= 800) {
          const v = h.map(x => x.filtered).sort((a, b) => a - b);
          const i = Math.floor(v.length * 0.05);
          const low = v[i], high = v[v.length - 1 - i], range = high - low;
          const target = range > 1e-8 && Number.isFinite(range) ?
            clamp(2 * (filtered - low) / range - 1) : 0;
          const mix = -Math.expm1(-(at - prev.at) / 155);
          this.lift = (this.lift || 0) * (1 - mix) + target * mix;
        }
        this.channels.breath = { at, seen: now, filtered };
      } else {
        if (fresh) phase = phaseAt(prev, now);
        this.channels[kind] = { at, seen: now, phase, value };
      }
      return true;
    }
    reject({kind, state}) {
      // Drop a failing channel immediately, even inside its previous time
      // window. Retain its source watermark so a replay cannot revive it.
      if (typeof kind !== 'string' || !Object.hasOwn(limit,kind) ||
          typeof state !== 'string' || !Object.hasOwn(checkLabels,state) || state === 'accepted') return false;
      if (this.channels[kind]) this.channels[kind].rejected = true;
      if (kind === 'breath') { this.lift = null; this.history.length = 0; }
      return true;
    }
    frame(now) {
      const get = k => {
        const s = this.channels[k];
        return s && !s.rejected && now >= s.seen && now - s.seen < limit[k] ? s : null;
      };
      const trace = get('breath'), p = get('pulse'), r = get('rate');
      if (!trace && this.channels.breath && now >= this.channels.breath.seen) {
        this.history.length = 0;
        this.lift = null;
      }
      return {
        breath: trace ? this.lift : null,
        glow: p ? (1 - Math.cos(2 * Math.PI * phaseAt(p, now))) / 2 : null,
        drift: r ? Math.sin(2 * Math.PI * phaseAt(r, now)) : null,
        pulse: p?.value ?? null,
        rate: r?.value ?? null,
      };
    }
  }
  // The guided mode only. The last accepted blink capture and all selected
  // artwork channels must be fresh at the same time. Diagnostic labels
  // never provide measurements and cannot, by themselves, qualify a take.
  const checkLabels = Object.freeze({
    clock: 'Clock mismatch', late: 'Sample too old', view: 'Check framing',
    unstable: 'Not stable yet', weak: 'Low confidence',
    invalid: 'Invalid reading', accepted: 'Warming up',
  });
  class SignalCheck {
    constructor(inputs = 4) {
      if (![2,3,4].includes(inputs)) throw new RangeError('Unexpected input selection');
      this.inputs = inputs;
      this.notes = Object.create(null);
      this.since = null;
      this.last = null;
      this.seen = new Set();
      this.interruptions = 0;
    }
    includes(kind) {
      return kind === 'blink' || kind === 'pulse' || (this.inputs >= 3 && kind === 'rate') ||
        (this.inputs === 4 && kind === 'breath');
    }
    note({kind, state}) {
      if (!this.includes(kind)) return;
      if (typeof kind === 'string' && Object.hasOwn(limit, kind) &&
          typeof state === 'string' && Object.hasOwn(checkLabels, state)) this.notes[kind] = state;
    }
    label(kind, frame) {
      if (!this.includes(kind)) return 'Off';
      if (Number.isFinite(frame?.[kind])) return 'Ready';
      const note = this.notes[kind];
      if (note === 'accepted' && this.seen.has(kind)) return 'Waiting for update';
      return checkLabels[note] || 'No sample yet';
    }
    resetHold() { this.since = this.last = null; }
    lostView() { this.interruptions++; this.resetHold(); }
    observe(now, frame, allow) {
      for (const kind of Object.keys(limit))
        if (this.includes(kind) && Number.isFinite(frame?.[kind])) this.seen.add(kind);
      if (!allow || !Number.isFinite(now) ||
          !Number.isFinite(frame?.glow) || !Number.isFinite(frame?.pulse) ||
          (this.inputs >= 3 && (!Number.isFinite(frame?.drift) || !Number.isFinite(frame?.rate))) ||
          (this.inputs === 4 && !Number.isFinite(frame?.breath))) {
        this.resetHold();
        return false;
      }
      if (this.last === null || now < this.last || now - this.last > 1500) this.since = now;
      this.last = now;
      return now - this.since >= 2000;
    }
    report(frame, ready, still) {
      // Report only a local support category and fixed channel labels.
      // Labels show what the app could use, not a proposed medical cause.
      const labels = ['breath','rate','pulse'].map(kind=>this.label(kind,frame));
      const [code,help] = still ? ['PAUSED','Art was paused. Select Resume art if comfortable.'] :
        !ready ? ['VIEW','Check the camera view. Use front light and keep your face and shoulders centered.'] :
        labels.includes('Clock mismatch') ? ['CLOCK','The app rejected a timestamp. Keep this code for troubleshooting.'] :
        labels.includes('Sample too old') ? ['STALE','Close busy apps and use a steady camera with even light.'] :
        labels.includes('No sample yet') ? ['MISSING','For inputs marked “No sample yet”, check access to those metrics in Presage. Keep your face and upper chest in view.'] :
        labels.some(x=>x !== 'Ready' && x !== 'Off') ? ['QUALITY','Keep your face and upper chest in steady light. Breathe normally without talking.'] :
        ['HOLD','All selected inputs are currently visible. The sustained hold and open-eye check did not finish in time.'];
      return '[SIGNAL-' + code + '] Signal check stopped after 90 s. No clip started. Blink input: ' + (ready ? 'ready' : 'waiting') +
        ' · Chest: ' + labels[0] + ' · Breathing rate: ' + labels[1] +
        ' · Pulse: ' + labels[2] + ' · View interruptions: ' + this.interruptions + '. ' + help;
    }
  }
  if (typeof module === 'object' && module.exports) module.exports = { LivingMotion, SignalCheck };
  else { root.LivingMotion = LivingMotion; root.SignalCheck = SignalCheck; }
})(globalThis);
