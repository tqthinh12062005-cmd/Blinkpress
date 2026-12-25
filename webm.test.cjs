'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BlinkWebM = require('./webm.js');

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
