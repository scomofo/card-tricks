/* Practise from a point inside the lesson, using its own steps and table. */
(() => {
  'use strict';

  function shuffle(list, random) {
    for (let i = list.length - 1; i > 0; --i) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  // A beat may repeat across several steps ("the deal", for example).
  // Prefer the author's title, then a complete phrase from the caption.
  function moveName(step) {
    if (step.title) return step.title.replace(/^Beat \d+ · /, '');
    const text = step.caption.replace(/<\/?[bi]>/g, '')
      .replace(/^Rung \d+ — /, '').replace(/ \(No\. \d+\)/g, '').trim();
    let phrase = text.match(/^.{14,}?[.!?][”"]?(?=\s|$)/)?.[0] || text;
    if (phrase.length > 104) phrase = phrase.replace(/^(.{28,}?)(?: — | \(Exposed).*$/, '$1');
    return phrase.replace(/\.$/, '').replace(/^'([^']+)$/, '$1').replace(/^./, c => c.toUpperCase());
  }

  function prompts(steps, random = Math.random) {
    const moves = steps.map(moveName);
    const indices = steps.map((_, i) => i);
    let unseen = [], last;
    return function next() {
      if (!unseen.length) {
        unseen = shuffle(indices.slice(0, -1), random);
        if (unseen.at(-1) === last) unseen.unshift(unseen.pop());
      }
      const cue = unseen.pop();
      last = cue;
      const answer = indices.slice(cue + 1, cue + 3);
      const other = indices.filter(i => i !== cue && !answer.includes(i));
      const pool = answer.concat(shuffle(other, random).slice(0, 3 - answer.length));
      return {cue, answer, options: shuffle(pool, random), moves};
    };
  }

  function mount(container, id, {title, record, progress, study, perform, dealPips}) {
    function node(parent, tag, cls, text) {
      const el = document.createElement(tag);
      el.className = cls;
      if (text) el.textContent = text;
      parent.append(el);
      return el;
    }
    function button(parent, cls, text, action) {
      const el = node(parent, 'button', cls, text);
      el.type = 'button';
      el.onclick = action;
      return el;
    }

    container.replaceChildren();
    const root = node(container, 'section', 'rc');
    root.setAttribute('aria-label', title + ' practice');
    const layout = node(root, 'div', 'rc-layout');
    const figure = node(layout, 'figure', 'rc-table');
    const felt = node(figure, 'div', 'felt');
    const surface = node(felt, 'div', 'animplayer');
    surface.setAttribute('data-anim', id);
    const player = window.mountAnimPlayer(surface);
    const steps = player.anim.steps;
    const next = prompts(steps);
    const reduced = surface.classList.contains('noanim');
    player.setView('exposed');
    player.setSpeed(.75);

    const caption = node(figure, 'figcaption', 'rc-caption');
    const rail = node(caption, 'div', 'rc-rail');
    const step = node(rail, 'strong', 'rc-number');
    const track = node(rail, 'div', 'rc-track');
    track.setAttribute('aria-hidden', 'true');
    const marks = steps.map(() => node(track, 'i', ''));
    const replay = button(rail, 'rc-replay', 'Replay', () => show(player.i, true));
    const text = node(caption, 'p', 'rc-text');
    text.setAttribute('aria-live', 'polite');
    const panel = node(layout, 'div', 'rc-panel');
    let disposed = false;

    function show(i, animate) {
      surface.classList.toggle('noanim', !animate || reduced);
      player.goto(i);
      dealPips?.(player.stage);
      step.textContent = 'Step ' + (i + 1) + ' of ' + steps.length;
      marks.forEach((mark, index) => mark.classList.toggle('rc-past', index <= i));
      text.innerHTML = steps[i].caption;
      replay.hidden = i === 0;
      replay.setAttribute('aria-label', 'Replay step ' + (i + 1));
      if (animate && root.getBoundingClientRect().top < 0) root.scrollIntoView({block:'start'});
    }

    function heading(label, focus) {
      panel.replaceChildren();
      const h = node(panel, 'h2', '', label);
      h.tabIndex = -1;
      if (focus) {
        h.focus({preventScroll:true});
        if (root.getBoundingClientRect().top < 0) root.scrollIntoView({block:'start'});
      }
    }

    function ask() {
      if (disposed) return;
      const {cue, answer, options, moves} = next();
      const picks = [];
      const pair = answer.length === 2;
      let submitted = false;
      show(cue, false);
      heading('What comes next?', !!panel.firstChild);
      const hint = node(panel, 'p', 'rc-hint');
      hint.setAttribute('role', 'status');
      const list = node(panel, 'div', 'rc-list');
      list.setAttribute('role', 'group');
      list.setAttribute('aria-label', pair ? 'Choose two steps in lesson order' : 'Choose the final step');
      const rows = options.map(index => {
        const option = button(list, 'rc-move', '', () => {
          const position = picks.indexOf(index);
          if (position >= 0) picks.splice(position, 1);
          else if (picks.length < answer.length) picks.push(index);
          else if (!pair) picks[0] = index;
          update();
        });
        const rank = node(option, 'span', 'rc-mark');
        node(option, 'span', 'rc-name', moves[index]);
        return {option, rank, index};
      });

      const actions = node(panel, 'div', 'rc-actions');
      const submit = button(actions, 'rc-primary', pair ? 'Check order' : 'Check move', () => {
        if (disposed || submitted || picks.length !== answer.length) return;
        submitted = true;
        const missed = answer.findIndex((index, i) => picks[i] !== index);
        const ok = missed === -1;
        const target = ok ? answer[0] : answer[missed];
        record('drill', ok, 'Step ' + (target + 1) + '. ' + moves[target]);
        if (disposed) return;
        const result = ok ? (pair ? 'Both moves in order.' : 'That’s the finish.') :
          (picks[missed] > target ? 'That comes later.' : 'That came earlier.');
        heading(result, true);
        const note = ok ? 'Replay the sequence, then try it from memory with your deck.' :
          (missed === 1 ? 'Your first move was right. ' : '') +
          'You chose step ' + (picks[missed] + 1) + '. Replay step ' + (target + 1) + ' to see what follows.';
        node(panel, 'p', 'rc-hint', note);
        const review = node(panel, 'div', 'rc-list');
        const links = answer.map(index => {
          const el = button(review, 'rc-move rc-watch', '', () => watch(index));
          node(el, 'span', 'rc-mark', String(index + 1));
          node(el, 'span', 'rc-name', moves[index]);
          el.setAttribute('aria-label', 'Replay step ' + (index + 1) + '. ' + moves[index]);
          return el;
        });
        function watch(index) {
          links.forEach((el, i) => el.setAttribute('aria-pressed', String(answer[i] === index)));
          show(index, true);
        }
        const row = node(panel, 'div', 'rc-actions');
        button(row, 'rc-primary', 'Try with a deck', perform);
        button(row, 'rc-secondary', 'Another cue', ask);
        button(row, 'rc-link', 'Study', study);
        const stats = progress();
        if (stats.drills > 1) {
          node(panel, 'p', 'rc-score', stats.correctDrills + ' of ' + stats.drills + ' correct in this lesson');
        }
        watch(target);
      });
      button(actions, 'rc-link', 'Study', study);

      function update() {
        submit.disabled = picks.length !== answer.length;
        hint.textContent = !pair ? 'Choose the final step.' :
          ['Pick the next two steps in order.', 'Now pick the second step.', 'Select a numbered step to change it.'][picks.length];
        for (const {option, rank, index} of rows) {
          const n = picks.indexOf(index);
          option.setAttribute('aria-pressed', String(n >= 0));
          rank.textContent = n < 0 ? '' : pair ? String(n + 1) : '✓';
          option.disabled = pair && n < 0 && picks.length === 2;
        }
      }
      update();
    }

    ask();
    return () => {
      disposed = true;
      player.reset();
      root.remove();
    };
  }

  if (typeof window !== 'undefined') window.Recall = {mount};
  if (typeof module !== 'undefined') module.exports = {prompts};
})();
