# Blinkpress

**Six deliberate blinks can draw a four-panel comic.** Guide Pip, the night courier, as a single spark of daylight travels through a story you choose. The studio scans the options. A first blink freezes the marker. A second prints the choice. Every run leaves you with a page you can keep.

[Watch the 45-second demo on DEV](https://dev.to/quc_thnh_trnh/blinkpress-draw-a-four-panel-comic-with-six-blinks-1p5k#demo) · [Download the MP4](https://github.com/tqthinh12062005-cmd/Blinkpress/raw/refs/heads/main/Blinkpress-Replay.mp4) · [Download the offline replay](https://github.com/tqthinh12062005-cmd/Blinkpress/raw/refs/heads/main/Blinkpress-Replay.html)

## Play in a browser

**[Open Blinkpress](https://blinkpress-studio.pairedravioli32.chatgpt.site/)** · [Replay lab](https://blinkpress-studio.pairedravioli32.chatgpt.site/#replay) · [Tiếng Việt](https://blinkpress-studio.pairedravioli32.chatgpt.site/?lang=vi) · [Offline studio](Blinkpress-Studio.html)

The web edition runs without a webcam, microphone, sign-in, SDK, or API key. Click an option, use 1–3, or tap the red pad twice to choose the highlighted option. Press Space twice to practice the same rhythm. A first tap holds the marker. A single tap expires. An accepted pair starts an 800 ms cooldown. The arrow keys move the marker, Enter chooses it, and Undo backs up one panel.

| Hero | Story | Your choices |
| --- | --- | --- |
| Pip | The Night Post | Carry the last spark of daylight to someone waiting in the dark. |
| Inky | The Coral Library | Track down the last page of a book through a reef of clues. |
| Juniper | The Clockwork Grove | Help a fox restart the forest’s clock of seasons. |

Each book has three routes, three transformations or discoveries and three recipients. The web edition has **81 story combinations and 27 distinct ending texts** in English and Vietnamese. Switch characters without losing their progress until reload. Save a four-panel comic as a 2880 × 1920 PNG.

To play offline, open [Blinkpress-Studio.html](Blinkpress-Studio.html) on GitHub, choose **Download raw file** and open the saved file locally. It contains the full readable web source, procedural artwork and licensed fonts. It is the same HTML deployed as the website’s index. [Blinkpress-Replay.html](Blinkpress-Replay.html) is the separate, original 45-second walkthrough. If GitHub displays source text, use the download icon on the file page.

### Tune your timing

Open **Tune timing** on the web or **Settings → Calibrate with three pairs of taps** in the desktop studio. Try three pairs at a comfortable pace. Apply the proposed minimum and maximum gaps, or set your own. The suggestion extends the shortest and longest intervals by 120 ms and rounds outward to 50 ms steps within the supported bounds. Intervals stay in browser memory. Reload to restore the defaults of 170–1050 ms.

This is a timing aid. Taps do not measure blink physiology or establish a user’s intent. A tighter range may reject intended pairs. The desktop studio uses these settings for live input and practice. The public website has no camera path.

### Experiment with the recording

[Replay lab](https://blinkpress-studio.pairedravioli32.chatgpt.site/#replay) recalculates the story while you scrub, step to the next blink or play at normal or half speed. Try the four timing presets or **Use my timing** to copy your practice range. The lab uses a fixed 3.2 s scan and the original Pip story for a direct comparison. Presets restore the 170 ms minimum.

| Maximum gap | Result on these ten events |
| --- | --- |
| 700 ms | No completed pairs |
| 1050 ms | Balloon, a song, the whale |
| 1450 or 1900 ms | Sailboat, a song, the whale |

The same unintentional blinks can produce different outcomes. One short recording cannot establish an error rate.

## Ten recorded blinks, one comic

At **00:12** the replay feeds 14.5 seconds of recorded blink events into the same [blink switch](input.js) the game uses. Watch the first hold expire. The next two blinks arrive 896 ms apart and send Pip up in a balloon. Two more pairs turn the spark into a song and send it to a whale.

To inspect all ten timestamps, open the downloaded HTML file in a browser and choose **Watch data**. Use **Save comic** for the 2880 × 1920 print. The offline player is silent and needs no webcam, network connection or API key. The MP4 includes music and optional Vietnamese subtitles.

**Source and scope.** This is a replay of Pupil Invisible detections from a gallery visit. The software applies the timing to a story after the fact. The participant did not play Blinkpress. The replay does not test the live SmartSpectra camera path.

Maurice Koch, Kuno Kurzhals, Quynh Quang Ngo and Daniel Weiskopf (2024), [Dataset for NMF-based Analysis of Mobile Eye-Tracking Data](https://doi.org/10.18419/DARUS-4023), DaRUS V1, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The replay uses relative start and end times from `recordings/R02/blinks.csv`, 62.3 to 76.8 seconds after the first blink onset. It converts nanoseconds to milliseconds and draws a binary trace at the original speed.

## Another ending

![Sample print 221. Pip flies in a balloon, the spark turns into a flower, and a whale grows a floating garden.](night-post.jpg)

This picture is an example of the renderer's output. It contains no camera evidence. There are 27 combinations across three routes, three transformations and three recipients.

## Run the desktop SmartSpectra edition

The local camera edition uses the original Pip book. The two new books and Replay lab are in the web edition and its standalone HTML file.

Use a **desktop** with a default webcam, internet access, and Node.js 24 LTS (20+ required). SmartSpectra 3.5.0 supports Windows x64, Apple Silicon macOS and glibc 2.35+ Linux on x64 or ARM64. Use a current Chrome or Edge browser for the recorder. Use a trusted personal computer. Obtain a [Presage API key](https://physiology.presagetech.com/auth/login) with blink access and available credits. Review the [SDK terms](https://physiology.presagetech.com/tos) before installing. The SDK's platform packages can require several hundred MB.

From the project root, run these commands in order.

```sh
npm ci
npm run doctor
npm test
npm start
```

Open the exact address printed by Node, normally **http://127.0.0.1:4173**. The server chooses another free port if necessary. Keep the terminal open. Press Ctrl+C there to exit. You may also use `Start-Windows.cmd` or `sh Start-Unix.command` for installation, preflight and launch.

**Try it without a camera** by opening `index.html` directly or running `node server.cjs` with no dependencies. Use two Space taps on the page, one Enter press, or click a choice. Camera-off practice has no path into the demo recorder. No app account or shared logins.

## Judge walkthrough

1. Open **Settings** first if you want more time. Try a 5 s scan and 1.45 s pair window. Enter and Space shortcuts apply when a button or input does not have keyboard focus. Arrow keys move the marker and return focus to the page.
2. Choose **Use camera**. Only the consenting adult player should be in frame. Read the notice, enter your own key locally, check the box and choose **Start live camera**. The native Node process, or the terminal hosting it, may need camera permission. Starting a session resets the story. Never paste an API key into a source file or send it to a judge.
3. Face a stationary camera in even light. Wait for **SmartSpectra · Live** and a rising sample counter. Try one ordinary blink and let the held choice time out. It should resume scanning without printing a panel. The binary trace shows recent stable detections. The blink counter counts accepted edges, including holds that expire.
4. Try the **Balloon → A flower → The whale** route. Blink twice comfortably when each option is highlighted. Allow the marker to cycle if you miss it. When a pair is accepted the picture, caption and choices change. Finish with **Save comic** for a 2880 × 1920 PNG. In live play you can also scan to Undo or Stop camera. Stop at any time if blinking feels uncomfortable.
5. **Stop camera**, Escape outside dialogs, switching tabs, leaving the page, losing the browser connection or a session timeout ends capture. Resume play manually. If the camera light persists, close the terminal. The app does not start the camera again on refresh.

### Recording an actual demonstration

Start live input, wait for samples and test the pair gesture. Then choose **Record demo** and explicitly accept recording. A clean story begins. The recorder uses a second canvas to show the story and SmartSpectra detections side by side. Manual story choices, keys, scan controls and reset are disabled for the take. Confirm three choices through the camera. The finished page remains on the video for four seconds. Capture then stops and the browser offers an MP4 or WebM. You can end early with **Stop & save**. Maximum capture is two minutes. Do not change tabs during recording.

**Read the filename before sharing.** A `Blinkpress-Paired-` download means the recorder matched each story change to a pair, drew every stage, saw continuing samples through a one-second ending check and decoded a 1600 × 900 first frame locally. `Blinkpress-Partial-` flags a take that missed one of these checks. The checks cannot establish camera provenance, user intent or playback of the entire file. The game has no upload endpoint. Review the downloaded file. An empty take, a take without a cause-and-effect demonstration and a keyboard preview do not show live control. Obtain permission for public sharing separately. The video contains blink events and counts even though it contains no face or audio.

## What runs where

| File | Responsibility |
| --- | --- |
| [sensor.cjs](sensor.cjs) | Uses `@smartspectra/node-sdk` 3.5.0, requests only `MetricType.BLINKING`, sets `enableTelemetry: false`, selects `CameraSelection.default` and starts native capture. Reads `decodeMetrics(buf).face.blinking`. |
| [worker.cjs](worker.cjs) | Owns one SDK session in an isolated process. The host passes the key by IPC. Shutdown drains the SDK and destroys it. |
| [server.cjs](server.cjs) | Binds to IPv4 loopback. Enforces local Host, POST origin, JSON consent, one owner, an eight-second lease and a five-minute session limit. Sends an allowlisted newline-delimited stream. No camera frames enter the page. |
| [input.js](input.js) | Converts stable, rising blink detections to hold and choose events. |
| [timing.js](timing.js) | Suggests a range from three voluntary pairs of taps. |
| [app.js](app.js) | Handles scanning, pairing, consent, status, switch access, loss of tracking and undo. |
| [art.js](art.js) | Draws deterministic illustrations and the composite comic in Canvas 2D from three integer choices. |
| [recorder.js](recorder.js) | Renders art, choices, detection trace and counters to an opt-in video using MediaRecorder. |

The decoder sorts batched detections by SDK timestamp and drops duplicates. The adapter waits for SmartSpectra’s `kOk` and stable samples. When a timestamped recovery arrives, older detections cannot select a panel. Invalid tracking and unstable samples clear a pending hold. Pairing uses the SDK sample clock even when browser delivery is delayed. A fresh sequence needs a false observation before a rising edge. The switch ignores repeated highs and edges less than 170 ms apart. A second edge within the selected bounds (minimum 170–1850 ms, maximum 350–1900 ms, always larger than the minimum) confirms, followed by an 800 ms lockout. Unconfirmed holds simply expire. Without a fresh sample for 1.5 seconds the scan pauses. These are interaction settings, not estimates of intention or blink duration. Two ordinary blinks can accidentally select a choice. Undo is part of the scan.

## Consent and data handling

- **Before capture** the app asks for a key and adult consent for each session. The browser is a local controller. The native SDK opens the camera. It does not use an audio input. Blinkpress has no app login, analytics, local storage or database. The local HTTP server is intended for one trusted computer. Do not expose it through a tunnel or reverse proxy.
- **In memory** the native process handles frames. The local page receives blink flags, timestamps, validation text, errors and a temporary session ID. It keeps a short trace, counters and timing state, clears them at stop and keeps the illustration until reset or reload. The application does not persist the key. Browser extensions, password managers, OS and SDK facilities are outside that guarantee. Decline any browser offer to save a key.
- **Files** exist only when you explicitly export art or opt into recording. A PNG contains the story, no signal timeline. A clip shows the signal and interaction. Recording buffers are transient and object URLs are revoked after download. Remove files from the download folder and trash, plus any online copies you chose to share. Stopping collection cannot recall a published copy.
- **Service boundary** under [Presage's SDK privacy policy, Part B](https://presagetech.com/legal/privacy-policy#b), images, video and face data stay on device. Diagnostic [telemetry](https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy) and accumulated output are disabled. Authentication, model delivery and usage reporting can involve credentials, hashed device identifiers, IP address, timing, session IDs and counts. Presage processes information in the US.
- **AI** is not part of the story engine. The app requests no vitals, sends no prompts and does not request or use AI output. Presage describes automatic Insights processing with Anthropic for derived measurements, excluding images and face data. Developers cannot turn this service off. The precise service payload for a blink-only session has not been independently measured.
- **Retention** under that policy includes Insights for the account lifetime and up to 60 days after closure, usage records and logs for up to 365 days, backups up to 90 days, security/audit records up to seven years and possibly indefinite de-identified records. Legal exceptions apply. Contact support@presagetech.com for access or deletion. The developer may need to help identify a session.

## Tests and limitations

`npm run doctor` loads the pinned native library, checks the real codec and counts devices with `SmartSpectraSDK.availableCameras()`. No camera is opened. For a stricter device check, run `npm run doctor -- --require-camera`. Exit code 2 means the SDK did not list a camera or enumeration failed. An available device alone cannot establish permission, authentication or a live signal. `npm test` exercises the switch, protobuf adapter with a fake device, and actual loopback HTTP with an injected worker. See [test results and the hardware checklist](VALIDATION.md). The tested environment listed zero cameras. Live SmartSpectra capture remains unverified. Screen reader announcements are optional. There is no claim of efficacy or user-study validation.

If preflight fails, install the supported Node architecture and run `npm ci` again. If startup fails, check the default camera in OS settings, close other camera apps, check internet, credits and blink entitlement, then reconnect. If the trace pauses, use frontal light and center one unobstructed face. Try a slower scan or a longer confirmation window. If the recorder fails, use a recent desktop Chrome or Edge, allow downloads, or record just the live app window with the key field closed. Manual controls work independently of the SDK.

## Credits

Created for [Presage SmartSpectra SDK Challenge, Round Two](https://dev.to/challenges/presage-2026-12-09). The project was developed with extensive OpenAI Codex assistance, including concept, software, programmatic artwork, tests and documentation. The SDK and native runtimes are proprietary to Presage and installed from npm. See the [Node guide](https://presagetech.com/docs/smartspectra-sdk/nodejs), [metric configuration](https://presagetech.com/docs/smartspectra-sdk/nodejs/metrics) and [data schema](https://presagetech.com/docs/smartspectra-sdk/data-types). The repository contains no SDK binaries or third-party character assets. Both standalone HTML files embed the font licenses for Fraunces, DM Sans and DM Mono. The MP4 features an original AI-generated instrumental soundtrack.
