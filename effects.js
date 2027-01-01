// Cosmetic feedback only. Nothing here advances the player or changes the deal.
(() => {
  'use strict';

  const files = {deal: 'assets/deal.wav', shuffle: 'assets/shuffle.wav', reveal: 'assets/reveal.wav'};
  const key = 'sleight-school-effects-v1';

  function feedback(host) {
    const haptics = typeof host.navigator?.vibrate === 'function';
    const settings = {sound: false, vibration: false};
    try {
      const saved = JSON.parse(host.localStorage.getItem(key));
      settings.sound = saved?.sound === true;
      settings.vibration = haptics && saved?.vibration === true;
    } catch { /* Private tabs can still opt in for this visit. */ }

    const clips = new Map();
    function sound(kind) {
      if (!settings.sound || !files[kind]) return;
      try {
        let clip = clips.get(kind);
        if (!clip) {
          clip = new host.Audio(files[kind]);
          clip.volume = kind === 'shuffle' ? 0.65 : 0.8;
          clips.set(kind, clip);
        }
        clip.currentTime = 0;
        clip.play()?.catch(() => {}); // A browser may block playback before the first tap.
      } catch { /* Missing audio support must not interrupt a lesson. */ }
    }
    function tap(kind) {
      if (!settings.vibration || kind === 'shuffle') return;
      try { host.navigator.vibrate(kind === 'reveal' ? 16 : 7); } catch {}
    }
    function silence() {
      for (const clip of clips.values()) clip.pause();
    }
    function set(name, value) {
      if (name !== 'sound' && (name !== 'vibration' || !haptics)) return;
      settings[name] = value;
      try { host.localStorage.setItem(key, JSON.stringify(settings)); } catch {}
      if (name === 'sound') value ? sound('deal') : silence();
      else if (value) tap('deal');
    }
    return {haptics, settings, set, sound, tap, silence};
  }

  function effectFor(step) {
    if (step.climax) return 'reveal';
    const actions = step.actions || [];
    if (actions.some(a => a.t === 'fan' || (a.t === 'spread' && !a.deal))) return 'shuffle';
    if (step.beats?.includes('deal') || actions.some(a => a.deal || a.t === 'flip' || a.t === 'repacket')) return 'deal';
  }

  // The parent card keeps its true position and angle at rest. Translate from
  // the two packet centres, interleave, then let the outer cards travel furthest.
  function spreadFrames(style, i) {
    const dx = 50 - parseFloat(style.left);
    const dy = 50 - parseFloat(style.top);
    const side = i % 2 ? 1 : -1;
    const pose = (x, y, rotation) =>
      'translate(calc(-50% + ' + x + 'cqw),calc(-50% + ' + y + 'cqh)) rotate(' + rotation + ')';
    return [
      {transform: pose(dx + side * 6, dy - 3, side * 7 + 'deg'), easing: 'ease-in-out'},
      {transform: pose(dx, dy, side + 'deg'), offset: 0.36, easing: 'cubic-bezier(.19,.7,.28,1)'},
      {transform: pose(-dx * 0.014, -dy * 0.014, 'var(--tilt)'), offset: 0.9},
      {transform: pose(0, 0, 'var(--tilt)')}
    ];
  }

  function init(host) {
    const doc = host.document;
    const board = feedback(host);
    const media = host.matchMedia('(prefers-reduced-motion: reduce)');
    const menu = doc.getElementById('tableEffects');
    if (menu) {
      menu.setAttribute('role', 'group');
      menu.setAttribute('aria-label', 'Table effects');
      // Keep Tools open when the learner changes both preferences.
      menu.addEventListener('click', event => event.stopPropagation());
      function toggle(name, text) {
        const label = doc.createElement('label');
        const input = doc.createElement('input');
        input.type = 'checkbox';
        input.checked = board.settings[name];
        input.onchange = () => board.set(name, input.checked);
        label.append(text, input);
        menu.append(label);
      }
      toggle('sound', 'Card sounds');
      if (board.haptics) toggle('vibration', 'Tap vibration');
    }

    // Only cancel our own effects. The lesson engine owns its teaching transitions.
    const motions = new Set();
    function stopMotion() {
      for (const animation of motions) animation.cancel();
      motions.clear();
    }
    function animate(el, frames, options) {
      if (media.matches || !el?.animate) return;
      const animation = el.animate(frames, options);
      motions.add(animation);
      animation.onfinish = animation.oncancel = () => motions.delete(animation);
    }
    function fan(container) {
      if (doc.hidden || media.matches) return;
      [...container.children].forEach((el, i) => {
        animate(el, spreadFrames(el.style, i), {duration: 570, delay: i * 27, fill: 'backwards'});
      });
    }
    function cue(kind, card, manual = true) {
      // The automatic deal runs in compressed time with reduced motion.
      if (doc.hidden || (!manual && media.matches)) return;
      board.sound(kind);
      if (manual) board.tap(kind);
      if (media.matches) return;
      // An early selection can interrupt the fan before it has come to rest.
      if (kind === 'deal') {
        for (const motion of motions) {
          if (motion.effect?.target?.parentElement?.id === 'kc-cards') motion.cancel();
        }
      }
      if (!card) return;
      const pivot = card.querySelector('.pivot');
      if (kind === 'deal') {
        // Lift above the packet in flight, then settle against the table.
        animate(pivot || card, [
          {translate:'0 0', scale:'1'},
          {translate:'0 -8%', scale:'1.05', offset:0.38},
          {translate:'0 1%', scale:'1', offset:0.86},
          {translate:'0 0', scale:'1'}
        ], {duration:390, easing:'ease-in-out'});
      }
      if (kind === 'reveal') {
        const face = card.querySelector('.front') || card;
        animate(pivot || card, [
          {translate:'0 0', scale:'1'},
          {translate:'0 -5%', scale:'1.12', offset:0.4},
          {translate:'0 -5%', scale:'1.12', offset:0.56},
          {translate:'0 0', scale:'1'}
        ], {duration:800, easing:'ease-in-out'});
        animate(face, [
          {boxShadow:'0 8px 12px #001b1933'},
          {boxShadow:'0 0 0 2px #fff3bbd9, 0 0 32px #ffe8a590, 0 16px 24px #001b1955', offset:0.45},
          {}
        ], {delay:160, duration:760, easing:'ease-out'});
      }
    }

    function enter() {
      board.silence();
      const page = doc.querySelector('main:not([hidden])');
      animate(page, [{opacity:0.35},{opacity:1}], {duration:200, easing:'ease-out'});
    }

    // The reader also emits playerchange for pause, loop and speed controls.
    // Trigger a sound only when the visible animation reaches a new step.
    const positions = new WeakMap();
    doc.getElementById('projection')?.addEventListener('playerchange', e => {
      const {player} = e.detail;
      const index = player.i;
      const previous = positions.get(player);
      positions.set(player, index);
      if (!index || previous == null || previous === index || doc.hidden || doc.getElementById('reader').hidden ||
          doc.getElementById('narrate')?.getAttribute('aria-pressed') === 'true') return;
      const kind = effectFor(player.anim.steps[index]);
      if (kind) board.sound(kind);
    });
    function suspend() {
      stopMotion();
      board.silence();
    }
    media.addEventListener?.('change', () => { if (media.matches) stopMotion(); });
    doc.addEventListener('visibilitychange', () => { if (doc.hidden) suspend(); });
    host.addEventListener('pagehide', suspend);
    return {cue, fan, enter};
  }

  if (typeof window !== 'undefined' && window.document) window.SchoolEffects = init(window);
  if (typeof module !== 'undefined') module.exports = {init, feedback, effectFor};
})();
