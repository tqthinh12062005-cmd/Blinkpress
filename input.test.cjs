'use strict';
const { BlinkSwitch } = require('./input.js');
const { test } = require('node:test');
const assert = require('node:assert/strict');
function press(s, t) {
  s.accept(t - 10, false);
  return s.accept(t, true);
}
test('needs a rising edge, rejects startup-high and flat detections', () => {
  const s = new BlinkSwitch();
  assert.equal(s.accept(1, true), 'none');
  assert.equal(s.accept(231, true), 'none');
  assert.equal(press(s, 350), 'hold');
  assert.equal(s.accept(800, true), 'none');
  assert.equal(press(s, 900), 'choose');
});
test('noise and rapid triples do not move two panels', () => {
  const s = new BlinkSwitch();
  assert.equal(press(s, 10), 'hold');
  assert.equal(press(s, 110), 'none');
  assert.equal(press(s, 350), 'choose');
  assert.equal(press(s, 670), 'none');
  assert.equal(press(s, 1160), 'hold');
  assert.equal(press(s, 1420), 'choose');
});
test('long intervals start a fresh hold, never confirm', () => {
  const s = new BlinkSwitch(700);
  assert.equal(press(s, 80), 'hold');
  assert.equal(press(s, 781), 'hold');
  assert.equal(press(s, 6500), 'hold');
  assert.equal(press(s, 7200), 'choose');
});
test('adjustable slow pairing and explicit cancellation', () => {
  const s = new BlinkSwitch(1900);
  assert.equal(press(s, 520), 'hold');
  assert.equal(press(s, 2400), 'choose');
  assert.equal(press(s, 4900), 'hold');
  s.cancel();
  assert.equal(press(s, 5300), 'hold');
});
test('replays, out-of-order detections and invalid inputs are ignored', () => {
  const s = new BlinkSwitch();
  press(s, 300);
  for (const t of [NaN, -1, 298, 300, Infinity]) assert.equal(s.accept(t, true), 'ignore');
  assert.equal(s.accept(320, 1), 'ignore');
  s.reset();
  assert.equal(press(s, 501), 'hold');
});
test('a single valid blink never selects, including across resets', () => {
  for (let i = 1; i < 501; i++) {
    const s = new BlinkSwitch();
    for (let k = 0; k < 80; k++) assert.notEqual(s.accept(k * i, k >= 11 && k < 32), 'choose');
    s.reset();
    assert.equal(press(s, 90), 'hold');
  }
});

const { recommend } = require('./timing.js');
test('three practice pairs set an outward-rounded interval with headroom', () => {
  const gaps = [510, 450, 595];
  assert.deepEqual(recommend(gaps), { min: 300, max: 750 });
  assert.deepEqual(gaps, [510, 450, 595]);
  assert.deepEqual(recommend([170, 180, 200]), { min: 170, max: 350 });
  assert.deepEqual(recommend([1900, 1880, 1875]), { min: 1750, max: 1900 });
});
test('invalid calibration cannot silently change a window', () => {
  for (const gaps of [null, [], new Array(3), [350, 400], [169, 400, 700],
    [400, NaN, 700], [400, '800', 700], [400, 350, 1901]]) {
    assert.throws(() => recommend(gaps), RangeError);
  }
  assert.throws(() => new BlinkSwitch(700, 700), RangeError);
  assert.throws(() => new BlinkSwitch(600, 150), RangeError);
});
test('the lower limit filters early edges without extending the first hold', () => {
  const sw = new BlinkSwitch(800, 500);
  assert.equal(press(sw, 20), 'hold');
  assert.equal(press(sw, 410), 'none');
  assert.equal(sw.first, 20);
  assert.equal(press(sw, 520), 'choose');
  assert.equal(press(sw, 1309), 'none');
  assert.equal(press(sw, 1320), 'hold');
  assert.equal(press(sw, 2120), 'choose');
});
test('a compact range rejects the late edge of a default pair', () => {
  const bounds = recommend([430, 425, 440]);
  const sw = new BlinkSwitch(bounds.max, bounds.min);
  assert.equal(press(sw, 100), 'hold');
  assert.equal(press(sw, 996), 'hold');
  assert.equal(press(sw, 1420), 'choose');
});
