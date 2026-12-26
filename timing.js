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
  // These are row positions. The three story rows always precede any
  // utilities in the loop, even when the first highlight is the second row.
  // The scan only moves the highlight. The switch owns all confirmations.
  const guidedRows = [[1, 2, 0, 3], [1, 2, 0, 3, 4], [0, 1, 2, 3, 4]];
  function nextGuided(step, current = -1) {
    if (!Number.isInteger(step) || !guidedRows[step]) throw new RangeError('Unknown story step');
    const order = guidedRows[step];
    return order[(order.indexOf(current) + 1) % order.length];
  }
  // Only a menu preset may cross the sign-in redirect. No tap calibration,
  // measured data, or custom interval is needed to restore the scan.
  function scanPreset(value) {
    return ['2000', '3200', '5000', '8000'].includes(value) ? value : '3200';
  }
  const timing = { recommend, nextGuided, scanPreset };
  if (typeof module === 'object') module.exports = timing;
  else root.BlinkTiming = timing;
})(globalThis);
