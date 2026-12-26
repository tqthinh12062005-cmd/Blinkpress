'use strict';
// Inspect the pinned native distribution without opening a camera or using an API key.
try {
  const { SmartSpectraSDK, MetricType } = require('@smartspectra/node-sdk');
  const { decodeMetrics, Metrics } = require('@smartspectra/node-sdk/messages');
  const path = require('node:path');
  const js = path.dirname(require.resolve('@smartspectra/node-sdk'));
  // Version-specific preflight only. The live adapter uses the public SDK API.
  const { loadNativeLibrary } = require(path.join(js, 'resolve-native.js'));
  const lib = loadNativeLibrary(require(require.resolve('koffi', { paths: [js] })));
  const bytes = Metrics.encode({
    breathing: {
      upperTrace: [{ stable: true, timestamp: 1000, value: -0.25 }],
      rate: [{ stable: true, timestamp: 1000, value: 16, confidence: 80 }],
    },
    cardio: { pulseRate: [{ stable: true, timestamp: 1000, value: 72, confidence: 80 }] },
    face: { blinking: [{ detected: true, stable: true, timestamp: 1000 }] },
  }).finish();
  const decoded = decodeMetrics(bytes);
  if (!lib || !decoded.face.blinking[0].detected || MetricType.BLINKING !== 12 ||
      MetricType.CHEST_BREATHING !== 0 || MetricType.BREATHING_RATE !== 2 || MetricType.PULSE_RATE !== 15 ||
      decoded.breathing.upperTrace[0].value !== -0.25 || decoded.breathing.rate[0].value !== 16 ||
      decoded.cardio.pulseRate[0].value !== 72)
    throw Error('Unexpected SDK or schema');
  console.log(
    'OK · SmartSpectra',
    SmartSpectraSDK.version,
    process.platform,
    process.arch,
    '· native library loaded · four-channel protobuf round trip passed with test data.',
  );
  // Enumeration uses no session and exposes no device names or IDs in the output.
  const strict = process.argv.includes('--require-camera');
  let count;
  try {
    count = SmartSpectraSDK.availableCameras().length;
    console.log('Cameras listed by the native SDK:', count);
  } catch {
    console.warn('Could not enumerate cameras. Check OS support and access.');
  }
  if (!count) {
    console.warn('Live input unavailable in this check. Connect a camera and check permissions.');
    if (strict) process.exitCode = 2;
  }
  console.log('No camera opened. Authentication, capture and live measurement remain untested.');
} catch (e) {
  console.error('Preflight failed. Check Node, OS and npm ci. ' + e.message);
  process.exitCode = 1;
}
