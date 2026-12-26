'use strict';

// One measurement per grant. Capacity checks run serially in the camera worker.
// https://presagetech.com/docs/smartspectra-sdk/nodejs/metrics
// https://presagetech.com/docs/smartspectra-sdk/data-types#detectionstatus
function createSensor({ apiKey, emit, living, precheck = false, minimum = 4 }, loadSDK = () => require('@smartspectra/node-sdk')) {
  let sdk, teardown, pendingCheck, retiring, fallback;
  let phase = 'INIT', terminal = false, attemptedStart = false;
  let errorSent = false;
  let active = false;
  let valid = false; // A stable detection alone cannot validate the camera view.
  let unstable = false;
  let previousStatus;
  let lastSampleUs = 0;
  let lastValidationUs = 0;
  let validSinceUs = 0;
  const animate = living === true;
  const guided = animate && precheck === true;
  const floor = minimum === 2 || minimum === 3 ? minimum : 4;
  const lastRhythmUs = { breath: 0, rate: 0, pulse: 0 };
  const lastCheck = Object.create(null);
  let latestPacketUs = 0;

  function status(ok, message) {
    if (!active || (previousStatus?.ok === ok && previousStatus.message === message)) return;
    previousStatus = { type: 'status', ok, message };
    emit(previousStatus);
  }

  function stop() {
    clearTimeout(fallback);
    active = false; // Silence in-flight callbacks before native threads drain.
    teardown ??= Promise.resolve()
      .then(async () => {
        // While a limited workload drains it has already relinquished sdk.
        // Join its one destroy call before letting the worker exit.
        if (retiring) await retiring;
        if (!sdk) return;
        try {
          // The Node binding cannot stop, start or destroy during readiness.
          // The parent worker watchdog still bounds an unresponsive native call.
          if (pendingCheck) await pendingCheck.catch(() => {});
          if (attemptedStart) await sdk.stopAsync();
        } catch {
          // destroy() also stops and joins the worker threads.
        } finally {
          await sdk.destroy();
          sdk = null;
        }
      })
      .catch(() => {
        // The host owns the worker process. Never forward native exceptions.
        if (!errorSent) emit({ type: 'error', message: '[CLOSE] Camera shutdown failed. Close Blinkpress and restart.' });
      });
    return teardown;
  }

  function fail(message) {
    if (!active) return;
    errorSent = true;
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

  // A state change explains why a channel is waiting without exposing
  // readings, device clocks, native error text or confidence scores.
  function check(kind, state) {
    if (!active || !animate || lastCheck[kind] === state) return;
    lastCheck[kind] = state;
    emit({ type: 'check', kind, state });
  }

  function quality(kind, r, us) {
    if (!valid || unstable || us < validSinceUs) return 'view';
    if (!Number.isFinite(r.value)) return 'invalid';
    if (kind !== 'breath') {
      if (!(r.value > 0) || !Number.isFinite(r.confidence) ||
          r.confidence < 0 || r.confidence > 100) return 'invalid';
      if (r.confidence < (kind === 'pulse' ? 40 : 45)) return 'weak';
    }
    return r.stable === true ? 'accepted' : 'unstable';
  }

  // Motion is optional. Its clocks, confidence rules and data paths are
  // independent of the switch and cannot confirm, clear or invent a blink.
  // The SDK's stability criteria are documented in data-types#breathing and
  // data-types#cardio. The chest trace has a stable flag but no confidence.
  function readRhythm(kind, readings, packetUs) {
    if (!readings?.length) return;
    if (!Number.isSafeInteger(packetUs) || packetUs <= 0) return check(kind, 'clock');
    const trace = kind === 'breath';
    // Local animation freshness limits, not physiological cutoffs. Rate
    // estimates are windowed, so allow longer processing than for the trace.
    const maxAgeUs = trace ? 2_000_000 : 8_000_000;
    const batch = readings.map((r) => ({ r, us: Number(r.timestamp) }))
      .sort((a, b) => a.us - b.us);
    for (const { r, us } of batch) {
      if (!active) return;
      // No guessed timestamps or arrival-clock substitution. Reject future
      // clocks before touching the watermark to avoid poisoning later packets.
      if (!Number.isSafeInteger(us) || us <= 0 || us > packetUs + 500_000) {
        check(kind, 'clock');
        continue;
      }
      if (us <= lastRhythmUs[kind]) continue;
      if (latestPacketUs - us > maxAgeUs) {
        check(kind, 'late');
        continue;
      }
      lastRhythmUs[kind] = us;
      const state = quality(kind, r, us);
      check(kind, state);
      if (active && state === 'accepted') emit({ type: 'rhythm', kind, at: us / 1000, value: r.value });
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
    // Some SDK builds send a validation code with an empty hint. Only the
    // opted-in mode should ask the player to include their chest in view.
    const motionTips = new Map([
      [ValidationCode.kNoFaceFound, 'Face the camera in steady front light.'],
      [ValidationCode.kMultipleFacesFound, 'Keep only one person in view.'],
      [ValidationCode.kFaceNotCentered, 'Center your face above your shoulders in the frame.'],
      [ValidationCode.kFaceSizeOutOfRange, 'Adjust your distance to show your face and upper chest.'],
      [ValidationCode.kTooDark, 'Add soft light in front of you.'],
      [ValidationCode.kTooBright, 'Reduce glare and avoid direct light on your face.'],
      [ValidationCode.kChestNotVisible, 'Move back a little to show your face, shoulders and upper chest.'],
      [ValidationCode.kCameraTuning, 'Stay still while the camera adjusts.'],
      [ValidationCode.kFrameRateTooLow, 'Add light and close other camera or video apps.'],
      [ValidationCode.kExcessiveMotion, 'Keep the camera steady. Sit still and breathe normally.'],
      [ValidationCode.kFaceTooClose, 'Move back a little, keeping your face centered.'],
      [ValidationCode.kFaceTooFar, 'Move closer while keeping your shoulders in view.'],
      [ValidationCode.kFaceTooHigh, 'Tilt the camera up slightly to center your face.'],
      [ValidationCode.kFaceTooLow, 'Tilt the camera down slightly to center your face.'],
      [ValidationCode.kFaceNotForward, 'Look straight at the camera.'],
    ].filter(([code]) => code !== undefined));
    // Source of truth: the runtime's numeric codes. Never put free-form
    // platform exceptions, account details or the SDK reason in a report.
    const errors = new Map([
      [E.kInvalidState, 'The SDK was busy. Close the previous session and reopen Blinkpress once.'],
      [E.kAuthenticationFailed, 'Presage authentication failed. Check your key in the Presage dashboard. Reconnect if needed.'],
      [E.kConfigurationFailed, 'Configuration failed. Extract the entire package to a fresh folder and run Start again.'],
      [E.kCreditExhausted, 'Check your Presage usage allowance before another session.'],
      [E.kNetworkError, 'Check your network connection to Presage. Retry when service is reachable.'],
      [E.kServerError, 'Presage service unavailable. Please retry later.'],
      [E.kInputUnavailable, 'Check camera permission for desktop apps. Close Camera, Teams and other video apps.'],
      [E.kProcessingFailed, 'Processing failed. Close heavy apps, connect power and reopen Blinkpress. The SDK did not identify a single cause.'],
      [E.kFrameConversionFailed, 'Camera frame conversion failed. Close camera effects and use the physical webcam directly.'],
      [E.kNonMonotonicTimestamp, 'Frame times arrived out of order. Reconnect the webcam or restart the computer.'],
      [E.kTimestampGap, 'The camera stream had a timing gap. Keep the laptop awake and close heavy apps.'],
      [E.kMetricNotAuthorized, animate
        ? 'Check Presage access for blink, breathing and pulse. You can also start a new blink-only session.'
        : 'Check that your Presage plan supports blink detection.'],
      [E.kSustainedLowFrameRate, 'Frame rate stayed too low. Add front light, connect power and close busy apps. Then start a new session.'],
    ].filter(([code]) => Number.isSafeInteger(code)));
    function onError(code) {
      if (!active) return;
      const label = errors.get(code);
      if (label) return fail('[SDK-' + code + ' / ' + phase + '] ' + label);
      // Only known numeric SDK identifiers are safe to display.
      fail('[SDK-UNKNOWN / ' + phase + '] No recognized error code. Close other camera apps and relaunch Blinkpress once.');
    }
    // Error and processingStatus use independent native callback queues.
    // Reject queued frames now, then give the typed error a bounded interval.
    function terminalStatus(name) {
      terminal = true;
      fallback = setTimeout(() => {
        fail('[STATUS-' + name + ' / ' + phase + '] The session ended without an SDK error code. Close other camera apps and relaunch Blinkpress once.');
      }, 500);
    }
    function capacityDecision(result, inputs) {
      if (result?.verdict === 'ready') return 'ready';
      // Readiness reason text varies by platform. Match locally to fixed
      // support advice without echoing any of the raw text to the browser.
      const raw = typeof result?.reason === 'string' ? result.reason.slice(0, 1024) : '';
      const verdict = result?.verdict === 'limited' ? 'LIMITED'
        : result?.verdict === 'blocked' ? 'BLOCKED'
        : result?.verdict === 'inconclusive' && (result.reason == null || typeof result.reason === 'string')
          ? 'INCONCLUSIVE' : 'UNKNOWN';
      const advice = [
        [/cancel(l?ed|lation)|backgrounded|reset required|session ended|shutting down/i, 'Finish the previous session and keep this tab visible.', 'BUSY'],
        [/credit|quota|allowance/i, 'Check remaining credits in the Presage dashboard.', 'CREDITS'],
        [/network|offline|internet|server unreachable|connect to (the )?service|unreachable|connection failed|server unavailable/i, 'Restore the network connection to Presage, then try again.', 'NETWORK'],
        [/authenticat|api[ _-]?key|sign[ -]?in/i, 'Check the current Presage key and reconnect.', 'AUTH'],
        [/authoriz|entitle|subscription|metric access/i, 'Check that Presage authorizes the requested inputs for this account.', 'METRICS'],
        [/permission|camera access|privacy setting|access denied/i, 'Check camera permission for desktop apps, then close other camera apps.', 'ACCESS'],
        [/busy|already running|in use/i, 'Close the other camera session, wait for it to finish and reopen Blinkpress.', 'BUSY'],
        [/no camera|camera.*(unavailable|interrupt|not found|open|disconnect|detect)|input unavailable/i, 'Check the webcam switch and desktop camera permission. Close any app using the camera.', 'INPUT'],
        [/configuration|not supported|unsupported|policy|setup/i, 'This configuration could not be assessed. Reopen a fresh copy of the desktop package.', 'SETUP'],
        [/frame rate|performance|capacity|slower|too slow|workload.*heavy/i, 'Add front light, connect power and close busy apps before trying again.', 'LOAD'],
      ].find(([match]) => match.test(raw));
      // A capacity test is separate from a live SDK measurement. A plain
      // inconclusive verdict is not authorization or a readiness pass.
      // With the guided Living opt-in, allow exactly one initial start.
      // Keep known prerequisites, explicit failures and bad shapes closed.
      if (verdict === 'INCONCLUSIVE' &&
          (!advice || advice[2] === 'LOAD' && /insufficient|not enough|not determine|could not determine|no verdict|not established/i.test(raw))) {
        return 'inconclusive';
      }
      const hint = verdict === 'LIMITED' ? 'The device could not sustain ' + inputs + ' inputs. ' +
        (inputs > 2 ? 'Connect power, close busy apps or choose a lower minimum.' :
          'Connect power, close busy apps or try blink-only mode.')
        : advice?.[1] || (verdict === 'BLOCKED'
          ? 'Check desktop camera access, network and the requested Presage metrics.'
          : 'Device readiness was not established. Check the network and close other camera apps.');
      const category = verdict !== 'LIMITED' && advice ? ' / ' + advice[2] : '';
      fail('[CHECK-' + verdict + category + '] ' + hint + ' No measurement started.');
    }
    function listen(source, inputs) {
      // Only the current instance may emit events. The previous instance
      // may still have native callbacks queued while its threads drain.
      source.on('error', code => { if (sdk === source) onError(code); });
      let started = false;
      source.on('processingStatus', (state) => {
        if (source !== sdk || !active || terminal || !attemptedStart) return;
        if (state === ProcessingStatus.kStarting || state === ProcessingStatus.kRunning) started = true;
        if (state === ProcessingStatus.kRunning) phase = 'RUN';
        if (state === ProcessingStatus.kError) terminalStatus('ERROR');
        else if (started && state === ProcessingStatus.kIdle) terminalStatus('IDLE');
      });
      source.on('validationStatus', (code, us, hint) => {
        if (source !== sdk || !active || terminal || !attemptedStart) return;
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
          status(false, suggestion || (animate && motionTips.get(code)) || 'Center one face in steady light.');
        } else if (!unstable) {
          status(true, 'Face in view');
        }
      });
      source.on('metrics', (buf, packetUs) => {
        if (source !== sdk || !active || terminal || !attemptedStart) return;
        let metrics;
        try {
          metrics = decodeMetrics(buf);
        } catch {
          return fail('Could not decode the SmartSpectra signal. Restart the camera.');
        }
        readBlinks(metrics.face?.blinking, packetUs);
        if (animate) {
          if (Number.isSafeInteger(packetUs) && packetUs > 0)
            latestPacketUs = Math.max(latestPacketUs, packetUs);
          if (inputs === 4) readRhythm('breath', metrics.breathing?.upperTrace, packetUs);
          if (inputs >= 3) readRhythm('rate', metrics.breathing?.rate, packetUs);
          readRhythm('pulse', metrics.cardio?.pulseRate, packetUs);
        }
      });
    }
    function deviceEvent(state, inputs) {
      emit({ type: 'device', state, ...(inputs < 4 ? { inputs } : {}) });
    }
    function createCamera(inputs) {
      const requestedMetrics = [MetricType.BLINKING];
      if (inputs === 4) requestedMetrics.push(MetricType.CHEST_BREATHING);
      if (inputs >= 3) requestedMetrics.push(MetricType.BREATHING_RATE);
      if (inputs >= 2) requestedMetrics.push(MetricType.PULSE_RATE);
      return new SmartSpectraSDK({
        apiKey: apiKey.trim(), requestedMetrics,
        logLevel: SmartSpectraLogLevel.kNone,
        enableTelemetry: false,
        enableAccumulatedOutput: false,
      });
    }
    try {
      // One measurement at most. Only an explicit capacity limitation on
      // a preflight can prompt a new check of a smaller, authorized set.
      for (let inputs = animate ? 4 : 1; active && !terminal; inputs--) {
        phase = 'INIT';
        const source = sdk = createCamera(inputs);
        listen(source, inputs);
        phase = 'CAMERA';
        if (!guided) {
          source.useCamera(CameraSelection.default);
          break;
        }
        // Keep 30 fps and the same settings for the check and measurement.
        // The camera driver chooses the actual delivered frame geometry.
        source.useCamera(CameraSelection.default, { width: 640, height: 480, fps: 30 });
        if (!active || terminal) return;
        phase = 'CHECK';
        deviceEvent('checking', inputs);
        pendingCheck = Promise.resolve().then(() => active ? source.checkDeviceReadiness() : null);
        const result = await pendingCheck;
        pendingCheck = null;
        if (!active || terminal) return;
        if (result?.verdict === 'limited' && inputs > floor) {
          // Retire the process-global native state before creating another
          // instance. Detach first to silence late errors from the old SDK.
          sdk = null;
          retiring = Promise.resolve().then(() => source.destroy());
          await retiring;
          retiring = null;
          continue;
        }
        const decision = capacityDecision(result, inputs);
        if (!active || terminal || !decision) return;
        deviceEvent(decision, inputs);
        break;
      }
      if (!active || terminal) return;
      phase = 'START';
      attemptedStart = true;
      sdk.start(); // Native acquisition continues via callbacks. No polling or file input.
    } catch (error) {
      onError(error?.code);
    }
  }

  return { start, stop };
}

module.exports = { createSensor };
