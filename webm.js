// Silent WebM fallback. Only the lossy VP8 keyframe is copied from each
// artwork WebP. The RIFF container and its metadata never enter the movie.
(function (root) {
  'use strict';
  const octets = Uint8Array.of.bind(Uint8Array);
  const text = s => new TextEncoder().encode(s);
  function join(parts) {
    const output = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let i = 0;
    for (const p of parts) { output.set(p, i); i += p.length; }
    return output;
  }
  function number(n, width = 1) {
    if (!Number.isSafeInteger(n) || n < 0) throw RangeError('Invalid EBML integer');
    while (n >= 256 ** width) width++;
    const bytes = new Uint8Array(width);
    for (let i = width - 1; i >= 0; --i) {
      bytes[i] = n % 256;
      n = Math.floor(n / 256);
    }
    return bytes;
  }
  function size(n) {
    let width = 1;
    // All one bits in the payload of a VINT are reserved for unknown size.
    while (n >= 2 ** (7 * width) - 1) width++;
    const bytes = number(n, width);
    bytes[0] |= 128 >> (width - 1);
    return bytes;
  }
  const prefix = (id, length) => join([number(id), size(length)]);
  function element(id, ...parts) {
    return join([prefix(id, parts.reduce((n, p) => n + p.length, 0)), ...parts]);
  }
  function vp8(input, w, h) {
    function check(ok) { if (!ok) throw Error('Expected a complete opaque lossy WebP of the recording size'); }
    check(input instanceof Uint8Array && input.length >= 20);
    const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
    const tag = p => view.getUint32(p);
    const le32 = p => view.getUint32(p, true);
    check(tag(0) === 0x52494646 && le32(4) === input.length - 8 && tag(8) === 0x57454250);
    let key = null;
    for (let p = 12; p < input.length;) {
      check(p + 8 <= input.length);
      const type = tag(p), len = le32(p + 4), offset = p + 8;
      p = offset + len + (len % 2);
      check(p <= input.length);
      if (type === 0x56503858) { // VP8X extended header
        check(offset === 20 && len === 10 && !(input[offset] & 0x12));
        const le24 = n => view.getUint16(n, true) + 65536 * input[n + 2];
        check(le24(offset + 4) + 1 === w && le24(offset + 7) + 1 === h);
      } else if (type === 0x56503820) { // VP8 followed by space
        check(!key && len > 10);
        const frame = le32(offset);
        check((frame & 0x11) === 0x10 && ((frame >>> 1) & 7) <= 3);
        const partition = (frame >>> 5) & 0x7ffff;
        check(partition > 0 && partition + 10 <= len);
        check(input[offset + 3] === 157 && input[offset + 4] === 1 && input[offset + 5] === 42);
        check(view.getUint16(offset + 6, true) === w && view.getUint16(offset + 8, true) === h);
        key = input.subarray(offset, offset + len);
      } else {
        // Lossless, animation and separate alpha streams cannot be remuxed.
        check(![0x5650384c, 0x414e494d, 0x414e4d46, 0x414c5048].includes(type));
      }
    }
    check(key);
    return key;
  }
  const ebml = element(0x1a45dfa3,
    element(0x4286, number(1)), element(0x42f7, number(1)),
    element(0x42f2, number(4)), element(0x42f3, number(8)),
    element(0x4282, text('webm')), element(0x4287, number(4)), element(0x4285, number(2)));
  const INFO = 0x1549a966, TRACKS = 0x1654ae6b, CUES = 0x1c53bb6b;
  const seek = (id, pos) => element(0x4dbb, element(0x53ab, number(id)),
    element(0x53ac, number(pos, 8)));
  const index = (info, tracks, cues) => element(0x114d9b74,
    seek(INFO, info), seek(TRACKS, tracks), seek(CUES, cues));

  class BlinkWebM {
    constructor(width, height) {
      for (const n of [width, height]) {
        if (!Number.isInteger(n) || n < 1 || n > 16383) throw RangeError('Invalid VP8 frame dimensions');
      }
      this.width = width;
      this.height = height;
      this.count = this.bytes = 0;
      this.frames = [];
      this.last = -1;
    }
    add(webp, atMs) {
      if (!this.frames) throw Error('Recording already finalized');
      if (!Number.isFinite(atMs) || atMs <= this.last || (!this.count && atMs !== 0) ||
          atMs > 86400000) throw RangeError('Start at zero and supply increasing frame times in ms');
      const frame = vp8(webp, this.width, this.height);
      if (this.count >= 10000 || this.bytes + frame.length > 256 * 1024 * 1024)
        throw RangeError('Local video recording limit reached');
      const at = Math.max(Math.round(atMs), this.count ? this.frames[this.count - 1].at + 1 : 0);
      // Blob snapshots the bytes now and lets a browser spool larger runs to disk.
      this.frames.push({ at, data: new Blob([frame]) });
      this.last = atMs;
      this.bytes += frame.length;
      this.count++;
    }
    finish(durationMs) {
      if (!this.frames || !this.count) throw Error('No unfinished video frames');
      if (!Number.isFinite(durationMs) || durationMs < this.last || durationMs > 86400000)
        throw RangeError('Invalid video duration');
      const duration = Math.max(Math.round(durationMs), this.frames[this.count - 1].at + 1);
      const f64 = new Uint8Array(8);
      new DataView(f64.buffer).setFloat64(0, duration);
      const info = element(INFO, element(0x2ad7b1, number(1000000)), element(0x4489, f64),
        element(0x4d80, text('Blinkpress')), element(0x5741, text('Blinkpress')));
      const tracks = element(TRACKS, element(0xae,
        element(0xd7, number(1)), element(0x73c5, number(1)),
        element(0x83, number(1)), element(0x9c, number(0)), element(0x86, text('V_VP8')),
        element(0xe0, element(0xb0, number(this.width)), element(0xba, number(this.height)))));
      // Seek positions are segment-relative. Eight-byte SeekPosition values
      // keep the index length fixed while the cluster offsets are computed.
      const start = index(0, 0, 0).length;
      const parts = [], entries = [];
      let pos = start + info.length + tracks.length;
      for (let i = 0; i < this.count; i++) {
        const { at, data } = this.frames[i];
        const end = this.frames[i + 1]?.at ?? duration;
        const time = element(0xe7, number(at));
        const span = element(0x9b, number(end - at));
        // One BlockGroup per cluster. Absence of ReferenceBlock means keyframe.
        const block = join([prefix(0xa1, data.size + 4), octets(0x81, 0, 0, 0)]);
        const groupLength = block.length + data.size + span.length;
        const group = prefix(0xa0, groupLength);
        const cluster = prefix(0x1f43b675, time.length + group.length + groupLength);
        const before = join([cluster, time, group, block]);
        parts.push(before, data, span);
        entries.push(element(0xbb, element(0xb3, number(at)),
          element(0xb7, element(0xf7, number(1)), element(0xf1, number(pos)))));
        pos += before.length + data.size + span.length;
      }
      const payload = join(entries);
      const cues = join([prefix(CUES, payload.length), payload]);
      const header = index(start, start + info.length, pos);
      const segment = prefix(0x18538067, pos + cues.length);
      parts.unshift(ebml, segment, header, info, tracks);
      parts.push(cues);
      const result = new Blob(parts, { type: 'video/webm' });
      this.frames = null;
      return result;
    }
  }
  if (typeof module === 'object' && module.exports) module.exports = BlinkWebM;
  else root.BlinkWebM = BlinkWebM;
})(globalThis);
