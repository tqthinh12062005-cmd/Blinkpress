'use strict';
// Offline check. Requires Node.js, FFmpeg and ffprobe. No camera or API key.
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { resolve, basename } = require('node:path');
const { ok } = require('node:assert/strict');

const dir = process.argv[2] || __dirname;
const original = resolve(dir, 'Blinkpress-Paired.mp4');
const film = resolve(dir, 'Blinkpress-Film.mp4');
const originalHash = 'ad5005825ba6a0d37e1245cda53fdd249fe5afa580f01f9e77280b78c4ce4473';

function inspect(file, seconds, withScore) {
  const { streams, format } = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration:stream=codec_type,codec_name,width,height,pix_fmt,duration',
    '-of', 'json', file
  ]));
  const video = streams.find(s => s.codec_type === 'video');
  const audio = streams.find(s => s.codec_type === 'audio');
  const label = basename(file);
  ok(streams.length === (withScore ? 2 : 1) && video?.codec_name === 'h264' &&
    video.width === 1280 && video.height === 720 && video.pix_fmt === 'yuv420p',
    label + ' needs a single 720p H.264 picture track in YUV420p.');
  if (withScore) ok(audio, label + ' is missing its soundtrack.');
  for (const s of [format, ...streams]) {
    ok(Math.abs(Number(s.duration) - seconds) <= 0.025,
      label + ' ' + (s.codec_type || 'container') + ' lasts ' + s.duration + ' s, expected ' + seconds + ' s.');
  }
}

// Hash decoded frames in presentation order. Keep microsecond timestamps,
// including the original offset, and never resample to a constant frame rate.
function frames(file, start, end) {
  const output = execFileSync('ffmpeg', [
    '-nostdin', '-v', 'error', '-xerror', '-copyts', '-i', file, '-map', '0:v:0',
    '-vf', 'trim=start=' + start + ':end=' + end, '-pix_fmt', 'yuv420p',
    '-fps_mode', 'passthrough', '-enc_time_base', '1:1000000', '-f', 'framehash', '-hash', 'sha256', '-'
  ], { encoding: 'utf8' });
  ok(/^#tb 0: 1\/1000000\s*$/m.test(output), 'Unexpected frame time base.');
  const rows = output.trim().split(/\r?\n/).filter(s => !s.startsWith('#'));
  ok(rows.length === 76, basename(file) + ' has ' + rows.length + ' frames in [' + start + ', ' + end + ') s, expected 76.');
  return rows.map(row => {
    const [, , pts, , bytes, hash] = row.split(',').map(item => item.trim());
    ok(/^\d+$/.test(pts) && Number(bytes) === 1382400 && /^[a-f0-9]{64}$/.test(hash), 'Unexpected frame record.');
    return { pts: Number(pts), hash };
  });
}

try {
  if (process.argv.length > 3) throw Error('Usage: node verify-film.cjs [DIRECTORY]');
  ok(createHash('sha256').update(readFileSync(original)).digest('hex') === originalHash,
    'The reference MP4 differs from the published Blinkpress-Paired.mp4.');
  inspect(original, 17.072, false);
  inspect(film, 50, true);
  const source = frames(original, 0, 17.072);
  const embedded = frames(film, 5, 22.072);
  let largestDelta = 0;
  source.forEach(({ pts, hash }, i) => {
    const expected = pts + 5000000;
    const delta = Math.abs(embedded[i].pts - expected);
    const label = 'Frame ' + (i + 1) + ' at ' + (embedded[i].pts / 1000000).toFixed(6) + ' s';
    ok(delta <= 1000, label + ' should be at ' + (expected / 1000000).toFixed(6) + ' s.');
    ok(embedded[i].hash === hash, label + ' differs from the decoded reference image.');
    largestDelta = Math.max(largestDelta, delta);
  });
  console.log('50 s film with audio. All 76 decoded frames match the published silent MP4.');
  console.log('Offset 5 s. Maximum timing difference ' + (largestDelta / 1000) + ' ms.');
  console.log('This checks the edit only. It cannot authenticate devices or verify blink detection.');
} catch (err) {
  console.error(err.message);
  if (err.code === 'ENOENT' && err.syscall?.startsWith('spawn')) console.error('Install FFmpeg and ffprobe.');
  process.exitCode = 1;
}
