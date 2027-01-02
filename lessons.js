/* One lesson at a time. The articles still own the method, notes and progress. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const paths = {
    person: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2q0-5 8-5t8 5v2',
    tree: 'M9 2h6v6H9zM2 16h6v6H2zm14 0h6v6h-6zM12 8v4M5 16v-4h14v4',
    chat: 'M3 3h18v14H9l-6 4zM8 8h8m-8 4h5',
    book: 'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5Q17 3 12 6v15',
    timer: 'M9 2h6m-3 0v3m6 2 2-2m-8 4v5m8-1a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
    tools: 'M3 8h18v12H3zM8 8V4h8v4M3 13h18m-10-1v2h2v-2Z',
    down: 'M6 9l6 6 6-6', next: 'm9 5 7 7-7 7', prev: 'm15 5-7 7 7 7',
    search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Zm-2 5.5 5 5',
    grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    level: 'M4 20v-4h2v4zM11 20v-9h2v9zM18 20V5h2v15z',
    bookmark: 'M5 4q0-2 2-2h10q2 0 2 2v18l-7-5-7 5Z',
    check: 'm5 12 5 5 9-10',
    eye: 'M2 12Q12-4 22 12 12 28 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
    expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
    shrink: 'M9 3v6H3m12-6v6h6m0 6h-6v6m-6 0v-6H3',
    play: 'M7 4v16l13-8Z', pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
    nextBar: 'M5 5v14l10-7ZM19 5v14', prevBar: 'M19 5v14L9 12ZM5 5v14',
    loop: 'M4 11V8a3 3 0 0 1 3-3h12m-3-3 3 3-3 3m4 5v3a3 3 0 0 1-3 3H5m3 3-3-3 3-3',
    restart: 'M3 4v6h6m-6 0a9 9 0 1 1 1 7',
    slow: 'M4 18a9 9 0 1 1 16 0m-8-4-4-5m5 5a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
    list: 'M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1',
    photo: 'M3 3h18v18H3zM3 17l5-5 4 4 4-6 5 6M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
    notes: 'M12 4H4v16h16v-8M9 15l1-4L19 2l3 3-9 9Z',
    bulb: 'M9 18c0-4-4-4-4-9a7 7 0 1 1 14 0c0 5-4 5-4 9Zm1 3h4m-2-3v-6l-2-2m2 2 2-2',
    target: 'M21 12a9 9 0 1 1-9-9m5 9a5 5 0 1 1-5-5m0 5 9-9m-4-1v5h5',
  };
  function icon(name) {
    return '<svg aria-hidden="true" class="icon" viewBox="0 0 24 24"><path d="' + paths[name] + '"/></svg>';
  }
  document.querySelectorAll('[data-icon]').forEach(el => el.outerHTML = icon(el.dataset.icon));

  const paneButtons = [...document.querySelectorAll('[data-pane]')];
  const title = art => art.querySelector('h3').textContent.trim();
  const pressed = (button, value) => button.setAttribute('aria-pressed', String(value));
  let article, player, lessonRoute, narration, hands, dispose;
  function pause() {
    narration?.stop();
    player?.pause();
  }
  function audience(on) {
    if (!player) return;
    narration?.stop();
    byId('reader').classList.toggle('audience-only', on);
    byId('angles').open = false;
    byId('revealLesson').hidden = !on;
    School.phase(on ? 'watch' : 'learn');
    player.setView(on ? 'audience' : 'exposed');
    document.title = (on ? 'Watch' : title(article)) + ' · Sleight School';
  }
  const table = byId('theater');
  const panes = ['projection', 'notes', 'photos'];
  const boardZoom = byId('boardZoom');
  const mobile = window.matchMedia('(max-width: 930px)');

  function syncState() {
    if (!article) return;
    const learned = article.querySelector('.learned input').checked;
    pressed(byId('completeLesson'), learned);
    byId('completeLesson').querySelector('span').textContent = learned ? 'Learned' : 'Mark as learned';
    pressed(byId('saveLesson'), article.querySelector('.bm-btn').classList.contains('bookmarked'));
  }
  document.addEventListener('lessonstatechange', () => {
    syncState();
    if (!byId('trickSet').hidden) showSet();
  });
  byId('completeLesson').onclick = () => article.querySelector('.learned input').click();
  byId('saveLesson').onclick = () => article.querySelector('.bm-btn').click();

  // Deal numeric spot cards with a real pip layout, including the inverted lower half.
  function dealPips(stage) {
    stage.querySelectorAll('.pfront:not(.spotted)').forEach(face => {
      const suit = face.querySelector('.st').textContent;
      const rank = face.querySelector('.rk').textContent;
      const n = rank === 'A' ? 1 : Number(rank);
      if (!suit || !(n >= 1 && n <= 10)) return;
      face.classList.add('spotted');
      function pip(x, y) {
        const el = document.createElement('span');
        el.textContent = suit;
        el.className = 'pip';
        el.style.left = x + '%';
        el.style.top = y + '%';
        if (y > 50) el.style.rotate = '180deg';
        face.append(el);
      }
      if (n === 1) {
        face.classList.add('ace');
        pip(50,50);
      } else {
        const rows = n < 6 ? [18,82] : n < 9 ? [18,50,82] : [16,39,61,84];
        rows.forEach(y => (n < 4 ? [50] : [29,71]).forEach(x => pip(x,y)));
        if ([3,5,9].includes(n)) pip(50,50);
        if (n === 7 || n === 8) pip(50,34);
        if (n === 8) pip(50,66);
        if (n === 10) { pip(50,27); pip(50,73); }
      }
    });
  }

  function syncPlayback() {
    const {i, anim, playing, looping, view, hasSecrets} = player;
    dealPips(player.stage);
    const count = anim.steps.length;
    byId('stepCount').textContent = (i + 1) + ' / ' + count;
    table.classList.toggle('show-cue', playing || i > 0);
    const spectator = view === 'audience';
    hands?.sync(i);
    byId('screenCaption').innerHTML = spectator ? 'Step ' + (i + 1) + ' of ' + count : anim.steps[i].caption;
    byId('back').disabled = i === 0;
    byId('forward').disabled = i === count - 1;
    byId('play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
    byId('play').innerHTML = icon(playing ? 'pause' : 'play');
    byId('speed').value = String(player.speed);
    pressed(byId('loop'), looping);
    table.querySelector('.angle-switch').hidden = !hasSecrets;
    for (const mode of ['audience', 'exposed']) pressed(byId(mode), view === mode);
    const items = byId('stepList').children;
    for (let n = 0; n < count; n++) {
      const state = n === i ? 'step' : 'false';
      items[n].firstChild.setAttribute('aria-current', state);
      const segment = byId('timeline').children[n];
      segment.setAttribute('aria-current', state);
      segment.classList.toggle('passed', n < i);
    }
    const list = byId('stepList'), item = items[i];
    if (list.scrollHeight > list.clientHeight) {
      const top = item.offsetTop, end = top + item.offsetHeight;
      if (top < list.scrollTop || end > list.scrollTop + list.clientHeight) list.scrollTop = top;
    }
  }
  byId('projection').addEventListener('playerchange', e => {
    if (e.detail.player === player) syncPlayback();
  });
  byId('play').onclick = () => player.playing ? player.pause() : player.play();
  byId('back').onclick = () => player.goto(player.i - 1);
  byId('forward').onclick = () => player.goto(player.i + 1);
  byId('speed').onchange = e => player.setSpeed(Number(e.target.value));
  byId('restart').onclick = () => player.goto(0);
  byId('slow').onclick = () => player.replaySlow();
  byId('loop').onclick = () => {
    player.setLoop(!player.looping);
    if (player.looping && !player.playing) player.play();
  };
  byId('audience').onclick = () => audience(true);
  byId('exposed').onclick = () => {
    if (location.hash.startsWith('#watch/')) location.hash = School.lessonUrl(lessonRoute,'learn');
    else audience(false);
  };
  byId('revealLesson').onclick = () => {
    if (location.hash === byId('revealLesson').hash) audience(false);
  };
  byId('reader').addEventListener('click', e => {
    if (e.target.closest('.transport, #stepList, .study-nav, #restart, #slow, #answers')) narration?.stop();
  }, true);
  byId('reader').addEventListener('keydown', e => {
    if (e.key.startsWith('Arrow') || e.code === 'Space') narration?.stop();
  });

  function expand(value) {
    table.classList.toggle('expanded', value);
    document.body.classList.toggle('watching', value);
    byId('expand').innerHTML = icon(value ? 'shrink' : 'expand');
    byId('expand').title = value ? 'Exit full screen' : 'Full screen';
    byId('expand').setAttribute('aria-label', byId('expand').title);
    document.querySelectorAll('#masthead, #course, .study, .lesson-actions, .breadcrumbs, .lesson-travel, #practiceCheck, .demo-links, #lessonPlan, #angles, #revealLesson')
      .forEach(el => el.inert = value);
  }
  byId('expand').onclick = () => expand(!table.classList.contains('expanded'));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (byId('tools').open) byId('tools').open = false;
      if (table.classList.contains('expanded')) expand(false);
    }
    if (!player || byId('reader').hidden || document.querySelector('.modal-overlay.open') || document.querySelector('dialog[open]') ||
        e.altKey || e.ctrlKey || e.metaKey || e.target.closest('input,select,textarea,summary')) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      narration?.stop();
      player.goto(player.i + (e.key === 'ArrowRight' ? 1 : -1));
    }
    if (e.code === 'Space' && !e.target.closest('button,a')) {
      e.preventDefault();
      byId('play').click();
    }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  function buildSteps(steps) {
    const list = byId('stepList'), timeline = byId('timeline');
    list.replaceChildren();
    timeline.replaceChildren();
    steps.forEach((step, i) => {
      const li = document.createElement('li'), button = document.createElement('button');
      const segment = document.createElement('button');
      segment.setAttribute('aria-label', 'Step ' + (i + 1));
      const heading = step.title || (step.beats || [])[0];
      button.innerHTML = '<span class="num">' + (i+1) + '</span><span>' +
        (heading ? '<strong>' + heading + '</strong>' : '') + step.caption + '</span>';
      segment.onclick = button.onclick = () => {
        player.goto(i);
        if (mobile.matches && table.getBoundingClientRect().top < 0 && !table.classList.contains('expanded')) {
          table.scrollIntoView({block: 'start'});
        }
      };
      li.append(button);
      list.append(li);
      timeline.append(segment);
    });
  }

  function renderCheck(check) {
    const prompt = byId('prompt'), answers = byId('answers'), feedback = byId('explanation');
    answers.replaceChildren();
    feedback.textContent = '';
    byId('checkTitle').textContent = check ? 'Quick check' : 'What happens next?';
    if (!check) {
      // Draw a cue from this lesson. The learner recalls the next action before
      // seeing its explanation, then can replay the transition on the table.
      const steps = player.anim.steps;
      const reveal = document.createElement('button');
      const replay = document.createElement('button');
      const another = document.createElement('button');
      const missedCheck = SchoolProgress.get(article.id).gaps.find(g => g.kind === 'check' && g.step);
      let index = missedCheck?.step >= 2 && missedCheck.step <= steps.length ? missedCheck.step - 2 : 0;
      function ask() {
        prompt.innerHTML = '<strong>Step ' + (index+1) + '</strong> · ' + steps[index].caption;
        feedback.textContent = '';
        recalled.hidden = missed.hidden = true;
        recalled.disabled = missed.disabled = false;
        recalled.className = missed.className = '';
        reveal.hidden = false;
        replay.hidden = another.hidden = true;
      }
      reveal.textContent = 'Show next move';
      reveal.onclick = () => {
        feedback.innerHTML = '<strong>Step ' + (index+2) + '</strong> · ' + steps[index+1].caption;
        recalled.hidden = missed.hidden = false;
        replay.hidden = false;
        another.hidden = steps.length < 3;
        reveal.hidden = true;
        replay.focus({preventScroll:true});
      };
      replay.textContent = 'Watch the move';
      replay.onclick = () => {
        selectPane('sequence');
        table.scrollIntoView({block:'center'});
        player.goto(index+1);
        byId('play').focus({preventScroll:true});
      };
      another.textContent = 'Another step';
      another.onclick = () => {
        index = (index + 1) % (steps.length - 1);
        ask();
        reveal.focus({preventScroll:true});
      };
      const recalled = document.createElement('button'), missed = document.createElement('button');
      recalled.textContent = 'I remembered';
      missed.textContent = 'I missed it';
      for (const b of [recalled, missed]) b.onclick = () => {
        SchoolProgress.record(article.id, 'check', b === recalled, 'Revisit step ' + (index + 2) + '.', {step:index + 2});
        recalled.disabled = missed.disabled = true;
        b.className = b === recalled ? 'correct' : 'retry';
      };
      answers.append(reveal, replay, another, recalled, missed);
      ask();
      return;
    }
    prompt.textContent = check.question;
    const choices = check.choices.slice();
    while (choices.length) {
      const [choice] = choices.splice(Math.floor(Math.random()*choices.length), 1);
      const button = document.createElement('button');
      button.textContent = choice;
      button.onclick = () => {
        const correct = choice === check.choices[0];
        SchoolProgress.record(article.id, 'check', correct, correct ? '' : check.why);
        button.className = correct ? 'correct' : 'retry';
        button.disabled = true;
        if (correct) for (const other of answers.children) other.disabled = true;
        feedback.textContent = (correct ? 'Correct. ' : 'Try again. ') + check.why;
      };
      answers.append(button);
    }
  }

  // A changed handling must not teach an older sequence through a static photograph.
  function usesFrames() {
    return !!article.querySelector('[data-reference="frames"]');
  }
  function still(id, index, view) {
    const holder = document.createElement('div');
    holder.className = 'animplayer noanim';
    holder.dataset.anim = id;
    const frame = window.mountAnimPlayer(holder);
    frame.setView(view);
    frame.goto(index);
    dealPips(frame.stage);
    return holder;
  }
  function buildFrames() {
    const panel = byId('photos');
    if (panel.childElementCount) return;
    player.anim.steps.forEach((step, i) => {
      const figure = document.createElement('figure');
      const holder = still(article.id, i, 'exposed');
      const caption = document.createElement('figcaption');
      caption.innerHTML = (i+1) + '. ' + step.caption;
      figure.append(holder, caption);
      panel.append(figure);
    });
  }
  // Use the same cards and order as the lesson. A preview never runs a timer.
  function showSet() {
    const list = byId('setList');
    if (!list.childElementCount) {
      for (const art of byId('self-workers').querySelectorAll('article.trick')) {
        const {cards, preview} = art.querySelector('.meta').dataset;
        const li = document.createElement('li'), link = document.createElement('a');
        link.href = '#' + art.id;
        const detail = document.createElement('small');
        detail.textContent = 'Lesson ' + art.id.slice(1) + '  ·  ' + cards + ' cards';
        const heading = document.createElement('h2');
        heading.textContent = title(art);
        const summary = document.createElement('p');
        summary.textContent = art.querySelector('.lede').textContent;
        link.append(still(art.id, Number(preview) - 1, 'audience'), detail, heading, summary);
        li.append(link);
        list.append(li);
      }
    }
    for (const link of list.querySelectorAll('a')) {
      const learned = byId(link.hash.slice(1)).querySelector('.learned input').checked;
      link.classList.toggle('done', learned);
    }
  }
  function selectPane(name) {
    for (const button of paneButtons) {
      const current = button.dataset.pane === name;
      pressed(button, current);
      byId(button.dataset.pane).hidden = !current;
    }
    if (name === 'photos' && usesFrames()) buildFrames();
    if (name === 'sequence') syncPlayback();
    else player.pause();
  }
  paneButtons.forEach(button => button.onclick = () => selectPane(button.dataset.pane));

  function updateTravel(art, {group, index, prefix, previous, next}) {
    const home = byId('lessonHome');
    home.href = group ? '#' + group.id : '#library';
    home.lastChild.textContent = group ? 'Back to ' + group.title.toLowerCase() : 'All lessons';
    byId('categoryLink').hidden = !!group;
    byId('categoryLink').nextElementSibling.toggleAttribute('hidden', !!group);
    byId('lessonNumber').textContent = group ? (index+1) + ' of ' + group.ids.length :
      'Lesson ' + art.id.slice(1).padStart(2,'0');
    for (const [id, adjacent, label] of [['prevLesson',previous,'Previous'], ['nextLesson',next,'Next']]) {
      const link = byId(id);
      if (adjacent) {
        link.href = prefix + adjacent;
        link.querySelector('span').textContent = label + ' · ' + title(byId(adjacent));
      } else {
        const end = id === 'nextLesson';
        link.href = group ? '#' + group.id : end ? '#self-working' : '#library';
        link.querySelector('span').textContent = group ? home.lastChild.textContent :
          end ? 'Ten self-working tricks' : 'Lesson library';
      }
    }
  }
  function showLesson(location) {
    const art = byId(location.id);
    updateTravel(art, location);
    if (article === art) {
      renderCheck(ANIMS[art.id].check);
      selectPane('sequence');
      return;
    }
    if (article) {
      player.pause();
      if (boardZoom.open) boardZoom.close();
      for (const id of panes) {
        const node = byId(id).firstElementChild;
        if (node && node.tagName !== 'FIGURE') article.append(node);
        byId(id).replaceChildren();
      }
    }
    article = art;
    const lesson = title(art);
    document.title = lesson + ' · Sleight School';
    byId('lessonTitle').textContent = lesson;
    byId('categoryLink').textContent = art.closest('section').querySelector('h2').firstChild.textContent.trim();
    byId('objective').textContent = art.querySelector('.lede').textContent;
    const badge = art.querySelector('.badge');
    const level = badge.classList.contains('easy') ? 'Beginner' : badge.classList.contains('hard') ? 'Advanced' : 'Intermediate';
    byId('level').lastElementChild.textContent = level;
    byId('level').dataset.level = level;
    const tip = art.querySelector('.aside');
    byId('tip').textContent = tip ? tip.textContent.trim().replace(/^(Tip|Drill)[.:]\s*/,'') :
      'Practice one step at a time. When you can explain the move without looking, connect it to the next step.';
    const method = byId('method');
    method.replaceChildren();
    for (const node of art.children) {
      if (node !== tip && !node.matches('.thead,.meta,.lede,.tag-row,.animplayer,.board-guide,.trick-notes-panel')) {
        method.append(node.cloneNode(true));
      }
    }
    byId('notes').append(byId('notespanel-' + art.id));
    const diagrams = usesFrames();
    document.querySelector('[data-pane="photos"] span').textContent = diagrams ? 'Frames' : 'Photos';
    if (!diagrams) {
      const guide = art.querySelector('.board-guide');
      byId('photos').append(guide);
      const img = guide.querySelector('img');
      if (!img.closest('button')) {
        const zoom = document.createElement('button');
        zoom.className = 'zoom-board';
        zoom.setAttribute('aria-label', 'Enlarge the ' + lesson + ' photo guide');
        img.replaceWith(zoom);
        zoom.append(img);
        zoom.onclick = () => {
          const large = boardZoom.querySelector('img');
          large.src = img.src;
          large.alt = img.alt;
          boardZoom.showModal();
          boardZoom.scrollTop = 0;
        };
      }
    }
    const root = art.querySelector('.animplayer');
    byId('projection').append(root);
    buildSteps(ANIMS[art.id].steps);
    player = window.mountAnimPlayer(root);
    player.setView('exposed');
    for (const button of paneButtons) byId(button.dataset.pane).scrollTop = 0;
    syncState();
    selectPane('sequence');
    renderCheck(ANIMS[art.id].check);
  }
  boardZoom.querySelector('button').onclick = () => boardZoom.close();
  boardZoom.onclick = event => { if (event.target === boardZoom) boardZoom.close(); };
  let searchRequested = false, pendingStep;
  function clearTraining() {
    dispose?.();
    dispose = null;
    byId('exercise').replaceChildren();
  }
  function route() {
    if (table.classList.contains('expanded')) expand(false);
    if (boardZoom.open) boardZoom.close();
    Coach.close();
    clearTraining();
    pause();
    hands?.destroy();
    hands = null;
    byId('angles').open = false;
    const {key:hash, mode, route:current} = School.parse(location.hash.slice(1));
    const library = hash === 'library';
    const set = hash === 'self-working';
    const today = hash === 'today';
    const skills = hash === 'skills', profile = hash === 'profile';
    byId('skills').hidden = !skills;
    byId('profile').hidden = !profile;
    byId('openSkills').toggleAttribute('data-active', skills);
    byId('openProfile').toggleAttribute('data-active', profile);
    const resource = byId(hash)?.closest('#resources');
    const inCourse = !set && !library && !today && !resource && !skills && !profile;
    const interactive = mode === 'practise' || mode === 'perform' || mode === 'simulate' || mode === 'watch' && current.id === 't1';
    byId('trickSet').hidden = !set;
    byId('library').hidden = !library;
    byId('resources').hidden = !resource;
    byId('today').hidden = !today;
    byId('course').hidden = !inCourse;
    byId('training').hidden = !inCourse || !interactive;
    byId('practiceCoach').hidden = mode !== 'practise';
    byId('reader').hidden = !inCourse || interactive;
    byId('openToday').toggleAttribute('data-active', today);
    byId('openLibrary').toggleAttribute('data-active', library || set);
    lessonRoute = inCourse ? current : null;
    if (skills) dispose = SkillTree.mount(byId('skills'), {syllabus, progress:SchoolProgress});
    else if (profile) dispose = Profiles.mount(byId('profile'));
    else if (today) School.today();
    else if (set) {
      showSet();
      document.title = byId('setHeading').textContent + ' · Sleight School';
    } else if (library || resource) {
      document.title = (library ? 'Lesson library' : 'Practice') + ' · Sleight School';
    } else {
      const restart = () => {
        if (interactive) {
          clearTraining();
          dispose = School.exercise(current, mode, dealPips, restart);
        } else { pause(); player.goto(0); }
        window.scrollTo({top:0,behavior:'instant'});
      };
      School.navigation(current, mode, restart);
      if (interactive) {
        restart();
        byId('practiceCoach').onclick = () => {
          const retry = SchoolProgress.get(current.id).retryStep;
          const index = ANIMS[current.id].steps[retry-1] ? retry-1 : 0;
          Coach.open(current, index, step => {
            pendingStep = {id:current.id, step};
            location.hash = School.lessonUrl(current, 'learn');
          });
        };
      } else {
        showLesson(current);
        narration = createNarration(current.id,player,byId('narrate'),byId('spokenLine'));
        byId('angles').querySelector('summary').textContent = Hands.hasInstructor?.(current.id) ? 'Instructor & hand angles' : 'Compare hand angles';
        hands = Hands.mount(byId('hands'),current.id,{
          steps:player.anim.steps, go:i => { narration.stop(); player.goto(i); }, pause
        });
        audience(mode === 'watch');
        if (pendingStep?.id === current.id && mode === 'learn') player.goto(pendingStep.step);
        pendingStep = null;
        School.plan(current);
        byId('askCoach').onclick = () => {
          pause();
          Coach.open(current, player.i, step => {
            selectPane('sequence');
            player.goto(step);
            table.scrollIntoView({block:'center'});
          });
        };
        if (mode === 'watch') {
          player.setLoop(false);
          player.goto(0);
          if (!matchMedia('(prefers-reduced-motion: reduce)').matches) player.play();
        }
      }
    }
    if (resource) byId(hash).scrollIntoView({behavior:'instant'});
    else window.scrollTo({top:0,behavior:'instant'});
    if (library && searchRequested) byId('searchInput').focus();
    searchRequested = false;
    window.SchoolEffects?.enter();
  }
  document.addEventListener('school-progress', () => {
    if (lessonRoute && !byId('reader').hidden) School.plan(lessonRoute);
  });
  // The Key Card reveal and the audience toggle can change the stage in
  // place. A click back to the original URL won't fire a hashchange.
  byId('course').addEventListener('click', e => {
    const a = e.target.closest('li a');
    if (!a || a.hash !== location.hash || a.hasAttribute('aria-current') ||
        e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (!byId('reader').hidden && a.id === 'learnLink') audience(false);
    else route();
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('#tools summary')) byId('tools').open = false;
    if (e.target.closest('#openStudioBtn,#openMirrorBtn,#openActBuilderBtn')) {
      pause();
      byId('angles').open = false;
      dispose?.suspend?.();
    }
  });
  byId('openSearch').onclick = () => {
    if (location.hash === '#library') return byId('searchInput').focus();
    searchRequested = true;
    location.hash = 'library';
  };
  window.addEventListener('hashchange', route);
  document.addEventListener('DOMContentLoaded', () => {
    route();
    document.body.classList.add('ready');
  });
})();
