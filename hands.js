// Optional lesson footage. Use same-site files. Both cameras must capture the same take.
// Start offsets are seconds into each file. Marks are seconds from that shared start,
// in ANIMS step order. A missing mark leaves the playhead alone on that step.
(() => {
  'use strict';
  const footage = {
    // t4: {
    //   overhead: {src: 'assets/hands/t4-above.mp4', start: 1.2},
    //   spectator: {src: 'assets/hands/t4-front.mp4', start: 0.4},
    //   marks: [0, 1.1, 3.4, 5.2, 7.1, 8.9, 9.6]
    // }
  };

  function stamp(seconds) {
    const ticks = Math.round(seconds * 100);
    const pad = n => String(n).padStart(2, '0');
    return Math.floor(ticks / 6000) + ':' + pad(Math.floor(ticks / 100) % 60) + '.' + pad(ticks % 100);
  }
  function validMark(t, duration) {
    return Number.isFinite(t) && t >= 0 && t <= duration;
  }
  function overlap(angles) {
    return angles.length ? Math.min(...angles.map(a => a.video.duration - a.start)) : 0;
  }
  // Use the master camera's media time, not a wall clock that keeps ticking on stalls.
  function follow(master, other, duration) {
    const time = Math.min(duration, Math.max(0, master.video.currentTime - master.start));
    if (other && !other.video.seeking && Math.abs(other.video.currentTime - other.start - time) > 0.045) {
      other.video.currentTime = other.start + time;
    }
    return time;
  }

  function mount(container, id, {steps, go, pause}) {
    const root = document.createElement('div');
    root.className = 'hands';
    root.innerHTML = `
      <p class="ha-intro">Add a video from above or from the spectator’s seat. For a side-by-side comparison, use two recordings of the same take.</p>
      <div class="ha-files"></div>
      <p class="ha-error" role="status"></p>
      <div class="ha-player" hidden>
        <div class="ha-tools">
          <div class="ha-modes" role="group" aria-label="View angle">
            <button type="button">Overhead</button>
            <button type="button">Spectator</button>
            <button type="button">Both</button>
          </div>
          <label><input type="checkbox"> Mirror for left hand</label>
        </div>
        <p class="ha-note" hidden>Card indices and printed text are also reversed.</p>
        <div class="ha-stage"></div>
        <div class="ha-transport">
          <button type="button" class="ha-play">Play</button>
          <input type="range" class="ha-seek" min="0" step="0.01" value="0" aria-label="Video position in seconds">
          <span class="ha-time"></span>
          <select class="ha-rate" aria-label="Hand video speed">
            <option value="1">1×</option><option value=".75">¾×</option>
            <option value=".5">½×</option><option value=".25">¼×</option>
          </select>
        </div>
        <details class="ha-sync">
          <summary>Align starts and mark steps</summary>
          <p>Set each start in seconds. Match a visible moment, like the first card touching the table. Step times are measured from this point.</p>
          <div class="ha-starts"></div>
          <p>Pause at a step, select it and mark its time. Selecting a marked step in the lesson also moves the clips.</p>
          <select class="ha-step" aria-label="Lesson step"></select>
          <div class="ha-marks">
            <button type="button" class="ha-mark">Mark time</button>
            <button type="button" class="ha-jump">Go to mark</button>
            <button type="button" class="ha-clear">Clear mark</button>
          </div>
          <p class="ha-status" role="status"></p>
        </details>
      </div>
      <p class="ha-privacy">Playback is silent. Your files stay on this device. Leaving the lesson clears your videos and marks.</p>`;
    container.replaceChildren(root);
    const find = selector => root.querySelector(selector);
    const details = root.closest('details'), stage = find('.ha-stage'), slider = find('.ha-seek');
    const play = find('.ha-play'), rate = find('.ha-rate'), mirror = find('input[type=checkbox]');
    const pick = find('.ha-step'), mark = find('.ha-mark'), jump = find('.ha-jump'), clear = find('.ha-clear');
    const modes = find('.ha-modes');
    const bundled = footage[id];
    const marks = steps.map((_, i) => bundled?.marks?.[i]);
    let current = 0, duration = 0, position = 0, frame, playing = false, generation = 0;
    let visible = [], opened = false;
    steps.forEach((step, i) => {
      const option = document.createElement('option');
      option.textContent = (i + 1) + '. ' + (step.title || step.beats?.[0] || 'Step ' + (i + 1));
      pick.append(option);
    });
    const angles = ['Overhead','Spectator'].map(title => {
      const source = document.createElement('div');
      source.innerHTML = '<label><span>Add ' + title.toLowerCase() + '</span><input type="file" accept="video/*" aria-label="Choose ' + title.toLowerCase() + ' video"></label><button type="button" hidden aria-label="Remove ' + title.toLowerCase() + ' video">×</button>';
      find('.ha-files').append(source);
      const figure = document.createElement('figure');
      figure.hidden = true;
      figure.innerHTML = '<figcaption>' + title + '</figcaption>';
      stage.append(figure);
      const label = document.createElement('label');
      label.innerHTML = title + '<input type="number" inputmode="decimal" min="0" step=".05" value="0">';
      find('.ha-starts').append(label);
      const offset = label.querySelector('input'), file = source.querySelector('input');
      const angle = {figure, label, offset, source, title, start: 0};
      file.onchange = () => {
        const chosen = file.files[0];
        if (!chosen) return;
        load(angle, URL.createObjectURL(chosen), 0, true);
        file.value = '';
      };
      source.querySelector('button').onclick = () => {
        stop();
        release(angle);
        layout();
        file.focus();
      };
      offset.oninput = () => {
        if (!offset.validity.rangeOverflow && offset.valueAsNumber >= 0) {
          stop();
          angle.start = offset.valueAsNumber;
          duration = overlap(ready());
          slider.max = duration;
          seek(0);
          updateMark();
        }
      };
      offset.onchange = () => { offset.value = angle.start; };
      return angle;
    });
    const ready = () => angles.filter(a => a.ready);

    function release(a) {
      if (!a.video) return;
      const video = a.video;
      video.onloadedmetadata = video.onerror = video.onended = null;
      video.pause();
      video.removeAttribute('src');
      video.load();
      video.remove();
      if (a.url) URL.revokeObjectURL(a.url);
      a.ready = false;
      a.video = a.url = null;
      a.source.querySelector('button').hidden = true;
      a.source.querySelector('span').textContent = 'Add ' + a.title.toLowerCase();
    }
    function load(a, src, start, local) {
      stop();
      release(a);
      find('.ha-error').textContent = '';
      const video = a.video = document.createElement('video');
      video.muted = video.playsInline = video.disablePictureInPicture = true;
      video.preload = 'auto';
      if (local) a.url = src;
      a.figure.append(video);
      const caption = a.source.querySelector('span');
      caption.textContent = 'Loading ' + a.title.toLowerCase() + '…';
      a.source.querySelector('button').hidden = false;
      video.onerror = () => {
        if (a.video !== video) return;
        stop();
        release(a);
        layout();
        find('.ha-error').textContent = 'Could not play the ' + a.title.toLowerCase() + ' video. Try a saved MP4 or WebM with a fixed duration.';
      };
      video.onloadedmetadata = () => {
        if (a.video !== video) return;
        if (!video.videoWidth || !Number.isFinite(video.duration) || video.duration <= 0) return video.onerror();
        a.ready = true;
        video.playbackRate = Number(rate.value);
        caption.textContent = 'Change ' + a.title.toLowerCase();
        a.offset.max = Math.max(0, video.duration - 0.01);
        a.start = Math.min(Math.max(0, start || 0), Number(a.offset.max));
        a.offset.value = a.start;
        layout();
      };
      video.onended = () => { if (playing && visible.includes(a)) stop(); };
      video.src = src;
      layout();
    }
    function layout() {
      stop();
      const all = ready();
      find('.ha-player').hidden = !all.length;
      find('.ha-intro').hidden = !!all.length;
      modes.hidden = all.length < 2;
      for (const a of angles) a.label.hidden = !a.ready;
      duration = overlap(all);
      slider.max = duration;
      if (!all.length) {
        visible = [];
        position = 0;
        return;
      }
      show(all);
      if (validMark(marks[current], duration)) seek(marks[current]);
      updateMark();
    }
    function show(list) {
      const resume = playing;
      stop();
      visible = list;
      angles.forEach(a => { a.figure.hidden = !visible.includes(a); });
      [...modes.children].forEach((el, i) => el.setAttribute('aria-pressed', String(i === (list.length === 2 ? 2 : angles.indexOf(list[0])))));
      seek(position);
      if (resume) start();
    }
    [...modes.children].forEach((el, i) => {
      el.onclick = () => show(i === 2 ? ready() : [angles[i]]);
    });
    function readout(t) {
      position = t;
      slider.value = t;
      find('.ha-time').textContent = stamp(t) + ' / ' + stamp(duration);
    }
    function seek(t) {
      const target = Math.min(duration, Math.max(0, t));
      for (const a of ready()) a.video.currentTime = a.start + target;
      readout(target);
    }
    function stop() {
      generation++;
      playing = false;
      cancelAnimationFrame(frame);
      for (const a of ready()) a.video.pause();
      play.textContent = 'Play';
    }
    function advance() {
      if (!playing) return;
      const t = follow(visible[0], visible[1], duration);
      readout(t);
      if (t >= duration) stop();
      else frame = requestAnimationFrame(advance);
    }
    async function start() {
      pause?.();
      if (position >= duration - 0.01 || visible.some(a => a.video.ended)) seek(0);
      const token = ++generation;
      playing = true;
      play.textContent = 'Pause';
      try {
        await Promise.all(visible.map(a => a.video.play()));
        if (token === generation) advance();
      } catch {
        if (token !== generation) return;
        stop();
        find('.ha-error').textContent = 'Playback stopped. Check both files or select a single view.';
      }
    }
    play.onclick = () => playing ? stop() : start();
    slider.oninput = () => { stop(); seek(Number(slider.value)); };
    rate.onchange = () => ready().forEach(a => { a.video.playbackRate = Number(rate.value); });
    mirror.onchange = () => {
      stage.classList.toggle('ha-mirror', mirror.checked);
      find('.ha-note').hidden = !mirror.checked;
    };
    function updateMark() {
      const t = marks[current];
      const valid = validMark(t, duration);
      jump.disabled = !valid;
      clear.disabled = t == null;
      mark.textContent = t == null ? 'Mark time' : 'Replace mark';
      find('.ha-status').textContent = valid ? 'Step ' + (current + 1) + ' at ' + stamp(t) :
        t == null ? '' : 'This mark is beyond the shared clip length.';
    }
    function sync(i) {
      if (current === i || !steps[i]) return;
      current = pick.selectedIndex = i;
      if (!visible.length) return;
      stop();
      if (validMark(marks[i], duration)) seek(marks[i]);
      updateMark();
    }
    pick.onchange = () => {
      sync(pick.selectedIndex);
      go(current);
    };
    mark.onclick = () => { stop(); marks[current] = position; updateMark(); };
    clear.onclick = () => { marks[current] = undefined; updateMark(); };
    jump.onclick = () => { stop(); seek(marks[current]); };
    function toggle() {
      if (details && !details.open) return stop();
      if (opened || !bundled) return;
      opened = true;
      for (const a of angles) {
        const def = bundled[a.title.toLowerCase()];
        if (def?.src) load(a, def.src, def.start);
      }
    }
    function visibility() { if (document.hidden) stop(); }
    details?.addEventListener('toggle', toggle);
    document.addEventListener('visibilitychange', visibility);
    toggle();
    return {
      sync,
      destroy() {
        stop();
        details?.removeEventListener('toggle', toggle);
        document.removeEventListener('visibilitychange', visibility);
        angles.forEach(release);
        root.remove();
      }
    };
  }
  const api = {mount};
  if (typeof window !== 'undefined') window.Hands = api;
  if (typeof module !== 'undefined') module.exports = {stamp, overlap, validMark, follow};
})();
