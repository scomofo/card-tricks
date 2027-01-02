const syllabus = createSyllabus(document);
document.getElementById('printBtn').addEventListener('click', function(){ window.print(); });


/* ---------- Sleight School Interactive Training Suite Logic ---------- */
(function(){
  "use strict";

  function getEl(id){ return document.getElementById(id); }

  // Data Keys
  var KEY_LEARNED = 'sleight-school-learned';
  var KEY_BOOKMARKS = 'sleight-school-bookmarks';
  var KEY_NOTES = 'sleight-school-notes';
  var KEY_ACTS = 'sleight-school-acts';

  // The Studio checkbox reflects the current lesson. Only article checkboxes count.
  var lessonBoxes = document.querySelectorAll('article.trick .learned input[data-trick]');
  var lessonIds = new Set(Array.from(lessonBoxes, function(box){ return box.dataset.trick; }));
  function readLessonIds(key) {
    var saved;
    try { saved = JSON.parse(Profiles.storage.getItem(key) || '[]'); } catch(e){ return []; }
    if (!Array.isArray(saved)) return [];
    // Earlier versions saved null when the Studio checkbox changed.
    var ids = Array.from(new Set(saved.filter(function(id){ return lessonIds.has(id); })));
    if (ids.length !== saved.length) {
      try { Profiles.storage.setItem(key, JSON.stringify(ids)); } catch(e){}
    }
    return ids;
  }

  var learned = readLessonIds(KEY_LEARNED), bookmarks = readLessonIds(KEY_BOOKMARKS);
  var notes = {}, acts = [];
  try { notes = JSON.parse(Profiles.storage.getItem(KEY_NOTES) || '{}'); } catch(e){ notes = {}; }
  try { acts = JSON.parse(Profiles.storage.getItem(KEY_ACTS) || '[]'); } catch(e){ acts = []; }

  const fiveMinuteSet = syllabus.paths.get('five-minute-set').ids;
  // Only migrate the original preset. Leave reordered and personalized acts intact.
  if (!acts.length) {
    acts = [
      { id: 'jordan-5min', title: "Jordan's 5-Minute Casual Set", tricks: fiveMinuteSet.slice() },
      { id: 'table-miracles', title: "Close-up Table Miracles", tricks: ['t12', 't19', 't13'] }
    ];
    saveActs();
  } else {
    const preset = acts.find(act => act.id === 'jordan-5min' && act.title === "Jordan's 5-Minute Casual Set");
    if (preset && JSON.stringify(preset.tricks) === '["t1","t48","t38"]') {
      preset.tricks = fiveMinuteSet.slice();
      saveActs();
    }
  }

  function saveLearned(){ try{ Profiles.storage.setItem(KEY_LEARNED, JSON.stringify(learned)); }catch(e){} }
  function saveBookmarks(){ try{ Profiles.storage.setItem(KEY_BOOKMARKS, JSON.stringify(bookmarks)); }catch(e){} }
  function saveNotes(){
    try { Profiles.storage.setItem(KEY_NOTES, JSON.stringify(notes)); return true; }
    catch(e){ return false; }
  }
  function saveActs(){ try{ Profiles.storage.setItem(KEY_ACTS, JSON.stringify(acts)); }catch(e){} }

  function refresh() {
    lessonBoxes.forEach(function(box){ box.checked = learned.includes(box.dataset.trick); });
    document.querySelectorAll('nav.toc ol a[href^="#"], a[data-lesson]').forEach(function(a){
      a.classList.toggle('done', learned.includes(a.dataset.lesson || a.hash.slice(1)));
    });
    var total = lessonIds.size, n = learned.length;
    var fill = getEl('pfill'), text = getEl('ptext');
    if (fill) {
      fill.style.width = (total ? 100 * n / total : 0) + '%';
      fill.classList.toggle('complete', total > 0 && n === total);
    }
    if (text) {
      text.textContent = n + ' of ' + total + ' learned';
      text.classList.toggle('complete', total > 0 && n === total);
    }
  }

  function notifyLessonChange(id, changedDeck) {
    if (getEl('studioDeckSelect').value === changedDeck) {
      resumeStudioDeck();
    } else if (currentStudioDeck[currentStudioIndex]?.id === id) {
      refreshStudioState(id);
    }
    document.dispatchEvent(new CustomEvent('lessonstatechange', {
      detail: { id: id, learned: learned.includes(id), bookmarked: bookmarks.includes(id) }
    }));
  }

  function setLearned(id, checked) {
    var ix = learned.indexOf(id);
    if (checked && ix < 0) learned.push(id);
    if (!checked && ix >= 0) learned.splice(ix, 1);
    saveLearned();
    refresh();
    if (statusFilter && ['learned', 'unlearned'].includes(statusFilter.value)) applyFilters();
    notifyLessonChange(id, 'unlearned');
  }

  lessonBoxes.forEach(function(box){
    box.addEventListener('change', function(){ setLearned(box.dataset.trick, box.checked); });
  });

  // Map category for each trick article
  function getTrickCategory(art) {
    var sec = art.closest('section.block');
    if (!sec) return 'Other';
    var h2 = sec.querySelector('h2.sec');
    if (!h2) return 'Other';
    var text = h2.childNodes[0].textContent.trim();
    return text;
  }

  function getTrickDifficulty(art) {
    var badge = art.querySelector('.badge');
    if (!badge) return 'med';
    if (badge.classList.contains('easy')) return 'easy';
    if (badge.classList.contains('hard')) return 'hard';
    return 'med';
  }

  function getTrickTitle(art) {
    var h3 = art.querySelector('h3');
    return h3 ? h3.textContent.trim() : '';
  }

  // Filter the index, leaving the lesson articles in their original chapters.
  const diffFilter = getEl('diffFilter'), catFilter = getEl('catFilter');
  const statusFilter = getEl('statusFilter'), sortBy = getEl('sortBy');
  const searchInput = getEl('searchInput'), catalog = document.querySelector('nav.toc ol');
  const library = syllabus.ids.map(getEl).map(art => {
    const category = getTrickCategory(art);
    const title = getTrickTitle(art);
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = '#' + art.id;
    link.textContent = title;
    const chapter = document.createElement('small');
    chapter.textContent = art.id.slice(1).padStart(2, '0') + '  ·  ' + category;
    link.prepend(chapter);
    item.append(link);
    const text = [title, art.querySelector('.lede')?.textContent,
      art.querySelector('.steps')?.textContent].join(' ').toLowerCase();
    return {art, item, title, category, text, difficulty: getTrickDifficulty(art)};
  });
  for (const name of new Set(library.map(entry => entry.category))) {
    catFilter.add(new Option(name, name));
  }

  let studySet = null, setName = '';
  function applyFilters() {
    const query = searchInput.value.trim().toLowerCase();
    getEl('clearSearchBtn').classList.toggle('visible', !!query);
    let count = 0;
    const sorted = library.slice();
    if (sortBy.value === 'title') sorted.sort((a,b) => a.title.localeCompare(b.title));
    if (sortBy.value === 'difficulty') {
      const weights = {easy: 1, med: 2, hard: 3};
      sorted.sort((a,b) => weights[a.difficulty] - weights[b.difficulty]);
    }
    for (const {item, art, category, text, difficulty} of sorted) {
      const id = art.id;
      const p = SchoolProgress.get(id);
      const status = { due: p.due && p.due <= Date.now(), retry:p.weak, performed:p.cleanRuns, all: true, learned: learned.includes(id), unlearned: !learned.includes(id),
        bookmarked: bookmarks.includes(id), hasNotes: !!notes[id] };
      let caption = item.querySelector('.library-stage');
      if (p.attempts && !caption) {
        caption = document.createElement('span');
        caption.className = 'library-stage';
        item.querySelector('a').append(caption);
      }
      if (caption) caption.textContent = School.status(p);
      item.hidden = !status[statusFilter.value] || (studySet && !studySet.has(art)) ||
        (catFilter.value !== 'all' && category !== catFilter.value) ||
        (diffFilter.value !== 'all' && difficulty !== diffFilter.value) ||
        !(text.includes(query) || (notes[id] || '').toLowerCase().includes(query));
      if (!item.hidden) count++;
    }
    catalog.replaceChildren(...sorted.map(entry => entry.item));
    getEl('filterCount').textContent = (setName ? setName + ' · ' : '') +
      'Showing ' + count + ' of ' + library.length + ' lessons';
  }
  function resetFilters(set = null, name = '') {
    studySet = set;
    setName = name;
    searchInput.value = '';
    [diffFilter, catFilter, statusFilter, sortBy].forEach(select => select.selectedIndex = 0);
    applyFilters();
  }
  getEl('filterBar').addEventListener('input', applyFilters);
  getEl('resetFiltersBtn').onclick = () => resetFilters();
  getEl('clearSearchBtn').onclick = () => { searchInput.value = ''; applyFilters(); searchInput.focus(); };
  getEl('categoryLink').onclick = () => {
    if (getEl('self-workers').contains(getEl(location.hash.slice(1)))) {
      location.hash = 'self-working';
      return;
    }
    resetFilters();
    catFilter.value = getEl('categoryLink').textContent;
    applyFilters();
    location.hash = 'library';
  };
  getEl('dailyDrill').onclick = () => { location.hash = 'today'; };
  document.querySelectorAll('[data-challenge]').forEach(button => {
    button.onclick = () => {
      const tag = button.dataset.challenge;
      const matches = library.map(entry => entry.art).filter(art => {
        const tags = art.dataset.tags.split(' ');
        return tags.includes(tag);
      });
      resetFilters(new Set(matches), button.querySelector('h3').textContent);
      location.hash = 'library';
    };
  });
  getEl('surpriseBtn').onclick = () => {
    const choices = library.filter(entry => !entry.item.hidden);
    const pool = choices.length ? choices : library;
    location.hash = pool[Math.floor(Math.random() * pool.length)].art.id;
  };
  window.addEventListener('hashchange', () => {
    if (location.hash === '#library') applyFilters();
  });
  applyFilters();

  // --- Bookmark and Notes UI Handlers ---
  function showBookmark(button, marked) {
    if (!button) return;
    button.classList.toggle('bookmarked', marked);
    button.setAttribute('aria-pressed', String(marked));
  }

  function toggleBookmark(id) {
    var ix = bookmarks.indexOf(id);
    if (ix >= 0) bookmarks.splice(ix, 1);
    else bookmarks.push(id);
    saveBookmarks();
    showBookmark(getEl(id).querySelector('.bm-btn'), ix < 0);
    if (statusFilter && statusFilter.value === 'bookmarked') applyFilters();
    notifyLessonChange(id, 'bookmarked');
  }

  function setupTricksUI() {
    var notesTemplate = document.querySelector('article.trick .trick-notes-panel');
    document.querySelectorAll('article.trick').forEach(function(art){
      var id = art.id;
      showBookmark(art.querySelector('.bm-btn'), bookmarks.includes(id));

      // Later lessons shipped with a Notes button but no editor.
      var notesBtn = art.querySelector('.notes-toggle-btn');
      if (!notesBtn || !notesTemplate) return;
      var panel = art.querySelector('.trick-notes-panel');
      if (!panel) {
        panel = notesTemplate.cloneNode(true);
        panel.id = 'notespanel-' + id;
        panel.querySelector('.notes-status').id = 'notestatus-' + id;
        art.appendChild(panel);
      }
      var textarea = panel.querySelector('.trick-notes-input');
      textarea.dataset.trick = id;
      textarea.value = notes[id] || '';
      textarea.setAttribute('aria-label', 'Practice notes for ' + getTrickTitle(art));
      notesBtn.classList.toggle('has-notes', !!notes[id]);
      notesBtn.setAttribute('aria-controls', panel.id);
      notesBtn.setAttribute('aria-expanded', 'false');
    });
  }

  document.addEventListener('click', function(e){
    var bmBtn = e.target.closest('.bm-btn');
    if (bmBtn && bmBtn.getAttribute('data-trick')) {
      toggleBookmark(bmBtn.dataset.trick);
      return;
    }

    var notesBtn = e.target.closest('.notes-toggle-btn');
    if (notesBtn && notesBtn.getAttribute('data-trick')) {
      var id = notesBtn.getAttribute('data-trick');
      var panel = getEl('notespanel-' + id);
      if (panel) {
        var open = panel.style.display === 'none';
        panel.style.display = open ? 'block' : 'none';
        notesBtn.setAttribute('aria-expanded', String(open));
        if (open) panel.querySelector('textarea').focus();
      }
      return;
    }
  });

  document.addEventListener('input', function(e){
    if (e.target.classList.contains('trick-notes-input')) {
      var id = e.target.getAttribute('data-trick');
      var val = e.target.value;
      if (val) notes[id] = val;
      else delete notes[id];
      var saved = saveNotes();
      var status = getEl('notestatus-' + id);
      if (status) status.textContent = saved ? 'Saved' : 'Unable to save';
      var notesBtn = getEl(id)?.querySelector('.notes-toggle-btn');
      if (notesBtn) notesBtn.classList.toggle('has-notes', !!val);
    }
  });

  // --- Modals Controller ---
  function setPageInert(value) {
    document.querySelectorAll('#masthead, #reader, #course, #today, #skills, #profile, #profileNotice, #training, .wrap.shell').forEach(el => el.inert = value);
  }

  function setupModal(modalId, openId, closeId, onClose, onOpen) {
    var modal = getEl(modalId);
    function close() {
      modal.classList.remove('open');
      setPageInert(false);
      if (onClose) onClose();
      const trigger = getEl(openId);
      (trigger.closest('details')?.querySelector('summary') || trigger).focus({preventScroll:true});
    }

    document.addEventListener('click', function(e){
      if (!modal) return;

      if (e.target.closest('#' + openId)) {
        modal.classList.add('open');
        setPageInert(true);
        if (onOpen) onOpen();
        getEl(closeId).focus();
      }

      if (e.target.closest('#' + closeId) || e.target === modal) close();
    });

    document.addEventListener('keydown', function(e){
      if (e.key !== 'Escape') return;
      if (modal?.classList.contains('open')) close();
    });
    return close;
  }

  var closeStudio = setupModal('practiceStudioModal', 'openStudioBtn',
    'closeStudioBtn', stopStudio, resumeStudioDeck);
  setupModal('webcamMirrorModal', 'openMirrorBtn', 'closeMirrorBtn', stopCamera);
  setupModal('actBuilderModal', 'openActBuilderBtn', 'closeActBtn');

  // --- Practice Studio Controller ---
  var currentStudioDeck = [];
  var currentStudioIndex = 0;
  var currentStudioStep = 0;
  var studioAct = null;

  function stopStudio() {
    getEl('studioAutoCheck').checked = false;
    resetStudioAutoAdvance();
    pauseTimer();
    stopMetro();
  }

  function resumeStudioDeck() {
    buildStudioDeck(currentStudioDeck[currentStudioIndex]);
  }

  function buildStudioDeck(previous) {
    var type = getEl('studioDeckSelect') ? getEl('studioDeckSelect').value : 'all';
    var articles = library.map(entry => entry.art);

    if (type === 'today') {
      currentStudioDeck = School.queue().map(getEl);
    } else if (type === 'act' && studioAct) {
      currentStudioDeck = studioAct.tricks.map(getEl).filter(Boolean);
    } else if (type === 'unlearned') {
      currentStudioDeck = articles.filter(function(a){ return learned.indexOf(a.id) < 0; });
    } else if (type === 'bookmarked') {
      currentStudioDeck = articles.filter(function(a){ return bookmarks.indexOf(a.id) >= 0; });
    } else if (syllabus.paths.has(type)) {
      currentStudioDeck = syllabus.paths.get(type).ids.map(getEl);
    } else if (type === 'self-workers') {
      currentStudioDeck = articles.filter(a => getEl('self-workers').contains(a));
    } else if (type === 'foundations') {
      currentStudioDeck = articles.filter(function(a){ return getTrickCategory(a).toLowerCase().includes('foundation'); });
    } else if (type === 'moves') {
      currentStudioDeck = articles.filter(function(a){ return getTrickCategory(a).toLowerCase().includes('move'); });
    } else if (type === 'routines') {
      currentStudioDeck = articles.filter(function(a){ return getTrickCategory(a).toLowerCase().includes('routine'); });
    } else {
      currentStudioDeck = articles;
    }

    // Keep the current step if its lesson still belongs to the deck. A setlist
    // can deliberately repeat a lesson, so prefer its existing position.
    if (!previous || currentStudioDeck[currentStudioIndex] !== previous) {
      var index = currentStudioDeck.indexOf(previous);
      if (index < 0) {
        index = previous && currentStudioIndex < currentStudioDeck.length ? currentStudioIndex : 0;
        currentStudioStep = 0;
      }
      currentStudioIndex = index;
    }
    renderStudioCard();
  }

  var studioAutoTimer = null;
  function resetStudioAutoAdvance() {
    if (studioAutoTimer) { clearInterval(studioAutoTimer); studioAutoTimer = null; }
    var autoCheck = getEl('studioAutoCheck');
    if (autoCheck && autoCheck.checked && currentStudioDeck.length) {
      studioAutoTimer = setInterval(function(){
        var art = currentStudioDeck[currentStudioIndex];
        if (!art) return;
        var stepEls = art.querySelectorAll('.steps li');
        if (currentStudioStep < stepEls.length - 1) {
          currentStudioStep++;
        } else if (currentStudioIndex < currentStudioDeck.length - 1) {
          currentStudioIndex++;
          currentStudioStep = 0;
        } else {
          currentStudioIndex = 0;
          currentStudioStep = 0;
        }
        renderStudioCard();
      }, 4000);
    }
  }

  function renderStudioCard() {
    var art = currentStudioDeck[currentStudioIndex];
    ['studioShuffleBtn', 'studioPrevStepBtn', 'studioNextStepBtn', 'studioAutoCheck',
      'studioLearnedCheckbox', 'studioBmBtn', 'studioJumpToArticleBtn'].forEach(function(id){
      getEl(id).disabled = !art;
    });
    getEl('studioTrickBadge').hidden = !art;
    if (!art) getEl('studioAutoCheck').checked = false;
    resetStudioAutoAdvance();
    if (!art) {
      var type = getEl('studioDeckSelect').value;
      getEl('studioProgressText').textContent = '0 tricks';
      getEl('studioTrickTitle').textContent = type === 'bookmarked' ? 'No bookmarks yet' :
        type === 'unlearned' ? 'All lessons learned' : 'This deck is empty';
      getEl('studioTrickLede').textContent = '';
      getEl('studioStepNum').textContent = '';
      getEl('studioStepText').textContent = type === 'bookmarked' ?
        'Bookmark a lesson to practice it here, or choose another deck.' :
        'Choose another deck to continue practicing.';
      refreshStudioState(null);
      return;
    }
    var id = art.id;

    if (getEl('studioTrickTitle')) getEl('studioTrickTitle').textContent = getTrickTitle(art);
    if (getEl('studioTrickLede')) getEl('studioTrickLede').textContent = art.querySelector('.lede')?.textContent || '';

    var badgeClass = 'badge ' + getTrickDifficulty(art);
    if (getEl('studioTrickBadge')) {
      getEl('studioTrickBadge').className = badgeClass;
      getEl('studioTrickBadge').textContent = getTrickDifficulty(art).toUpperCase();
    }

    var stepEls = art.querySelectorAll('.steps li');
    if (currentStudioStep >= stepEls.length) currentStudioStep = 0;

    if (getEl('studioStepNum')) getEl('studioStepNum').textContent = 'Step ' + (currentStudioStep + 1) + ' of ' + stepEls.length;
    if (getEl('studioStepText')) getEl('studioStepText').innerHTML = stepEls[currentStudioStep] ? stepEls[currentStudioStep].innerHTML : '';

    if (getEl('studioProgressText')) getEl('studioProgressText').textContent = 'Trick ' + (currentStudioIndex + 1) + ' of ' + currentStudioDeck.length;

    refreshStudioState(id);
  }

  function refreshStudioState(id) {
    var isL = learned.includes(id);
    if (getEl('studioLearnedCheckbox')) getEl('studioLearnedCheckbox').checked = isL;
    if (getEl('studioLearnedLabel')) getEl('studioLearnedLabel').textContent = isL ? 'Learned ✓' : 'Mark Learned';

    showBookmark(getEl('studioBmBtn'), bookmarks.includes(id));
  }

  if (getEl('studioDeckSelect')) getEl('studioDeckSelect').addEventListener('change', function(){
    buildStudioDeck();
  });
  if (getEl('studioShuffleBtn')) getEl('studioShuffleBtn').addEventListener('click', function(){
    currentStudioIndex = Math.floor(Math.random() * currentStudioDeck.length);
    currentStudioStep = 0;
    renderStudioCard();
  });

  if (getEl('studioPrevStepBtn')) getEl('studioPrevStepBtn').addEventListener('click', function(){
    if (currentStudioStep > 0) {
      currentStudioStep--;
    } else if (currentStudioIndex > 0) {
      currentStudioIndex--;
      currentStudioStep = 0;
    }
    renderStudioCard();
  });

  if (getEl('studioNextStepBtn')) getEl('studioNextStepBtn').addEventListener('click', function(){
    var art = currentStudioDeck[currentStudioIndex];
    if (!art) return;
    var stepEls = art.querySelectorAll('.steps li');
    if (currentStudioStep < stepEls.length - 1) {
      currentStudioStep++;
    } else if (currentStudioIndex < currentStudioDeck.length - 1) {
      currentStudioIndex++;
      currentStudioStep = 0;
    }
    renderStudioCard();
  });

  if (getEl('studioLearnedCheckbox')) getEl('studioLearnedCheckbox').addEventListener('change', function(){
    var art = currentStudioDeck[currentStudioIndex];
    if (art) setLearned(art.id, this.checked);
  });

  if (getEl('studioBmBtn')) getEl('studioBmBtn').addEventListener('click', function(){
    var art = currentStudioDeck[currentStudioIndex];
    if (art) toggleBookmark(art.id);
  });

  if (getEl('studioJumpToArticleBtn')) getEl('studioJumpToArticleBtn').addEventListener('click', function(){
    var art = currentStudioDeck[currentStudioIndex];
    if (art) {
      const path = syllabus.paths.get(getEl('studioDeckSelect').value);
      closeStudio();
      location.hash = path ? path.id + '/' + art.id : art.id;
      window.scrollTo(0,0);
    }
  });

  if (getEl('studioAutoCheck')) getEl('studioAutoCheck').addEventListener('change', resetStudioAutoAdvance);
  buildStudioDeck();

  // --- Stopwatch Practice Timer ---
  var timerSecs = 0, timerInterval = null;

  function updateTimerDisplay() {
    var m = Math.floor(timerSecs / 60);
    var s = timerSecs % 60;
    if (getEl('studioTimerDisplay')) getEl('studioTimerDisplay').textContent = (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  if (getEl('timerStartBtn')) getEl('timerStartBtn').addEventListener('click', function(){
    if (timerInterval) return;
    timerInterval = setInterval(function(){
      timerSecs++;
      updateTimerDisplay();
    }, 1000);
  });

  function pauseTimer() {
    if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  }

  if (getEl('timerPauseBtn')) getEl('timerPauseBtn').addEventListener('click', pauseTimer);

  if (getEl('timerResetBtn')) getEl('timerResetBtn').addEventListener('click', function(){
    pauseTimer();
    timerSecs = 0;
    updateTimerDisplay();
  });

  // --- Rhythm Metronome ---
  var metroBpm = 90, metroRunning = false, metroSound = true, metroTimer = null, audioCtx = null;

  if (getEl('metroBpmSlider')) getEl('metroBpmSlider').addEventListener('input', function(){
    metroBpm = parseInt(getEl('metroBpmSlider').value, 10);
    if (getEl('metroBpmText')) getEl('metroBpmText').textContent = metroBpm + ' BPM';
    if (metroRunning) { stopMetro(); startMetro(); }
  });

  function playClickSound() {
    if (!metroSound) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.05);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.05);
    } catch(e){}
  }

  function startMetro() {
    metroRunning = true;
    if (getEl('metroToggleBtn')) getEl('metroToggleBtn').textContent = 'Stop Click';
    var intervalMs = (60 / metroBpm) * 1000;
    metroTimer = setInterval(function(){
      playClickSound();
      if (getEl('metroPulse')) {
        getEl('metroPulse').classList.add('flash');
        setTimeout(function(){ if (getEl('metroPulse')) getEl('metroPulse').classList.remove('flash'); }, 100);
      }
    }, intervalMs);
  }

  function stopMetro() {
    metroRunning = false;
    if (getEl('metroToggleBtn')) getEl('metroToggleBtn').textContent = 'Start Click';
    if (metroTimer) { clearInterval(metroTimer); metroTimer = null; }
  }

  if (getEl('metroToggleBtn')) getEl('metroToggleBtn').addEventListener('click', function(){
    if (metroRunning) stopMetro();
    else startMetro();
  });

  if (getEl('metroSoundToggleBtn')) getEl('metroSoundToggleBtn').addEventListener('click', function(){
    metroSound = !metroSound;
    if (getEl('metroSoundToggleBtn')) getEl('metroSoundToggleBtn').textContent = metroSound ? '🔊 Sound On' : '🔇 Mute';
  });

  // --- Live Webcam Angle Mirror Controller ---
  var webcamStream = null;
  var cameraRequest = 0;
  var cameraButton = getEl('startCamBtn');
  var webcamVideo = getEl('webcamVideo');

  function stopCamera() {
    // A permission prompt can outlive the mirror or a later camera request.
    cameraRequest++;
    if (webcamStream) webcamStream.getTracks().forEach(function(track){ track.stop(); });
    webcamStream = null;
    if (webcamVideo) webcamVideo.srcObject = null;
    if (cameraButton) {
      cameraButton.disabled = false;
      cameraButton.textContent = 'Start Camera';
    }
  }

  window.addEventListener('pagehide', stopCamera);
  if (cameraButton) cameraButton.addEventListener('click', async function(){
    if (webcamStream) return stopCamera();
    if (!navigator.mediaDevices?.getUserMedia) {
      alert('Webcam API not supported in this browser.');
      return;
    }
    var request = ++cameraRequest;
    cameraButton.disabled = true;
    cameraButton.textContent = 'Starting camera…';
    try {
      var stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (request !== cameraRequest || !getEl('webcamMirrorModal').classList.contains('open')) {
        stream.getTracks().forEach(function(track){ track.stop(); });
        return;
      }
      webcamStream = stream;
      webcamVideo.srcObject = stream;
      cameraButton.textContent = 'Stop Camera';
      cameraButton.disabled = false;
    } catch (err) {
      if (request !== cameraRequest) return;
      stopCamera();
      alert('Could not access webcam: ' + err.message);
    }
  });

  if (getEl('toggleMirrorFlipBtn')) getEl('toggleMirrorFlipBtn').addEventListener('click', function(){
    if (getEl('webcamBox')) getEl('webcamBox').classList.toggle('no-mirror');
  });

  if (getEl('toggleGridBtn')) getEl('toggleGridBtn').addEventListener('click', function(){
    if (getEl('webcamOverlay')) getEl('webcamOverlay').classList.toggle('active');
  });

  // --- Act Builder Controller ---
  function populateActDropdowns() {
    var actSelect = getEl('actSelect');
    var addTrickToActSelect = getEl('addTrickToActSelect');
    if (!actSelect || !addTrickToActSelect) return;

    actSelect.innerHTML = '';
    acts.forEach(function(a){
      var opt = document.createElement('option');
      opt.value = a.id;
      opt.textContent = a.title;
      actSelect.appendChild(opt);
    });

    addTrickToActSelect.innerHTML = '<option value="">Select a trick to add...</option>';
    document.querySelectorAll('article.trick').forEach(function(art){
      var opt = document.createElement('option');
      opt.value = art.id;
      opt.textContent = getTrickTitle(art) + ' (' + getTrickDifficulty(art) + ')';
      addTrickToActSelect.appendChild(opt);
    });
  }

  function renderCurrentAct() {
    var actSelect = getEl('actSelect');
    var actListContainer = getEl('actListContainer');
    if (!actSelect || !actListContainer) return;
    var currentActId = actSelect.value;
    var currentAct = acts.find(function(a){ return a.id === currentActId; });
    if (!currentAct) return;

    actListContainer.innerHTML = '';
    currentAct.tricks.forEach(function(tid, idx){
      var art = document.getElementById(tid);
      var title = art ? getTrickTitle(art) : tid;

      var item = document.createElement('div');
      item.className = 'act-item';
      item.innerHTML = '<span class="num">' + (idx + 1) + '.</span>' +
        '<span class="title">' + title + '</span>' +
        '<div class="act-btns">' +
        '<button class="sbtn move-up" data-idx="' + idx + '">↑</button>' +
        '<button class="sbtn move-down" data-idx="' + idx + '">↓</button>' +
        '<button class="sbtn remove-trick" data-idx="' + idx + '">&times;</button>' +
        '</div>';
      actListContainer.appendChild(item);
    });

    if (getEl('actStatsText')) {
      getEl('actStatsText').textContent = currentAct.tricks.length + ' Tricks · Est. ' + (currentAct.tricks.length * 2) + ' minutes';
    }
  }

  if (getEl('actSelect')) getEl('actSelect').addEventListener('change', renderCurrentAct);

  if (getEl('addTrickToActBtn')) getEl('addTrickToActBtn').addEventListener('click', function(){
    var tid = getEl('addTrickToActSelect') ? getEl('addTrickToActSelect').value : '';
    var currentActId = getEl('actSelect') ? getEl('actSelect').value : '';
    var currentAct = acts.find(function(a){ return a.id === currentActId; });
    if (tid && currentAct) {
      currentAct.tricks.push(tid);
      saveActs();
      renderCurrentAct();
    }
  });

  if (getEl('newActBtn')) getEl('newActBtn').addEventListener('click', function(){
    var name = prompt('Enter a title for your new setlist:', 'My Custom Routine');
    if (name) {
      var newAct = { id: 'act-' + Date.now(), title: name, tricks: [] };
      acts.push(newAct);
      saveActs();
      populateActDropdowns();
      if (getEl('actSelect')) getEl('actSelect').value = newAct.id;
      renderCurrentAct();
    }
  });

  if (getEl('actListContainer')) getEl('actListContainer').addEventListener('click', function(e){
    var currentActId = getEl('actSelect') ? getEl('actSelect').value : '';
    var currentAct = acts.find(function(a){ return a.id === currentActId; });
    if (!currentAct) return;

    if (e.target.classList.contains('remove-trick')) {
      var idx = parseInt(e.target.getAttribute('data-idx'), 10);
      currentAct.tricks.splice(idx, 1);
      saveActs(); renderCurrentAct();
    } else if (e.target.classList.contains('move-up')) {
      var idx = parseInt(e.target.getAttribute('data-idx'), 10);
      if (idx > 0) {
        var temp = currentAct.tricks[idx];
        currentAct.tricks[idx] = currentAct.tricks[idx - 1];
        currentAct.tricks[idx - 1] = temp;
        saveActs(); renderCurrentAct();
      }
    } else if (e.target.classList.contains('move-down')) {
      var idx = parseInt(e.target.getAttribute('data-idx'), 10);
      if (idx < currentAct.tricks.length - 1) {
        var temp = currentAct.tricks[idx];
        currentAct.tricks[idx] = currentAct.tricks[idx + 1];
        currentAct.tricks[idx + 1] = temp;
        saveActs(); renderCurrentAct();
      }
    }
  });

  if (getEl('runActInStudioBtn')) getEl('runActInStudioBtn').addEventListener('click', function(){
    var currentActId = getEl('actSelect') ? getEl('actSelect').value : '';
    var currentAct = acts.find(function(a){ return a.id === currentActId; });
    if (!currentAct || !currentAct.tricks.length) return;

    studioAct = currentAct;
    var select = getEl('studioDeckSelect');
    var option = select.querySelector('option[value="act"]');
    if (!option) {
      option = new Option('', 'act');
      select.add(option);
    }
    option.textContent = studioAct.title;
    select.value = 'act';
    buildStudioDeck();

    var actModal = getEl('actBuilderModal');
    var studioModal = getEl('practiceStudioModal');
    if (actModal) actModal.classList.remove('open');
    if (studioModal) {
      studioModal.classList.add('open');
      getEl('closeStudioBtn').focus();
    }
  });

  populateActDropdowns();
  renderCurrentAct();
  setupTricksUI();
  refresh();

})();

