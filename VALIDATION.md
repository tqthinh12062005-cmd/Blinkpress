# Reproducing a run

## What was actually tested

On December 25, 2026, the development computer ran Node 24 on Linux x64 with SmartSpectra 3.5.0. **Live webcam verification is still open.** No camera, participant, account credentials or live session were used.

| Check | Observed result |
| --- | --- |
| Native library and SDK codec | Loaded the installed native binary and round-tripped a blink message. |
| Device discovery | The SDK returned **0 cameras**. The strict check exited with code 2. No permission or account test was attempted. |
| `npm test` | **36 passed, 0 failed** with controlled inputs. Four delayed observations from a period of invalid tracking produced zero choices. Three valid pairs in synthetic SDK messages produced three choices. |
| Local Chromium 141, synthetic events | A 940 ms source interval still paired when the browser received the edges more than 1.1 seconds apart. Enter and Space could not advance the story during recording. |
| Local recorder, synthetic events | Six accepted edges produced three panel changes, auto-stop and one completion event. Stopping after one panel produced a Partial file with no completion event. Both test files decoded as 1600 × 900 H.264 with no audio track. The clips were marked as simulated and deleted. |

The two browser checks used a local test worker in place of a camera and ran separately from `npm test`. The public replay uses previously recorded eye-tracker events. Neither test route measures SmartSpectra's ability to detect a live blink.

## Automated coverage

Use Node 24 and run `npm ci`, `npm run doctor` and `npm test`. The tests deliberately keep the camera and Presage service out of the test environment. They establish software behavior, not sensor accuracy.

| Layer | Expected checks |
| --- | --- |
| Input | A single blink never chooses. Rising edges trigger pair logic. Noise, replay, prolonged highs, gaps, cooldown and adjustable timing have separate tests. |
| Sensor adapter | Stable and batched samples pass the installed SDK protobuf codec. Invalid tracking blocks them. A second start, late callbacks, bad payload, failure during stop and missing keys are handled. |
| Recorder | A separate switch checks the sample stream against each panel change. Interrupted, stale or skipped endings and unmatched actions cannot qualify. Undo removes a panel. |
| HTTP | Only the local origin can start a consented session. Simultaneous ownership is blocked. Credentials stay out of responses. A dropped stream, lost lease or worker failure closes capture. |

## Camera-free studio and timing checks

1. Open the web studio in English or Vietnamese. Choose a different route in each book and switch back. Each hero retains its own page until reload. Complete a comic, export a PNG and check the captions below all four panels.
2. Use Tune timing or desktop Settings to enter three pairs of taps. Apply the suggested interval. A too-early second tap should leave the first hold active. An in-range second tap should confirm it. A single tap expires and the scanner resumes.
3. In Replay lab, keep the minimum at 170 ms. The same 10-event excerpt yields no choices at a maximum of 700 ms, print 211 at 1050 ms and print 111 at 1450 or 1900 ms. Check the timeline, next-event control, and timestamps. These outcomes test the switch on a recording. They do not test whether a person intended to play.

## Hardware acceptance checklist

Run on an authorized computer with a consenting adult before claiming a live demonstration. This checklist is intentionally prospective. The development workspace had no webcam.

Run `npm run doctor -- --require-camera` first. An exit code of 1 indicates a failed installation or codec check. An exit code of 2 indicates no listed camera or a discovery error. A zero exit code means the SDK listed a device. A virtual source can appear here too. Confirm that the default source is a physical camera.

1. Confirm the camera indicator is off on load, after declining consent and throughout practice.
2. Enter the key only in the local consent screen. Start live. Confirm a visible system camera indicator, a rising sample count and a stable 0 → 1 → 0 detection on a blink. Ensure the underlying process has permission.
3. Check first-blink hold, natural expiry, two-blink confirmation and post-selection cooldown. Adjust settings before recording. Confirm that Undo can be selected from the scan.
4. During an unrecorded test, block the lens without introducing another face. The scan should pause and discard a pending choice. Uncover it and wait for tracking to recover. Make a new pair.
5. Start recording with separate agreement. Confirm three choices without touching the story controls. Wait for automatic stop. A Paired filename indicates that all four stages reached the recording canvas, fresh samples continued through the ending check and the first frame decoded. Recheck the entire file yourself. A Partial file needs another take for this test. Check the saved video for readably labeled live samples, paired blinks, changing art, the completed comic and no unrelated content.
6. Confirm camera release after completion, after manual stop and on tab switch. Verify that no signal trace or key reappears on reload. Delete unneeded trial files.
7. Open the published source and authorized demo from a signed-out browser. Check video playback and compare the article with the observed run.

If any essential live check fails, resolve the underlying issue before submission. Keep the keyboard edition clearly labeled.
