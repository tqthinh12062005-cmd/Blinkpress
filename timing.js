// A starting point for a comfortable pair rhythm. No camera input or storage.
// Use the observed range with a 120 ms margin, rounding out to 50 ms steps.
(function (root) {
  'use strict';
  function recommend(gaps) {
    if (!Array.isArray(gaps) || gaps.length !== 3 ||
        !Array.from(gaps).every(t => Number.isFinite(t) && t >= 170 && t <= 1900)) {
      throw new RangeError('Use three intervals from 170 to 1900 ms.');
    }
    const min = Math.max(170, 50 * Math.floor((Math.min(...gaps) - 120) / 50));
    const max = Math.min(1900, Math.max(350, 50 * Math.ceil((Math.max(...gaps) + 120) / 50)));
    return { min, max };
  }
  if (typeof module === 'object') module.exports = { recommend };
  else root.BlinkTiming = { recommend };
})(globalThis);
