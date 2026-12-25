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
