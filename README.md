# Blinkpress · One spark. Two endings.

**I start a comic with my eyes. You finish it with a tap.** Pip has the last spark of daylight to deliver. Seven blinks gave a whale a garden. Give the same flower to the town and see what grows on the roofs.

**[Watch the 50-second film](https://blinkpress-studio.pairedravioli32.chatgpt.site/film/)** · [Choose the last panel](https://blinkpress-studio.pairedravioli32.chatgpt.site/#story/pip/22) · [Run the webcam edition](#run-the-desktop-smartspectra-edition) · [Read on DEV](https://dev.to/quc_thnh_trnh/blinkpress-draw-a-four-panel-comic-with-six-blinks-1p5k)

[![Blinkpress. One spark, two endings. Pip takes a balloon over the hills and the spark opens into petals. Watch the film.](Blinkpress-Film.jpg)](https://blinkpress-studio.pairedravioli32.chatgpt.site/film/)

## Follow the choices

| Film time | What to look for |
| --- | --- |
| 00:05 | **Windows webcam recording.** The yellow SmartSpectra trace drives the choices. A pause clears one unfinished pair. The next two blinks pick the flower. |
| 00:22 | **Web studio.** The author passes the first two decisions to a new player. The QR code contains just a story link. |
| 00:30 | **Camera-free touch emulation.** Pick the whale, tap Undo, then give the flower to the town at 00:36. |
| 00:40 | **The illustrated page.** Save the new comic as a PNG, or scan the last invitation to draw your own ending. |

[Film MP4](https://raw.githubusercontent.com/tqthinh12062005-cmd/Blinkpress/refs/heads/main/Blinkpress-Film.mp4) · [English captions](Blinkpress-Film.vtt) · [Check all 76 original frames](VALIDATION.md#checking-the-film) · [Original 17-second recording](https://blinkpress-studio.pairedravioli32.chatgpt.site/watch/)

The film includes the complete blink recording from 5.000 to 22.072 seconds. The web scenes are separate demonstrations. The QR was decoded in software. No physical phone or live breathing and pulse measurements were used for these scenes.

**What changed since the recording?** The original run uses the first highlight for each question. To see a different route, [try the open page](https://blinkpress-studio.pairedravioli32.chatgpt.site/#story/pip/22). Choose **The forest**, press Backspace or Undo and choose **The town**. On desktop a separate [controlled test](VALIDATION.md#current-recorder) skips the first highlight and selects Undo using blink events. The video and tests answer different questions.

## Living Comics

[Try the interactive preview](https://blinkpress-studio.pairedravioli32.chatgpt.site/living/) with **simulated inputs**. Change the breathing and pulse sliders. Tap twice about half a second apart. Now disconnect the motion inputs and do it again. The story still advances. [Watch the 18-second walkthrough](https://blinkpress-studio.pairedravioli32.chatgpt.site/living/Living-Comics-Preview.mp4) or open the [standalone preview](Blinkpress-Living.html).

The optional four-field desktop integration has passed [software checks](VALIDATION.md#living-comics). A simultaneous physical webcam run is still pending.

## What moves each panel

| SmartSpectra field | Effect in the desktop comic |
| --- | --- |
| `face.blinking` | Hold a highlighted choice, then blink again to confirm. Only this channel turns the page in hands-free play. |
| `breathing.upperTrace` | Chest movement lifts the balloon, opens petals or rocks a boat. |
| `breathing.rate` | Sets how often clouds and birds drift back and forth. |
| `cardio.pulseRate` | Sets the tempo of a soft glow across the spark, stars and light rings. The glow does not mark individual heartbeat times. |

[![The balloon panel beside the simulated controls. Open the interactive preview.](Living-Comics-Preview.jpg)](https://blinkpress-studio.pairedravioli32.chatgpt.site/living/)

[Sensor adapter](sensor.cjs) → [motion mapping](motion.js) → [illustrations](art.js) · [Blink switch](input.js) → [story controller](app.js) → [recorder](recorder.js)

## Why the flower needed three blinks

In this **17-second Windows recording**, follow the yellow `face.blinking.detected` line from **Presage SmartSpectra Node SDK 3.5.0**. One blink holds a choice. A second confirms it. If tracking drops in between, what should the next blink do?

| Frame time | Accepted blinks | What changes |
| ---: | ---: | --- |
| 1.930 s | 2 | **1/3** · A balloon carries Pip over the hills. |
| 5.100 s | 3 | The flower turns red. One more blink would print it. |
| 5.526 s | 3 | Tracking pauses. The hold clears. Pip keeps the balloon. |
| 9.502 s | 4 | Tracking has returned. The flower turns red again. The page still shows **1/3**. |
| 10.959 s | 5 | **2/3** · The fresh pair opens the spark into petals. |
| 13.144 s | 7 | **3/3** · A whale grows a floating garden. All four panels appear. |

**The original recorder marked this take Paired.** The sample count rises from 197 to 224 in the first 1.131 seconds of the finished page. That build required a higher count after a second. The new [ending checks](VALIDATION.md#current-recorder) apply only to new recordings. A later pause at 15.581 s leaves all three choices intact. Both pauses are visible in the original. The [frame log](VALIDATION.md#smartspectra-webcam-recording) includes the earlier Partial recordings for comparison.

[Original WebM](https://raw.githubusercontent.com/tqthinh12062005-cmd/Blinkpress/refs/heads/main/Blinkpress-Paired.webm) · [MP4](https://raw.githubusercontent.com/tqthinh12062005-cmd/Blinkpress/refs/heads/main/Blinkpress-Paired.mp4) · [English descriptions](Blinkpress-Paired.vtt) · [Verify the files](VALIDATION.md#check-the-original-file) · [Original recorder build](https://github.com/tqthinh12062005-cmd/Blinkpress/tree/33742c723626b1d0fcf18e75c6ceaa2d18840310)

## Pass the page

Choose **Play & finish** in the [chapter player](https://blinkpress-studio.pairedravioli32.chatgpt.site/watch/). The recording pauses just after the flower opens. Take over the last panel or keep watching to see my ending. You can also click or scan this postcard to jump straight in.

[![Pip finds the last spark, takes a balloon and grows a flower. There is a blank panel for you.](Blinkpress-Postcard.png)](https://blinkpress-studio.pairedravioli32.chatgpt.site/#story/pip/22)

**Make your own invitation.** In the web studio choose a panel and select **Pass the page**. Copy the link, enlarge its QR code or download the illustrated postcard. After finishing, **Share a postcard** opens the full comic, including the final choice. Select **Pass the ending** to leave it open again. Recipients can read the panels, try different endings and restore the original. Each person keeps their own copy. Edits never sync back automatically.

**Start with blinks.** In manual desktop play with the camera on, choose **Pass the page** with a pair after the first or second choice. The camera stops and an invitation appears. For a guided recording, finish all three choices first. In local review, **Pass the ending** shares the first two decisions and **Copy story** includes all three. **Share video** is separate.

## Play in a browser

**[Start a new comic](https://blinkpress-studio.pairedravioli32.chatgpt.site/)** or **[pick up at the last panel](https://blinkpress-studio.pairedravioli32.chatgpt.site/#story/pip/22)**. Try **The forest**, press **Backspace** to undo, then try **The town**. You can compare three endings without replaying the first two choices.

The web studio uses touch, keyboard or a switch mapped to Enter. It never opens the camera. Click an option, press 1–3 or use the arrows and Enter. To practice pairing, tap the red pad or press Space twice. One tap holds the marker. Wait to cancel. Try **Tune timing** for a different pace, spoken screen-reader announcements or hidden progress bars. Save your page as a 2880 × 1920 PNG.

| Edition | Input and output |
| --- | --- |
| [Desktop](#run-the-desktop-smartspectra-edition) | Live SmartSpectra blinks control Pip’s 27 possible stories. Record a local video with the trace or save just the comic. |
| [Web studio](https://blinkpress-studio.pairedravioli32.chatgpt.site/) | Pip, Inky and Juniper have 81 routes and 27 distinct endings together. English is the default. A Vietnamese translation is available. |
| [Replay lab](https://blinkpress-studio.pairedravioli32.chatgpt.site/#replay) | Apply different timing windows to ten previously recorded eye-tracker events. This separate experiment uses the credited Pupil Invisible dataset. |

For offline play, download [Blinkpress-Studio.html](Blinkpress-Studio.html) with **Download raw file** and open it locally. To review the demo in a downloaded repository, open [Blinkpress-Watch.html](Blinkpress-Watch.html) beside the video files. [Additional experiments and credits](EXPERIMENTS.md) cover the replay, animated portraits and drawing tests.

## Run the desktop SmartSpectra edition

Use a trusted computer, a physical webcam, internet access and a recent desktop Chrome or Edge. Live capture requires an adult’s consent and a Presage account with blink access and available credits. Read the [SDK terms](https://physiology.presagetech.com/tos) and [data handling notes](#consent-and-data-handling) before you start.

### Choose your inputs

**Blink only** is the default on every visit, even with a saved key. **Living Comics** is an optional checkbox before camera consent. It requests three extra metrics for this session. Your Presage plan must allow them. If access is declined, start a new session with the option off. Review [what Presage receives](#consent-and-data-handling) before you enable it.

In the guided recorder, select the smallest set of inputs you want to use. Blinkpress checks all four first. Only a **Limited** device result allows a new check with fewer inputs. The default minimum of three keeps blinks, breathing rate and pulse. Choose four to require chest motion as well, or two to allow blinks and pulse alone. An inconclusive capacity result can lead to one live attempt. A blocked or unsupported configuration stops.

Allow up to 60 seconds per device check. The live check can use credits. Face the camera in steady light with your shoulders and upper chest in view. Breathe normally. The guide waits up to 90 seconds for the selected signals to overlap for two seconds and for an open-eye sample before **REC**. A timeout stops the session. Choose blink-only on a new visit if that is all you need.

During recording, **Pause art** freezes the effects. If one rate disappears, its effect settles. A lost blink stream clears any unfinished pair. Review shows the longest continuous stretch with the selected effects and a live blink trace. [How to read the result](VALIDATION.md#current-recorder).

### Record without showing your face

1. **[Download the desktop recorder](https://github.com/tqthinh12062005-cmd/Blinkpress/raw/refs/heads/main/Blinkpress-OneClick.zip)** and extract the whole folder to a writable location. Keep the studio beside the launchers. Allow about 1 GB for setup.
2. Open **Start.cmd** on Windows 10/11 x64 or **Start.command** on Apple Silicon. On Linux x64 or ARM64 with glibc 2.35+, run `sh Start.command`. Keep the terminal open. The launcher checks Node 24, dependencies, available cameras and tests before opening the local studio.
3. If necessary, [register with Presage](https://physiology.presagetech.com/auth/register) and activate your account. Choose **Time per option** (2, 3.2, 5 or 8 seconds). Read the consent notice, select your input mode and choose **Connect & record** to sign in with read access to your existing key. Alternatively, expand **Use a key manually** to enter your key locally. Allow camera access when prompted. Never paste a key into chat, source code or a public post.
4. Sit alone in even light. At **REC**, blink twice about half a second apart. Rest at least a second between pairs. The first highlights are **Balloon**, **A flower** and **The whale**. Each pass offers the three answers before control buttons. Wait for the highlight to move for another story. Recordings stop at two minutes, including pauses and the ending. Before the last choice, a pair on **Undo last panel** takes back a panel.
5. Stay in view for the four-second ending. The camera stops and the browser offers a silent 720p WebM. Review the file. Choose **Save comic PNG** for an image with no blink trace. To stop early, use **Stop camera**, Escape outside dialogs or leave the tab. To exit the server, press Ctrl+C in the terminal.

A **Paired** file passed the local pair, panel, ending and first-frame checks. **Partial** means an early stop or a missed check. The latest guided build explains the reason and offers a local review for a decodable 3/3 take in either case. A retry requires fresh consent. These checks cover the blink story. They cannot authenticate a physical camera or certify pulse or breathing. Check the separate motion summary and the availability labels in the clip.

### Run from source

From the repository root with Node.js 24 and npm installed, run

```sh
npm ci --ignore-scripts
npm run doctor
npm test
npm run quick
```

Use `npm start` for manual mode. The printed loopback URL opens practice first. Choose **Use camera** to start a consented session without recording. **Record demo** asks separately and starts a fresh story. Keyboard and direct story selection are disabled during recording.

## Judge walkthrough

1. **Inspect the signal.** Open the [chapter player](https://blinkpress-studio.pairedravioli32.chatgpt.site/watch/). Compare **Hold cleared** and **Fresh hold**. Then step from **A floating garden** to **Still live** and watch the sample count rise.
2. **Try the interaction without an account.** Use [Finish my page](https://blinkpress-studio.pairedravioli32.chatgpt.site/#story/pip/22). Pause the scan, tap once and wait. The panel stays put. Tap twice about half a second apart to print. Undo and try another recipient.
3. **Trace the code.** [sensor.cjs](sensor.cjs) requests `MetricType.BLINKING` by default and orders stable samples from `decodeMetrics(buf).face.blinking`. [input.js](input.js) turns rising edges into holds and choices. [app.js](app.js) applies the choice to the story. [art.js](art.js) draws the result from three integers. [recorder.js](recorder.js) checks a second switch against the panel changes.
4. **Repeat on hardware** using the [camera checklist](VALIDATION.md#hardware-acceptance-checklist). A separate [offline check](verify-recording.cjs) inspects both published videos without a key or npm installation.

## What runs where

The native SDK uses the default camera in an isolated [worker](worker.cjs). A [loopback server](server.cjs) forwards status and timestamped blink flags to the local tab. No webcam frames enter the page. [WebM encoding](webm.js) runs on a second canvas with just the comic, controls and trace.

Invalid tracking clears a hold. The next valid sample sequence needs a fresh low before a rising edge counts. Pairs use SDK timestamps. The guided recorder starts at 170–1500 ms per pair with a 3.2-second scan by default. Web practice and manual desktop mode start at 170–1050 ms. A confirmed pair starts an 800 ms cooldown. A 1.5-second gap in incoming samples pauses live scanning. Two ordinary blinks can still look intentional.

## Consent and data handling

The creator chose to publish the Windows recordings and their previews. They show blink timing and counts. Public copies can persist in downloads, caches and Git history. The portrait and illustrated films and their reproduction scripts need no camera access. [Blinkpress-Local.html](Blinkpress-Local.html) contains the separate MediaPipe edition used by the drawing test. If you open it directly, webcam play is optional. The desktop Presage edition has its own consent flow.

- **Optional signals.** Selecting Living Comics adds chest movement, breathing rate and pulse rate for one session. Manual mode can display numeric rates locally. The guide shows availability. The native process forwards selected samples to the loopback tab. The app clears its in-memory buffers at stop. The WebM includes signal availability, a blink trace and artwork whose motion can reveal rhythms. It does not include a raw motion series or rate numbers. Treat clips as sensitive. Static PNGs and story links contain no measurements. The web preview and its video use simulated inputs.
- **Story links and QR codes.** The app constructs a new link on the device using only a character and one to three choices, such as `#story/pip/22`. The QR contains the same link. No local URL, account ID, key, camera frames, blink timings or video go into it. The fragment stays out of the HTTP request. Anyone with the link can open or edit their own copy. The address may persist in browser history, messages and synced devices. Delete those copies and any downloads separately. There is no shared database or revocation switch.
- **Before capture** each camera session requires an adult’s consent. The guided recorder asks for permission to process camera input and record the blink trace together. Manual mode asks separately before recording. The browser is a local controller. The native SDK opens the camera and uses no microphone. The local HTTP server is intended for one trusted computer. Do not expose it through a tunnel or reverse proxy.
- **Account access.** Guided sign-in opens Presage in your browser. Blinkpress asks the [SmartSpectra MCP service](https://presagetech.com/docs/smartspectra-sdk/mcp-server) for `api_keys:read` and calls only `api_keys.get`. Sign-in temporarily keeps a return identifier, input selection and scan preset in this tab’s session storage. The app removes them on return. The local Node process handles OAuth tokens in memory. Blinkpress never requests your Presage password or rotates your key. You can instead supply your own key locally.
- **Key storage.** Saving is off by default. With **Remember this device**, Blinkpress attempts to store the key after a stable sample under `Blinkpress.SmartSpectra` / `local-recorder-v1`. Linux requires Secret Service. If the store is unavailable, the app offers no plaintext file fallback. Anyone using your OS account may be able to reuse the entry. Choose **Forget saved key** before removing the app. This removes only the local entry. It leaves the Presage key and browser sign-in intact. A configured `SMARTSPECTRA_API_KEY` takes precedence in guided mode. Unset it before managing a saved entry. Browser password managers and credentials configured outside Blinkpress remain under your control.
- **In memory** the native process handles frames. The local page receives blink flags, timestamps, validation text, errors and a temporary session ID. It keeps a short trace, counters and timing state, clears them at stop and keeps the illustration until reset or reload.
- **Files.** Exporting a PNG saves the story without a signal timeline. Recording saves a clip with the blink trace and counts, which can be sensitive. A partial video may download if you stop early. The local review closes and releases its preview when dismissed. Downloaded files remain until deleted. On supported systems, the Paired review offers an explicit **Share video** action through the system picker. Obtain separate permission before sharing. Delete unwanted downloads, empty the trash and remove any online copies you chose to share.
- **Service boundary** under [Presage's SDK privacy policy, Part B](https://presagetech.com/legal/privacy-policy#b), images, video and face data stay on device. Diagnostic [telemetry](https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy) and accumulated output are disabled. Authentication, model delivery and usage reporting can involve credentials, hashed device identifiers, IP address, timing, session IDs and counts. Presage processes information in the US.
- **AI Insights.** Presage says the SDK automatically sends derived measurements, including breathing and pulse rates, to Presage for Insights. Presage stores the requests and responses and uses Anthropic for this service. Disabling diagnostic telemetry does not disable Insights. Blinkpress sends no prompts and uses no AI output to draw or make choices. The exact service payload has not been independently audited.
- **Retention** under that policy includes Insights for the account lifetime and up to 60 days after closure, usage records and logs for up to 365 days, backups up to 90 days, security/audit records up to seven years and possibly indefinite de-identified records. Legal exceptions apply. Contact support@presagetech.com for access or deletion. The developer may need to help identify a session.

## Tests and limitations

The extracted desktop build passed **129 Node tests** on Linux x64 with Node 24. The native SDK loaded, decoded four controlled fields and listed zero cameras. [23 controlled browser scenarios](check-guided.py) exercise the recorder, including an alternate route, Undo, stalled samples and reduced signal sets. [Keyboard and sharing tests](check-controls.py) cover timing controls and story links. Separate checks cover 81 stories and 117 valid links.

The Windows clip predates the new scan, ending checks, invitation flow and Living Comics. The new build has no physical webcam retest. The phone scenes use browser emulation. There is no independent usability study. [Read the tests and limits](VALIDATION.md#current-recorder) or follow the [camera-free evaluation](VALIDATION.md#camera-free-evaluation).

If no camera is listed, check the default device, close other camera apps and run `npm run doctor -- --require-camera`. If sign-in fails, verify your credits and blink access, then try **Use a key manually** locally. If tracking pauses, center one face in steady light. Stop if blinking feels uncomfortable.

## Credits

Created for [Presage SmartSpectra SDK Challenge, Round Two](https://dev.to/challenges/presage-2026-12-09). The project was developed with extensive OpenAI Codex assistance, including concept, software, programmatic artwork, tests and documentation. The SDK and native runtimes are proprietary to Presage and installed from npm. See the [Node guide](https://presagetech.com/docs/smartspectra-sdk/nodejs), [metric configuration](https://presagetech.com/docs/smartspectra-sdk/nodejs/metrics) and [data schema](https://presagetech.com/docs/smartspectra-sdk/data-types). No Presage native runtime is redistributed. The Local edition embeds MediaPipe Tasks Vision and the Face Landmarker model. See *Software credits and license notices* in that file. The studio and replay include the licenses for Fraunces, DM Sans and DM Mono. The optional animations and replay use an original AI-generated instrumental soundtrack. Videos from the desktop recorder are silent.
