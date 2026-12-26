'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { nextGuided, scanPreset } = require('./timing.js');
const { pageLinks } = require('./app.js');

test('guided scan offers each drawing once before any controls and loops back', () => {
  const loops = [[1,2,0,3], [1,2,0,3,4], [0,1,2,3,4]];
  loops.forEach((loop, step) => {
    let row = nextGuided(step);
    for (const expected of [...loop, ...loop]) {
      assert.equal(row, expected);
      row = nextGuided(step, row);
    }
  });
  assert.throws(() => nextGuided(3), RangeError);
});

test('sign-in can only restore a fixed scan preset, with a 3.2 second default', () => {
  for (const value of ['2000','3200','5000','8000']) assert.equal(scanPreset(value), value);
  for (const value of [null,undefined,8000,true,[],{},'0','2000.0',' 8000','9999']) {
    assert.equal(scanPreset(value),'3200');
  }
});

test('all 27 guided routes fit the two-minute limit at every preset on the first pass', () => {
  // Bounds on scheduled waiting, excluding signal gaps and rendering delays.
  // Allow a whole dwell to begin each pair, then 1.9 s to confirm, the
  // 800 ms cooldown after each of the first two pairs and a 4.05 s ending.
  const paths = [];
  for (let code = 0; code < 27; code++) {
    const route = [Math.floor(code / 9), Math.floor(code / 3) % 3, code % 3];
    let skips = 0;
    route.forEach((target, step) => {
      let row = nextGuided(step);
      while (row !== target) {
        assert.ok(row < 3 && ++skips <= 6, 'Target must precede the utilities');
        row = nextGuided(step,row);
      }
    });
    paths.push(skips);
    const {invite, story} = pageLinks(route);
    assert.equal(story, invite + (route[2] + 1));
  }
  assert.equal(Math.max(...paths), 6);
  for (const stepMs of [2000,3200,5000,8000]) {
    const worst = Math.max(...paths) * stepMs;
    assert.ok(worst + 3 * (stepMs + 1900) + 2 * 800 + 4050 < 120000);
    if (stepMs === Number(scanPreset())) {
      assert.equal(worst, 19200);
      assert.equal(paths.sort((a,b) => a - b)[13] * stepMs, 9600);
    }
  }
});
