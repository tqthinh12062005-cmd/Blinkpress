'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BlinkWebM = require('./webm.js');
const { MotionOverlap, activePose, channelLabels } = require('./recorder.js');

function movingFrame(overrides = {}) {
  return { live: true, living: true, ready: true, still: false,
    pose: { breath: 0, drift: -0.6, glow: 0.7 }, ...overrides };
}
test('motion review distinguishes separate inputs, isolated overlap and sustained overlap', () => {
  const m = new MotionOverlap();
  const shot = (at, pose) => m.added(at, m.capture(movingFrame(pose && { pose }), true));
  shot(0, { breath: 0 });
  shot(100, { drift: 0.1, glow: 0.8 });
  assert.match(m.note(), /chest motion, breathing rate, pulse rate\. No frame/);
  shot(200);
  assert.match(m.note(), /isolated frames/);
  shot(310);
  shot(640);
  shot(980);
  shot(1477);
  assert.equal(m.longest, 1277);
  assert.match(m.note(), /Together for 1\.2 s/);
  shot(1978); // a long gap cannot pad the count
  shot(2200);
  assert.equal(m.longest, 1277);
});
test('only visible, unpaused, live frames with all three finite coordinates count', () => {
  for (const [overrides, visible = true] of [
    [{ live: false }], [{ living: false }], [{ ready: false }], [{ still: true }], [{}, false],
    [{ pose: { breath: 0, drift: 0, glow: null } }], [{ pose: { glow: 1, breath: NaN, drift: 1 } }],
    [{ pose: { glow: 1, breath: 0, drift: Infinity } }], [{ pose: null }],
  ]) {
    const m = new MotionOverlap();
    const shot = () => m.capture(movingFrame(), true);
    m.added(0, shot());
    m.added(200, m.capture(movingFrame(overrides), visible));
    m.added(400, shot());
    assert.equal(m.longest, 0);
    m.added(600, shot());
    assert.equal(m.longest, 200);
  }
});
test('a dropped frame is never counted and an interruption while encoding separates runs', () => {
  const m = new MotionOverlap();
  const capture = () => m.capture(movingFrame(), true);
  const first = capture();
  assert.match(m.note(), /no additional signals/);
  m.added(0, first);
  const pending = capture();
  m.interrupt();
  m.added(130, pending);
  m.added(240, capture());
  assert.equal(m.longest, 130);
  m.added(440, capture());
  assert.equal(m.longest, 200);
});
test('recorded art and footer only use the channels enabled for this take', () => {
  for (const [inputs, pose, statuses] of [
    [4, { breath: 0, drift: 0, glow: 0 }, ['Live','Live','Live']],
    [3, { drift: 0, glow: 0 }, ['Off','Live','Live']],
    [2, { glow: 0 }, ['Off','Off','Live']],
  ]) {
    const frame = movingFrame({inputs, pose: { breath: 0, drift: 0, glow: 0, pulse: 71, rate: 15 }});
    assert.deepEqual(activePose(frame,inputs),pose);
    const fields = channelLabels(frame,true);
    assert.deepEqual(fields.map(x=>x.text.split(' · ')[1]),statuses);
    assert.deepEqual(fields.map(x=>x.active),statuses.map(x=>x==='Live'));
    for (const [edit, status] of [[{still:true},'Art paused'],[{ready:false},'Waiting']]) {
      const updated = {...frame,...edit};
      assert.equal(activePose(updated,inputs),null);
      assert.deepEqual(channelLabels(updated,updated.ready).map(x=>x.text.split(' · ')[1]),
        statuses.map(s=>s==='Off'?'Off':status));
    }
  }
  assert.equal(activePose(movingFrame({inputs:2,pose:{breath:1,drift:1}}),2),null);
  assert.equal(activePose(movingFrame({inputs:2}),3),null);
});
test('reduced modes report only the longest visible, muxed, simultaneous trio or duo', () => {
  for (const inputs of [3,2]) {
    const m = new MotionOverlap(inputs);
    const shot = (t,extra={},visible=true) =>
      m.added(t,m.capture(movingFrame({ inputs, ...extra }),visible));
    shot(0,{pose:inputs===3?{glow:0.7,breath:1}:{drift:1,breath:1}});
    assert.equal(m.longest,null);
    assert.doesNotMatch(m.note(),/Together/);
    shot(166);
    assert.match(m.note(),/isolated/);
    shot(332);
    shot(500,{still:true});
    shot(660);
    shot(830,{},false);
    shot(1000);
    shot(1167);
    shot(1334);
    shot(1501);
    shot(2100);
    assert.equal(m.longest,501);
    m.interrupt();
    shot(2400);
    shot(2600);
    assert.equal(m.longest,501);
    assert.match(m.note(),inputs===3?/Trio for 0\.5 s/:/Duo for 0\.5 s/);
    assert.doesNotMatch(m.note(),/Together|Animation used chest/);
    assert.deepEqual([...m.shown].sort(),inputs===3?['breathing rate','pulse rate']:['pulse rate']);
  }
});
test('a change in declared input count cannot extend a recorded stretch',()=>{
  const m=new MotionOverlap(4);
  for (const [t, inputs] of [[0,4],[200,3],[400,4],[600,2]])
    m.added(t,m.capture(movingFrame({inputs}),true));
  assert.equal(m.longest,0);
  assert.doesNotMatch(m.note(),/Together for/);
});

