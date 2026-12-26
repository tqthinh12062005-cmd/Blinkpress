'use strict';

// One instance per consent grant. Native code runs in the camera worker only.
// https://presagetech.com/docs/smartspectra-sdk/nodejs/metrics
// https://presagetech.com/docs/smartspectra-sdk/data-types#detectionstatus
function createSensor({ apiKey, emit, living }, loadSDK = () => require('@smartspectra/node-sdk')) {
  let sdk, teardown;
  let active = false;
  let valid = false; // A stable detection alone cannot validate the camera view.
  let unstable = false;
  let previousStatus;
  let lastSampleUs = 0;
  let lastValidationUs = 0;
  let validSinceUs = 0;
  const animate = living === true;
  const lastRhythmUs = { breath: 0, rate: 0, pulse: 0 };
  let latestPacketUs = 0;

  function status(ok, message) {
    if (!active || (previousStatus?.ok === ok && previousStatus.message === message)) return;
    previousStatus = { type: 'status', ok, message };
    emit(previousStatus);
  }

  function stop() {
    active = false; // Silence in-flight callbacks before native threads drain.
    teardown ??= Promise.resolve()
      .then(async () => {
        if (!sdk) return;
        try {
          await sdk.stopAsync();
        } catch {
          // destroy() also stops and joins the worker threads.
        } finally {
          await sdk.destroy();
          sdk = null;
        }
      })
      .catch(() => {
        // The host owns the worker process. Never forward native exceptions.
        emit({ type: 'error', message: 'Camera shutdown failed. Close Blinkpress and restart.' });
      });
    return teardown;
  }

  function fail(message) {
    if (!active) return;
    void stop();
    emit({ type: 'error', message });
  }

  function readBlinks(blinks, packetUs) {
    if (!blinks?.length) return;
    // A callback can carry a batch. Preserve both edges, including a protobuf
    // default false. The int64 timestamp decodes as a Long, in microseconds.
    // If sample time is missing, only the final observation can safely take
    // the packet timestamp. Never manufacture intervening blinks or timings.
    const batch = blinks
      .map((blink, i) => ({
        blink,
        us: Number(blink.timestamp) || (i === blinks.length - 1 ? packetUs : 0),
      }))
      .sort((a, b) => a.us - b.us);
    for (const { blink, us } of batch) {
      if (!active || !Number.isSafeInteger(us) || us <= lastSampleUs) continue;
      lastSampleUs = us; // Reject replays, even across a validation failure.
      // A delayed batch may contain unseen samples captured before recovery.
      if (!valid || us < validSinceUs) continue;
      unstable = !blink.stable;
      if (unstable) {
        status(false, 'Tracking is uncertain. Face the camera in steady light.');
        continue;
      }
      status(true, 'Face in view');
      // "closed" is the SDK's binary blink flag. It is not a measure of
      // eyelid position or a guarantee of continuous eye closure.
      if (active) emit({ type: 'sample', at: us / 1000, closed: blink.detected });
    }
  }

  // Motion is optional. Its clocks, confidence rules and data paths are
  // independent of the switch and cannot confirm, clear or invent a blink.
  // The SDK's stability criteria are documented in data-types#breathing and
  // data-types#cardio. The chest trace has a stable flag but no confidence.
  function readRhythm(kind, readings, packetUs) {
    if (!readings?.length) return;
    const trace = kind === 'breath';
    // Local animation freshness limits, not physiological cutoffs. Rate
    // estimates are windowed, so allow longer processing than for the trace.
    const maxAgeUs = trace ? 2_000_000 : 8_000_000;
    const batch = readings.map((r) => ({ r, us: Number(r.timestamp) }))
      .sort((a, b) => a.us - b.us);
    for (const { r, us } of batch) {
      if (!active || !Number.isSafeInteger(us) || us <= lastRhythmUs[kind]) continue;
      // No guessed timestamps or arrival-clock substitution. Reject future
      // clocks before touching the watermark to avoid poisoning later packets.
      if (us > packetUs + 500_000 || latestPacketUs - us > maxAgeUs) continue;
      lastRhythmUs[kind] = us;
      if (!valid || unstable || us < validSinceUs || r.stable !== true || !Number.isFinite(r.value)) continue;
      if (!trace) {
        const minimum = kind === 'pulse' ? 40 : 45;
        if (!(r.value > 0) || !Number.isFinite(r.confidence) ||
            r.confidence < minimum || r.confidence > 100) continue;
      }
      emit({ type: 'rhythm', kind, at: us / 1000, value: r.value });
    }
  }

  async function start() {
    if (active || teardown) return;
    active = true;
    if (typeof apiKey !== 'string' || !apiKey.trim()) {
      return fail('A Presage API key is required for live input.');
    }
    let binding, decodeMetrics;
    try {
      binding = loadSDK();
      ({ decodeMetrics } = require('@smartspectra/node-sdk/messages'));
    } catch {
      return fail('SmartSpectra could not load. Run npm install and npm run doctor.');
    }

    const {
      SmartSpectraSDK,
      CameraSelection,
      MetricType,
      SmartSpectraLogLevel,
      ValidationCode,
      ProcessingStatus,
      SmartSpectraErrorCode: E,
    } = binding;
    const errors = new Map([
      [E.kAuthenticationFailed, 'Presage authentication failed. Check your API key.'],
      [E.kConfigurationFailed, 'Check your SmartSpectra installation with npm run doctor.'],
      [E.kCreditExhausted, 'Check your Presage usage allowance.'],
      [E.kNetworkError, 'Check your network connection to Presage.'],
      [E.kServerError, 'Presage service unavailable. Please retry later.'],
      [E.kInputUnavailable, 'Check camera permission and close other camera apps.'],
      [E.kMetricNotAuthorized, animate
        ? 'Check your Presage plan for blink, breathing and pulse access, or retry in blink-only mode.'
        : 'Check that your Presage plan supports blink detection.'],
      [E.kSustainedLowFrameRate, 'Brighten the room and close other busy apps.'],
    ]);
    const onError = (code) =>
      fail(errors.get(code) || 'SmartSpectra stopped. Check the camera and restart.');
    try {
      sdk = new SmartSpectraSDK({
        apiKey: apiKey.trim(),
        requestedMetrics: animate
          ? [MetricType.BLINKING, MetricType.CHEST_BREATHING, MetricType.BREATHING_RATE, MetricType.PULSE_RATE]
          : [MetricType.BLINKING],
        logLevel: SmartSpectraLogLevel.kNone,
        enableTelemetry: false,
        enableAccumulatedOutput: false,
      });
      sdk.on('error', onError);
      let running = false,
        terminal = false;
      sdk.on('processingStatus', (state) => {
        if (!active || terminal) return;
        if (state === ProcessingStatus.kRunning) running = true;
        if (state === ProcessingStatus.kError || (running && state === ProcessingStatus.kIdle)) {
          terminal = true;
          // Allow the typed error callback to give a more useful message first.
          setImmediate(onError);
        }
      });
      sdk.on('validationStatus', (code, us, hint) => {
        if (!active || terminal) return;
        if (Number.isSafeInteger(us) && us > 0) {
          if (us < lastValidationUs) return;
          lastValidationUs = us;
        }
        const ok = code === ValidationCode.kOk;
        // Only the transition into kOk establishes a lower bound. Repeated
        // kOk callbacks can run ahead of metrics from the same valid period.
        // A zero or absent callback timestamp gives no new timing information.
        if (ok && !valid) validSinceUs = lastValidationUs;
        valid = ok;
        if (!valid) {
          const suggestion =
            typeof hint === 'string' && !hint.includes(apiKey.trim()) ? hint.trim().slice(0, 180) : '';
          status(false, suggestion || 'Center one face in steady light.');
        } else if (!unstable) {
          status(true, 'Face in view');
        }
      });
      sdk.on('metrics', (buf, packetUs) => {
        if (!active || terminal) return;
        let metrics;
        try {
          metrics = decodeMetrics(buf);
        } catch {
          return fail('Could not decode the SmartSpectra signal. Restart the camera.');
        }
        readBlinks(metrics.face?.blinking, packetUs);
        if (animate && Number.isSafeInteger(packetUs) && packetUs > 0) {
          latestPacketUs = Math.max(latestPacketUs, packetUs);
          readRhythm('breath', metrics.breathing?.upperTrace, packetUs);
          readRhythm('rate', metrics.breathing?.rate, packetUs);
          readRhythm('pulse', metrics.cardio?.pulseRate, packetUs);
        }
      });
      sdk.useCamera(CameraSelection.default);
      sdk.start(); // Native acquisition continues via callbacks. No polling or file input.
    } catch (error) {
      onError(error?.code);
    }
  }

  return { start, stop };
}

module.exports = { createSensor };
