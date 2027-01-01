// A mode prefixes a normal lesson URL, so changing modes never loses the path.
const School = (() => {
  'use strict';
  const byId = (id) => document.getElementById(id);
  const name = (id) => byId(id).querySelector('h3').textContent.trim();
  const modes = ['watch', 'learn', 'practise', 'perform'];
  const first = ['t1', 't206', 't65', 't4', 't10'];
  const due = (p) => p.due && p.due <= Date.now();
  const date = (n) => new Date(n).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const lessonUrl = ({ prefix, id }, mode) => '#' + (mode === 'learn' ? '' : mode + '/') + prefix.slice(1) + id;
  const link = (href, text, cls = '') => {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = text;
    a.className = cls;
    return a;
  };
  function modeFor(id) {
    const p = SchoolProgress.get(id);
    if (p.retrySource === 'simulator') return 'simulate';
    if (p.retry === 'perform' || (p.retry === 'rep' && !['t206', 't65', 't4'].includes(id))) return 'perform';
    if (p.retry) return 'practise';
    if (p.cleanRuns || p.correctDrills || p.cleanReps) return 'perform';
    if (p.attempts) return 'practise';
    return id === 't1' ? 'watch' : 'learn';
  }
  function status(p) {
    if (p.weak) return 'Try again';
    if (due(p)) return 'Review today';
    return p.due ? p.stage + ' · Review ' + date(p.due) : p.stage;
  }
  function queue() {
    const learned = syllabus.ids.filter((id) => byId(id).querySelector('.learned input').checked);
    return SchoolProgress.daily(syllabus.ids, learned);
  }

  // Freeze the order only while traversing a session, so completing a step
  // cannot move the Next button to a different lesson midway through it.
  function session(fresh = false) {
    if (!fresh && syllabus.paths.has('daily')) return syllabus.paths.get('daily');
    let ids;
    try {
      const saved = JSON.parse(sessionStorage.getItem('sleight-school-daily'));
      if (
        !fresh &&
        Array.isArray(saved) &&
        saved.length === 5 &&
        new Set(saved).size === 5 &&
        saved.every((id) => syllabus.ids.includes(id))
      )
        ids = saved;
    } catch {}
    ids = ids || queue();
    try {
      sessionStorage.setItem('sleight-school-daily', JSON.stringify(ids));
    } catch {}
    const group = { id: 'daily', title: 'Today’s 5', ids };
    syllabus.paths.set('daily', group);
    return group;
  }
  function parse(raw) {
    if (!raw) {
      raw =
        Object.keys(SchoolProgress.snapshot()).length || document.querySelector('article .learned input:checked')
          ? 'today'
          : 'watch/first-set/t1';
    }
    if (raw === 'daily') raw = 'today';
    const parts = raw.split('/');
    const mode = modes.includes(parts[0]) || parts[0] === 'simulate' ? parts.shift() : 'learn';
    if (parts[0] === 'daily') session();
    const key = parts.join('/');
    return { key, mode, route: syllabus.locate(key) };
  }
  function phase(mode) {
    for (const m of modes) {
      const a = byId(m + 'Link');
      if (m === mode) a.setAttribute('aria-current', 'step');
      else a.removeAttribute('aria-current');
    }
  }
  function navigation(route, mode, restart) {
    const back = byId('courseBack');
    back.href = route.group ? '#' + route.group.id : '#library';
    back.textContent = route.group
      ? route.group.title + ' · ' + (route.index + 1) + '/' + route.group.ids.length
      : 'All lessons';
    for (const m of modes) byId(m + 'Link').href = lessonUrl(route, m);
    document.querySelectorAll('.return').forEach((a) => (a.href = lessonUrl(route, mode)));
    byId('courseRestart').onclick = restart;
    byId('revealLesson').href = lessonUrl(route, 'learn');
    phase(mode === 'simulate' ? 'perform' : mode);
  }
  function exercise(route, mode, dealPips, resume) {
    const { id, group, prefix, next } = route;
    const el = byId('exercise');
    const spectator = id === 't1' && mode === 'watch';
    const heading = byId('trainingTitle');
    heading.textContent = spectator
      ? 'Ten-card mystery'
      : mode === 'perform' || mode === 'simulate'
        ? 'Rehearsal · Lesson ' + id.slice(1)
        : name(id);
    heading.classList.toggle('visually-hidden', spectator);
    document.title = heading.textContent + ' · Sleight School';
    function open(m) {
      location.hash = lessonUrl(route, m);
    }
    const options = {
      title: name(id),
      dealPips,
      phase,
      resume,
      simulate: mode === 'simulate',
      record: (...args) => SchoolProgress.record(id, ...args),
      progress: () => SchoolProgress.get(id),
      study: () => open('learn'),
      perform: () => open('perform'),
      practise: () => open('practise'),
      next: () => {
        if (!next) location.hash = group && group.id !== 'daily' ? group.id : 'today';
        else location.hash = lessonUrl({ id: next, prefix }, group?.id === 'daily' ? modeFor(next) : 'learn');
      }
    };
    if (mode === 'perform' || options.simulate) return Rehearsal.mount(el, id, options);
    if (mode === 'practise' && options.progress().retry === 'check' && ANIMS[id].check)
      return Recall.mountCheck(el, id, options);
    if (id === 't1') return KeyCard.mount(el, options, !spectator);
    return (first.includes(id) ? SchoolDrills : Recall).mount(el, id, options);
  }
  function plan(route) {
    const panel = byId('lessonPlan');
    const p = SchoolProgress.get(route.id);
    panel.innerHTML = '<div><strong></strong><div class="subgoal"></div></div>';
    const label = panel.querySelector('strong'),
      desc = panel.querySelector('.subgoal');
    label.textContent = p.attempts ? status(p) : 'Your next step';
    if (p.weak && p.mistake) desc.textContent = p.mistake;
    else if (p.runs) desc.textContent = p.cleanRuns + ' of ' + p.runs + ' clean performances with a deck';
    else if (first.includes(route.id))
      desc.textContent = 'Try the interactive drill, then repeat it with your deck.';
    else desc.textContent = 'Recall the moves in order, then try the sequence without cues.';
    const prep = SchoolProgress.prereqs(route.id).filter(
      (id) => !SchoolProgress.get(id).cleanRuns && !byId(id).querySelector('.learned input').checked
    );
    if (prep.length) {
      const row = document.createElement('div');
      row.className = 'preparation';
      row.append('Helpful first  ');
      for (const id of prep.slice(-2)) {
        if (row.childElementCount) row.append(' · ');
        row.append(link('#' + id, name(id)));
      }
      panel.firstChild.append(row);
    }
    const action = modeFor(route.id);
    const mode = ['perform', 'simulate'].includes(action) ? action : 'practise';
    const labelFor = {
      simulate: 'Retry with a spectator',
      perform: 'Perform from memory',
      practise: p.retryStep ? 'Retry step ' + p.retryStep : p.retry ? 'Try again' : 'Start practice'
    };
    panel.append(link(lessonUrl(route, mode), labelFor[mode], 'school-btn'));
  }

  function today() {
    const root = byId('today');
    const { ids } = session(true);
    const history = Object.values(SchoolProgress.snapshot());
    const total = history.filter((p) => p.cleanRuns).length;
    const retained = history.filter((p) => p.reviews).length;
    const dueCount = history.filter(due).length;
    const id = ids[0],
      p = SchoolProgress.get(id);
    const path = (n) => lessonUrl({ prefix: '#daily/', id: n }, modeFor(n));
    document.title = 'Today · Sleight School';
    root.innerHTML = `
      <div class="day-head"><h1 id="todayHeading">Today’s practice</h1><p></p></div>
      <section class="day-feature">
        <div><small></small><h2></h2><p></p></div>
        <div class="day-art" aria-hidden="true"><i></i><i></i><i></i></div>
      </section>
      <div class="day-columns">
        <section><h2>Today’s 5</h2><p>Reviews and retries come first. Then try a new skill.</p><ol></ol></section>
        <section><h2>Your first show</h2><p>Three tricks in five minutes with one deck.</p>
          <ol class="skill-path"></ol>
          <a class="day-set" href="#five-minute-set">See the setup and running order →</a>
        </section>
      </div>
      <div class="day-paths">
        <a href="#skills">Explore skills</a>
        <a href="#simulate/t1">Virtual spectator</a>
        <a href="#profile">Goals &amp; history</a>
        <a href="#start-here-path">Beginner path</a>
        <a href="#first-set">First five lessons</a>
        <a href="#practice-tracker">Practice milestones</a>
        <a href="#library">All 250 lessons</a>
      </div>`;
    root.querySelector('.day-head p').textContent =
      total + ' performed  ·  ' + retained + ' retained  ·  ' + dueCount + ' due';
    const feature = root.querySelector('.day-feature');
    const mode = modeFor(id);
    feature.querySelector('small').textContent = p.weak ? 'Try again' : due(p) ? 'Due for review' : 'Up next';
    feature.querySelector('h2').textContent = mode === 'watch' ? 'Pick a card.' : name(id);
    feature.querySelector('p').textContent =
      p.weak && p.mistake
        ? p.mistake
        : mode === 'perform'
          ? 'Put the instructions away. Try a clean run from memory with your deck.'
          : mode === 'watch'
            ? 'Choose one of ten cards. Then learn to find someone else’s.'
            : byId(id).querySelector('.lede').textContent;
    feature.firstElementChild.append(
      link(
        path(id),
        {
          watch: 'See the trick',
          learn: 'Start lesson',
          practise: 'Try the drill',
          perform: 'Perform now',
          simulate: 'Retry with a spectator'
        }[mode] + '  →',
        'school-btn'
      )
    );
    feature.querySelector('.day-art i:last-child').innerHTML = SchoolCards.face(1, 0);
    const lists = root.querySelectorAll('ol');
    function item(list, id, index, url, detail) {
      const entry = document.createElement('li');
      const a = link(url, '');
      a.innerHTML = '<span></span><div><b></b><small></small></div><i aria-hidden="true">›</i>';
      const state = SchoolProgress.get(id);
      a.querySelector('span').textContent = state.cleanRuns ? '✓' : index + 1;
      a.querySelector('b').textContent = name(id);
      a.querySelector('small').textContent = detail;
      a.classList.toggle('finished', !!state.cleanRuns);
      entry.append(a);
      list.append(entry);
    }
    ids.forEach((id, i) => item(lists[0], id, i, path(id), status(SchoolProgress.get(id))));
    const goals = [
      'Opener · Find a chosen card',
      'Middle · Let the spectator deal',
      'Finale · Spell all thirteen ranks'
    ];
    syllabus.paths
      .get('five-minute-set')
      .ids.forEach((id, i) =>
        item(lists[1], id, i, lessonUrl({ id, prefix: '#five-minute-set/' }, modeFor(id)), goals[i])
      );
  }
  return { navigation, parse, exercise, plan, today, queue, phase, status, lessonUrl, modeFor };
})();
