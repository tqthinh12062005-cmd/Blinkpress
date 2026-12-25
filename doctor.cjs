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
    face: { blinking: [{ detected: true, stable: true, timestamp: 1000 }] },
  }).finish();
  if (!lib || !decodeMetrics(bytes).face.blinking[0].detected || MetricType.BLINKING !== 12)
    throw Error('Unexpected SDK or schema');
  console.log(
    'OK · SmartSpectra',
    SmartSpectraSDK.version,
    process.platform,
    process.arch,
    '· native library loaded · blink protobuf round trip passed.',
  );
  console.log('No device, authentication or live signal tested. Start the studio with npm start.');
} catch (e) {
  console.error('Preflight failed. Check Node, OS and npm ci. ' + e.message);
  process.exitCode = 1;
}
