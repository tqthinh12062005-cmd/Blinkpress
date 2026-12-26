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

const { TakeCheck, reportTake } = require('./recorder.js');
// No camera session, browser, media stream or credentials in these tests.
function take(sourceOrigin = 0) {
  const check = new TakeCheck(BlinkSwitch, { minMs: 200, windowMs: 1050 });
  const state = {
    live: true, ready: true, samples: 0, blinks: 0, prints: 0, armed: false, finished: false,
  };
  function update(t, received = t, closed = false) {
    state.samples++;
    check.sample(sourceOrigin + t, closed, state, received);
  }
  function edge(t, confirm = false, undo = false) {
    update(t - 25);
    state.blinks++;
    state.armed = !confirm;
    if (confirm) state.prints += undo ? -1 : 1;
    state.finished = state.prints === 3;
    update(t, t, true);
  }
  function pair(t, undo = false, paint = true) {
    edge(t);
    if (paint) check.frame(t, state, true);
    edge(t + 400, true, undo);
  }
  function finish(t) {
    check.frame(t, state, true);
    for (let i = 1; i <= 10; i++) {
      update(t + i * 100);
      check.frame(t + i * 100, state, true);
    }
  }
  return { check, state, edge, pair, update, finish };
}
function ending(origin = 0) {
  const run = take(origin);
  [100, 1500, 2900].forEach(t => run.pair(t)); // third choice at 3300
  run.check.frame(3400, run.state, true);
  return run;
}
test('a take requires three paired panel changes and a sustained ending with trace', () => {
  const { check, state, update } = ending();
  for (const t of [3650, 3900, 4150, 4399]) update(t);
  check.frame(4399, state, true);
  assert.equal(check.complete, null);
  check.frame(4400, state, true);
  assert.equal(check.complete, null); // latest observation received just before the end
  update(4410);
  check.frame(4430, state, true);
  assert.deepEqual(check.complete, { samples: 17, blinks: 6, prints: 3 });
});
test('a frozen trace or one new sample cannot pass on repeated ready frames', () => {
  for (const n of [0, 1]) {
    const { check, state, update } = ending();
    if (n) update(3450);
    for (let t = 3450; t <= 4400; t += 50) check.frame(t, state, true);
    update(4450);
    check.frame(4450, state, true);
    const report = reportTake({ check, finalPrints: 3 }, true);
    assert.equal(report.status, 'Partial');
    assert.match(report.reason, /signal paused/);
  }
});
test('a gap over 500 ms in source or arrival time is final, even between video frames', () => {
  for (const delaySource of [true, false]) {
    const { check, state, update } = ending();
    for (const t of [3500, 3700, 3900, 4100, 4300, 4500, 4700]) {
      const delayed = t === 3700 ? 4001 : t === 3900 ? 4050 : t;
      update(delaySource ? delayed : t, delaySource ? t : delayed);
    }
    check.frame(4700, state, true);
    assert.equal(check.failed, true);
    assert.equal(check.complete, null);
    assert.match(check.failureReason, /signal paused/);
  }
});
test('a stalled first ending frame cannot reset the freshness window', () => {
  for (const gap of ['sample', 'frame']) {
    const { check, state, update, pair, finish } = take();
    [100, 1500, 2900].forEach(t => pair(t));
    if (gap === 'sample') update(3801);
    finish(3850);
    assert.equal(reportTake({ check, finalPrints: state.prints }, true).status, 'Partial');
    assert.match(check.failureReason, /signal paused/);
  }
});
test('SDK timestamps must advance by a second even if video and delivery time advance', () => {
  const { check, state, update } = ending(1729999999999);
  for (let i = 1; i <= 5; i++) update(3300 + 199 * i, 3400 + 200 * i);
  check.frame(4400, state, true);
  assert.equal(check.complete, null);
  update(4300, 4410);
  check.frame(4410, state, true);
  assert.equal(check.complete.samples, 18);
});
test('a full second needs at least four new samples and a matching displayed count', () => {
  for (const fakeCount of [true, false]) {
    const { check, state, update } = ending();
    for (const t of [3700, 4200, 4400]) update(t); // 500 ms is allowed
    if (fakeCount) state.samples++;
    check.frame(4400, state, true);
    assert.equal(check.complete, null);
    update(4500);
    check.frame(4500, state, true);
    if (fakeCount) {
      assert.equal(check.failed, true);
      assert.match(check.failureReason, /sample count/);
    } else assert.equal(check.complete.samples, 16);
  }
});
test('20 Hz batches with an independent source epoch pass at 6 and 10 fps before a later pause', () => {
  for (const fps of [6, 10]) {
    const { check, state, update } = ending(1760000000000);
    let next = 3500;
    for (let frame = 1; frame <= fps + 2; frame++) {
      const now = 3400 + Math.round(frame * 1000 / fps);
      while (next <= now) {
        for (const offset of [150, 100, 50, 0]) update(next - offset, next);
        next += 200;
      }
      check.frame(now, state, true);
      if (now < 4500) assert.equal(check.complete, null);
    }
    assert.deepEqual(check.complete, { samples: 36, blinks: 6, prints: 3 });
    check.invalidate();
    assert.equal(reportTake({ check, finalPrints: 3 }, true).status, 'Paired');
  }
});
test('an interrupted final frame cannot inherit success from a previous good frame', () => {
  for (const fault of ['pause', 'empty', 'invalidated']) {
    const { check, state, pair } = take();
    pair(100);
    pair(1500);
    pair(2900);
    check.frame(3400, state, true);
    if (fault === 'invalidated') check.invalidate();
    check.frame(3450, { ...state, ready: fault !== 'pause' }, fault !== 'empty');
    state.samples++;
    check.sample(5400, false, state, 5400);
    check.frame(5500, state, true);
    assert.equal(check.complete, null);
  }
});
test('a matched undo removes one choice and cannot count as a new panel', () => {
  const { check, pair, finish } = take();
  pair(100);
  pair(1500, true);
  pair(2900);
  assert.equal(check.panels, 1);
  assert.equal(check.complete, null);
  pair(4300);
  pair(5700);
  finish(6200);
  assert.equal(check.complete.prints, 3);
});
test('panel counts alone, duplicate samples and a held blink across a gap fail the take', () => {
  for (const fault of ['manual', 'duplicate', 'gap', 'early']) {
    const { check, state, edge } = take();
    edge(100);
    if (fault === 'gap') check.invalidate();
    if (fault === 'manual') check.sample(110, false, { ...state, prints: 1 }, 110);
    if (fault === 'duplicate') check.sample(100, true, state, 100);
    edge(fault === 'early' ? 280 : 500, true);
    assert.equal(check.failed, true);
    const fake = { ...state, finished: true, prints: 3, samples: 300, blinks: 6 };
    check.frame(2000, fake, true);
    check.frame(4000, fake, true);
    assert.equal(check.complete, null);
  }
});
test('after tracking loss a fresh baseline and three new pairs can finish a take', () => {
  const { check, state, edge, pair, finish } = take();
  edge(100);
  check.invalidate();
  state.armed = false;
  pair(300);
  pair(1700);
  pair(3100);
  finish(3600);
  assert.equal(check.complete.blinks, 7);
});

