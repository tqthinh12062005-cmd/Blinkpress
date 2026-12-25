# Reproducing a run

## Automated coverage

Use Node 24 and run `npm ci`, `npm run doctor` and `npm test`. The tests deliberately keep the camera and Presage service out of the test environment. They establish software behavior, not sensor accuracy.

| Layer | Expected checks |
| --- | --- |
| Input | A single blink never chooses. Rising edges trigger pair logic. Noise, replay, prolonged highs, gaps, cooldown and adjustable timing have separate tests. |
| Sensor adapter | Stable and batched samples pass the installed SDK protobuf codec. Invalid tracking blocks them. A second start, late callbacks, bad payload, failure during stop and missing keys are handled. |
| HTTP | Only the local origin can start a consented session. Simultaneous ownership is blocked. Credentials stay out of responses. A dropped stream, lost lease or worker failure closes capture. |

## Hardware acceptance checklist

Run on an authorized computer with a consenting adult before claiming a live demonstration. This checklist is intentionally prospective. The development workspace had no webcam.

1. Confirm the camera indicator is off on load, after declining consent and throughout practice.
2. Enter the key only in the local consent screen. Start live. Confirm a visible system camera indicator, a rising sample count and a stable 0 → 1 → 0 detection on a blink. Ensure the underlying process has permission.
3. Check first-blink hold, natural expiry, two-blink confirmation and post-selection cooldown. Adjust settings before recording. Confirm that Undo can be selected from the scan.
4. During an unrecorded test, block the lens without introducing another face. The scan should pause and discard a pending choice. Uncover it and wait for tracking to recover. Make a new pair.
5. Start recording with separate agreement. Confirm three different choices, without touching the story controls. Check the saved video for readably labeled live samples, paired blinks, changing art, the completed comic and no unrelated content.
6. Confirm camera release after completion, after manual stop and on tab switch. Verify that no signal trace or key reappears on reload. Delete unneeded trial files.
7. Open the published source and authorized demo from a signed-out browser. Check video playback and compare the article with the observed run.

If any essential live check fails, resolve the underlying issue before submission. Keep the keyboard edition clearly labeled.
