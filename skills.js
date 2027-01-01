// The tree uses the same preparation as the lesson reader. Nothing here gates a lesson.
(() => {
  'use strict';

  const routines = ['t10', 't24', 't12', 't18', 't19', 't25', 't17', 't23', 't59', 't187', 't242', 't250'];

  function makeTree(ids, progress, learned) {
    const lessons = new Set(ids);
    const preparation = new Map(ids.map(id => [id, progress.prereqs(id).filter(p => lessons.has(p))]));
    const parents = new Map(), children = new Map(ids.map(id => [id, []]));
    for (const [id, before] of preparation) {
      // prereqs is transitive. A skill covered by another parent belongs on
      // that branch, without a second shortcut line to the target.
      const included = new Set(before.flatMap(p => preparation.get(p)));
      const direct = before.filter(p => !included.has(p));
      parents.set(id, direct);
      direct.forEach(p => children.get(p).push(id));
    }

    const done = id => Boolean(progress.get(id).cleanRuns || learned(id));
    function describe(id) {
      const before = preparation.get(id);
      const missing = before.filter(p => !done(p));
      const p = progress.get(id);
      const status = p.retry ? 'Try again' : p.reviews ? 'Retained' : p.cleanRuns ? 'Performed' :
        learned(id) ? 'Learned' : p.attempts ? p.stage : missing.length ?
          missing.length + (missing.length === 1 ? ' skill to learn' : ' skills to learn') : 'Ready to try';
      const next = done(id) ? id : missing[0] || id;
      return {before, missing, parents:parents.get(id), children:children.get(id), status, next, done:done(id)};
    }

    return {describe, done};
  }

  function mount(container, {syllabus, progress}) {
    const doc = container.ownerDocument;
    doc.title = 'Skill tree · Sleight School';
    const {ids} = syllabus;
    const data = new Map(ids.map(id => {
      const article = doc.getElementById(id);
      return [id, {
        title:article.querySelector('h3').textContent.trim(),
        chapter:article.closest('section').querySelector('h2').firstChild.textContent.trim(),
        summary:article.querySelector('.lede').textContent.trim(),
        learned:article.querySelector('.learned input')
      }];
    }));
    const title = id => data.get(id).title;
    const tree = makeTree(ids, progress, id => data.get(id).learned.checked);
    const key = 'sleight-school-skill-focus';
    let focus = 't4', filter = 'all';
    try {
      const last = sessionStorage.getItem(key);
      if (data.has(last)) focus = last;
    } catch { /* Storage is optional. */ }

    container.innerHTML = `
      <div class="st-head">
        <div><h1>Skill tree</h1><p>Pick a lesson to see what to learn first and where it leads.</p></div>
        <button class="st-browse" type="button" aria-haspopup="dialog">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
          Find a lesson
        </button>
      </div>
      <div class="st-next"></div>
      <section class="st-map" aria-label="Lesson connections">
        <svg class="st-lines" aria-hidden="true" width="100%" height="100%"></svg>
        <section class="st-goal"></section>
        <section class="st-prep"></section>
        <section class="st-follow"></section>
      </section>
      <p class="st-caption">A checkmark means you marked the lesson learned or performed it from memory. Open any lesson at any time.</p>
      <div class="st-head st-sub">
        <h2>Routine goals</h2>
        <div class="st-filters" role="group" aria-label="Filter routines">
          <button type="button" data-filter="all">All</button>
          <button type="button" data-filter="ready">Ready to try</button>
          <button type="button" data-filter="near">One skill away</button>
        </div>
      </div>
      <div class="st-routines"></div>
      <dialog class="st-picker" aria-label="Find a lesson">
        <div class="st-head">
          <h2>Find a lesson</h2>
          <button type="button" aria-label="Close" class="st-close">×</button>
        </div>
        <div class="st-search">
          <input type="search" aria-label="Lesson name or number" placeholder="Name or number" autofocus>
          <select aria-label="Chapter"><option value="">All chapters</option></select>
        </div>
        <p role="status"></p>
        <div class="st-results"></div>
      </dialog>`;
    const $ = selector => container.querySelector(selector);
    const map = $('.st-map'), left = $('.st-prep'), goal = $('.st-goal'), right = $('.st-follow');
    const dialog = $('.st-picker'), query = $('.st-search input'), chapter = $('.st-search select');
    const lines = $('.st-lines');
    const el = (tag, text, cls) => {
      const node = doc.createElement(tag);
      if (cls) node.className = cls;
      if (text) node.textContent = text;
      return node;
    };
    const link = (text, dest) => {
      const a = el('a', text + ' →', 'school-btn');
      a.href = dest;
      return a;
    };
    function choose(id) {
      if (dialog.open) dialog.close();
      focus = id;
      try { sessionStorage.setItem(key, id); } catch { /* Session only. */ }
      render();
      goal.querySelector('h2').focus({preventScroll:true});
      $('.st-next').scrollIntoView({block:'start'});
    }

    function lessonButton(id, next = false) {
      const {status, done} = tree.describe(id);
      const button = el('button', '', 'st-node');
      button.type = 'button';
      button.dataset.lesson = id;
      button.classList.toggle('st-done', done);
      button.classList.toggle('st-step', next);
      const badge = el('span', done ? '✓' : id.slice(1));
      badge.setAttribute('aria-hidden', 'true');
      const caption = el('span');
      caption.append(el('b', title(id)), el('small', next ? 'Next step' : status));
      button.append(badge, caption);
      button.onclick = () => choose(id);
      return button;
    }

    function routinesList() {
      const grid = $('.st-routines');
      grid.replaceChildren();
      for (const button of $('.st-filters').children) {
        button.setAttribute('aria-pressed', String(filter === button.dataset.filter));
      }
      for (const id of routines) {
        const {missing, done, before} = tree.describe(id);
        if (filter !== 'all' && (done || missing.length !== (filter === 'ready' ? 0 : 1))) continue;
        const button = lessonButton(id);
        if (id === focus) button.setAttribute('aria-current', 'true');
        if (!done && missing.length === 1) button.querySelector('small').textContent = 'Learn ' + title(missing[0]) + ' first';
        if (!done && before.length && !missing.length) button.querySelector('small').textContent = 'Ready · All skills learned';
        grid.append(button);
      }
      if (!grid.children.length) grid.append(el('p', 'No routines in this group. Choose All to see every goal.'));
    }

    function render() {
      const {before, children, next, missing, done} = tree.describe(focus);
      const state = progress.get(next);
      const nextRow = $('.st-next');
      const mode = School.modeFor(next);
      const label = {watch:'Watch', learn:'Learn', practise:'Practise', perform:'Perform', simulate:'Simulate'}[mode];
      const href = School.lessonUrl({id:next, prefix:'#'}, mode);
      const plan = el('div');
      const detail = next !== focus ? 'Next step' : state.retry ? 'Try again' :
        done ? 'Review' : 'Ready to try';
      plan.append(el('small', detail), el('strong', title(next)));
      const cta = link(label, href);
      cta.setAttribute('aria-label', label + ' ' + title(next));
      nextRow.replaceChildren(plan, cta);

      const entry = data.get(focus);
      goal.innerHTML = `
        <div class="st-fan" aria-hidden="true"><i></i><i></i><i></i></div>
        <small></small><h2 tabindex="-1"></h2><p></p>`;
      const suit = Number(focus.slice(1)) % 4;
      goal.querySelector('i:last-child').innerHTML = window.SchoolCards.face(1,suit);
      goal.querySelector('small').textContent = 'Lesson ' + focus.slice(1) + ' · ' + tree.describe(focus).status;
      goal.querySelector('h2').textContent = entry.title;
      goal.querySelector('p').textContent = entry.summary;
      goal.append(link('Open lesson', '#' + focus));

      left.replaceChildren(el('h3','Learn first'));
      if (before.length) {
        left.firstChild.append(el('small', (before.length - missing.length) + ' / ' + before.length));
        before.forEach((id, i) => {
          const button = lessonButton(id, next === id);
          const parents = tree.describe(id).parents;
          if (parents.includes(before[i-1])) button.classList.add('st-continues');
          if (parents.length) button.setAttribute('aria-description', 'Builds on ' + parents.map(title).join(', '));
          left.append(button);
        });
      } else {
        left.append(el('p','You can start with this lesson. No earlier skill is listed.'));
      }
      right.classList.toggle('st-linked', Boolean(children.length));
      if (children.length) {
        right.replaceChildren(el('h3','Leads to'));
        children.forEach(id => right.append(lessonButton(id)));
      } else {
        right.replaceChildren(el('h3','Same chapter'));
        // Show genuine neighbours but never draw a prerequisite edge to them.
        const related = ids.filter(id => data.get(id).chapter === entry.chapter);
        const index = related.indexOf(focus);
        related.slice(index+1).concat(related.slice(0,index)).slice(0,3).forEach(id => right.append(lessonButton(id)));
      }
      routinesList();
      draw();
    }

    function draw() {
      lines.replaceChildren();
      if (!lines.getClientRects().length) return;
      const origin = lines.getBoundingClientRect();
      const box = node => {
        const rect = node.getBoundingClientRect();
        return {x:rect.left-origin.left, y:rect.top-origin.top, right:rect.right-origin.left,
          bottom:rect.bottom-origin.top, mid:(rect.top+rect.bottom)/2-origin.top};
      };
      function path(d, finished) {
        const line = doc.createElementNS('http://www.w3.org/2000/svg','path');
        line.setAttribute('d', d);
        if (finished) line.classList.add('st-finished');
        lines.append(line);
      }
      const bridge = (from,to,finished) => {
        const halfway = (from.right + to.x) / 2;
        path(`M${from.right} ${from.mid} C${halfway} ${from.mid} ${halfway} ${to.mid} ${to.x} ${to.mid}`,finished);
      };
      const centre = box(goal);
      const {before, children, parents} = tree.describe(focus);
      const positions = new Map([...map.querySelectorAll('[data-lesson]')].map(node => [node.dataset.lesson,box(node)]));
      const loc = id => positions.get(id);
      for (const id of before) {
        const to = loc(id);
        for (const p of tree.describe(id).parents) {
          const from = loc(p);
          if (to.y - from.bottom < 32) path(`M${from.x+29} ${from.bottom} V${to.y}`,tree.done(p));
          else path(`M${from.x} ${from.mid} h-5 q-12 0 -12 12 V${to.mid-12} q0 12 12 12 h5`,tree.done(p));
        }
      }
      function join(x) {
        const dot = doc.createElementNS('http://www.w3.org/2000/svg','circle');
        dot.setAttribute('cx', x);
        dot.setAttribute('cy', centre.mid);
        dot.setAttribute('r', 3);
        lines.append(dot);
      }
      for (const p of parents) bridge(loc(p),centre,tree.done(p));
      for (const c of children) bridge(centre,loc(c),tree.done(focus));
      if (parents.length) join(centre.x);
      if (children.length) join(centre.right);
    }

    const normal = s => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g,' ').trim();
    function find() {
      const term = normal(query.value);
      const matches = ids.filter(id => {
        const entry = data.get(id);
        if (chapter.value && entry.chapter !== chapter.value) return false;
        return !term || id === term || id.slice(1) === term || normal(entry.title).includes(term);
      });
      $('dialog p').textContent = matches.length ? matches.length + (matches.length === 1 ? ' lesson' : ' lessons') :
        'No matches. Try another name or chapter.';
      const results = $('.st-results');
      results.replaceChildren(...matches.map(id => lessonButton(id)));
      results.scrollTop = 0;
    }
    for (const cat of new Set([...data.values()].map(x => x.chapter))) chapter.append(el('option',cat));
    $('.st-browse').onclick = () => {
      query.value = '';
      chapter.value = '';
      find();
      dialog.showModal();
      query.focus();
    };
    $('.st-close').onclick = () => dialog.close();
    chapter.onchange = query.oninput = find;
    query.onkeydown = event => {
      if (event.key === 'Enter' && !event.isComposing) $('.st-results button')?.click();
    };
    for (const button of $('.st-filters').children) button.onclick = () => {
      filter = button.dataset.filter;
      routinesList();
    };

    function refresh() {
      render();
      if (dialog.open) find();
    }
    const observer = new ResizeObserver(draw);
    observer.observe(map);
    observer.observe(left);
    observer.observe(goal);
    observer.observe(right);
    doc.addEventListener('school-progress', refresh);
    doc.addEventListener('lessonstatechange', refresh);
    render();
    return () => {
      observer.disconnect();
      doc.removeEventListener('school-progress', refresh);
      doc.removeEventListener('lessonstatechange', refresh);
      if (dialog.open) dialog.close();
      container.replaceChildren();
    };
  }

  if (typeof module !== 'undefined') module.exports = {makeTree, routines};
  if (typeof window !== 'undefined') window.SkillTree = {mount};
})();