test('a burst that skips a panel on the recording canvas cannot finish a take', () => {
  const { check, state, pair } = take();
  pair(100);
  pair(1500, false, false);
  pair(2900);
  check.frame(3400, state, true);
  state.samples++;
  check.sample(4500, false, state, 4500);
  check.frame(4600, state, true);
  assert.equal(check.failed, true);
  assert.equal(check.complete, null);
});

test('3/3 and a signal pause 505 ms into the ending remain Partial after recovery', () => {
  const { check, state, pair } = take();
  [100, 1500, 2900].forEach(t => pair(t));
  check.frame(3400, state, true);
  check.frame(3905, { ...state, ready: false }, false);
  state.samples++;
  check.sample(5300, false, state, 5300);
  check.frame(5400, state, true);
  const report = reportTake({ check, finalPrints: state.prints }, true);
  assert.equal(state.prints, 3);
  assert.equal(check.complete, null);
  assert.equal(report.status, 'Partial');
  assert.match(report.reason, /signal paused during the one-second ending check/);
});

test('an early stop does not imply a tracking fault', () => {
  const { check, state, pair } = take();
  pair(100);
  assert.match(reportTake({ check, finalPrints: 1 }, true).reason, /before three choices/);
  pair(1500);
  pair(2900);
  check.frame(3400, state, true);
  const report = reportTake({ check, finalPrints: 3 }, true);
  assert.equal(report.status, 'Partial');
  assert.match(report.reason, /ending check did not finish/);
});

test('a checked ending still requires working encoding and first-frame playback', () => {
  const { check, pair, finish } = take();
  [100, 1500, 2900].forEach(t => pair(t));
  finish(3400);
  const session = { check, finalPrints: 3 };
  assert.equal(reportTake(session, true).status, 'Paired');
  assert.equal(reportTake(session, false).status, 'Partial');
  assert.match(reportTake(session, false).reason, /first frame/);
  assert.deepEqual(reportTake({ ...session, error: 'Encoding failed' }, true),
    { status: 'Partial', reason: 'Encoding failed' });
});

const { pageLinks, canPass } = require('./app.js');
test('a story handoff includes only confirmed choices and leaves the ending open', () => {
  const base = 'https://blinkpress-studio.pairedravioli32.chatgpt.site/#story/pip/';
  const all = new Set();
  for (let a = 0; a < 3; a++) {
    assert.deepEqual(pageLinks([a]), { invite: base + (a + 1), story: null });
    for (let b = 0; b < 3; b++) {
      const invite = base + (a + 1) + (b + 1);
      assert.deepEqual(pageLinks([a, b]), { invite, story: null });
      for (let c = 0; c < 3; c++) {
        const route = Object.assign([a,b,c], { blinks: 7, samples: 253, at: 12345 });
        const links = pageLinks(Object.freeze(route));
        assert.deepEqual(links, { invite, story: invite + (c + 1) });
        all.add(links.story);
      }
    }
  }
  assert.equal(all.size, 27);
});
test('empty, malformed or out-of-range choices cannot produce a story link', () => {
  for (const route of [undefined, null, '221', [], [1,,2], [1,2,1,2], [false], [NaN],
    [3], [-1], [0.5], [1,'0'], [1,'0?key=x'], [{id:1}]]) assert.equal(pageLinks(route), null);
});
test('passing a page is available during practice and live play, never during guided capture or recording', () => {
  assert.equal(canPass(0, false, false), false);
  for (const n of [1,2,3]) {
    assert.equal(canPass(n, false, false), true);
    assert.equal(canPass(n, undefined, false), true);
    assert.equal(canPass(n, true, false), false);
    assert.equal(canPass(n, false, true), false);
    assert.equal(canPass(n, true, true), false);
  }
});
