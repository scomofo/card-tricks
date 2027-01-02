'use strict';

// Local practice history is independent of the learner's manual Learned flag.
function createSchoolProgress({storage, now = Date.now, notify} = {}) {
  const key = 'sleight-school-practice-v1';
  const intervals = [1, 3, 7, 14, 30];
  const kinds = ['check', 'drill', 'rep', 'perform'];
  const valid = id => typeof id === 'string' && /^t[1-9]\d{0,2}$/.test(id) && Number(id.slice(1)) <= 250;

  // Suggested preparation, never a lock. Follow each path up to the requested
  // move, combining the foundations when a routine uses more than one skill.
  const paths = [
    [206,65,4,12], [4,76], [4,19], [4,175,190], [4,9], [65,5], [65,46,187],
    [65,51], [65,22,147], [65,7], [65,126], [65,121],
    [206,207,8,17], [8,18], [8,67], [207,23], [207,66,139],
    [206,15,25], [15,89,180,187], [15,92], [15,81], [15,55,134],
    [1,203], [1,24], [160,165], [201,59], [54,204],
    [195,2], [195,83,191], [195,99], [196,199,63], [196,91], [197,3,19],
    [200,205], [49,210], [34,53], [34,64], [206,21,130,218],
    [206,215,221,217,37], [219,80], [215,224,225],
    [35,214,226,227,228,229,230,231,234,235], [234,216], [234,237],
    [234,238], [234,239], [34,239]
  ];
  const parents = new Map();
  for (const path of paths) {
    path.slice(1).forEach((n, i) => {
      const id = 't' + n;
      if (!parents.has(id)) parents.set(id, new Set());
      parents.get(id).add('t' + path[i]);
    });
  }
  function prereqs(id) {
    const order = new Set();
    function add(target) {
      for (const parent of parents.get(target) || []) {
        if (order.has(parent)) continue;
        add(parent);
        order.add(parent);
      }
    }
    add(id);
    return [...order];
  }

  const history = new Map();
  function read(name, fallback) {
    try { return JSON.parse(storage?.getItem(name)) ?? fallback; }
    catch { return fallback; }
  }
  const count = value => Number.isSafeInteger(value) && value > 0 ? value : 0;
  // A lesson can have several open questions, missed transitions and real-deck
  // problems. Keep the old retry and mistake fields as a view of the next one.
  function gap(raw) {
    const detail = typeof raw.detail === 'string' ? raw.detail.trim().slice(0, 200) : '';
    // Before structured retries, the two readers put the step in the message.
    const old = raw.kind === 'check' ? /^Revisit step (\d+)\./ : /^Step (\d+)\./;
    const step = count(raw.step ?? Number(detail.match(old)?.[1]));
    const source = raw.source === 'simulator' ? 'simulator' : '';
    const issue = {kind:raw.kind, source, step:step <= 100 ? step : 0, detail};
    // Card order, hand and slider positions. Never persist arbitrary DOM data.
    if (Array.isArray(raw.state) && raw.state.length <= 52 &&
        raw.state.every(n => Number.isInteger(n) && n >= 0 && n <= 100)) issue.state = [...raw.state];
    return issue;
  }
  function priority(a, b) {
    return kinds.indexOf(b.kind) - kinds.indexOf(a.kind);
  }
  function entry(raw = {}) {
    const checks = count(raw.checks), drills = count(raw.drills);
    const reps = count(raw.reps), runs = count(raw.runs);
    const cleanRuns = Math.min(runs, count(raw.cleanRuns));
    const cleanReps = Math.min(reps, count(raw.cleanReps));
    const saved = Array.isArray(raw.gaps) ? raw.gaps : [{kind:raw.retry, detail:raw.mistake}];
    const gaps = saved.filter(item => kinds.includes(item?.kind)).map(gap).sort(priority);
    return {
      checks, correctChecks: Math.min(checks, count(raw.correctChecks)),
      drills, correctDrills: Math.min(drills, count(raw.correctDrills)),
      reps, cleanReps, streak: Math.min(cleanReps, count(raw.streak)),
      runs, cleanRuns, reviews: Math.min(Math.max(0, cleanRuns - 1), count(raw.reviews)),
      last: count(raw.last), due: count(raw.due), gaps
    };
  }
  for (const [id, raw] of Object.entries(read(key, {}))) {
    if (!valid(id) || !raw || typeof raw !== 'object') continue;
    const saved = entry(raw);
    if (saved.checks || saved.drills || saved.reps || saved.runs) history.set(id, saved);
  }
  function get(id) {
    const p = history.get(id) || entry();
    const attempts = p.checks + p.drills + p.reps + p.runs;
    const stage = p.reviews ? 'Retained' : p.cleanRuns ? 'Performed' :
      p.reps || p.runs ? 'Practising' : attempts ? 'Studying' : 'New';
    const gaps = p.gaps.map(gap);
    const first = gaps[0];
    return {...p, gaps, attempts, stage, weak: !!first, retry:first?.kind || '',
      retryStep:first?.step || 0, retrySource:first?.source || '', mistake:first?.detail || ''};
  }
  function snapshot() {
    return Object.fromEntries([...history.keys()].map(id => [id, get(id)]));
  }

  // Use local calendar mornings, even when a daylight-saving change intervenes.
  function afterDays(time, days) {
    const date = new Date(time);
    date.setDate(date.getDate() + days);
    return date.setHours(0, 0, 0, 0);
  }
  function record(id, kind, ok, detail = '', target = {}) {
    if (!valid(id) || !kinds.includes(kind) || typeof ok !== 'boolean') return;
    const p = history.get(id) || entry();
    p.last = now();
    if (kind === 'check') {
      p.checks++;
      if (ok) p.correctChecks++;
    } else if (kind === 'drill') {
      p.drills++;
      if (ok) p.correctDrills++;
    } else if (kind === 'rep') {
      p.reps++;
      if (ok) p.cleanReps++;
      p.streak = ok ? p.streak + 1 : 0;
    } else {
      p.runs++;
      // Only an unaided performance on or after the due day earns a longer
      // interval. Answers, isolated reps and extra runs today cannot earn it.
      if (ok) {
        const first = !p.cleanRuns || p.gaps.some(g => g.kind === 'perform');
        if (!first && p.due && p.last >= p.due) p.reviews++;
        if (first || p.last >= p.due) {
          p.due = afterDays(p.last, intervals[Math.min(p.reviews, intervals.length - 1)]);
        }
        p.cleanRuns++;
      } else {
        p.reviews = 0;
      }
    }
    // A two-move answer can prove the first transition and miss the second.
    // Credit only the steps actually tested, while counting one submission.
    const issue = gap({...target, kind, detail});
    const tested = new Set(Array.isArray(target?.passed) ? target.passed : []);
    tested.add(issue.step);
    p.gaps = p.gaps.filter(g => g.kind !== kind || g.source !== issue.source ||
      !(tested.has(g.step) || (ok && !g.step)));
    if (!ok) {
      p.gaps.unshift(issue);
      p.gaps.sort(priority);
      // An unrelated quiz miss should not bring a performance review forward.
      if (kind === 'perform' || !p.cleanRuns) p.due = afterDays(p.last, 1);
    }
    if (!p.due) p.due = afterDays(p.last, 1);
    history.set(id, p);
    try { storage?.setItem(key, JSON.stringify(Object.fromEntries(history))); }
    catch { /* A private or full browser can still use this session. */ }
    const progress = get(id);
    notify?.({id, kind, ok, progress, source:issue.source, step:issue.step});
    return progress;
  }

  function daily(ids, learnedIds = read('sleight-school-learned', []), limit = 5) {
    const available = new Set([...ids].filter(valid));
    const learned = new Set(Array.isArray(learnedIds) || learnedIds instanceof Set ? learnedIds : []);
    const picks = new Set();
    const today = now();
    const add = id => {
      if (available.has(id) && picks.size < limit) picks.add(id);
    };
    const fresh = id => !learned.has(id) && !history.has(id);
    const active = [...history.keys()].filter(id => available.has(id));
    active.sort((a, b) => history.get(a).due - history.get(b).due);
    for (const id of active) {
      const p = history.get(id);
      if (p.due && p.due <= today) add(id);
    }
    for (const id of active) {
      if (!history.get(id).gaps.length) continue;
      // Leave room for the actual retry even on a long spring progression.
      const room = Math.max(0, Math.min(2, limit - picks.size - 1));
      prereqs(id).filter(p => fresh(p) && available.has(p)).slice(0, room).forEach(add);
      add(id);
    }
    // Keep a successful drill within reach until the first performance.
    active.filter(id => !history.get(id).cleanRuns)
      .sort((a,b) => history.get(b).last - history.get(a).last).forEach(add);
    // Start with the interactive drills, then continue the beginner course.
    // A restricted pool never leaks lessons from outside the requested set.
    const starters = [1,206,65,4,10,195,196,5,160,203,215,242,246,250,38].map(n => 't' + n);
    for (const id of [...starters, ...available]) {
      if (picks.size >= limit) break;
      if (available.has(id) && fresh(id)) {
        prereqs(id).filter(fresh).forEach(add);
        add(id);
      }
    }
    // Keep a full deck possible even for someone who marked everything learned.
    for (const id of available) if (!history.has(id)) add(id);
    active.forEach(add);
    return [...picks];
  }
  return {get, record, snapshot, daily, prereqs};
}

if (typeof module !== 'undefined') module.exports = createSchoolProgress;
if (typeof window !== 'undefined') {
  let storage;
  try { storage = window.Profiles?.storage || window.localStorage; } catch { /* Blocked site data. */ }
  window.SchoolProgress = createSchoolProgress({
    storage,
    notify: detail => document.dispatchEvent(new CustomEvent('school-progress', {detail}))
  });
}
