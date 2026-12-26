'use strict';
// Offline inspection of the two published files. No camera, credentials or dependencies from npm.
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { readFileSync, mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const base = 'Blinkpress-Partial-3of3';
const clips = [
  ['webm', 'vp8',  '51831e6cd031c234901b9faaf273c5df2628a05558ebcb333d851f40b00bef24'],
  ['mp4',  'h264', '4e8623cdac8ca1aa8912f85723f461c145b655afc8dc409cf307a1b9fbc9b983'],
];
// Frame presentation times from the original WebM, in milliseconds. These are not SDK timestamps.
const times = [
  0, 526, 714, 869, 1078, 1314, 1542, 1776, 1973, 2182,
  2391, 2606, 2807, 3031, 3245, 3474, 3709, 4001, 4221, 4444,
  4671, 4883, 5114, 5340, 5574, 5789, 6019, 6219, 6413, 6619,
  6824, 7038, 7240, 7468, 7769, 7980, 8245, 8552, 8851, 9069,
  9287, 9550, 9833, 10055, 10267, 10475, 10682, 10888, 11096, 11296,
  11518, 11717, 11930, 12144, 12354, 12562, 12764, 12972, 13180, 13383,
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
  if (Number(format.duration) !== 13.483 || frames.length !== times.length)
    throw Error('Unexpected duration or frame count.');
  const bad = frames.findIndex((f, i) => f.pts !== times[i]);
  if (bad >= 0) throw Error('Timestamp mismatch at frame ' + (bad + 1) + '.');
  execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-xerror', '-i', file,
    '-fps_mode', 'passthrough', '-enc_time_base', '1:1000', '-f', 'null', '-']);
  console.log('  Decoded 60 frames · 1280 × 720 · no audio · 13.483 s · all timestamps match');
}

function exportFrames(dir) {
  mkdirSync(dir); // Refuse to reuse an existing directory.
  const source = join(__dirname, base + '.webm');
  for (const ms of [3031, 3709, 7468, 9550]) {
    const file = join(dir, (ms / 1000).toFixed(3) + 's.png');
    const png = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-xerror', '-i', source,
      '-vf', "select='eq(n," + times.indexOf(ms) + ")'", '-frames:v', '1',
      '-c:v', 'png', '-f', 'image2pipe', 'pipe:1'], { maxBuffer: 4 * 1024 * 1024 });
    if (!png.length) throw Error('No image at ' + ms + ' ms.');
    writeFileSync(file, png, { flag: 'wx' });
    console.log('View', file);
  }
  console.log('Compare the trace, choice counter and artwork across these four frames.');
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
