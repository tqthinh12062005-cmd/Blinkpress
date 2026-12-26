# Blinkpress

**Six deliberate blinks can draw a four-panel comic.** Guide Pip, the night courier, as a single spark of daylight travels through a story you choose. The studio scans the options. A first blink freezes the marker. A second prints the choice. Every run leaves you with a page you can keep.

**[Download the SmartSpectra recorder for desktop](https://github.com/tqthinh12062005-cmd/Blinkpress/raw/refs/heads/main/Blinkpress-OneClick.zip)** · [Setup and recording](#run-the-desktop-smartspectra-edition) · [Verification checklist](VALIDATION.md)

## Watch a whale grow a garden in 13 seconds

[![SmartSpectra gameplay. One blink expires. Three pairs choose a balloon, a flower and a whale. The comic reaches 3 of 3 before a brief signal pause.](Blinkpress-Partial-3of3.gif)](https://raw.githubusercontent.com/tqthinh12062005-cmd/Blinkpress/refs/heads/main/Blinkpress-Partial-3of3.mp4)

**[Play the 13.48-second MP4](https://raw.githubusercontent.com/tqthinh12062005-cmd/Blinkpress/refs/heads/main/Blinkpress-Partial-3of3.mp4)** · [Original WebM](https://raw.githubusercontent.com/tqthinh12062005-cmd/Blinkpress/refs/heads/main/Blinkpress-Partial-3of3.webm) · [Frame-by-frame notes](VALIDATION.md#smartspectra-webcam-recording) · [Try the camera-free studio](https://blinkpress-studio.pairedravioli32.chatgpt.site/)

The first blink leaves Pip on the roof. Watch the yellow `face.blinking.detected` trace from **SmartSpectra Node SDK 3.5.0**. One blink holds Balloon, then the hold expires. The next six accepted blinks print a four-panel story.

| First frame showing the choice | What changes on the page |
| --- | --- |
| 3.709 s · 1/3 | **Balloon** carries Pip above the sleeping hills. |
| 7.468 s · 2/3 | **A flower** opens where the spark used to be. |
| 9.550 s · 3/3 | **The whale** receives a floating garden. All four panels of print 221 appear together. |

**Why the file says Partial.** The game shows **STORY COMPLETE** while the camera signal is active. The recorder also checks for a full second of continuing samples after the last choice. The signal pauses at 10.055 s and resumes at 13.180 s. The finished page stays on screen. The last frame shows **224 samples and 7 accepted blinks**. This recording shows all three choices and retains its original Partial status.

The clip contains the artwork and blink trace, with no face, audio or credentials. The earlier [one-choice take](VALIDATION.md#earlier-take) and the animations below are separate recordings.

## Six blinks, one comic · Animated walkthroughs

[![Watch Blinkpress, portrait edition](Blinkpress-Portrait.jpg)](https://blinkpress-studio.pairedravioli32.chatgpt.site/portrait/)

**[Watch by chapter](https://blinkpress-studio.pairedravioli32.chatgpt.site/portrait/)** · [Download MP4](https://github.com/tqthinh12062005-cmd/Blinkpress/raw/refs/heads/main/Blinkpress-Portrait.mp4) · [English captions](Blinkpress-Portrait.vtt) · [Reproduce the portrait test](VALIDATION.md#reproduce-the-portrait-test)

The first blink holds the highlighted choice. The next confirms it. Watch the pair in slow motion at 00:05, then follow the chart at 00:12. A balloon carries Pip into the sky. A spark becomes a flower. A whale receives an unexpected gift.

**Portrait edition** uses a photorealistic animated face as simulated input. MediaPipe measured eye movement in 400 frames. The six detected blinks were paired at intervals of 760, 640 and 880 ms. A separate test passed the samples through the SmartSpectra message codec and the Blinkpress controls. That test registered three holds and three choices.

**Illustrated edition** · [Watch the original drawing](https://blinkpress-studio.pairedravioli32.chatgpt.site/demo/) · [Reproduce the drawing test](VALIDATION.md#reproduce-the-synthetic-demo)

The previous animation used a drawing and a consistent 760 ms interval. Both animations use fictional characters. Neither contains webcam footage.

**Original eye-tracker replay** · [Watch on DEV](https://dev.to/quc_thnh_trnh/blinkpress-draw-a-four-panel-comic-with-six-blinks-1p5k#demo) · [Download the replay MP4](https://github.com/tqthinh12062005-cmd/Blinkpress/raw/refs/heads/main/Blinkpress-Replay.mp4) · [Open the offline replay](https://github.com/tqthinh12062005-cmd/Blinkpress/raw/refs/heads/main/Blinkpress-Replay.html)

This film replays previously recorded eye-tracker events. See the source and credit below.

## Play in a browser

**[Open Blinkpress](https://blinkpress-studio.pairedravioli32.chatgpt.site/)** · [Replay lab](https://blinkpress-studio.pairedravioli32.chatgpt.site/#replay) · [Tiếng Việt](https://blinkpress-studio.pairedravioli32.chatgpt.site/?lang=vi) · [Offline studio](Blinkpress-Studio.html)

The web edition runs without a webcam, microphone, sign-in, SDK, or API key. Click an option, use 1–3, or tap the red pad twice to choose the highlighted option. Press Space twice to practice the same rhythm. A first tap holds the marker. A single tap expires. An accepted pair starts an 800 ms cooldown. The arrow keys move the marker, Enter chooses it, and Undo backs up one panel.

| Hero | Story | Your choices |
| --- | --- | --- |
| Pip | The Night Post | Carry the last spark of daylight to someone waiting in the dark. |
| Inky | The Coral Library | Track down the last page of a book through a reef of clues. |
| Juniper | The Clockwork Grove | Help a fox restart the forest’s clock of seasons. |

Each book has three routes, three transformations or discoveries and three recipients. The web edition has **81 story combinations and 27 distinct ending texts** in English and Vietnamese. Switch characters without losing their progress until reload. Save a four-panel comic as a 2880 × 1920 PNG.

To play offline, open [Blinkpress-Studio.html](Blinkpress-Studio.html) on GitHub, choose **Download raw file** and open the saved file locally. It contains the full readable web source, procedural artwork and licensed fonts. Its demo link opens the DEV article. The hosted edition links straight to the film. [Blinkpress-Replay.html](Blinkpress-Replay.html) is the separate, original 45-second walkthrough. If GitHub displays source text, use the download icon on the file page.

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

Use a trusted computer, a physical webcam, internet access and a current desktop Chrome or Edge. You need a Presage account with blink access and available credits. Read the [SDK terms](https://physiology.presagetech.com/tos) and [data handling notes](#consent-and-data-handling) before you start.

### Record without showing your face

1. [Download Blinkpress-OneClick.zip](https://github.com/tqthinh12062005-cmd/Blinkpress/raw/refs/heads/main/Blinkpress-OneClick.zip) and extract the **whole folder** to a writable location. Keep the `studio` folder beside the launchers. Allow about 1 GB of free space.
2. On Windows 10 or 11 (Intel or AMD x64), open **Start.cmd**. On macOS (Apple Silicon), open **Start.command**. On Linux (glibc 2.35+, x64 or ARM64), run `sh Start.command` from the extracted folder. Leave the terminal open.
3. On first use, select **Create Presage account** if needed. Register and activate your email directly with [Presage](https://physiology.presagetech.com/auth/register), then return to the studio. Read **Account, recording & privacy**. If you are 18 or older and agree, select the consent box and **Connect & record**. Sign in on Presage and grant read access to your existing key. Allow the operating system camera prompt if it appears.
4. Stay alone in frame in even light. The guide shows two dots for the current pair and counts confirmed choices. When **REC** appears, blink twice about half a second apart to confirm the highlighted option. Wait at least a second before the next pair. Repeat for all three choices. The first highlights are **Balloon → A flower → The whale**. Wait for the marker to move if you prefer another path.
5. Face the webcam for four more seconds after the comic appears. To stop early, choose **Stop camera** or press Esc. The camera stops and the browser offers a silent 720p WebM. Review the entire clip. The video contains the artwork, choices, blink trace and counts. It excludes webcam footage, audio and credentials. Blinkpress never posts it automatically.

**Returning to a private computer.** Choose **Remember this device** during first setup to save the key in the operating system’s credential store after the first stable sample. With a valid saved key, opening the launcher and selecting **Enable camera & record** starts the next session. If storage is unavailable, reconnect each time. If browser sign-in fails, expand **Use a key manually** and enter your own key only in the local studio. Never send a key to a judge or post it in a repository.

**Installation.** The launcher uses a compatible Node.js 24 installation or downloads a private, checksum-verified Node.js 24.24.0 runtime. It installs the pinned npm dependencies, lists cameras without starting capture and runs the software checks. If the browser does not open, copy the printed loopback address into Chrome or Edge. Press Ctrl+C in the terminal to quit. Follow your operating system’s security policies.

### Run from source

With Node.js 24 and npm installed, run these commands in the repository root.

```sh
npm ci --ignore-scripts
npm run doctor
npm test
npm run quick
```

`npm run quick` opens the same guided recorder. The root launchers `Start.cmd` and `Start.command` also run setup and open this mode. The ZIP puts the application source in `studio` and adjusts the launcher paths accordingly.

For an unrecorded camera session, use `npm start` instead of `npm run quick`. Open the local address printed by Node, normally **http://127.0.0.1:4173**. The server picks another free port if needed. The older `Start-Windows.cmd` and `sh Start-Unix.command` launch this manual mode.

**Try it without a camera** by opening `index.html` directly or running `node server.cjs` with no dependencies. Use two Space taps on the page, one Enter press, or click a choice. Practice works without sign-in and cannot drive the demo recorder.

## Judge walkthrough

For the guided recording, follow [Record without showing your face](#record-without-showing-your-face). To inspect tracking before recording, launch manual mode with `npm start` and follow these steps.

1. Open **Settings** first if you want more time. Try a 5 s scan and 1.45 s pair window. Enter and Space shortcuts apply when a button or input does not have keyboard focus. Arrow keys move the marker and return focus to the page.
2. Choose **Use camera**. Only the consenting adult player should be in frame. Read the notice, enter your own key locally, check the box and choose **Start live camera**. The native Node process, or the terminal hosting it, may need camera permission. Starting a session resets the story. Never paste an API key into a source file or send it to a judge.
3. Face a stationary camera in even light. Wait for **SmartSpectra · Live** and a rising sample counter. Try one ordinary blink and let the held choice time out. It should resume scanning without printing a panel. The binary trace shows recent stable detections. The blink counter counts accepted edges, including holds that expire.
4. Try the **Balloon → A flower → The whale** route. Blink twice comfortably when each option is highlighted. Allow the marker to cycle if you miss it. When a pair is accepted the picture, caption and choices change. Finish with **Save comic** for a 2880 × 1920 PNG. In live play you can also scan to Undo or Stop camera. Stop at any time if blinking feels uncomfortable.
5. **Stop camera**, Escape outside dialogs, switching tabs, leaving the page, losing the browser connection or a session timeout ends capture. Resume play manually. If the camera light persists, close the terminal. The app does not start the camera again on refresh.

### Recording in manual mode

Start live input, wait for samples and test the pair gesture. Then choose **Record demo** and explicitly accept recording. A clean story begins. The recorder uses a second canvas to show the story and SmartSpectra detections side by side. Manual story choices, keys, scan controls and reset are disabled for the take. Confirm three choices through the camera. The finished page remains on the video for four seconds. Capture then stops and the browser offers a silent 720p WebM. You can end early with **Stop & save**. Maximum capture is two minutes. Do not change tabs during recording.

**Read the filename before sharing.** A `Blinkpress-Paired-` download means the recorder matched each story change to a pair, drew every stage, saw continuing samples through a one-second ending check and decoded a 1280 × 720 first frame with visible artwork locally. `Blinkpress-Partial-` flags a take that missed one of these checks. The checks cannot establish camera provenance, user intent or playback of the entire file. The game has no upload endpoint. Review the downloaded file. An empty take, a take without a cause-and-effect demonstration and a keyboard preview do not show live control. Obtain permission for public sharing separately. The video contains blink events and counts even though it contains no face or audio.

## What runs where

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

## Consent and data handling

The creator chose to share both webcam sessions and their looping previews. They show blink timing and counts. Public copies can persist in downloads, caches and Git history. The portrait and illustrated films and their reproduction scripts need no camera access. [Blinkpress-Local.html](Blinkpress-Local.html) contains the separate MediaPipe edition used by the drawing test. If you open it directly, webcam play is optional. The desktop Presage edition has its own consent flow.

- **Before capture** each camera session requires an adult’s consent. The guided recorder asks for permission to process camera input and record the blink trace together. Manual mode asks separately before recording. The browser is a local controller. The native SDK opens the camera and uses no microphone. The local HTTP server is intended for one trusted computer. Do not expose it through a tunnel or reverse proxy.
- **Account access.** Guided sign-in opens Presage in your browser. Blinkpress asks the [SmartSpectra MCP service](https://presagetech.com/docs/smartspectra-sdk/mcp-server) for `api_keys:read` and calls only `api_keys.get`. Sign-in uses a short-lived return identifier in this tab’s session storage. The local Node process handles OAuth tokens in memory. Blinkpress never requests your Presage password or rotates your key. You can instead supply your own key locally.
- **Key storage.** Saving is off by default. With **Remember this device**, Blinkpress attempts to store the key after a stable sample under `Blinkpress.SmartSpectra` / `local-recorder-v1`. Linux requires Secret Service. If the store is unavailable, the app offers no plaintext file fallback. Anyone using your OS account may be able to reuse the entry. Choose **Forget saved key** before removing the app. This removes only the local entry. It leaves the Presage key and browser sign-in intact. A configured `SMARTSPECTRA_API_KEY` takes precedence in guided mode. Unset it before managing a saved entry. Browser password managers and credentials configured outside Blinkpress remain under your control.
- **In memory** the native process handles frames. The local page receives blink flags, timestamps, validation text, errors and a temporary session ID. It keeps a short trace, counters and timing state, clears them at stop and keeps the illustration until reset or reload.
- **Files.** Exporting a PNG saves the story without a signal timeline. Recording saves a clip with the blink trace and counts, which can be sensitive. A partial video may download if you stop early. The guided recorder uses a local preview until you close it. On supported systems **Share video** opens your system’s share picker. Obtain separate permission before sharing. Delete unwanted downloads, empty the trash and remove any online copies you chose to share.
- **Service boundary** under [Presage's SDK privacy policy, Part B](https://presagetech.com/legal/privacy-policy#b), images, video and face data stay on device. Diagnostic [telemetry](https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy) and accumulated output are disabled. Authentication, model delivery and usage reporting can involve credentials, hashed device identifiers, IP address, timing, session IDs and counts. Presage processes information in the US.
- **AI** is not part of the story engine. The app requests no vitals, sends no prompts and does not request or use AI output. Presage describes automatic Insights processing with Anthropic for derived measurements, excluding images and face data. Developers cannot turn this service off. The precise service payload for a blink-only session has not been independently measured.
- **Retention** under that policy includes Insights for the account lifetime and up to 60 days after closure, usage records and logs for up to 365 days, backups up to 90 days, security/audit records up to seven years and possibly indefinite de-identified records. Legal exceptions apply. Contact support@presagetech.com for access or deletion. The developer may need to help identify a session.

## Tests and limitations

`npm run doctor` loads the pinned native library, checks the real codec and counts devices with `SmartSpectraSDK.availableCameras()`. No camera is opened. For a stricter device check, run `npm run doctor -- --require-camera`. Exit code 2 means the SDK did not list a camera or enumeration failed. An available device alone cannot establish permission, authentication or a live signal. `npm test` exercises the switch, the protobuf adapter with a fake device, loopback HTTP with an injected worker, simulated sign-in and simulated credential storage. See [test results and the hardware checklist](VALIDATION.md). The Linux test environment listed zero cameras. The separate Windows recording above shows all three choices. Its signal paused during the ending check. A video alone cannot establish which camera provided the input. Screen reader announcements are optional. There is no claim of efficacy or user-study validation.

If preflight fails, install the supported Node architecture and run `npm ci` again. If startup fails, check the default camera in OS settings, close other camera apps, check internet, credits and blink entitlement, then reconnect. If the trace pauses, use frontal light and center one unobstructed face. Try a slower scan or a longer confirmation window. If the recorder fails, use a recent desktop Chrome or Edge, allow downloads, or record just the live app window with the key field closed. Manual controls work independently of the SDK.

## Credits

Created for [Presage SmartSpectra SDK Challenge, Round Two](https://dev.to/challenges/presage-2026-12-09). The project was developed with extensive OpenAI Codex assistance, including concept, software, programmatic artwork, tests and documentation. The SDK and native runtimes are proprietary to Presage and installed from npm. See the [Node guide](https://presagetech.com/docs/smartspectra-sdk/nodejs), [metric configuration](https://presagetech.com/docs/smartspectra-sdk/nodejs/metrics) and [data schema](https://presagetech.com/docs/smartspectra-sdk/data-types). No Presage native runtime is redistributed. The Local edition embeds MediaPipe Tasks Vision and the Face Landmarker model. See *Software credits and license notices* in that file. The studio and replay include the licenses for Fraunces, DM Sans and DM Mono. The films share an original AI-generated instrumental soundtrack. Videos from the desktop recorder are silent.