document.addEventListener('DOMContentLoaded', () => {
    const STORAGE_KEY = 'scomofo_card_tricks_progress';

    // Load saved state (checkboxes flat by id, rep counts under `counts`)
    let savedStates = {};
    try {
        savedStates = JSON.parse(Profiles.storage.getItem(STORAGE_KEY)) || {};
    } catch (e) {
        savedStates = {};
    }
    if (typeof savedStates !== 'object' || savedStates === null) savedStates = {};
    const counts = (savedStates.counts && typeof savedStates.counts === 'object') ? savedStates.counts : {};

    const checkboxes = document.querySelectorAll('#practice-tracker input[type="checkbox"]');
    const fill = document.getElementById('trackerFill');
    const text = document.getElementById('trackerText');

    function persist() {
        savedStates.counts = counts;
        try {
            Profiles.storage.setItem(STORAGE_KEY, JSON.stringify(savedStates));
        } catch (e) { /* storage unavailable; tracking just won't persist */ }
    }

    // Checkbox-based progress: "N of 16 milestones"
    function updateProgress() {
        let done = 0;
        checkboxes.forEach(checkbox => { if (checkbox.checked) done++; });
        if (fill) fill.style.width = (checkboxes.length ? (done / checkboxes.length) * 100 : 0) + '%';
        if (text) text.textContent = done + ' of ' + checkboxes.length + ' milestones';
    }

    // Restore checkbox states, save on every change
    checkboxes.forEach(checkbox => {
        if (savedStates[checkbox.id] !== undefined) {
            checkbox.checked = !!savedStates[checkbox.id];
        }
        checkbox.addEventListener('change', () => {
            savedStates[checkbox.id] = checkbox.checked;
            persist();
            updateProgress();
        });
    });

    // Rep counters: reaching the target auto-checks the milestone;
    // dropping back below never unchecks it (unchecking is the user's call)
    document.querySelectorAll('#practice-tracker .reps').forEach(rep => {
        const id = rep.getAttribute('data-for');
        const target = parseInt(rep.getAttribute('data-target'), 10) || 0;
        const readout = rep.querySelector('.rep-count');
        const box = document.getElementById(id);
        const shared = {'phase1-keycard':'t1','phase2-double-lift':'t4'}[id];
        if (shared) {
            const syncStreak = p => {
                // Older counters did not track consecutive reps. Keep them visible
                // until the first scored repetition, without inventing a streak.
                const n = p.reps ? p.streak : Math.max(0, Math.min(target, parseInt(counts[id],10) || 0));
                readout.textContent = n + ' / ' + target;
                if (p.reps) {
                    counts[id] = n;
                    persist();
                }
                if (p.streak >= target && !box.checked) box.click();
            };
            syncStreak(SchoolProgress.get(shared));
            document.addEventListener('school-progress', e => {
                if (e.detail.id === shared && e.detail.kind === 'rep') syncStreak(e.detail.progress);
            });
            rep.querySelectorAll('button').forEach(btn => {
                const clean = btn.dataset.delta === '1';
                btn.textContent = clean ? '✓' : '↺';
                btn.title = clean ? 'Log a clean rep' : 'Log a miss and restart the streak';
                btn.setAttribute('aria-label', btn.title);
                btn.onclick = () => SchoolProgress.record(shared,'rep',clean,
                    shared === 't4' ? 'Check for a split corner.' : 'Find the key and leave the next card face down.');
            });
            return;
        }
        let n = parseInt(counts[id], 10) || 0;
        if (n < 0) n = 0;
        if (n > target) n = target;

        function render() {
            if (readout) readout.textContent = n + ' / ' + target;
        }
        render();

        rep.querySelectorAll('.rep-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const delta = parseInt(btn.getAttribute('data-delta'), 10) || 0;
                n = Math.min(target, Math.max(0, n + delta));
                counts[id] = n;
                if (n >= target && box && !box.checked) {
                    box.checked = true;
                    savedStates[id] = true;
                }
                persist();
                render();
                updateProgress();
            });
        });
    });

    updateProgress();
});

