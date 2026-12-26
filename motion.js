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
      const fresh = prev && now - prev.seen < limit[kind] && at - prev.at < limit[kind];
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
    frame(now) {
      const get = k => {
        const s = this.channels[k];
        return s && now >= s.seen && now - s.seen < limit[k] ? s : null;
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
  if (typeof module === 'object' && module.exports) module.exports = { LivingMotion };
  else root.LivingMotion = LivingMotion;
})(globalThis);
