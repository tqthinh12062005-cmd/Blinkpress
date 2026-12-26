# Reproducing a run

## Checking the film

[One spark. Two endings.](https://blinkpress-studio.pairedravioli32.chatgpt.site/film/) is a 50-second edit. Download the repository or place [verify-film.cjs](verify-film.cjs), Blinkpress-Paired.mp4 and Blinkpress-Film.mp4 in one folder. With Node.js, FFmpeg and ffprobe on your path, run this offline from that folder.

```sh
node verify-film.cjs
```

The source MP4 has no audio. From 5.000 s up to 22.072 s the film keeps the entire Windows picture track at its original pace. All **76 decoded frames** match the published MP4, including both tracking pauses. Maximum timestamp difference after removing the five-second offset was **0 ms**. The check compares decoded frames and times. It cannot establish device identity or measurement accuracy. OpenAI Sound generated the instrumental score added in editing.

The later scenes use desktop and mobile browser screenshots of Blinkpress with illustrated device frames and touch markers. The mobile test used Chromium touch emulation at 390 × 844 CSS pixels. Starting at [Pip 22](https://blinkpress-studio.pairedravioli32.chatgpt.site/#story/pip/22), a tap chose the whale, Undo reopened the last choice and a tap on The town at 00:36 produced [Pip 223](https://blinkpress-studio.pairedravioli32.chatgpt.site/#story/pip/223), a 2880 × 1920 comic and a 1800 × 1200 postcard. The QR codes at 26.5 s and 47.8 s decoded in software to the original invitation. The illustrated views demonstrate two endings. No physical phone scan, second player or additional biometric measurement is claimed.

For offline viewing, keep Blinkpress-Film.html beside its MP4, JPG and VTT. Some browsers restrict file-based caption tracks. The [hosted player](https://blinkpress-studio.pairedravioli32.chatgpt.site/film/) includes captions and an English transcript.

## SmartSpectra webcam recording

**[Step through the eight moments](https://blinkpress-studio.pairedravioli32.chatgpt.site/watch/)** · [English descriptions](Blinkpress-Paired.vtt) · [Original guided build](https://github.com/tqthinh12062005-cmd/Blinkpress/tree/33742c723626b1d0fcf18e75c6ceaa2d18840310)

**[Play the MP4](https://raw.githubusercontent.com/tqthinh12062005-cmd/Blinkpress/refs/heads/main/Blinkpress-Paired.mp4)** · [Original WebM](https://raw.githubusercontent.com/tqthinh12062005-cmd/Blinkpress/refs/heads/main/Blinkpress-Paired.webm) · [Camera adapter](sensor.cjs) · [Pair logic](input.js) · [Recorder](recorder.js)

The Windows session shows **SmartSpectra Node SDK 3.5.0** and the yellow `face.blinking.detected` trace. The guided recorder reported **3/3 choices recorded**, **7 accepted blinks** and **All checks passed**. The local review screen stays private. The published **Paired** video includes both signal pauses and the entire ending.

### Reading the trace

The times below are video presentation timestamps. The [switch](input.js) uses SDK timestamps. Multiple samples can arrive between frames, so the video cannot establish an exact interval between detections.

| Video time | Samples | Accepted blinks | What the viewer sees |
| ---: | ---: | ---: | --- |
| 0.000 s | 1 | 0 | The marker highlights Balloon. Pip waits on the roof. |
| 1.366 s | 28 | 1 | Balloon turns red. |
| 1.930 s | 41 | 2 | **1/3** · Pip lifts off. |
| 5.100 s | 103 | 3 | A flower is held. |
| 5.526 s | 110 | 3 | WAITING FOR SIGNAL. The hold clears. The balloon remains. |
| 9.288 s | 111 | 3 | LIVE / CAMERA returns. Scanning resumes at **1/3**. |
| 9.502 s | 116 | 4 | A new hold starts on A flower. |
| 10.959 s | 154 | 5 | **2/3** · The spark opens into petals. |
| 12.883 s | 191 | 6 | The whale is held. |
| 13.144 s | 197 | 7 | **3/3** · All four panels of print 221 appear with a live trace. |
| 14.275 s | 224 | 7 | The page is still live 1.131 seconds later. |
| 14.708 s | 234 | 7 | The raw flag reads 1. The completed story accepts no further choices. |
| 15.366 s | 250 | 7 | The signal is still live. |
| 15.581 s | 253 | 7 | WAITING FOR SIGNAL. The page stays complete. |
| 16.972 s | 253 | 7 | The last frame still shows the full comic. |

**What happens to a half-finished choice?** The first pause clears blink three's pending hold. When the signal returns, blink four holds the flower again and blink five confirms it. The chart displays the incoming flags. The counter tracks accepted inputs, including a hold that was later cleared.

**Why the ending passed then.** The [original recorder](https://github.com/tqthinh12062005-cmd/Blinkpress/blob/33742c723626b1d0fcf18e75c6ceaa2d18840310/recorder.js) compared panel changes with a second switch and looked for a higher sample count after one second. A count alone cannot establish continuous coverage. The current checks below require fresh samples on two clocks. The film alone cannot be regraded under these checks. The second pause first appears 2.437 seconds after the first complete frame. By then, the ending check had passed. A Paired result does not require uninterrupted tracking for the entire clip.

This is one creator session. It does not independently establish the input device, cause of the pauses, detection accuracy or ease of use for other players. No independent user study has been conducted.

### Check the original file

The original WebM has the same bytes as the supplied recording and a shorter filename. All 76 frames decode at 1280 × 720. The 17.072-second clip has one VP8 video stream, no audio track and no visible face or credentials. The [MP4](https://raw.githubusercontent.com/tqthinh12062005-cmd/Blinkpress/refs/heads/main/Blinkpress-Paired.mp4) preserves the resolution, duration and all 76 presentation timestamps. Its [poster](Blinkpress-Paired.jpg) shows the frame at 14.275 s.

From the full repository, use Node.js 24 to compare both files against the [published checksums](verify-recording.cjs). No install, account or camera is required for this step.

```sh
node verify-recording.cjs --hash-only
```

With a current FFmpeg and ffprobe on your PATH, decode both files and compare every presentation timestamp. To export seven key frames for visual inspection, use the second command with a new directory name.

```sh
node verify-recording.cjs
node verify-recording.cjs --frames review
```

Compare the hold after tracking resumes with the later flower confirmation. Check the sample counts at 13.144 s and 14.275 s, then inspect the second pause at 15.581 s. The tool checks both files and their timestamps. Reading the trace and artwork is a separate visual check.

Expected SHA-256 for the 17.072-second WebM is `8212e1e410f20af56bba552d42bfb42668d98c83a186be1258add8848db46062`.

### Earlier three-choice take

[Original WebM](https://raw.githubusercontent.com/tqthinh12062005-cmd/Blinkpress/refs/heads/main/Blinkpress-Partial-3of3.webm) · [MP4](https://raw.githubusercontent.com/tqthinh12062005-cmd/Blinkpress/refs/heads/main/Blinkpress-Partial-3of3.mp4) · [English descriptions](Blinkpress-Partial-3of3.vtt) · [Original frame log and checksums](https://github.com/tqthinh12062005-cmd/Blinkpress/blob/33742c723626b1d0fcf18e75c6ceaa2d18840310/VALIDATION.md#smartspectra-webcam-recording)

The previous 13.483-second Windows take reached 3/3 at 9.550 s. The pause began just 0.505 seconds later at 10.055 s. Tracking recovered at 13.180 s, too late to pass the ending check. Its original **Partial** label remains. This separate file ends with 224 samples and seven accepted blinks.

### Earlier one-choice take

[Open the original WebM](https://raw.githubusercontent.com/tqthinh12062005-cmd/Blinkpress/refs/heads/main/Blinkpress-Partial.webm) · [Looping preview](Blinkpress-Partial.gif) · [Camera adapter](sensor.cjs) · [Pair logic](input.js) · [Recorder](recorder.js)

The creator recorded a short session on Windows. Follow the yellow `face.blinking.detected` trace under **SmartSpectra Node SDK 3.5.0**. The table reports what is visible in individual frames. Times are video presentation timestamps, so subtracting them does not give the exact interval between SDK detections.

| Video time | Samples | Blinks | Visible result |
| ---: | ---: | ---: | --- |
| 0.000 s | 1 | 0 | Scanning begins on Balloon. |
| 0.679 s | 14 | 1 | The first detection holds Balloon. |
| 1.748 s | 45 | 1 | The hold expires. The counter stays at 0/3. |
| 2.462 s | 65 | 2 | A new detection holds Balloon. |
| 2.866 s | 76 | 3 | Balloon is confirmed. Pip takes flight and the counter advances to 1/3. |
| 5.832 s | 122 | 3 | The last frame highlights A flower. That option is still pending. |

The **Partial** label stays with the file. This take demonstrates a hold expiring and a pair advancing one panel. It ends before the next two choices and the final comic. The recording alone cannot authenticate a physical device or establish detection accuracy. The animated examples below are separate experiments.

All 30 frames of the 5.932-second VP8 WebM decoded at 1280 × 720. The file has no audio track, face image or visible credentials. Only the filename changed for publication. The [MP4 for browser playback](https://raw.githubusercontent.com/tqthinh12062005-cmd/Blinkpress/refs/heads/main/Blinkpress-Partial.mp4) preserves the resolution, all 30 video timestamps and duration. Its [poster](Blinkpress-Partial.jpg) is the frame at 2.866 s. The GIF preview uses all 30 frames at 960 × 540 with timing rounded to the nearest hundredth of a second.

To check the original after downloading it, run the following commands in a terminal with FFmpeg and a SHA-256 utility.

```sh
ffprobe -v error -count_frames -show_entries stream=codec_name,width,height,nb_read_frames:format=duration Blinkpress-Partial.webm
ffmpeg -v error -xerror -i Blinkpress-Partial.webm -fps_mode passthrough -enc_time_base 1:1000 -f null -
sha256sum Blinkpress-Partial.webm
```

Expected SHA-256 for the original WebM is `46d692615dfa4466bb0d41fb721de2d7f827859fd8c4f3c37648cfc3d5a7e684`.

## Current recorder

The first panel is fixed. Three confirmed story answers draw the next three panels. **Balloon → A flower → The whale** is the first-highlight route in the Windows movie. That take demonstrates recovery and confirmation on one path. The alternate route and Undo below use deliberately generated inputs.

| What to test | What the current build checks |
| --- | --- |
| [Scan order](scan.test.cjs) | All three story answers precede control buttons. At 3.2 seconds per option, the median scheduled wait across 27 routes is 9.6 seconds and the longest is 19.2 seconds. At 8 seconds per option the longest is 48 seconds. These calculations count skipped rows on the first pass only. They exclude reaction time, confirmations, rest, missed turns and signal loss. The two-minute recording cap includes the ending. |
| [Alternate path](check-guided.py) | Select a 2-second scan. Wait for Night train and A letter. Skip all recipients. Confirm Undo, then choose A song and The town. Five pairs yield print 313, full link 313 and invitation 31. These are software inputs in the recorder UI. |
| [Ending](recorder.js) | After the finished page is first drawn, at least four further samples must cover a second of SDK time. The local frame and last sample receipt must also reach a second after that frame. From the third choice through this check, an SDK or receipt gap over 500 ms or a stale last sample fails the take. A later pause after success leaves the original result intact. |
| [Negative cases](input.test.cjs) | A single late increment, a frozen count, or samples with unsuitable timing cannot rescue a stale ending. The browser suite also tests a 640 ms source gap, a 1.02 s callback gap and a frozen trace. Each completed story remains 3/3 with a Partial recording. |
| [Living Comics](motion.js) | The guide checks up to four inputs, downshifting only on a Limited result within the chosen minimum. A live run needs two seconds of joint availability before recording. Review labels **Together** for all four, **Trio** for blink, breathing rate and pulse, or **Duo** for blink and pulse. The length covers the longest uninterrupted stretch of recorded frames with those effects and a live trace. Signal loss, paused art or frame gaps over 500 ms break a stretch. Availability is separate from Paired status and cannot confirm accuracy. |

A clean extraction passed 129 Node tests. The guided Chromium 141 suite passed 23 scenarios, including 9 temporary silent VP8 recordings at 1280 × 720. Six passed and three intentionally failed the ending check. No test clip is published. For the camera-free browser checks, install Python 3.10+, Playwright 1.45+ with Chromium and FFmpeg with ffprobe. Run these commands in the repository root. Set `CHROMIUM` to reuse a local executable.

```sh
python -m pip install "playwright>=1.45"
python -m playwright install chromium
python check-controls.py
python check-guided.py alternate source_gap delivery_gap frozen
python check-guided.py
```

[Desktop ZIP](Blinkpress-OneClick.zip) SHA-256 `3b265cfd13986c96752c61a5814e6dc6e9992df342c55bd6166409af31d0acb3`. Its studio files match the repository sources. The ZIP contains its own launchers and English instructions.

## Camera-free evaluation

Try this [unfinished page](https://blinkpress-studio.pairedravioli32.chatgpt.site/#story/pip/22) without logging in. No one needs to supply camera footage, health information or a name. This is a repeatable task for reviewers. There are no independent participant results.

1. Let one highlight pass. Press Space once and wait two seconds. The third choice should still be open. Confirm The forest by clicking it or pressing 2.
2. Undo with Backspace. The first two choices should remain. Press 3. The town should receive the flower, and the page should read **Print 223**.
3. Open **Share a postcard** and check that the full link ends in 223. Select **Pass the ending** and check that the link ends in 22. Open the invitation in another tab. The third answer should be blank.
4. Repeat using a keyboard. After **Tune timing** and **Apply timing**, Enter should select the highlighted answer. In [Living Comics](https://blinkpress-studio.pairedravioli32.chatgpt.site/living/), disconnect motion inputs, then press Space twice about half a second apart to move the story forward.

For a future study, obtain voluntary consent and let people stop at any time. Count completions without help, unintended choices, successful corrections and requests for help separately. Record which input method was used. Avoid identifiers and recordings. Report the sample size and any failed attempts. A functional test cannot measure how comfortable this is for a person using a switch.

## Software checks

The automated checks ran separately on Linux x64 with Node 24 and SmartSpectra 3.5.0. They used no webcam, live account or participant.

| Check | Observed result |
| --- | --- |
| Native library and SDK codec | Loaded the installed native binary and round-tripped a blink message. |
| Device discovery | The SDK returned **0 cameras**. The strict check exited with code 2. No permission or account test was attempted. |
| `npm test` | **129 passed, 0 failed** with controlled inputs. Four delayed observations from a period of invalid tracking produced zero choices. Three valid pairs in synthetic SDK messages produced three choices. |
| Local Chromium 141, synthetic events | A 940 ms source interval still paired when the browser received the edges more than 1.1 seconds apart. Enter and Space could not advance the story during recording. |
| Local recorder, synthetic events | An earlier Chromium run produced a 10-frame early stop (Partial), a 74-frame 3/3 take with interrupted tracking (Partial) and a 76-frame 3/3 take with uninterrupted tracking (Paired). All three silent 720p WebM files decoded. They were deleted after the test. |
| Local review | Both finished stories allowed a byte-identical second copy and a separate 2880 × 1920 comic PNG. The interrupted take kept its explanation and Partial filename. Retry returned to the consent screen. |

A regression test simulates a pause 505 ms after the story finishes. Recovery cannot change the check result. The earlier three-choice Partial take was made with the [earlier guided build](https://github.com/tqthinh12062005-cmd/Blinkpress/tree/3a301aad61d5ba51b10421f6ee29e2560e8f351b). The current build separates story completion from video status in the review dialog.

The cleanly extracted desktop ZIP loaded SmartSpectra on Linux x64, checked the native codec and passed all 129 software tests. The Windows recordings above came from separate sessions. The Paired take shows recovery during play and a later pause after the ending check. The automated tests do not certify the camera or the account.

On an earlier build, nine additional Chromium scenarios used simulated authorization, a test credential store and synthetic input. They covered registration navigation, successful sign-in and recording, a return visit with a saved key, opting out of storage, missing stable samples, storage errors, denied authorization and a mismatched callback. No actual account was created, no real API key was retrieved and OS credential persistence was not verified.

The browser checks ran separately from `npm test`. The public replay uses previously recorded eye-tracker events. A successful test, a replay or a Paired filename alone cannot verify SmartSpectra on a physical camera.

## Living Comics

**What has been measured.** The [recorded Windows session](#smartspectra-webcam-recording) uses real blink input. [Living Comics online](https://blinkpress-studio.pairedravioli32.chatgpt.site/living/) is a generated control experiment. The current four-field desktop implementation has no physical-camera result yet. A Paired filename checks the blink interaction, irrespective of whether rates became available.

| Check | Result with controlled inputs |
| --- | --- |
| Fresh desktop ZIP, Linux x64, Node 24 | SmartSpectra 3.5.0 native library loaded. All four measurement fields survived protobuf encode and decode. No camera was opened. 129 tests passed. |
| [Integration test](server.test.cjs) | A controlled camera adapter passed actual SDK protobuf messages through the local HTTP stream to the switch and motion code. 150 blink observations, 450 motion messages and three choices. A mismatched signal grant was rejected. |
| Earlier build, controlled browser input | Four silent 1280 × 720 VP8 clips decoded. With all channels present the three choices passed. With all motion channels absent the completed story still passed. Losing tracking 550 ms into the ending returned Partial. Blink-only mode ignored optional samples. Test clips were deleted. |
| [Artwork checks](check-art.py) | 40 possible page states × three isolated motion channels. All 120 changes were visible in pixel comparisons. Neutral and invalid inputs preserved the stills. The 2880 × 1920 PNG for route 221 matched byte for byte before and after movement. |
| [Preview checks](check-living.py) | Offline Chromium at 320, 390, 840, 1024 and 1320 px. Checked pause, reduced motion, slider changes, expiry, pair advancement, reset and playing with motion disconnected. |
| [Walkthrough](Living-Comics-Preview.mp4) | 18 s, 288 silent H.264 frames at 1280 × 720. The script renders the interactive preview with scripted Space keys. No webcam or SDK processing. [Text descriptions](Living-Comics-Preview.vtt). |

The adapter checks validation state, monotonic timestamps and stability. For rates it also requires SDK confidence of at least 45 for breathing and 40 for pulse, as described in the [SDK types](https://presagetech.com/docs/smartspectra-sdk/data-types). These gates do not measure accuracy. A packet-age guard filters delayed samples. The renderer discards chest motion after 1.5 seconds without an update and each rate after six seconds. These are application timing choices. [LivingMotion](motion.js) uses at most 480 recent chest samples over ten seconds and requires at least six spanning 800 ms before motion. Each rate advances a separate smooth oscillator, without estimates of beat or inhalation onset. The controls do not interpret health or intent.

Run the desktop tests from the repository root with Node 24. Browser checks use Python 3.10+ and Playwright. The final optional command regenerates the simulated preview MP4 and poster in your checkout and requires FFmpeg with libx264.

```sh
npm ci --ignore-scripts
npm run doctor
npm test
python -m pip install playwright
python -m playwright install chromium
python check-art.py
python check-living.py
python make-preview.py
```

**Physical check still needed.** Opt in after reviewing the data notice. Use a plan with access to all selected metrics. Check the chest, breathing rate and pulse indicators while blinking normally. Verify each effect, pause and resume the artwork, then complete the three choices. Check the motion summary separately from the Paired label and keep the clip private unless you choose to share. Repeat with the optional checkbox off. Avoid publishing rate values or any clip without the participant’s permission.

## Pass the page checks

The published Windows [recording build](https://github.com/tqthinh12062005-cmd/Blinkpress/tree/33742c723626b1d0fcf18e75c6ceaa2d18840310) predates this feature. The invitation reproduces the first two choices in the footage. The chapter player pauses at about 11.35 seconds only when **Play & finish** is selected. **Play recording** leaves the full sequence intact.

| Software test | Observed behavior |
| --- | --- |
| [Standalone studio](check-studio.py), Chromium 141 offline | 81 stories with 27 distinct endings, 117 undo operations, 117 incoming story links, the old ending link, four malformed fragments and five PNG exports passed. No external HTTP requests or page errors occurred. |
| Keyboard and layout | Enter, arrows, Backspace, a 420 ms pair, an expired hold, scanning, reading panels, restoring the original and 320 px reduced-motion layout worked. |
| [QR tables](build-qr.py) | ZBar decoded the exact public URL from all 117 web codes and 39 desktop codes. Enlarged codes and exported postcards matched their links when switching between invitation and full story at 320 and 1366 px. |
| Desktop, simulated blink flags | With a 2 s scan and 450 ms pairs, Balloon → A flower → Pass the page stopped the simulated session and displayed the invitation for Pip 22. No copy or sharing occurred automatically. |
| Recording, simulated blink flags | The pass action stayed out of the recording scan. Local review offered QR codes after a successful 3/3 recording and a 3/3 Partial with a pause 450 ms into the ending. Neither review changed the recording status. |

To repeat the web checks, run these commands from a downloaded copy of the repository with Python 3.10+.

```sh
python -m pip install "playwright>=1.45" reportlab
python -m playwright install chromium
python check-studio.py
python build-qr.py --check
```

The last command also requires Node 24 and the ZBar shared library (libzbar0 on Debian). It regenerates the two local tables, `qr-web.js` and `qr-desktop.js`, already embedded in the standalone studio and desktop art script. The app needs no QR service or camera to produce codes.

**Scope.** These are software checks. A real-device retest should verify that a pair on **Pass the page** stops the physical camera, a phone scan opens the correct panels and the recipient can return a different ending. No independent participant results are claimed.

## Reproduce the portrait test

[Watch the film](https://blinkpress-studio.pairedravioli32.chatgpt.site/portrait/) · [Inspect the input](portrait-frames.png) · [Pulse trace](portrait-trace.json) · [Expected result](portrait-result.json)

The film follows an animated portrait of a fictional adult. Four poses represent the eyelids at different stages of a blink. [The animation sequence](portrait.js) schedules six closures across 400 frames at 25 fps. The opening and slow-motion shots repeat the first pair. The complete 16-second trace starts at 00:12.

Use the repository root with Node 24 and Python in a virtual environment. Dependency installation needs internet access. The two tests run without a webcam, a participant, a Presage account or an API key.

```sh
npm ci --ignore-scripts
python -m pip install playwright
python -m playwright install chromium
python check-portrait.py
node portrait-check.cjs
```

The [first test](check-portrait.py) uses the MediaPipe model and blink logic embedded in [Blinkpress-Local.html](Blinkpress-Local.html). The browser runs offline, with ten warm-up frames before measurement. The test compares all 400 pulse flags and timestamps against the saved trace. Set the optional `CHROMIUM` variable to an installed Chromium executable to reuse it. Results can vary with browser and model versions.

The [second test](portrait-check.cjs) reads the saved trace, encodes each sample with the SmartSpectra 3.5.0 protobuf codec and sends it through the production adapter and blink switch. The test supplies the callbacks, valid status and stable tracking. It compares all 400 decoded values, then checks the sequence of holds and confirmations. One true flag marks a reopening. The clock starts at 1,000 ms.

| Pair | Hold (ms) | Confirm (ms) | Interval | Film time of confirmation |
| --- | ---: | ---: | ---: | --- |
| Balloon | 3,840 | 4,600 | 760 ms | 00:15.60 |
| Flower | 8,040 | 8,680 | 640 ms | 00:19.68 |
| Whale | 11,960 | 12,840 | 880 ms | 00:23.84 |

Both tests passed on the development machine. The film uses the measured actions to time its story panels. The test asserts the action sequence, while the film supplies the highlighted options. This portrait test does not exercise live Presage authentication, webcam capture or native detection.

## Reproduce the synthetic demo

[Watch the film](https://blinkpress-studio.pairedravioli32.chatgpt.site/demo/) · [Input trace](synthetic-frames.json) · [Expected output](synthetic-result.json)

The illustrated film visualizes two offline checks. Neither requires a camera, an API key or a person. Use the repository root on a supported desktop with Node 24. Installation requires internet access.

### Check the messages and controls

```sh
npm ci --ignore-scripts
node trace-check.cjs
```

[The test](trace-check.cjs) sends a fixed 16-second trace through the SmartSpectra 3.5.0 protobuf encoder, the decoder in [sensor.cjs](sensor.cjs) and the [BlinkSwitch](input.js) used by the game. It compares all 400 timestamped samples and checks the actions. The clock starts at 1,000 ms and advances by 40 ms per frame. Each true value is one pulse on reopening.

| Pair | Hold (ms) | Confirm (ms) | Interval | Illustrated outcome |
| --- | ---: | ---: | ---: | --- |
| 1 | 3,840 | 4,600 | 760 ms | Balloon |
| 2 | 8,000 | 8,760 | 760 ms | Flower |
| 3 | 12,160 | 12,920 | 760 ms | Whale |

The test provides the SDK callbacks, valid status and stable tracking as controlled inputs. It checks message compatibility and switch timing. It does not start a native camera session or measure SmartSpectra detection accuracy. The film pairs the observed hold and confirmation times with the illustrated story. It is an animation, and the scene selection is separate from the automated assertions.

### Repeat the drawing measurement

With Python and a virtual environment active, run

```sh
python -m pip install playwright
python -m playwright install chromium
python check-drawing.py
```

To use a locally installed Chromium, set the `CHROMIUM` environment variable to its executable path. The [checker](check-drawing.py) opens [Blinkpress-Local.html](Blinkpress-Local.html) in an offline browser context. It draws a fictional face using [drawn-face.js](drawn-face.js), warms up for ten frames and measures 400 more at 25 frames per second. MediaPipe supplies the two eye scores. The Local edition turns a closure and reopening into a pulse. The checker compares the resulting timestamps and pulse flags with the input trace. The browser and model may affect the result.

Both checks passed on the development machine. The public film has English captions and a text description. The original eye-tracker replay is a separate recording with a different data source.

## Automated coverage

Use Node 24 and run `npm ci --ignore-scripts`, `npm run doctor` and `npm test`. The tests deliberately keep the camera and Presage service out of the test environment. They establish software behavior. Sensor accuracy requires a separate evaluation.

| Layer | Expected checks |
| --- | --- |
| Input | A single blink never chooses. Rising edges trigger pair logic. Noise, replay, prolonged highs, gaps, cooldown and adjustable timing have separate tests. |
| Sensor adapter | Stable and batched samples pass the installed SDK protobuf codec. Invalid tracking blocks them. A second start, late callbacks, bad payload, failure during stop and missing keys are handled. |
| Recorder | A separate switch checks the sample stream against each panel change. Interrupted, stale or skipped endings and unmatched actions cannot qualify. Undo removes a panel. |
| WebM | Checks timestamp order, frame validation, duration and seeking across clusters. |
| Account | Simulated browser authorization covers read-only key retrieval, rejected callbacks, sign-in expiry and single-use returns. |
| Credential store | Tests check opt-in, stable-sample gating, readback, failed storage, deletion and reconnect with a test key. |
| HTTP | Only the local origin can start a consented session. Simultaneous ownership is blocked. Credentials stay out of responses. A dropped stream, lost lease or worker failure closes capture. |

## Camera-free studio and timing checks

1. Open the web studio in English or Vietnamese. Choose a different route in each book and switch back. Each hero retains its own page until reload. Complete a comic, export a PNG and check the captions below all four panels.
2. Use Tune timing or desktop Settings to enter three pairs of taps. Apply the suggested interval. A too-early second tap should leave the first hold active. An in-range second tap should confirm it. A single tap expires and the scanner resumes.
3. In Replay lab, keep the minimum at 170 ms. The same 10-event excerpt yields no choices at a maximum of 700 ms, print 211 at 1050 ms and print 111 at 1450 or 1900 ms. Check the timeline, next-event control, and timestamps. These outcomes test the switch on a recording. They do not test whether a person intended to play.

## Hardware acceptance checklist

Use this procedure to evaluate a complete three-choice run with a consenting adult on an authorized computer. The published Paired recording shows all three choices and passed the original ending check. The checklist below is for repeating the test on another device.

### Complete live recording

1. Confirm that the default source is a physical webcam. Run the [guided recorder](README.md#record-without-showing-your-face). Keep the terminal open. Before you consent, check that the camera is off.
2. Sign in with your own authorized Presage account and approve read-only key access, or use a locally configured key. Allow camera access. Confirm the camera indicator and wait for **REC · SmartSpectra · Live**. A rising sample count and a changing detection trace should appear.
3. Complete three choices using only blink pairs. Check that a first blink holds the marker and that a second confirms the same choice. Wait through the four-second ending. Confirm that the camera turns off.
4. Review the entire downloaded video. It should show the SmartSpectra trace and counts, choices changing after blink pairs, and the final comic. Check that it contains no face, audio or credentials. **Paired** means the recorder checked the illustrated stages, ongoing samples during the ending and local decoding of the first frame. Keep **Partial** excerpts labeled with the actual number of choices. A 3/3 story can still have a Partial file if the signal pauses in the first second of the ending.
5. Keep the clip private unless the person recorded has agreed to public sharing of blink data. After any authorized publication, check playback and the repository from a signed-out browser and compare the article with the actual recording.

### Additional checks for maintainers

From the source root, `npm run doctor -- --require-camera` returns 1 on an installation or codec error and 2 if no camera is listed or discovery fails. A zero exit code means a device was listed. It could be a virtual source.

Use `npm start` for manual mode. Enter your own key only in the local consent screen. Leave recording off while testing these controls.

1. Check that the camera stays off after declining consent and throughout practice.
2. Verify a stable 0 → 1 → 0 detection on a blink. Check hold expiry, pair confirmation, cooldown and Undo.
3. Block the lens without introducing another face. The scan should pause and discard a pending choice. Uncover it and wait for tracking to recover. Make a new pair.
4. Check camera release after stopping or switching tabs. Reload and check that the trace has cleared. Delete unwanted trial files.
5. If testing **Remember this device** in guided mode, verify that a successful save permits a new session with fresh consent and no repeated browser sign-in. Choose **Forget saved key** and relaunch to confirm removal.

If any essential live check fails, resolve the underlying issue before claiming a verified recording. Keep the camera-free edition clearly labeled.
