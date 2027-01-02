// One rehearsal owns its camera, temporary clip, clock and beat. Nothing records on mount.
(() => {
  'use strict';

  // These are safe to display while a spectator is watching. Method and troubleshooting
  // text from the article stay behind a private check, after the run.
  const challenges = {
    t1: 'Give someone a free choice of ten cards. Set one card aside before they name theirs.',
    t2: 'Start with a known card. Shuffle in conversation, then check where the card landed.',
    t3: 'Ask a friend to call stop at any point. Keep the rhythm of the shuffle all the way to the display.',
    t4: 'Do an ordinary turnover and then the move. Can a friend tell which was which?',
    t5: 'Put a suit in order. Cut the packet and check all thirteen cards at the end.',
    t8: 'Count four cards on four even beats. Keep the same gap between every pair.',
    t10: 'Ask a friend to think of one of 21 cards. Keep the conversation going until the reveal.',
    t12: 'Show the same card returning three times. Give each return its own moment.',
    t13: 'Mix face-up and face-down cards. Make the last spread one continuous motion.',
    t23: 'Ask the spectator to count the packet themselves before the reveal.',
    t37: 'Start with the deck in order. Keep each packet distinct, then check the whole deck.',
    t65: 'Square the deck and hold it for five seconds. Check the front edge and both sides.',
    t67: 'Count four cards at an even pace. Would a spectator hear a change of beat?',
    t206: 'Slide one card across, then square the deck. Keep the rest still and your hand relaxed.',
    t242: 'Start with eight cards. Ask a friend to watch the packet shrink to one.',
    t246: 'Invite a friend to hide one card in the square. Name it before they turn it over.',
    t250: 'Let someone else cut and deal. Tell the story while they handle the cards.'
  };

  function challenge(id, tags = '', cards) {
    if (challenges[id]) return challenges[id];
    const groups = new Set(tags.split(/\s+/));
    if (groups.has('ohs')) return 'Use a soft surface and look from the side. Keep a comfortable grip and stop if your hand feels strained.';
    if (groups.has('cardistry')) return 'Keep both hands in view. Start and finish square, with a clear pause at the display.';
    if (groups.has('force')) return 'Invite a choice. Leave time for an answer and keep the same pace before and after it.';
    if (groups.has('control')) return 'Try the move from the front, then from the side. Look for a change of speed or an exposed edge.';
    if (groups.has('shuffle')) return 'Keep an even rhythm through the shuffle. Square the deck in one motion and check the result.';
    if (groups.has('self-worker')) {
      return (cards ? 'Start with ' + cards + ' cards. ' : '') + 'Give each instruction once. Wait for an answer before the reveal.';
    }
    return 'Try the whole sequence with your cards. Keep your eyes up and finish without a prompt or a restart.';
  }

  function clockText(ms) {
    const seconds = Math.floor(ms / 1000);
    return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
  }

  // Permission requests and recorder events can both finish after navigation.
  function cameraController(notify, host = window) {
    let generation = 0, stream, recorder, url, limit;
    function release() {
      host.clearTimeout(limit);
      if (stream) {
        const active = stream;
        stream = null;
        active.getTracks().forEach(track => track.stop());
      }
    }
    function clear(message = '') {
      generation++;
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      recorder = null;
      release();
      if (url) host.URL.revokeObjectURL(url);
      url = null;
      notify('off', null, message);
    }
    function stop() {
      if (!recorder) {
        if (!url) clear();
        return;
      }
      notify('saving');
      if (recorder.state !== 'inactive') recorder.stop();
      release();
    }
    async function start() {
      if (stream || url || recorder) return;
      if (!host.navigator.mediaDevices?.getUserMedia) {
        clear('Camera unavailable. Try HTTPS or continue with a real mirror.');
        return;
      }
      const token = ++generation;
      notify('request');
      try {
        const result = await host.navigator.mediaDevices.getUserMedia({
          video: {facingMode: {ideal: 'user'}}, audio: false
        });
        if (token !== generation) {
          result.getTracks().forEach(track => track.stop());
          return;
        }
        stream = result;
        stream.getVideoTracks().forEach(track => {
          track.onended = () => { if (stream === result) stop(); };
        });
        notify('live', stream, host.MediaRecorder ? '' : 'Recording is unavailable in this browser.');
      } catch {
        if (token === generation) clear('Camera unavailable. Check site permissions or use a real mirror.');
      }
    }
    function capture() {
      if (!stream || recorder || !host.MediaRecorder) return;
      const token = generation, chunks = [];
      try {
        const take = recorder = new host.MediaRecorder(stream);
        take.ondataavailable = e => {
          if (token === generation && e.data.size) chunks.push(e.data);
        };
        take.onerror = () => {
          if (token === generation) clear('Recording failed. Try a shorter take or use the mirror.');
        };
        take.onstop = () => {
          if (token !== generation) return;
          recorder = null;
          release();
          if (!chunks.length) return clear('No frames captured. Try another take.');
          url = host.URL.createObjectURL(new Blob(chunks, {type: take.mimeType || chunks[0].type}));
          notify('clip', url);
        };
        take.start();
        limit = host.setTimeout(stop, 60000);
        notify('recording', stream);
      } catch {
        clear('This browser could not record video. Use the mirror to check your angles.');
      }
    }
    return {start, stop, clear, capture};
  }

  function mount(container, id, {record, progress, study, practise, next, title, simulate = false}) {
    const article = document.getElementById(id);
    const text = selector => article.querySelector(selector)?.textContent.trim() || '';
    const goal = text('.lede');
    const tip = text('.aside').replace(/^(Tip|Drill)[.:]\s*/i, '') ||
      'Try the hardest move on its own at half speed. Watch the front edge in the mirror.';
    const task = challenge(id, article.dataset.tags, article.querySelector('[data-cards]')?.dataset.cards);
    const root = document.createElement('section');
    root.className = 'rs';
    root.setAttribute('aria-label', 'Real deck rehearsal');
    root.innerHTML = `
      <div class="rs-layout">
        <div class="rs-table">
          <div class="rs-stage">
            <div class="rs-poster" aria-hidden="true"><i></i><i></i><i></i></div>
            <video muted playsinline disablepictureinpicture hidden aria-label="Your rehearsal"></video>
            <span class="rs-status"></span>
            <span class="rs-clock" role="timer" aria-label="Elapsed time">00:00</span>
            <div class="rs-pulse" hidden aria-hidden="true"><i></i><i></i><i></i><i></i></div>
          </div>
          <div class="rs-media"></div>
          <p class="rs-message" role="status"></p>
          <p class="rs-caption">Clips stay on this device. No microphone. Leaving rehearsal deletes the clip.</p>
        </div>
        <div class="rs-controls">
          <div class="rs-panel"></div>
          <details class="rs-tempo">
            <summary>Metronome <span></span></summary>
            <input type="range" min="40" max="180" step="5" value="80" aria-label="Beats per minute">
            <div class="rs-row">
              <button type="button" class="rs-beat"></button>
              <label><input type="checkbox"> Sound</label>
            </div>
            <p role="status"></p>
          </details>
        </div>
      </div>`;
    container.replaceChildren(root);
    const find = selector => root.querySelector(selector);
    const panel = find('.rs-panel'), media = find('.rs-media'), video = find('video');
    const clock = find('.rs-clock'), pulse = find('.rs-pulse'), tempo = find('.rs-tempo');
    const bpm = find('[type=range]'), sound = find('[type=checkbox]'), beat = find('.rs-beat');
    let phase = 'ready', startedAt = 0, timer, beatTimer, audio, beatIndex = 0, disposed = false;
    let view = 'off', flipped = true;
    function label(parent, tag, contents, cls = '') {
      const el = document.createElement(tag);
      el.className = cls;
      el.textContent = contents;
      parent.append(el);
      return el;
    }
    function button(parent, title, fn, cls) {
      const el = label(parent, 'button', title, cls);
      el.type = 'button';
      el.onclick = fn;
      return el;
    }
    const camera = cameraController((state, src, message = '') => {
      if (disposed) return;
      const focus = media.contains(document.activeElement);
      media.replaceChildren();
      view = state;
      const live = state === 'live' || state === 'recording', clip = state === 'clip';
      root.dataset.view = state;
      video.hidden = !live && !clip;
      video.controls = clip;
      if (live && !video.srcObject) {
        video.srcObject = src;
        video.play().catch(() => {
          if (video.srcObject === src) camera.clear('Preview unavailable. Check camera permissions and try again.');
        });
      } else if (!live) {
        video.srcObject = null;
        if (clip) video.src = src;
        else if (video.hasAttribute('src')) {
          video.removeAttribute('src');
          video.load();
        }
      }
      find('.rs-status').textContent = {live:'Live', recording:'Recording', clip:'Replay', saving:'Preparing clip'}[state] || '';
      find('.rs-message').textContent = message;
      if (state === 'off') button(media, 'Open mirror', camera.start, 'rs-camera');
      if (state === 'request') button(media, 'Cancel camera request', () => camera.clear());
      if (clip) {
        // Replay the original audience view. Flipping the clip would also invert its scrubber.
        video.classList.remove('rs-flip');
        const speed = label(media, 'select', '');
        speed.setAttribute('aria-label', 'Replay speed');
        for (const rate of [1, 0.5, 0.25]) label(speed, 'option', rate + '×').value = rate;
        speed.onchange = () => video.playbackRate = Number(speed.value);
        button(media, 'Delete clip', () => camera.clear());
      } else if (live) {
        const flip = button(media, '', () => {
          flipped = !flipped;
          updateFlip();
        });
        function updateFlip() {
          video.classList.toggle('rs-flip', flipped);
          flip.textContent = flipped ? 'Show audience view' : 'Mirror view';
        }
        updateFlip();
        if (state === 'recording') button(media, 'Stop recording', camera.stop, 'rs-stop');
        else {
          if (window.MediaRecorder) button(media, 'Record up to 60s', camera.capture, 'rs-record');
          button(media, 'Camera off', camera.stop);
        }
      }
      if (focus) media.querySelector('button')?.focus({preventScroll:true});
    });

    function tick() {
      clock.textContent = clockText(performance.now() - startedAt);
    }
    function startTimer() {
      startedAt = performance.now();
      timer = setInterval(tick, 250);
    }
    function stopTimer() {
      if (timer) tick();
      clearInterval(timer);
      timer = null;
    }

    // A visual pulse works without speaker access. Initialise audio only on request.
    function stopBeat() {
      clearInterval(beatTimer);
      beatTimer = null;
      if (audio) audio.close().catch(() => {});
      audio = null;
      beat.textContent = 'Start beat';
      pulse.hidden = true;
      beatIndex = 0;
      updateTempo();
    }
    function pulseBeat() {
      for (let i = 0; i < 4; i++) pulse.children[i].classList.toggle('on', i === beatIndex);
      beatIndex = (beatIndex + 1) % 4;
      if (!audio) return;
      const osc = audio.createOscillator(), volume = audio.createGain();
      osc.frequency.value = 820;
      volume.gain.setValueAtTime(0.16, audio.currentTime);
      volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.045);
      osc.connect(volume).connect(audio.destination);
      osc.start();
      osc.stop(audio.currentTime + 0.05);
    }
    function updateTempo() {
      find('summary span').textContent = (beatTimer ? 'On · ' : '') + bpm.value + ' BPM';
    }
    function startBeat() {
      if (view === 'clip') video.pause();
      find('.rs-tempo p').textContent = '';
      if (sound.checked) {
        const failed = () => {
          sound.checked = false;
          find('.rs-tempo p').textContent = 'Audio unavailable. Follow the dots on the table.';
        };
        try {
          const current = audio = new (window.AudioContext || window.webkitAudioContext)();
          current.resume().catch(() => { if (audio === current) failed(); });
        } catch { failed(); }
      }
      pulse.hidden = false;
      pulseBeat();
      beatTimer = setInterval(pulseBeat, 60000 / Number(bpm.value));
      beat.textContent = 'Stop beat';
      updateTempo();
    }
    beat.onclick = () => beatTimer ? stopBeat() : startBeat();
    sound.onchange = bpm.oninput = () => {
      if (beatTimer) {
        stopBeat();
        startBeat();
      } else updateTempo();
    };

    function screen(state, heading, body) {
      const focus = panel.contains(document.activeElement);
      phase = state;
      panel.replaceChildren();
      const h = label(panel, 'h3', heading);
      h.tabIndex = -1;
      if (focus) h.focus({preventScroll:true});
      label(panel, 'p', body);
      return label(panel, 'div', '', 'rs-row');
    }
    function reset() {
      stopTimer();
      stopBeat();
      camera.clear();
      ready();
    }
    function ready() {
      stopTimer();
      clock.textContent = '00:00';
      const row = screen('ready', 'From memory', task);
      const retry = progress().retry === 'rep';
      button(row, 'Start run', run, retry ? '' : 'rs-primary');
      button(row, 'Practise reps', reps, retry ? 'rs-primary' : '');
      if (window.Spectator) button(panel, 'Try a virtual spectator', simulateRun, 'rs-sim');
    }
    function reps() {
      startTimer();
      const row = screen('reps', 'Clean repetitions', 'Repeat one move at a time. Log a miss to restart the count.');
      const target = {t4:20, t1:10, t65:5, t206:5}[id];
      const total = label(panel, 'p', '', 'rs-count');
      total.setAttribute('role', 'status');
      function display() {
        const n = progress().streak;
        total.textContent = n + ' clean in a row' + (target ? (n >= target ? ' · Goal reached' : ' · Goal ' + target) : '');
      }
      function count(ok) {
        record('rep', ok, ok ? '' : 'Repeat the move slowly.');
        display();
      }
      display();
      button(row, 'Clean rep', () => count(true), 'rs-primary');
      button(row, 'Miss', () => count(false));
      button(panel, 'Back to full run', ready, 'rs-link');
    }
    function run() {
      if (view === 'clip') video.pause();
      startTimer();
      const row = screen('running', 'You’re on', 'Let the trick play out. Tap Finish when the performance is over.');
      button(row, 'Finish', review, 'rs-primary');
      button(row, view === 'clip' ? 'Reset & delete clip' : 'Reset', reset);
    }
    function review() {
      stopTimer();
      stopBeat();
      camera.stop();
      tempo.open = false;
      const row = screen('review', 'How did it go?', 'Could you complete the whole sequence without help, a pause for instructions or a restart?');
      button(row, 'Clean run', () => assess(true), 'rs-primary');
      button(row, 'I got stuck', stuck);
      const check = label(panel, 'details', '', 'rs-check');
      label(check, 'summary', 'Private check');
      label(check, 'p', goal);
      label(check, 'p', tip);
    }
    function stuck() {
      const row = screen('stuck', 'What got in the way?', 'Choose one thing to focus on next time.');
      const steps = window.ANIMS?.[id]?.steps;
      const first = steps?.find(step => step.title)?.title;
      for (const [reason, cue] of [
        ['Sequence', (first ? 'Start with “' + first + '”. ' : '') + 'Say each step before moving the cards. Repeat the first transition you missed.'],
        ['Handling', tip],
        ['Timing', 'Set the metronome to 60 BPM. Try the awkward transition on every fourth beat. Speed up after three smooth tries.']
      ]) button(row, reason, () => assess(false, cue));
      button(panel, 'Back', review, 'rs-link');
    }
    function assess(ok, cue = '') {
      if (phase !== 'review' && phase !== 'stuck') return;
      record('perform', ok, ok ? '' : cue);
      const due = progress().due;
      const row = screen('logged', ok ? 'Clean run logged' : 'Try one adjustment',
        ok ? 'Next review on ' + new Date(due).toLocaleDateString(undefined, {month:'long',day:'numeric'}) +
          '. Try it with someone else and keep talking throughout.' : cue);
      if (ok && next) button(row, 'Continue', next, 'rs-primary');
      if (!ok) {
        button(row, 'Practise', practise, 'rs-primary');
        button(row, 'Study', study);
      }
      button(row, view === 'clip' ? 'Discard clip & retry' : 'Another run', reset);
    }
    let closeScene;
    function simulateRun() {
      // Pause tools and keep a local clip available when returning to the real deck.
      suspend();
      root.hidden = true;
      closeScene = window.Spectator.mount(container, id, {
        title, record, practise,
        manual() {
          closeScene();
          closeScene = null;
          root.hidden = false;
          panel.querySelector('h3').focus({preventScroll:true});
        }
      });
    }
    reset();
    if (simulate && window.Spectator) simulateRun();

    function suspend() {
      if (phase === 'running') review();
      else {
        if (phase === 'reps') ready();
        stopBeat();
        camera.stop();
      }
      video.pause();
    }
    function onVisibility() { if (document.hidden) suspend(); }
    function leave() { suspend(); camera.clear(); }
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', leave);
    function dispose() {
      if (disposed) return;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', leave);
      leave();
      disposed = true;
      closeScene?.();
      root.remove();
    }
    dispose.suspend = suspend;
    return dispose;
  }
  if (typeof window !== 'undefined') window.Rehearsal = {mount};
  if (typeof module !== 'undefined') module.exports = {cameraController, clockText, challenge};
})();
