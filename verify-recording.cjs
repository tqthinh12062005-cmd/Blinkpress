'use strict';
// Offline inspection of the two published files. No camera, credentials or dependencies from npm.
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { readFileSync, mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const base = 'Blinkpress-Paired';
const clips = [
  ['webm', 'vp8',  '8212e1e410f20af56bba552d42bfb42668d98c83a186be1258add8848db46062'],
  ['mp4',  'h264', 'ad5005825ba6a0d37e1245cda53fdd249fe5afa580f01f9e77280b78c4ce4473'],
];
// Frame presentation times from the original WebM, in milliseconds. These are not SDK timestamps.
const times = [
  0, 614, 835, 1076, 1366, 1582, 1930, 2203, 2441, 2697,
  2918, 3165, 3376, 3608, 3835, 4057, 4311, 4596, 4866, 5100,
  5316, 5526, 5718, 5918, 6119, 6314, 6521, 6710, 6913, 7113,
  7317, 7499, 7691, 7920, 8115, 8315, 8509, 8696, 8894, 9086,
  9288, 9502, 9707, 9912, 10116, 10313, 10518, 10712, 10959, 11241,
  11448, 11720, 11957, 12191, 12419, 12658, 12883, 13144, 13408, 13646,
  13848, 14069, 14275, 14497, 14708, 14920, 15132, 15366, 15581, 15770,
  15966, 16169, 16359, 16571, 16764, 16972,
];

function inspect(file, codec) {
  const { streams, format, frames } = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-show_entries',
    'stream=codec_name,codec_type,width,height,time_base:format=duration:frame=pts',
    '-of', 'json', file,
  ]));
  const s = streams[0];
  if (streams.length !== 1 || s.codec_type !== 'video' || s.codec_name !== codec ||
      s.width !== 1280 || s.height !== 720 || s.time_base !== '1/1000')
    throw Error('Unexpected streams, codec, image size or time base.');
  if (Number(format.duration) !== 17.072 || frames.length !== times.length)
    throw Error('Unexpected duration or frame count.');
  const bad = frames.findIndex((f, i) => f.pts !== times[i]);
  if (bad >= 0) throw Error('Timestamp mismatch at frame ' + (bad + 1) + '.');
  execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-xerror', '-i', file,
    '-fps_mode', 'passthrough', '-enc_time_base', '1:1000', '-f', 'null', '-']);
  console.log('  Decoded 76 frames · 1280 × 720 · no audio · 17.072 s · all timestamps match');
}

function exportFrames(dir) {
  mkdirSync(dir); // Refuse to reuse an existing directory.
  const source = join(__dirname, base + '.webm');
  for (const ms of [1930, 5526, 9502, 10959, 13144, 14275, 15581]) {
    const file = join(dir, (ms / 1000).toFixed(3) + 's.png');
    const png = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-xerror', '-i', source,
      '-vf', "select='eq(n," + times.indexOf(ms) + ")'", '-frames:v', '1',
      '-c:v', 'png', '-f', 'image2pipe', 'pipe:1'], { maxBuffer: 4 * 1024 * 1024 });
    if (!png.length) throw Error('No image at ' + ms + ' ms.');
    writeFileSync(file, png, { flag: 'wx' });
    console.log('View', file);
  }
  console.log('Compare the trace, choice counter and artwork across these seven frames.');
}

function main(args) {
  const hashOnly = args.length === 1 && args[0] === '--hash-only';
  const exportRequested = args.length === 2 && args[0] === '--frames' && args[1].trim();
  if (args.length && !hashOnly && !exportRequested)
    throw Error('Usage: node verify-recording.cjs [--hash-only | --frames NEW_DIRECTORY]');
  for (const [ext, codec, expected] of clips) {
    const name = base + '.' + ext;
    const file = join(__dirname, name);
    const hash = createHash('sha256').update(readFileSync(file)).digest('hex');
    if (hash !== expected) throw Error('SHA-256 mismatch for ' + name);
    console.log('SHA-256 matches ·', name);
    if (!hashOnly) inspect(file, codec);
  }
  if (exportRequested) exportFrames(args[1]);
  console.log('This check cannot authenticate a camera or validate blink detection.');
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  if (error.code === 'ENOENT' && error.syscall?.startsWith('spawn'))
    console.error('Install FFmpeg with ffprobe, or use --hash-only to check file identity alone.');
  process.exitCode = 1;
}
