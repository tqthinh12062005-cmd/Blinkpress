// SDK pulse stream -> deliberate switch. Timing is measured at source, not at paint time.
(function (global) {
  class BlinkSwitch {
    constructor(windowMs = 1050, minMs = 170) {
      if (!Number.isFinite(minMs) || !Number.isFinite(windowMs) ||
          minMs < 170 || windowMs <= minMs) throw new RangeError('Invalid pair interval');
      this.minMs = minMs;
      this.windowMs = windowMs;
      this.reset();
    }
    reset() {
      this.last = -Infinity;
      this.high = null;
      this.first = null;
      this.lastEdge = -Infinity;
      this.lockUntil = -Infinity;
    }
    cancel() {
      this.first = null;
    }
    accept(at, detected) {
      if (!Number.isFinite(at) || at <= this.last || typeof detected !== 'boolean') return 'ignore';
      if (at - this.last > Math.max(1500, this.windowMs)) this.reset();
      const edge = this.high === false && detected;
      this.last = at;
      this.high = detected;
      if (this.first !== null && at - this.first > this.windowMs) this.cancel();
      if (!edge || at < this.lockUntil || at - this.lastEdge < 170) return 'none';
      // The fixed debounce protects against duplicate edges. The personal
      // minimum only filters second blinks and never extends the cooldown.
      if (this.first !== null && at - this.first < this.minMs) return 'none';
      this.lastEdge = at;
      if (this.first === null) {
        this.first = at;
        return 'hold';
      }
      this.cancel();
      this.lockUntil = at + 800;
      return 'choose';
    }
  }
  if (typeof module === 'object') module.exports = { BlinkSwitch };
  else global.BlinkSwitch = BlinkSwitch;
})(globalThis);
