(() => {
  'use strict';
  // A page is portable without a session. Construct the fragment from the
  // illustration indexes alone. Never append the local URL, video or timings.
  function pageLinks(route) {
    if (!Array.isArray(route) || route.length < 1 || route.length > 3) return null;
    let code = '';
    for (let i = 0; i < route.length; i++) {
      const value = route[i];
      if (!Number.isInteger(value) || value < 0 || value > 2) return null;
      code += value + 1;
    }
    const base = 'https://blinkpress-studio.pairedravioli32.chatgpt.site/#story/pip/';
    return {
      invite: base + code.slice(0, 2),
      story: code.length === 3 ? base + code : null,
    };
  }
  function canPass(count, guided, recording) {
    return count > 0 && count <= 3 && !guided && !recording;
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = { pageLinks, canPass };
    return;
  }
  const $ = (id) => document.getElementById(id);
  const { draw, caption, choices } = NightPost;
  const prompts = [
    'How will Pip travel?',
    'What will the spark become?',
    'Who gets the delivery?',
    'Your comic is ready.',
  ];
  const offline =
    location.protocol !== 'http:' || location.hostname !== '127.0.0.1' || window.OFFLINE_EDITION;
  const sw = new BlinkSwitch(),
    art = $('scene'),
    opts = $('options');
  let votes = [],
    focus = 0,
    buttons = [],
    paused = false,
    scanAt = performance.now(),
    armedAt = null;
  let live = null,
    ready = false,
    samples = 0,
    blinks = 0,
    trace = [],
    lastWall = 0,
    signalMessage = '',
    locked = false;
  let recordEnd,
    recordStarted = false;
  const quickMode = !offline && new URLSearchParams(location.search).get('quick') === '1';
  const returnKey = 'blinkpress-local-return';
  const quickBox = $('quick');
  const livingReturn = returnKey + '-living';
  // Only an opted-in session can create a motion buffer. It is independent
  // of the blink switch and is neither part of a print nor a story link.
  const channels = [
    ['breath', 'breathReading', () => 'Live'],
    ['rate', 'rateReading', n => Math.round(n) + ' breaths/min'],
    ['pulse', 'pulseReading', n => Math.round(n) + ' bpm'],
  ];
  function setRhythms(frame) {
    for (const [key, field, describe] of channels) {
      const current = Number.isFinite(frame?.[key]);
      if (current) live.seen.add(key);
      const label = !live?.living ? '' : current
        ? key === 'breath' && live.still ? 'Detected' : describe(frame[key])
        : live.seen.has(key) ? 'Paused' : 'Waiting';
      if ($(field).textContent !== label) {
        $(field).textContent = label;
        $(field).toggleAttribute('data-current', current);
      }
    }
  }
  function paintMotion(now, force = false) {
    if (!live?.living || (!force && now - live.lastDraw < 64)) return;
    live.lastDraw = now;
    const frame = ready ? live.motion.frame(now) : null;
    const moving = !live.still && frame && [frame.breath, frame.glow, frame.drift].some(Number.isFinite);
    setRhythms(frame);
    // Strip numeric rates before passing coordinates to the renderer.
    const pose = moving ? { breath: frame.breath, glow: frame.glow, drift: frame.drift } : null;
    if (force || live.pose || pose) draw(art, votes, pose || undefined);
    live.pose = pose;
  }
  function motionButton() {
    $('stillArt').textContent = live?.still ? 'Resume art' : 'Pause art';
  }
  $('stillArt').onclick = () => {
    if (!live?.living) return;
    live.still = !live.still;
    motionButton();
    paintMotion(performance.now(), true);
    defocus();
  };
  let videoReady = false;
  let endingUntil = 0, coachKey = '', partial = null;
  const coach = $('coach');
  // The cue follows confirmed panel changes and the real switch state.
  // Visual prompts never write to the input stream or the recording.
  let interrupted = '';
  const pairCue = $('pairCue');
  function cue(stage, done, title, note, count) {
    const key = [stage, done, title, note, count].join('|');
    if (key === coachKey) return;
    coachKey = key;
    coach.hidden = false;
    coach.dataset.step = stage;
    $('coachRetry').hidden = stage !== 'partial';
    $('coachStatus').textContent = count;
    pairCue.hidden = !['pair','again','rest','end'].includes(stage);
    if (!pairCue.hidden) {
      $('pairTitle').textContent = stage === 'end' ? 'COMPLETE' :
        stage === 'rest' ? 'CONFIRMED' : 'PAIR ' + (done + 1) + ' OF 3';
      const hits = stage === 'again' ? 1 : stage === 'pair' ? 0 : 2;
      pairCue.querySelectorAll('b').forEach((dot, i) => {
        dot.classList.toggle('hit', i < hits);
        dot.textContent = i < hits ? '✓' : String(i+1);
      });
    }
    $('coachLine').textContent = title;
    $('coachNote').textContent = note;
    Array.from($('coachSteps').children).forEach((el,i)=>el.classList.toggle('printed', i < done));
  }
  function updateCoach(now) {
    if (!quickMode) return;
    if (!live) {
      if (partial) {
        cue('partial', partial.n, 'Partial recording · ' + partial.n + ' of 3 choices',
          partial.reason, 'CAMERA OFF');
      } else if (!coach.hidden) { coach.hidden = true; coachKey = ''; }
      return;
    }
    const n = votes.length;
    const count = 'REC  ' + n + ' / 3';
    if (locked) {
      const seconds = Math.min(4, Math.max(1, Math.ceil((endingUntil-now-50)/1000)));
      cue('end', n, 'Story complete · ' + seconds + (seconds === 1 ? ' second' : ' seconds') + ' left',
        ready ? 'Keep facing the camera until it stops. No more pairs needed.' :
          'Signal paused. Your choices are safe. Keep facing the camera until it stops.', count);
    } else if (!ready || live.auto) {
      cue('wait', n, live.auto ? 'Look straight at the camera' : 'Signal paused',
        signalMessage || 'Wait for REC before starting your first pair.', 'WAIT');
    } else if (sw.last < sw.lockUntil) {
      cue('rest', n, 'Choice confirmed · Rest', (3 - n) + (n === 1 ? ' choices' : ' choice') + ' left. Wait for the green prompt.', count);
    } else {
      const title = labels()[focus];
      const utility = title === 'Stop camera' || title === 'Undo last panel';
      if (armedAt !== null) {
        cue('again', n, 'Blink again for ' + title, utility ? 'Wait to cancel. Your recording will continue.' :
          'Open your eyes, then blink once more. Wait to cancel.', count);
      } else if (utility) {
        cue('wait', n, title + ' is highlighted', 'Wait for a story choice to continue. Two blinks activate this control.', count);
      } else {
        cue('pair', n, 'Blink twice for ' + title,
          'About half a second apart. Wait for the next prompt before repeating.', count);
      }
    }
  }
  $('coachRetry').onclick = () => {
    if (!live && !recorder.isFinalizing()) showQuick();
  };
  let connecting = false, currentMode = 'checking', entryVersion = 0;
  const returning = () => currentMode === 'saved' || currentMode === 'configured';
  function quickStatus(text) {
    $('quickStatus').textContent = text;
    $('quickStatus').hidden = !text;
  }
  function updateButtons() {
    $('quickStart').disabled = !videoReady || connecting || currentMode === 'checking' ||
      (!returning() && !$('quickAgree').checked);
    for (const name of ['remember', 'quickAgree', 'quickLiving', 'forgetKey', 'quickKey'])
      $(name).disabled = connecting || currentMode === 'checking';
  }
  function accountView(mode) {
    currentMode = mode;
    const known = returning();
    $('quickTitle').textContent = 'Three pairs, one comic.';
    $('accountState').textContent = {
      checking: 'Checking this device…', saved: 'Presage key saved on this device',
      empty: 'New to Presage?', configured: 'Using a configured local key',
      unavailable: 'Credential store unavailable. Sign in for this session.'
    }[mode];
    $('createAccount').hidden = known || mode === 'checking';
    $('forgetKey').hidden = mode !== 'saved';
    $('quickFallback').hidden = $('agreeRow').hidden = known;
    $('rememberRow').hidden = mode !== 'empty';
    $('returnConsent').hidden = !known;
    $('returnConsent').textContent = 'By enabling the camera, I confirm I’m 18 or older and agree to use the ' +
       (mode === 'configured' ? 'configured' : 'saved') + ' key, process camera input and record my blink data locally.';
    $('quickStart').textContent = known ? 'Enable camera & record' : 'Connect & record';
    $('firstStep').textContent = known ? '01   Start' : '01   Connect';
    $('firstHint').textContent = known ? 'Enable the camera. Allow access if prompted.' :
      'Sign in on Presage. Blinkpress retrieves the key for you.';
    updateButtons();
  }
  async function showQuick(message = '') {
    if (live || recorder.isFinalizing()) return;
    partial = null;
    updateCoach(performance.now());
    const entry = ++entryVersion;
    $('quickAgree').checked = $('remember').checked = $('quickLiving').checked = false;
    $('quickFallback').open = $('quickDetails').open = false;
    $('signupHelp').hidden = true;
    $('quickKey').value = '';
    quickStatus(message);
    accountView('checking');
    if (!quickBox.open) show('quick');
    let mode = 'unavailable';
    try {
      const response = await post('/quick/state', {});
      if (response.ok) {
        const info = await response.json();
        if (['saved','empty','configured'].includes(info.mode)) mode = info.mode;
      }
    } catch {}
    if (entry !== entryVersion || !quickBox.open) return;
    accountView(mode);
  }
  function dropReturn() {
    try { sessionStorage.removeItem(returnKey); sessionStorage.removeItem(livingReturn); } catch {}
  }
  function startQuickCapture(proof, living) {
    dropReturn();
    if (!proof || document.hidden) return showQuick('Return to this tab and connect again.');
    closeDialog(quickBox);
    begin('', proof, living);
  }
  $('createAccount').onclick = () => {
    $('signupHelp').hidden = false;
    $('accountState').textContent = 'Register on Presage, then come back here.';
  };
  $('quickAgree').onchange = updateButtons;
  $('forgetKey').onclick = async () => {
    if (connecting || !quickBox.open || currentMode !== 'saved') return;
    const version = entryVersion;
    connecting = true;
    updateButtons();
    try {
      const r = await post('/quick/forget', { forget: true });
      if (!r.ok) throw Error();
      $('savedStatus').hidden = true;
      if (version === entryVersion && quickBox.open) showQuick('Saved key removed from this device.');
    } catch {
      if (version === entryVersion && quickBox.open)
        quickStatus('Removal could not be confirmed. Check your OS credential store.');
    } finally {
      connecting = false;
      updateButtons();
    }
  };
  $('quickStart').onclick = async () => {
    if (connecting || $('quickStart').disabled || !quickBox.open || live || !quickMode) return;
    if (!videoReady) return;
    const version = entryVersion;
    const living = $('quickLiving').checked;
    const grant = returning() ? '' : $('quickKey').value.trim();
    $('quickKey').value = '';
    connecting = true;
    updateButtons();
    quickStatus('Connecting to SmartSpectra…');
    try {
      const response = await post('/quick/start', {
        consent: true, adult: true, record: true, key: grant, living,
        useSaved: currentMode === 'saved', remember: currentMode === 'empty' && $('remember').checked,
      });
      if (!response.ok) throw Error();
      const { proof, redirect } = await response.json();
      if (version !== entryVersion || !quickBox.open) return;
      if ((!returning() && !$('quickAgree').checked) || living !== $('quickLiving').checked || document.hidden) {
        quickStatus('Setup paused. Confirm again when this tab is visible.');
        return;
      }
      if (redirect) {
        sessionStorage.setItem(returnKey, proof);
        sessionStorage.setItem(livingReturn, living ? 'yes' : 'no');
        location.assign(redirect);
      } else startQuickCapture(proof, living);
    } catch {
      dropReturn();
      if (version === entryVersion && quickBox.open)
        showQuick('Could not connect. Check your connection and retry. If sign-in is unavailable, select Use a key manually. If your saved key expired, forget it first.');
    } finally {
      connecting = false;
      updateButtons();
    }
  };
  function openQuickEntry() {
    const result = new URLSearchParams(location.search).get('result');
    let proof, living = false;
    if (result) history.replaceState(null, '', '/?quick=1');
    if (result === 'resume') {
      try {
        proof = sessionStorage.getItem(returnKey);
        living = sessionStorage.getItem(livingReturn) === 'yes';
      } catch {}
    }
    dropReturn();
    if (proof) return startQuickCapture(proof, living);
    showQuick(result ? 'Sign-in cancelled or expired. The camera stayed off. Try again when ready.' : '');
  }
  let reviewURL, reviewFile, reviewRoute;
  function preparePass(host, route) {
    host.replaceChildren();
    const links = pageLinks(route);
    if (!links) return;
    const card = $('pageCard').content.cloneNode(true);
    const invite = card.querySelector('.invite');
    const story = card.querySelector('.copyStory');
    const status = card.querySelector('.copyStatus');
    const manual = card.querySelector('.manualCopy');
    const names = route.map((n,i) => choices[i][n]);
    card.querySelector('.passRoute').textContent = names.slice(0,2).join(' → ') + ' → ?';
    card.querySelector('.passHint').textContent = names.length === 1
      ? 'Give a friend the next two choices.'
      : 'Give a friend the last choice.';
    invite.textContent = names.length === 1 ? 'Copy invite' : 'Pass the ending';
    story.hidden = !links.story;
    async function copy(url, message) {
      // Invoked only by the separate copy buttons, never by a blink.
      manual.hidden = true;
      manual.value = '';
      invite.disabled = story.disabled = true;
      try {
        await navigator.clipboard.writeText(url);
        if (status.isConnected) status.textContent = message;
      } catch {
        if (!status.isConnected) return;
        status.textContent = 'Select and copy the link below with Ctrl+C or ⌘C.';
        manual.value = url;
        manual.hidden = false;
        manual.focus();
        manual.select();
      } finally {
        invite.disabled = story.disabled = false;
      }
    }
    invite.onclick = () => copy(links.invite, 'Invite link copied. Your friend can finish online.');
    if (links.story) story.onclick = () => copy(links.story, 'Story link copied · ' + names.join(' → '));
    if (typeof window.renderStoryQR === 'function') {
      const qr = card.querySelector('.passQR');
      const canvas = qr.querySelector('canvas');
      const toggle = qr.querySelector('.qrMode');
      const routeLabel = qr.querySelector('.qrRoute');
      const prompt = qr.querySelector('.qrPrompt');
      let full = false;
      function drawQR() {
        try {
          const url = full ? links.story : links.invite;
          window.renderStoryQR(canvas, url);
          prompt.textContent = full ? 'Read the whole comic' : 'Finish this comic';
          routeLabel.textContent = full ? names.join(' → ') : names.slice(0,2).join(' → ') + ' → ?';
          canvas.setAttribute('aria-label', 'QR code · ' + prompt.textContent + ' · ' + routeLabel.textContent);
          toggle.textContent = full ? 'Show invite QR' : 'Show full story QR';
          qr.hidden = false;
        } catch { qr.hidden = true; } // Link copying works without QR support.
      }
      toggle.hidden = !links.story;
      toggle.onclick = () => { full = !full; drawQR(); };
      drawQR();
      qr.open = host.id === 'passContent';
      qr.ontoggle = () => {
        if (qr.open && host.id === 'takePass') qr.scrollIntoView({ block: 'nearest' });
      };
    }
    host.append(card);
  }
  $('savePrint').onclick = () => {
    if (reviewRoute && $('takeReview').open) save(reviewRoute);
  };
  $('reviewRetry').onclick = () => {
    closeDialog($('takeReview'));
    showQuick();
  };
  $('shareTake').onclick = async () => {
    if (!reviewFile || !$('takeReview').open) return;
    try {
      await navigator.share({ files: [reviewFile], title: 'Blinkpress' });
    } catch (error) {
      if (error.name !== 'AbortError') $('takeDetails').textContent = 'Use the video in Downloads to share.';
    }
  };
  function clearReview() {
    $('takePass').replaceChildren();
    if (!reviewURL) return;
    $('takeVideo').pause();
    $('takeVideo').removeAttribute('src');
    $('takeVideo').load();
    $('takeSave').removeAttribute('href');
    URL.revokeObjectURL(reviewURL);
    reviewURL = reviewFile = reviewRoute = null;
    $('shareTake').hidden = true;
  }
  function reviewTake({ type, detail }) {
    if (!quickMode || document.hidden || live || dialogOpen()) return;
    clearReview();
    const paired = type === 'blinkpress:completed';
    reviewRoute = detail.route.slice();
    reviewURL = URL.createObjectURL(detail.blob);
    $('takeVideo').src = $('takeSave').href = reviewURL;
    $('takeSave').download = detail.filename;
    $('takeTitle').textContent = paired ? '3/3 choices recorded' : '3/3 choices · Partial video';
    $('routeTaken').textContent = reviewRoute.map((v,i) => choices[i][v]).join(' → ');
    preparePass($('takePass'), reviewRoute);
    $('shareNote').textContent = detail.living
      ? detail.motionNote.trim() + ' Paired checks the blink story only. Video can reveal rhythms. Share the PNG for just the comic.'
      : 'Review before sharing. The video includes your blink trace. The PNG contains only the comic.';
    $('takeDetails').textContent = paired
      ? detail.blinks + ' accepted blinks · Blink and video checks passed. Look for Blinkpress-Paired in Downloads.'
      : partial?.reason || detail.reason;
    $('takeReview').classList.toggle('partial', !paired);
    $('takeSave').textContent = paired ? 'Save another copy' : 'Save Partial video';
    $('reviewRetry').hidden = paired;
    if (paired) try {
      reviewFile = new File([detail.blob], detail.filename, { type: 'video/webm' });
      $('shareTake').hidden = !(navigator.share && navigator.canShare?.({ files: [reviewFile] }));
    } catch { $('shareTake').hidden = true; }
    show('takeReview');
    if (!$('reduce').checked) $('takeVideo').play().catch(() => {});
  }
  window.addEventListener('blinkpress:completed', reviewTake);
  window.addEventListener('blinkpress:partial', reviewTake);
  const dialogOpen = () => Boolean(document.querySelector('dialog[open]'));
  const passAvailable = () => canPass(votes.length, live?.guide, recorder.isRecording());
  const labels = () => {
    const result = votes.length === 3
      ? ['Save comic', 'Undo last panel', live ? 'Stop camera' : 'New story']
      : [
          ...choices[votes.length],
          ...(votes.length ? ['Undo last panel'] : []),
          ...(live ? ['Stop camera'] : []),
        ];
    if (passAvailable()) result.push('Pass the page');
    return result;
  };
  const active = () => !live?.auto && !dialogOpen() && !document.hidden && !locked && (!live || ready);
  const key = (e) => e.target.closest('button,input,summary,select,a');
  const speed = () => Number($('speed').value);
  const say = (t) => {
    $('reader').textContent = t;
  };
  function note(msg) {
    $('message').hidden = !msg;
    $('message').textContent = msg;
  }
  function dropHold() {
    if (armedAt !== null) scanAt += Math.max(0, performance.now() - armedAt);
    armedAt = null;
    sw.cancel();
  }
  function resetInput() {
    dropHold();
    sw.reset();
    scanAt = performance.now();
  }
  function headline() {
    if (locked) return 'Three choices. One printed story.';
    if (live && !ready) return signalMessage || 'Waiting for SmartSpectra…';
    if (armedAt !== null) return 'Blink again for ' + labels()[focus] + '.';
    return prompts[votes.length];
  }
  const recorder = makeRecorder({
    canvas: art,
    read: () => ({
      live: !!live,
      living: !!live?.living,
      still: !!live?.still,
      pose: live?.pose,
      ready,
      samples,
      blinks,
      minMs: sw.minMs,
      windowMs: sw.windowMs,
      prints: votes.length,
      route: votes.slice(),
      headline: headline(),
      choices: locked ? [] : labels(),
      focus,
      armed: armedAt !== null,
      finished: votes.length === 3,
    }),
    notify: (msg, on, report) => {
      if (quickMode && report) {
        partial = { ...report, reason: [interrupted, report.reason].filter(Boolean).join(' ') };
      }
      note(msg);
      $('record').textContent = on ? 'Stop & save' : 'Record demo';
      $('record').classList.toggle('active', on);
      if (on) recordStarted = true;
      else {
        clearTimeout(recordEnd);
        locked = false;
        const stopAfterSave = recordStarted && live;
        recordStarted = false;
        if (stopAfterSave) return endLive(msg);
      }
      paint();
    },
  });
  function paint() {
    const range = (sw.minMs / 1000) + '–' + (sw.windowMs / 1000) + ' s';
    const rec = recorder.isRecording() || !!live?.auto,
      held = armedAt !== null;
    document.body.classList.toggle('live', !!live);
    document.body.classList.toggle('coaching', !!live && quickMode);
    updateCoach(performance.now());
    $('camera').classList.toggle('active', !!live);
    $('camera').disabled = !live && recorder.isFinalizing();
    $('camText').textContent = live ? 'Stop camera' : offline ? 'Live setup' : quickMode ? 'Record with camera' : 'Use camera';
    $('undo').disabled = !votes.length || rec;
    $('pause').disabled = rec;
    $('pause').textContent = paused ? 'Resume scan' : 'Pause scan';
    $('pause').setAttribute('aria-pressed', String(paused));
    $('restart').disabled = rec;
    $('record').disabled = !!live?.auto || (!rec && (!ready || !live));
    $('help').disabled = $('privacy').disabled = $('tune').disabled = rec;
    $('traceBox').hidden = $('liveTools').hidden = !live;
    $('source').textContent = live ? (ready ? (recorder.isRecording() ? 'REC · SmartSpectra · Live' :
      'SmartSpectra · Live') : 'Camera · Waiting') : 'Camera off';
    $('count').textContent = live ? samples + (samples === 1 ? ' sample · ' : ' samples · ') + blinks + (blinks === 1 ? ' blink' : ' blinks') : 'Practice';
    $('action').textContent = live?.auto && ready
      ? 'Hold steady. Recording will begin automatically when REC appears.'
      : locked
      ? 'Recording the ending. Your video will download shortly.'
      : live && !ready
        ? signalMessage || 'Waiting for stable blink samples. Look straight at the camera.'
        : held
          ? (live ? 'Blink again' : 'Press Space again') +
            ' (' + range + ') to confirm “' +
            labels()[focus] +
            '”. Wait to cancel.'
          : live
            ? (paused ? 'Scan paused. Resume or use the arrow keys. ' : '') +
              'Blink once to hold a choice, then again ' + range + ' later to select.'
            : 'Click a choice or press Space twice (' + range + ' apart). Enter selects in one step.';
    if (live && ready && !rec && labels()[focus] === 'Pass the page') {
      $('action').textContent = (held ? 'Blink again' : 'Blink twice') +
        ' to stop the camera and preview a story link. Nothing is sent.';
    }
    for (let i = 0; i < buttons.length; i++) {
      const b = buttons[i],
        on = focus === i;
      b.classList.toggle('on', on);
      b.classList.toggle('held', on && held);
      b.disabled = rec;
      if (on) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
      b.querySelector('em').textContent = on ? (held ? 'HELD' : '◀') : '';
      b.querySelector('i').hidden = paused || !active();
    }
  }
  function move(i) {
    dropHold();
    focus = (i + buttons.length) % buttons.length;
    scanAt = performance.now();
    if ($('announce').checked) say(labels()[focus]);
    paint();
  }
  // A static comic panel has no need for a live GPU display surface.
  // Keep a plain image preview for desktop recorders even if the visible
  // canvas is lost. This image, like the printable PNG, is just artwork.
  let panelVersion = 0;
  function showPanel(description) {
    const version = ++panelVersion;
    const existing = $('panelPreview');
    if (existing) existing.remove();
    art.hidden = false;
    if (!quickMode || live?.living) return;
    try {
      const page = document.createElement('canvas');
      page.width = 1152;
      page.height = 768;
      draw(page, votes);
      page.toBlob(blob => {
        if (!blob || version !== panelVersion) return;
        const image = new Image();
        image.id = 'panelPreview';
        image.alt = description;
        const url = URL.createObjectURL(blob);
        image.onerror = () => URL.revokeObjectURL(url);
        image.onload = () => {
          URL.revokeObjectURL(url);
          if (version !== panelVersion) return;
          art.after(image);
          art.hidden = true;
        };
        image.src = url;
      }, 'image/png');
    } catch { /* Keep the original canvas visible. */ }
  }
  function render() {
    const n = votes.length;
    if (live?.living) paintMotion(performance.now(), true);
    else draw(art, votes);
    const desc = Array.from({ length: n + 1 }, (_, i) => caption(i, votes)).join(' ');
    $('alt').textContent = desc;
    art.setAttribute('aria-label', n === 3 ? desc : caption(n, votes));
    showPanel(art.getAttribute('aria-label'));
    $('number').textContent =
      n === 3
        ? 'Print ' + votes.map((i) => i + 1).join('') + ' / 27 stories'
        : 'Choice 0' + (n + 1) + ' / 03';
    $('edition').textContent = n === 3 ? '4 panels · Complete' : 'Panel ' + (n + 1) + ' of 4';
    $('steps').replaceChildren(
      ...Array.from({ length: 4 }, (_, i) => {
        const el = document.createElement('b');
        el.className = n === 3 || i < n ? 'inked' : i === n ? 'here' : '';
        return el;
      }),
    );
    $('question').textContent = prompts[n];
    buttons = labels().map((text, i) => {
      const b = document.createElement('button');
      b.className = 'pick' + (i >= 3 ? ' undo' : '');
      b.innerHTML = '<small aria-hidden="true"></small><span></span><em aria-hidden="true"></em><i></i>';
      b.querySelector('small').textContent =
        text === 'Stop camera' ? '×' : text === 'Undo last panel' ? '↶' :
        text === 'Pass the page' ? '✉' : '0' + (i + 1);
      b.querySelector('span').textContent = text;
      b.addEventListener('click', () => choose(i, 'pointer'));
      return b;
    });
    opts.replaceChildren(...buttons);
    // Quick takes offer Balloon, A flower and The whale first. The scan still
    // visits every choice. Only a real pair event can commit a recording choice.
    move(live?.guide && n < 3 ? [1, 1, 0][n] : 0);
    say(prompts[n] + ' ' + labels()[focus]);
  }
  function restart() {
    note('');
    votes = [];
    paused = false;
    resetInput();
    render();
  }
  function save(route = votes) {
    const output = document.createElement('canvas');
    output.width = 2880;
    output.height = 1920;
    draw(output, route);
    const a = document.createElement('a');
    a.download = 'Night-Post-' + route.map((n) => n + 1).join('') + '.png';
    a.href = output.toDataURL('image/png');
    a.click();
    note('Comic exported. Check Downloads for the high-resolution PNG.');
  }
  function choose(i, source) {
    if (live?.auto || locked || dialogOpen() || !Number.isInteger(i) || i < 0 || i >= buttons.length) return;
    if (recorder.isRecording() && source !== 'blink') return;
    if (labels()[i] === 'Pass the page' && passAvailable()) {
      if (recorder.isFinalizing()) return;
      if (live) endLive('Camera stopped. Your comic is still here.');
      preparePass($('passContent'), votes);
      show('passDialog');
      return;
    }
    dropHold();
    scanAt = performance.now();
    if (live && labels()[i] === 'Stop camera') {
      endLive('Camera stopped. Continue manually.');
      return;
    }
    if (votes.length === 3) {
      if (i === 0) {
        save();
        if (live) endLive('Camera stopped. Check Downloads for your PNG.');
        return;
      }
      if (i === 2) {
        if (live) endLive();
        else restart();
        return;
      }
      votes.pop();
    } else if (i === 3) votes.pop();
    else votes.push(i);
    if (votes.length === 3 && recorder.isRecording()) {
      locked = true;
      endingUntil = performance.now() + 4050;
      recordEnd = setTimeout(() => {
        recorder.stop();
        endLive('Camera off. Video processing…');
      }, 4050);
    }
    render();
  }
  function tapResult(r, now) {
    if (r === 'hold') {
      armedAt = now;
      say('Holding ' + labels()[focus] + '. Repeat to confirm.');
      paint();
    } else if (r === 'choose' && armedAt !== null) {
      choose(focus, live ? 'blink' : 'practice');
    }
  }
  function practice() {
    if (live || !active()) return;
    const now = performance.now();
    sw.accept(now - 0.1, false);
    tapResult(sw.accept(now, true), now);
  }
  function drawTrace() {
    const c = $('trace').getContext('2d', { willReadFrequently: true });
    c.fillStyle = '#102b35';
    c.fillRect(0, 0, 680, 58);
    c.beginPath();
    trace.forEach((v, i) => {
      const x = 680 - (trace.length - i) * 5,
        y = v ? 10 : 46;
      if (!i) c.moveTo(x, y);
      else c.lineTo(x, y);
      c.lineTo(x + 5, y);
    });
    c.strokeStyle = '#ffcf65';
    c.lineWidth = 3;
    c.stroke();
  }
  function invalidate(t) {
    if (live?.auto) live.warm = null;
    recorder.invalidate();
    ready = false;
    if (live?.living) {
      live.motion.reset();
      paintMotion(performance.now(), true);
    }
    signalMessage = t;
    resetInput();
    trace = [];
    drawTrace();
    $('bit').textContent = '—';
    paint();
  }
  function event(msg) {
    const now = performance.now();
    if (msg.type === 'error') {
      const retry = live?.auto && !document.hidden;
      endLive(msg.message);
      if (retry) showQuick(/authentication failed/i.test(msg.message)
        ? 'Presage declined the key. If it is saved, forget it and connect again.'
        : msg.message + ' Check your camera and account before trying again.');
      return;
    }
    if (msg.type === 'remembered') {
      $('savedStatus').textContent = msg.saved
        ? 'Key saved on this device. You can skip sign-in next time.'
        : 'Could not confirm local storage. You can still record this session.';
      $('savedStatus').hidden = false;
      return;
    }
    if (msg.type === 'session') {
      live.id = msg.id;
      return;
    }
    if (msg.type === 'status') {
      if (!msg.ok) invalidate(msg.message);
      else if (!ready) {
        signalMessage = 'Face in view. Waiting for stable blink samples…';
        paint();
      }
      return;
    }
    if (msg.type === 'rhythm') {
      if (live?.living && ready && now - lastWall <= 1500) live.motion.push(msg, now);
      return;
    }
    if (msg.type !== 'sample' || !Number.isFinite(msg.at) || typeof msg.closed !== 'boolean') return;
    // A throttled paint loop must not bridge a gap between two callbacks.
    if (ready && now - lastWall > 1500) invalidate('Signal paused.');
    lastWall = now;
    if (!ready) {
      ready = true;
      signalMessage = '';
      resetInput();
      paint();
    }
    if (live.auto) {
      // Require a fresh baseline and a sustained stream. No practice event
      // or pre-recording pair can be carried into the recorded comic.
      live.warm ??= { since: now, samples: 0 };
      live.warm.samples++;
      if (dialogOpen() || document.hidden || msg.closed || now - live.warm.since < 1000 ||
          live.warm.samples < 4) return;
      live.auto = false;
      live.warm = null;
      startRecording();
      if (!live || !recorder.isRecording()) return;
    }
    samples++;
    trace.push(msg.closed);
    if (trace.length > 136) trace.shift();
    drawTrace();
    $('bit').textContent = msg.closed ? '1 · Blink' : '0 · No blink';
    if (!dialogOpen() && !locked) {
      const r = sw.accept(msg.at, msg.closed);
      if (r === 'hold' || r === 'choose') blinks++;
      if (r === 'none' && sw.first === null && armedAt !== null) {
        dropHold();
        paint();
      }
      tapResult(r, now);
    }
    if (!live) return; // A pair can stop the session and clear its counters.
    $('count').textContent = samples + (samples === 1 ? ' sample · ' : ' samples · ') + blinks + (blinks === 1 ? ' blink' : ' blinks');
    recorder.sample(msg.at, msg.closed);
  }
  const post = (path, body, extra = {}) =>
    fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      ...extra,
    });
  function endLive(reason = '') {
    if (!live) return;
    const prior = live;
    // Keep the cause visible after the async exporter posts its final notice.
    // Only fixed explanatory labels may be shown here, never raw callbacks.
    if (prior.guide && (recorder.isRecording() || recorder.isFinalizing())) {
      if (reason.includes('page was hidden')) interrupted = 'The tab was hidden.';
      else if (/expired|timed out|connection to the local app/.test(reason)) interrupted = 'The local camera connection ended. Keep the launcher open.';
      else if (/low frame|busy apps/i.test(reason)) interrupted = 'Brighten the room and close other camera apps.';
      else if (/permission|camera access/i.test(reason)) interrupted = 'Check camera access and close other camera apps.';
      else if (/SDK process|Camera session ended|service unavailable/i.test(reason)) interrupted = 'The camera service stopped. Relaunch if the problem continues.';
      else if (/usage allowance/.test(reason)) interrupted = 'Check your remaining Presage credits.';
      else if (/authentication failed/.test(reason)) interrupted = 'Reconnect with an active Presage key.';
      else if (/network|service unavailable/i.test(reason)) interrupted = 'Check the network connection to Presage.';
    }
    recordStarted = false;
    clearTimeout(recordEnd);
    clearInterval(prior.lease);
    if (prior.id) post('/stop', { id: prior.id }, { keepalive: true }).catch(() => {});
    prior.abort.abort();
    recorder.stop();
    prior.motion?.reset();
    prior.pose = null;
    live = null;
    $('motionBar').hidden = true;
    document.body.classList.remove('living');
    setRhythms(null);
    locked = false;
    closeDialog($('recordAsk'));
    ready = false;
    blinks = samples = lastWall = 0;
    trace = [];
    signalMessage = '';
    $('bit').textContent = '—';
    drawTrace();
    note(reason);
    resetInput();
    render();
  }
  async function begin(key, proof = '', living = false) {
    if (live || offline || recorder.isFinalizing() || document.hidden || (!key && !proof)) return;
    const id = (live = { abort: new AbortController(), started: performance.now(), auto: !!proof, guide: !!proof });
    id.living = living === true;
    if (id.living) {
      id.motion = new LivingMotion();
      id.seen = new Set();
      id.still = $('reduce').checked;
      id.lastDraw = -Infinity;
      motionButton();
    }
    document.body.classList.toggle('living', id.living);
    $('motionBar').hidden = !id.living;
    partial = null;
    interrupted = '';
    if (id.guide) window.scrollTo(0, 0);
    $('savedStatus').hidden = true;
    signalMessage = living ? 'Show your face and chest. Blink choices work while rates are pending.' :
      'Starting SmartSpectra. Allow camera access if asked.';
    note('');
    restart();
    drawTrace();
    id.lease = setInterval(() => {
      if (id.id)
        post('/lease', { id: id.id })
          .then((r) => {
            if (!r.ok && live === id) endLive('Session expired. Please reconnect.');
          })
          .catch(() => {
            if (live === id) endLive('Lost connection to the local app.');
          });
    }, 2000);
    try {
      const body = proof ? { consent: true, proof, record: true } : { key, consent: true };
      body.living = id.living;
      let request = post('/capture', body, { signal: id.abort.signal });
      key = proof = body.key = body.proof = '';
      const response = await request;
      if (live !== id) return;
      if (!response.ok) {
        const msg = await response.text();
        if (live === id) {
          endLive(msg);
          if (id.auto && !document.hidden) showQuick(msg);
        }
        return;
      }
      const stream = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let rest = '';
      while (live === id) {
        const chunk = await stream.read();
        if (live !== id) return;
        if (chunk.done) break;
        const lines = (rest + chunk.value).split('\n');
        rest = lines.pop();
        for (const line of lines) if (line && live === id) event(JSON.parse(line));
      }
      if (live === id) endLive('Camera session ended.');
    } catch {
      if (live === id) {
        endLive('Camera service unavailable. Check the local server and SDK.');
        if (id.auto && !document.hidden) showQuick('Reopen the launcher and keep the terminal open during sign-in and recording.');
      }
    }
  }
  function show(id) {
    if (recorder.isRecording()) return;
    resetInput();
    $(id).showModal();
    paint();
  }
  function defocus() {
    if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
  }
  // A native close event is queued. Reset synchronously so it cannot erase
  // a new hold made immediately after returning from Settings.
  function closeDialog(d) {
    if (!d.open) return;
    d.close();
    if (d.id === 'consent') $('grant').reset();
    if (d.id === 'quick') {
      entryVersion++;
      $('quickAgree').checked = $('remember').checked = $('quickLiving').checked = false;
      $('quickKey').value = '';
      $('quickStart').disabled = true;
    }
    if (d.id === 'takeReview') clearReview();
    if (d.id === 'passDialog') $('passContent').replaceChildren();
    if (d.id === 'settings') {
      clearPace();
      $('pace').open = false;
    }
    resetInput();
    paint();
    defocus();
  }
  document.querySelectorAll('dialog').forEach((d) => {
    d.querySelectorAll('.x,.done').forEach((b) => (b.onclick = () => closeDialog(d)));
    d.oncancel = (e) => {
      e.preventDefault();
      closeDialog(d);
    };
  });
  $('help').onclick = () => show('instructions');
  $('privacy').onclick = () => {
    $('grant').hidden = !!offline || !!live;
    $('consent').querySelector('.done').textContent = live
      ? 'Back to camera session'
      : 'Stay camera-free';
    show('consent');
  };
  $('tune').onclick = () => show('settings');
  $('camera').onclick = () =>
    live ? endLive('Camera stopped. For a new recording, select Record with camera and wait for REC.') :
      quickMode ? showQuick() : $('privacy').click();
  $('grant').onsubmit = (e) => {
    e.preventDefault();
    const secret = $('key').value.trim();
    if (!$('agree').checked || !secret || offline || live) return;
    const living = $('manualLiving').checked;
    $('grant').reset();
    closeDialog($('consent'));
    begin(secret, '', living);
  };
  $('record').onclick = () => {
    if (recorder.isRecording()) {
      recorder.stop();
      endLive('Camera stopped. Saving your recording…');
      return;
    }
    if (live && ready) {
      $('recordMotion').hidden = !live.living;
      show('recordAsk');
    }
  };
  $('yesRecord').onclick = () => {
    closeDialog($('recordAsk'));
    startRecording();
  };
  function startRecording() {
    if (!ready || !live) {
      note('Waiting for a stable signal. Try recording again when ready.');
      return;
    }
    samples = blinks = 0;
    trace = [];
    drawTrace();
    restart();
    recorder.start();
    if (quickMode && live && !recorder.isRecording()) endLive('Recording unavailable. Use desktop Chrome or Edge.');
  }
  $('restart').onclick = () => {
    if (!recorder.isRecording()) {
      restart();
      defocus();
    }
  };
  $('undo').onclick = () => {
    if (votes.length) choose(votes.length === 3 ? 1 : 3, 'pointer');
    defocus();
  };
  $('pause').onclick = () => {
    paused = !paused;
    resetInput();
    paint();
    defocus();
  };
  const pad = $('pacePad'), earliest = $('minimum'), latest = $('window');
  earliest.add(new Option('170 ms', '170'));
  for (let t = 200; t <= 1900; t += 50) {
    if (t < 1900) earliest.add(new Option(t + ' ms', String(t)));
    if (t >= 350) latest.add(new Option(t + ' ms', String(t)));
  }
  function setRange(min, max) {
    sw.minMs = min;
    sw.windowMs = max;
    earliest.value = String(min);
    latest.value = String(max);
    resetInput();
    paint();
  }
  setRange(sw.minMs, sw.windowMs);
  earliest.onchange = () => {
    const min = Number(earliest.value);
    setRange(min, Math.max(sw.windowMs, min + 50));
  };
  latest.onchange = () => {
    const max = Number(latest.value);
    setRange(Math.min(sw.minMs, max - 50), max);
  };
  // The calibration deliberately listens only to this button. The host
  // never receives taps, and the intervals are erased after a recommendation.
  let firstTap = null, gaps = [], proposed = null, paceTimer;
  const paceNote = $('paceStatus').textContent;
  function clearPace(message = paceNote) {
    clearTimeout(paceTimer);
    firstTap = null;
    gaps.length = 0;
    proposed = null;
    pad.disabled = false;
    pad.textContent = 'Tap here · Pair 1 of 3';
    $('paceApply').hidden = true;
    $('paceStatus').textContent = message;
  }
  $('paceDefault').onclick = () => {
    setRange(170, 1050);
    clearPace('Default range restored. ' + paceNote);
  };
  $('paceRetry').onclick = () => {
    clearPace();
    pad.focus();
  };
  $('pace').ontoggle = () => {
    if (!$('pace').open) clearPace();
  };
  $('paceApply').onclick = () => {
    if (!proposed) return;
    setRange(proposed.min, proposed.max);
    clearPace('Applied ' + sw.minMs + '–' + sw.windowMs + ' ms until reload.');
    earliest.focus();
  };
  pad.onkeydown = (e) => {
    if (e.repeat && (e.key === ' ' || e.key === 'Enter')) e.preventDefault();
  };
  pad.onclick = () => {
    if (proposed || !$('settings').open) return;
    const now = performance.now(), n = gaps.length + 1;
    const label = ' · Pair ' + n + ' of 3';
    if (firstTap === null || now - firstTap > 1900) {
      firstTap = now;
      pad.textContent = 'Tap again' + label;
      $('paceStatus').textContent = 'First tap received. Tap again within 1.9 seconds.';
      clearTimeout(paceTimer);
      paceTimer = setTimeout(() => {
        firstTap = null;
        pad.textContent = 'Tap here' + label;
        $('paceStatus').textContent = 'Time expired. Try this pair again.';
      }, 1901);
      return;
    }
    clearTimeout(paceTimer);
    const gap = now - firstTap;
    firstTap = null;
    if (gap < 170) {
      pad.textContent = 'Tap here' + label;
      $('paceStatus').textContent = 'Too close together. Retry this pair at least 170 ms apart.';
      return;
    }
    gaps.push(gap);
    if (gaps.length < 3) {
      pad.textContent = 'Tap here · Pair ' + (n + 1) + ' of 3';
      $('paceStatus').textContent = 'Pair ' + n + ' complete. Start the next pair when ready.';
      return;
    }
    proposed = BlinkTiming.recommend(gaps);
    gaps.length = 0;
    pad.textContent = 'Three pairs complete';
    pad.disabled = true;
    $('paceApply').hidden = false;
    $('paceStatus').textContent = 'Suggested interval ' + proposed.min + '–' + proposed.max +
      ' ms. Apply to use it for practice and live play.';
  };
  $('reduce').checked = matchMedia('(prefers-reduced-motion: reduce)').matches;
  $('reduce').onchange = () => {
    document.body.classList.toggle('still', $('reduce').checked);
    if (live?.living && $('reduce').checked) {
      live.still = true;
      motionButton();
      paintMotion(performance.now(), true);
    }
  };
  $('reduce').onchange();
  document.addEventListener('keydown', (e) => {
    if (dialogOpen()) return;
    if (e.key === 'Escape' && live) {
      e.preventDefault();
      endLive('Camera stopped.');
      return;
    }
    if (e.repeat && ['Enter', ' '].includes(e.key)) {
      e.preventDefault();
      return;
    }
    if (e.metaKey || e.altKey || e.ctrlKey || recorder.isRecording() || live?.auto) return;
    if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      defocus();
      move(focus + (['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : -1));
      return;
    }
    if (key(e)) return;
    if (e.key === ' ') {
      e.preventDefault();
      practice();
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      choose(focus, 'keyboard');
    }
  });
  function hide() {
    resetInput();
    if (live) endLive('Camera stopped because the page was hidden.');
    closeDialog($('consent'));
    closeDialog($('recordAsk'));
    $('quickKey').value = '';
    if (quickBox.open) {
      $('quickAgree').checked = $('quickLiving').checked = false;
      updateButtons();
    }
    clearPace();
    $('grant').reset();
  }
  document.addEventListener('visibilitychange', () => (document.hidden ? hide() : resetInput()));
  window.addEventListener('pagehide', hide);
  function tick(now) {
    if (quickMode && live) updateCoach(now);
    if (live?.auto && now - live.started > 90000) {
      endLive('Camera stopped.');
      if (!document.hidden) showQuick('No stable signal arrived in 90 seconds. Check permissions, lighting and camera access.');
    }
    if (live && ready && now - lastWall > 1500)
      invalidate('Signal paused. Look toward the camera in steady light.');
    // rAF timestamps can predate a very recent streamed sample.
    if (live?.living) paintMotion(performance.now());
    if (active()) {
      const held = armedAt !== null;
      // BlinkSwitch expires live holds on source time. A delayed packet can
      // still contain an in-window second blink. The watchdog handles stalls.
      const degree = held && live
        ? Math.min(1, (sw.last - sw.first) / sw.windowMs)
        : (now - (held ? armedAt : scanAt)) / (held ? sw.windowMs : speed());
      if (degree > 1) {
        if (held) {
          dropHold();
          paint();
        } else if (!paused) move(focus + 1);
      } else if (!$('reduce').checked && !paused) {
        buttons[focus].querySelector('i').style.transform = 'scaleX(' + Math.max(0, 1 - degree) + ')';
      }
    }
    requestAnimationFrame(tick);
  }
  $('previewNote').hidden = !offline;
  $('grant').hidden = !!offline;

  async function checkVideo() {
    const flag = $('videoCheck');
    try { videoReady = await recorder.selfTest(); } catch { videoReady = false; }
    flag.textContent = videoReady ? 'Video check passed · WebM 720p'
      : 'Video check failed. Camera is off. Close other tabs and reopen this address in desktop Edge or Chrome.';
    flag.toggleAttribute('data-error', !videoReady);
    updateButtons();
    return videoReady;
  }
  art.addEventListener('contextrestored', () => draw(art, votes));
  render();
  if (quickMode) {
    $('speed').value = '8000';
    setRange(170, 1500);
    const resumed = new URLSearchParams(location.search).get('result') === 'resume';
    if (!resumed) openQuickEntry();
    checkVideo().then(ok => {
      if (!resumed) return;
      if (ok) return openQuickEntry();
      dropReturn();
      history.replaceState(null, '', '/?quick=1');
      showQuick('Sign-in paused because the video check failed.');
    });
  }
  requestAnimationFrame(tick);
})();
