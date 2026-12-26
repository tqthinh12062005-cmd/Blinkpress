# Additional experiments

[Return to the webcam demo](README.md) · [Check the published files](VALIDATION.md)

These separate studies explain the switch timing and the artwork. The live SmartSpectra demonstration is in the main README.

## Six blinks, one comic · Animated walkthroughs

[![Watch Blinkpress, portrait edition](Blinkpress-Portrait.jpg)](https://blinkpress-studio.pairedravioli32.chatgpt.site/portrait/)

**[Watch by chapter](https://blinkpress-studio.pairedravioli32.chatgpt.site/portrait/)** · [Download MP4](https://github.com/tqthinh12062005-cmd/Blinkpress/raw/refs/heads/main/Blinkpress-Portrait.mp4) · [English captions](Blinkpress-Portrait.vtt) · [Reproduce the portrait test](VALIDATION.md#reproduce-the-portrait-test)

The first blink holds the highlighted choice. The next confirms it. Watch the pair in slow motion at 00:05, then follow the chart at 00:12. A balloon carries Pip into the sky. A spark becomes a flower. A whale receives an unexpected gift.

**Portrait edition** uses a photorealistic animated face as simulated input. MediaPipe measured eye movement in 400 frames. The six detected blinks were paired at intervals of 760, 640 and 880 ms. A separate test passed the samples through the SmartSpectra message codec and the Blinkpress controls. That test registered three holds and three choices.

**Illustrated edition** · [Watch the original drawing](https://blinkpress-studio.pairedravioli32.chatgpt.site/demo/) · [Reproduce the drawing test](VALIDATION.md#reproduce-the-synthetic-demo)

The previous animation used a drawing and a consistent 760 ms interval. Both animations use fictional characters. Neither contains webcam footage.

**Original eye-tracker replay** · [Download the replay MP4](https://github.com/tqthinh12062005-cmd/Blinkpress/raw/refs/heads/main/Blinkpress-Replay.mp4) · [Open the offline replay](https://github.com/tqthinh12062005-cmd/Blinkpress/raw/refs/heads/main/Blinkpress-Replay.html)

This film replays previously recorded eye-tracker events. See the source and credit below.

## Explore timing

### Tune your timing

Open **Tune timing** on the web or **Settings → Calibrate with three pairs of taps** in the desktop studio. Try three pairs at a comfortable pace. Apply the proposed minimum and maximum gaps, or set your own. The suggestion extends the shortest and longest intervals by 120 ms and rounds outward to 50 ms steps within the supported bounds. Intervals stay in browser memory. Reload to restore the 170–1050 ms default in the web studio and manual desktop mode. The guided desktop recorder starts with an eight-second scan and a 170–1500 ms window.

This is a timing aid. Taps do not measure blink physiology or establish a user’s intent. A tighter range may reject intended pairs. The desktop studio uses these settings for live input and practice. The public website has no camera path.

### Experiment with the recording

[Replay lab](https://blinkpress-studio.pairedravioli32.chatgpt.site/#replay) recalculates the story while you scrub, step to the next blink or play at normal or half speed. Try the four timing presets or **Use my timing** to copy your practice range. The lab uses a fixed 3.2 s scan and the original Pip story for a direct comparison. Presets restore the 170 ms minimum.

| Maximum gap | Result on these ten events |
| --- | --- |
| 700 ms | No completed pairs |
| 1050 ms | Balloon, a song, the whale |
| 1450 or 1900 ms | Sailboat, a song, the whale |

The same ten recorded events can produce different outcomes. One short recording cannot establish an error rate.

## Ten recorded blinks, one comic

At **00:12** the replay feeds 14.5 seconds of recorded blink events into the same [blink switch](input.js) the game uses. Watch the first hold expire. The next two blinks arrive 896 ms apart and send Pip up in a balloon. Two more pairs turn the spark into a song and send it to a whale.

To inspect all ten timestamps, open the downloaded HTML file in a browser and choose **Watch data**. Use **Save comic** for the 2880 × 1920 print. The offline player is silent and needs no webcam, network connection or API key. The MP4 includes music and optional Vietnamese subtitles.

**Source and scope.** This is a replay of Pupil Invisible detections from a gallery visit. The software applies the timing to a story after the fact. The participant did not play Blinkpress. The replay does not test the live SmartSpectra camera path.

Maurice Koch, Kuno Kurzhals, Quynh Quang Ngo and Daniel Weiskopf (2024), [Dataset for NMF-based Analysis of Mobile Eye-Tracking Data](https://doi.org/10.18419/DARUS-4023), DaRUS V1, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The replay uses relative start and end times from `recordings/R02/blinks.csv`, 62.3 to 76.8 seconds after the first blink onset. It converts nanoseconds to milliseconds and draws a binary trace at the original speed.

## The printable page

![Sample print 221. Pip flies in a balloon, the spark turns into a flower, and a whale grows a floating garden.](night-post.jpg)

This picture is an example of the renderer's output. It contains no camera evidence. There are 27 combinations across three routes, three transformations and three recipients.

## Desktop source map

| File | Responsibility |
| --- | --- |
| [quick-setup.cjs](quick-setup.cjs) | Installs pinned dependencies as needed, loads the native SDK, checks device discovery and runs the tests. |
| [connect.cjs](connect.cjs) | Uses browser OAuth with PKCE and requests only the current key through Presage’s SmartSpectra MCP service. |
| [tickets.cjs](tickets.cjs) | Binds a temporary, single-use sign-in to the tab that consented to recording. |
| [vault.cjs](vault.cjs) | Manages the optional key entry in the current OS user’s credential store. |
| [sensor.cjs](sensor.cjs) | Uses `@smartspectra/node-sdk` 3.5.0, requests only `MetricType.BLINKING`, sets `enableTelemetry: false`, selects `CameraSelection.default` and starts native capture. Reads `decodeMetrics(buf).face.blinking`. |
| [worker.cjs](worker.cjs) | Owns one SDK session in an isolated process. The host passes the key by IPC. Shutdown drains the SDK and destroys it. |
| [server.cjs](server.cjs) | Binds to IPv4 loopback. Enforces local Host, POST origin, JSON consent, one owner, an eight-second lease and a five-minute session limit. Sends an allowlisted newline-delimited stream. No camera frames enter the page. |
| [input.js](input.js) | Converts stable, rising blink detections to hold and choose events. |
| [timing.js](timing.js) | Suggests a range from three voluntary pairs of taps. |
| [app.js](app.js) | Handles scanning, pairing, consent, status, switch access, loss of tracking and undo. |
| [art.js](art.js) | Draws deterministic illustrations and the composite comic in Canvas 2D from three integer choices. |
| [recorder.js](recorder.js) | Checks video support, draws artwork, choices and the signal on a separate canvas, and encodes VP8 frames locally. |
| [webm.js](webm.js) | Packages timestamped frames as a silent, seekable WebM file. |

The decoder sorts batched detections by SDK timestamp and drops duplicates. The adapter waits for SmartSpectra’s `kOk` and stable samples. When a timestamped recovery arrives, older detections cannot select a panel. Invalid tracking and unstable samples clear a pending hold. Pairing uses the SDK sample clock even when browser delivery is delayed. A fresh sequence needs a false observation before a rising edge. The switch ignores repeated highs and edges less than 170 ms apart. A second edge within the selected bounds (minimum 170–1850 ms, maximum 350–1900 ms, always larger than the minimum) confirms, followed by an 800 ms lockout. Unconfirmed holds simply expire. Without a fresh sample for 1.5 seconds the scan pauses. These settings control interaction. They cannot establish intention or measure blink duration. Two ordinary blinks can accidentally select a choice. Undo is part of the scan.