// A flat 16×16 red square, encoded as a lossy WebP. No recorded input.
const square = () => Buffer.from('UklGRjwAAABXRUJQVlA4IDAAAADQAQCdASoQABAAAgA0JaACdLoB+AADsAD+8Oj3/yC5YXXI1/8gP+QH/ID/+PIAAAA=', 'base64');
const mux = () => new BlinkWebM(16, 16);
function chunk(name, bytes) {
  const header = Buffer.alloc(8);
  header.write(name);
  header.writeUInt32LE(bytes.length, 4);
  return Buffer.concat([header, bytes, Buffer.alloc(bytes.length % 2)]);
}
function extended(...chunks) {
  const result = Buffer.concat([square().subarray(0, 12), ...chunks, square().subarray(12)]);
  result.writeUInt32LE(result.length - 8, 4);
  return result;
}

// Read EBML element lengths and verify nesting independently of the writer.
function elements(buffer) {
  let i = 0;
  const list = [];
  const width = () => {
    const n = Math.clz32(buffer[i]) - 23;
    assert(n >= 1 && n <= 8);
    return n;
  };
  while (i < buffer.length) {
    const offset = i, idLen = width(), id = buffer.readUIntBE(i, idLen);
    i += idLen;
    const bytes = width(), length = buffer.readUIntBE(i, bytes) - 2 ** (7 * bytes);
    i += bytes;
    assert(length >= 0 && i + length <= buffer.length);
    list.push({ id, offset, value: buffer.subarray(i, i + length) });
    i += length;
  }
  return list;
}
const field = (list, id) => list.find(e => e.id === id).value;
const u = buf => buf.readUIntBE(0, buf.length);

test('timestamps, block durations, cluster cue positions and top-level seek index', async () => {
  const m = mux();
  const input = square();
  for (const t of [0, 45.9, 65432.1, 71000.75]) m.add(input, t);
  input.fill(0); // earlier frames must have independent snapshots
  const blob = m.finish(72000);
  assert.equal(m.count, 4);
  assert.equal(m.bytes, 4 * (square().length - 20));
  assert.equal(blob.type, 'video/webm');
  const top = elements(Buffer.from(await blob.arrayBuffer()));
  assert.deepEqual(top.map(e => e.id), [0x1a45dfa3, 0x18538067]);
  const segment = elements(top[1].value);
  for (const jump of elements(field(segment, 0x114d9b74))) {
    const seek = elements(jump.value);
    const target = u(field(seek, 0x53ab));
    assert.equal(Number(field(seek, 0x53ac).readBigUInt64BE()), segment.find(e => e.id === target).offset);
  }
  const info = elements(field(segment, 0x1549a966));
  assert.equal(u(field(info, 0x2ad7b1)), 1000000);
  assert.equal(field(info, 0x4489).readDoubleBE(), 72000);
  const tracks = elements(field(segment, 0x1654ae6b));
  assert.equal(tracks.length, 1);
  const track = elements(tracks[0].value);
  assert.equal(field(track, 0x86).toString(), 'V_VP8');
  assert.equal(u(field(track, 0x83)), 1);
  const video = elements(field(track, 0xe0));
  for (const id of [0xb0, 0xba]) assert.equal(u(field(video, id)), 16);
  const cues = elements(field(segment, 0x1c53bb6b));
  const clusters = segment.filter(e => e.id === 0x1f43b675);
  assert.equal(cues.length, 4);
  const ms = [0, 46, 65432, 71001, 72000];
  cues.forEach((cue, i) => {
    const point = elements(cue.value);
    assert.equal(u(field(point, 0xb3)), ms[i]);
    const target = elements(field(point, 0xb7));
    assert.equal(u(field(target, 0xf1)), clusters[i].offset);
    const cluster = elements(clusters[i].value);
    assert.equal(u(field(cluster, 0xe7)), ms[i]);
    const group = elements(field(cluster, 0xa0));
    assert.equal(u(field(group, 0x9b)), ms[i + 1] - ms[i]);
    assert.deepEqual(field(group, 0xa1).subarray(4), square().subarray(20));
  });
});

test('padded VP8X metadata is stripped even for a byte-offset subarray', async () => {
  const m = mux();
  const extendedHeader = chunk('VP8X', Buffer.from([8,0,0,0,15,0,0,15,0,0]));
  const img = extended(extendedHeader, chunk('EXIF', Buffer.from('PRIVATE')));
  const padded = Buffer.concat([Buffer.alloc(5), img]);
  m.add(padded.subarray(5), 0);
  const buffer = Buffer.from(await m.finish(40).arrayBuffer());
  assert(!buffer.includes('PRIVATE'));
  assert(!buffer.includes('RIFF'));
  assert(buffer.includes(square().subarray(20)));
});

test('rejects malformed frames, incompatible codecs, alpha and size mismatches', () => {
  for (const i of [0, 4, 8, 12, 16, 20, 23, 26, 28]) {
    const image = square();
    image[i] ^= 1;
    assert.throws(() => mux().add(image, 0));
  }
  for (const kind of ['VP8L','ALPH','ANIM','ANMF','VP8 '])
    assert.throws(() => mux().add(extended(chunk(kind, Buffer.alloc(0))), 0));
  assert.throws(() => mux().add(square().subarray(0, 23), 0));
  assert.throws(() => new BlinkWebM(20, 16).add(square(), 0));
  assert.throws(() => new BlinkWebM(0, 16));
});

test('requires monotonic times, supports millisecond rounding and finalizes once', () => {
  const m = mux();
  assert.throws(() => m.finish(0));
  for (const time of [-1, NaN, Infinity, 100]) assert.throws(() => m.add(square(), time));
  m.add(square(), 0);
  m.add(square(), 0.01);
  m.add(square(), 0.03);
  assert.throws(() => m.add(square(), 0.03));
  assert.throws(() => m.add(square(), 0));
  assert.throws(() => m.finish(0));
  assert(m.finish(20).size > m.bytes);
  assert.throws(() => m.finish(30));
  assert.throws(() => m.add(square(), 30));
});
