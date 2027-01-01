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

  // Links to the publishers’ tutorial pages. Their videos are never loaded in
  // the local player and may use different handling from the lesson.
  const instructor = {
    t1: ['how-to-deal-cards-like-a-professional-dealer', 'Dealing technique', 'Watch the rhythm of a single deal. In this lesson, stop on the key and leave the next card face down.'],
    t3: ['hindu-shuffle-force', 'Hindu Shuffle Force', 'Watch which packet keeps the bottom card as the other hand strips cards.'],
    t4: ['beginner-double-lift', 'Beginner Double Lift', 'Watch the far corners. Compare the speed of the turnover with an ordinary single card.'],
    t8: ['elmsley-count', 'Elmsley Count', 'Watch the rhythm of the second count. It should look like the first.'],
    t10: ['card-trick-tutorial-21-card-trick', '21-Card Trick', 'Follow the chosen column as the piles come together.', 'Card Tricks Revealed'],
    t12: ['ambitious-card-routine', 'Ambitious Card', 'Look for the pause after each rise. Give the spectator time to register the card.'],
    t18: ['card-tricks-twisting-the-aces-performance-tutorial', 'Twisting the Aces', 'Compare the pace of each count as a different ace turns over.'],
    t21: ['charlier-cut', 'Charlier Cut', 'Watch the index finger lift the lower packet past the upper one.'],
    t25: ['card-to-pocket-tutorial', 'Card to Pocket with Jay Jay', 'Follow the hand going to the pocket. Notice how relaxed the fingers look.'],
    t34: ['thumb-fan', 'Thumb Fan', 'Look at the pivot point and the spacing between the outer corners.'],
    t35: ['the-dribble', 'Card Dribble', 'Listen for an even rhythm as the cards fall.'],
    t36: ['card-spring', 'Card Spring', 'Compare the height of the two hands and watch the catch.'],
    t49: ['ribbon-spread', 'Ribbon Spread and Flip', 'Watch the pressure at the start of the spread and the spacing at the finish.'],
    t65: ['how-to-hold-a-good-pinky-break', 'Holding a Pinky Break', 'Look at the front edge of the deck as the little finger catches the rear corner.', 'Card Tricks Revealed'],
    t66: ['swing-cut', 'Swing Cut', 'Follow the upper packet as the index finger pivots it out.'],
    t89: ['one-handed-top-palm', 'One-Handed Top Palm', 'Watch the outer corner rise while the rest of the deck stays square.'],
    t147: ['the-classic-pass', 'Classic Pass', 'Watch for the instant the two packets clear one another.'],
    t187: ['card-under-box', 'Card Under Box', 'Notice where you look when the magician reaches for the box.'],
    t195: ['overhand-shuffle', 'Overhand Shuffle', 'Watch how lightly the receiving thumb takes each small packet.'],
    t196: ['tabled-card-riffle-shuffle-tutorial', 'Tabled Riffle Shuffle', 'Compare the release of the two thumbs as the packets interlace.'],
    t197: ['hindu-shuffle', 'Hindu Shuffle', 'Follow the upper cards as the receiving hand strips a small packet.'],
    t206: ['mechanics-grip-tutorial', 'Mechanic’s Grip', 'Compare the index finger at the far edge with the fingers along the side.', 'Card Tricks Revealed']
  };

  function reference(id) {
    if (!Object.hasOwn(instructor, id)) return null;
    const [slug, title, cue, publisher = '52Kards'] = instructor[id];
    const href = publisher === '52Kards' ? 'https://shop.52kards.com/blogs/tutorials/' + slug :
      'https://www.cardtricksrevealed.com/products/' + slug + '/';
    return {href, title, cue, publisher};
  }

  // Focus is a point in the displayed image. Constrain the crop so moving it
  // to any edge never reveals the blank space outside the recording.
  function crop(zoom, x = .5, y = .5) {
    const z = Math.min(4, Math.max(1, zoom));
    const edge = .5 / z;
    const bound = n => Math.min(1-edge, Math.max(edge, n));
    return {zoom:z, x:bound(x), y:bound(y)};
  }

  function pan(view, dx, dy, zoom = view.zoom) {
    return crop(zoom, view.x + dx / view.zoom, view.y + dy / view.zoom);
  }

  function closeup(figure, title) {
    const frame = figure.querySelector('.ha-window');
    const image = figure.querySelector('.ha-image');
    const slider = figure.querySelector('.ha-zoom');
    const reset = figure.querySelector('.ha-reset');
    const readout = figure.querySelector('output');
    let view = crop(1), drag;
    function set(next) {
      view = next;
      const {zoom, x, y} = view;
      image.style.transform = 'translate(' + (0.5-x)*zoom*100 + '%, ' + (0.5-y)*zoom*100 + '%) scale(' + zoom + ')';
      frame.classList.toggle('ha-enlarged', zoom > 1);
      frame.setAttribute('aria-label', title + ' video, ' + zoom + '×. Focus ' +
        Math.round(x*100) + '% across, ' + Math.round(y*100) + '% down.');
      slider.value = zoom;
      slider.setAttribute('aria-valuetext', zoom + ' times');
      readout.textContent = zoom + '×';
      reset.disabled = zoom === 1;
    }
    slider.oninput = () => set(crop(slider.valueAsNumber, view.x, view.y));
    reset.onclick = () => { set(crop(1)); slider.focus({preventScroll:true}); };
    frame.onkeydown = event => {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      const move = {ArrowLeft:[-.1,0], ArrowRight:[.1,0], ArrowUp:[0,-.1], ArrowDown:[0,.1]}[event.key];
      if (move) set(pan(view, ...move));
      else if (event.key === 'Home') set(crop(1));
      else if (event.key === 'Enter') set(crop(view.zoom === 1 ? 2 : 1));
      else if (['+', '=', '-'].includes(event.key)) {
        set(crop(view.zoom + (event.key === '-' ? -.25 : .25), view.x, view.y));
      } else return;
      event.preventDefault();
      event.stopPropagation();
    };
    frame.onpointerdown = e => {
      if (!e.isPrimary || e.button !== 0) return;
      frame.setPointerCapture(e.pointerId);
      drag = {view, x:e.clientX, y:e.clientY, rect:frame.getBoundingClientRect(), moved:false};
    };
    frame.onpointermove = e => {
      if (!drag || !e.isPrimary) return;
      const dx = drag.x - e.clientX, dy = drag.y - e.clientY;
      if (!drag.moved && Math.hypot(dx,dy) < 5) return;
      drag.moved = true;
      set(pan(drag.view, dx/drag.rect.width, dy/drag.rect.height));
    };
    frame.onpointerup = e => {
      if (!drag || !e.isPrimary) return;
      if (!drag.moved) {
        const {left,top,width,height} = drag.rect;
        set(pan(view, (e.clientX-left)/width-.5, (e.clientY-top)/height-.5, Math.max(2,view.zoom)));
      }
      drag = null;
    };
    frame.onlostpointercapture = () => { drag = null; };
    set(view);
    return {
      image,
      fit(video) {
        const ratio = video.videoWidth / video.videoHeight;
        frame.style.aspectRatio = ratio;
        frame.style.width = 'min(100%, ' + ratio * 360 + 'px)';
        set(crop(1));
      },
      mirror() { set(crop(view.zoom, 1 - view.x, view.y)); }
    };
  }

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
      <p class="ha-intro">Add a recording from above or from the spectator’s seat. For side-by-side playback, choose two angles of the same take.</p>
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
        <p class="ha-help" id="ha-help">Tap a detail to zoom in. Drag to pan. On a focused video, use + or − to zoom, arrow keys to pan and Home to reset.</p>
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
      <p class="ha-privacy">Your recordings play silently and stay on this device. Leaving the lesson clears your videos and marks.</p>`;
    const guide = reference(id);
    if (guide) {
      const intro = document.createElement('div');
      const arrow = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 13 13 3M4 3h9v9"/></svg>';
      intro.className = 'ha-instructor';
      intro.innerHTML = `
        <a href="${guide.href}" target="_blank" rel="noopener noreferrer">
          <svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
            <circle cx="18" cy="18" r="18" fill="currentColor"/>
            <path d="M14 10.5 26 18 14 25.5Z" fill="#fffef8"/>
          </svg>
          <span><small>${id === 't1' ? 'Related demo' : 'Instructor demo'} · ${guide.publisher}</small>
            <strong>${guide.title} ${arrow}</strong><span class="visually-hidden"> (opens in a new tab)</span></span>
        </a>
        <p>${guide.cue}</p>`;
      if (id === 't1') {
        intro.insertAdjacentHTML('beforeend', `
          <a class="ha-reading" href="https://www.vanishingincmagic.com/learn-card-tricks/five-easy-card-tricks/#do-as-i-do"
             target="_blank" rel="noopener noreferrer">Read a key card variation at Vanishing Inc. ${arrow}
             <span class="visually-hidden"> (opens in a new tab)</span></a>`);
      }
      const local = document.createElement('strong');
      local.className = 'ha-local';
      local.textContent = 'Compare hand angles';
      root.prepend(intro,local);
    }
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
      figure.innerHTML = `
        <figcaption>${title}</figcaption>
        <div class="ha-window" tabindex="0" role="group" aria-describedby="ha-help">
          <div class="ha-image"></div>
        </div>
        <div class="ha-closeup">
          <output aria-hidden="true"></output>
          <input class="ha-zoom" type="range" aria-label="${title} zoom" min="1" max="4" step=".25" value="1">
          <button type="button" class="ha-reset" aria-label="Reset ${title.toLowerCase()} view" title="Reset zoom">
            <svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
              <path d="M4 6a7 7 0 1 1-.7 7M4 2v4h4"/>
            </svg>
          </button>
        </div>`;
      stage.append(figure);
      const label = document.createElement('label');
      label.innerHTML = title + '<input type="number" inputmode="decimal" min="0" step=".05" value="0">';
      find('.ha-starts').append(label);
      const offset = label.querySelector('input'), file = source.querySelector('input');
      const angle = {figure, label, offset, source, title, start: 0, lens:closeup(figure, title)};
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
      a.lens.image.append(video);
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
        if (!video.videoWidth || !video.videoHeight || !Number.isFinite(video.duration) || video.duration <= 0) return video.onerror();
        a.lens.fit(video);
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
      for (const a of ready()) a.lens.mirror();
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
  const api = {mount, hasInstructor:id => !!reference(id)};
  if (typeof window !== 'undefined') window.Hands = api;
  if (typeof module !== 'undefined') module.exports = {stamp, overlap, validMark, follow, crop, pan, reference};
})();