/* ===== Sleight School feature pack ===== */
(function(){
  "use strict";

  // --- Tag inference from title/section ---
  function inferTags(art) {
    var title = (art.querySelector("h3") && art.querySelector("h3").textContent || "").toLowerCase();
    var tags = syllabus.groups(art);
    var sec = art.closest("section");
    var secId = sec && sec.id || "";
    var secText = (sec && sec.querySelector("h2") && sec.querySelector("h2").textContent || "").toLowerCase();

    if (/force|cut-deeper|under-the-spread/.test(title)) tags.push("force");
    if (/control|break|pass|palm|side steal|cull|top change|double lift|glide|peek/.test(title)) tags.push("control");
    if (/shuffle|faro|riffle|overhand|hindu shuffle|wash|bridge/.test(title)) tags.push("shuffle");
    if (secId === "cardistry" || /cardistry|fan|spring|waterfall|sybil|flourish|scissor|helicopter|lepaul|biddle grip|mechanic/.test(title) || /flourish/.test(secText)) tags.push("cardistry");
    if (secId === "one-hand-spring" || /^ohs:|one-hand spring|one hand spring/.test(title)) tags.push("ohs");
    return [...new Set(tags)];
  }

  function injectTags() {
    document.querySelectorAll("article.trick").forEach(function(art){
      if (art.querySelector(".tag-row")) return;
      var tags = inferTags(art);
      art.setAttribute("data-tags", tags.join(" "));
      if (!tags.length) return;
      var row = document.createElement("div");
      row.className = "tag-row";
      tags.forEach(function(t){
        var s = document.createElement("span");
        s.className = "tag tag-" + t;
        s.textContent = t.replace("-", " ");
        row.appendChild(s);
      });
      var lede = art.querySelector(".lede");
      if (lede) lede.insertAdjacentElement("afterend", row);
      else {
        var h3 = art.querySelector("h3");
        if (h3) h3.insertAdjacentElement("afterend", row);
      }
    });
  }

  // --- Angle notes for sleight-heavy cards ---
  function injectAngles() {
    var defaults = {
      force: "Danger angles: audience above or hard left/right can expose a push-off or blocked index. Keep the deck chest-high and square to the room.",
      control: "Danger angles: left and right sides often flash breaks or jogs. Keep the front edge toward the audience; avoid over-rotating the deck.",
      palm: "Danger angles: the right side and below are most sensitive. Keep the palming hand natural and the arm relaxed against the body.",
      cardistry: "Display angles: prefer front or slight 3/4. Overhead cameras hide depth; phone front camera is ideal for practice film.",
      ohs: "Film from the side to judge arc and stream. Front view hides bow depth and spray direction."
    };
    document.querySelectorAll("article.trick").forEach(function(art){
      if (art.querySelector(".angle-box")) return;
      var tags = (art.getAttribute("data-tags") || "").split(/\s+/);
      var msg = "";
      if (tags.indexOf("ohs") >= 0) msg = defaults.ohs;
      else if (tags.indexOf("cardistry") >= 0) msg = defaults.cardistry;
      else if (tags.includes("force") && !tags.includes("self-worker")) msg = defaults.force;
      else if (tags.indexOf("control") >= 0) msg = defaults.control;
      if (!msg) return;
      var box = document.createElement("div");
      box.className = "angle-box";
      box.innerHTML = "<b>Angles / flash.</b> " + msg;
      var steps = art.querySelector("ol.steps");
      if (steps) steps.insertAdjacentElement("afterend", box);
      else art.appendChild(box);
    });
  }

  // --- Export progress ---
  function exportProgress() {
    var data = {
      exportedAt: new Date().toISOString(),
      mastery: SchoolProgress.snapshot(),
      ...Profiles.journal(),
      learned: JSON.parse(Profiles.storage.getItem("sleight-school-learned") || "[]"),
      bookmarks: JSON.parse(Profiles.storage.getItem("sleight-school-bookmarks") || Profiles.storage.getItem("scomofo_card_tricks_bookmarks") || "[]"),
      notes: JSON.parse(Profiles.storage.getItem("sleight-school-notes") || "{}"),
      practice: JSON.parse(Profiles.storage.getItem("scomofo_card_tricks_progress") || "{}"),
      acts: JSON.parse(Profiles.storage.getItem("sleight-school-acts") || "[]")
    };
    var blob = new Blob([JSON.stringify(data, null, 2)], {type: "application/json"});
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "sleight-school-progress.json";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  document.getElementById("exportProgressBtn").onclick = exportProgress;
  document.addEventListener("DOMContentLoaded", function(){
    injectTags();
    injectAngles();
  });
})();
