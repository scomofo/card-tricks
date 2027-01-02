// Guest keys are the original local-only school. A linked device keeps a single
// atomic, versioned copy alongside them, so signing out restores the guest.
(() => {
  'use strict';
  const localKey = 'sleight-school-device-v1';
  const historyKey = 'sleight-school-history',
    goalKey = 'sleight-school-goal';
  const keys = [
    'sleight-school-learned',
    'sleight-school-bookmarks',
    'sleight-school-notes',
    'sleight-school-acts',
    'scomofo_card_tricks_progress',
    'sleight-school-practice-v1',
    historyKey,
    goalKey
  ];
  let device,
    available = true;
  try {
    device = JSON.parse(localStorage.getItem(localKey));
    if (!device?.id || !device.data) device = null;
  } catch {
    available = false;
  }

  let timer,
    syncing,
    remote,
    message = '',
    expired = false,
    leaving = false;
  let render = () => {};
  const notice = document.getElementById('profileNotice');
  function updateNotice() {
    notice.hidden = !message || location.hash === '#profile';
    notice.textContent = message ? message + ' Open profile →' : '';
  }
  window.addEventListener('hashchange', updateNotice);
  const read = (key, fallback) => {
    try {
      return JSON.parse(storage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  };
  const storage = {
    getItem(key) {
      if (!device) return localStorage.getItem(key);
      return Object.hasOwn(device.data, key) ? JSON.stringify(device.data[key]) : null;
    },
    setItem(key, value) {
      if (!device) {
        localStorage.setItem(key, value);
        if (key === 'sleight-school-acts') render();
        return;
      }
      if (!keys.includes(key) || this.getItem(key) === value) return;
      device.data[key] = JSON.parse(value);
      device.dirty = true;
      queue();
      persist();
      render();
    }
  };
  function persist() {
    try {
      localStorage.setItem(localKey, JSON.stringify(device));
    } catch (error) {
      warn('Device storage is full. Export your progress before leaving.');
      throw error;
    }
  }
  function warn(text) {
    message = text;
    updateNotice();
    const link = document.getElementById('openProfile');
    link.toggleAttribute('data-alert', Boolean(text));
    link.title = text || 'Your profile';
    render();
  }
  async function request(action, data = {}) {
    const response = await fetch('api/' + action, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'X-Sleight-School': '1' },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(12000)
    });
    if (response.ok) return response.json();
    const error = new Error(
      {
        400: 'Please check the profile details.',
        401:
          action === 'link'
            ? 'This code is invalid or expired. Generate a new code on the linked device.'
            : 'The device session has ended. Export any unsynced practice before disconnecting.',
        403: 'This device is no longer linked to this profile.',
        409: 'Another device has saved a newer copy.',
        413: 'This profile exceeds the 1 MB limit. Export a copy and shorten long notes.',
        429: 'Too many attempts. Wait one minute and try again.'
      }[response.status] || 'Sync is unavailable on this server.'
    );
    error.status = response.status;
    if (response.status === 409 && action === 'save') error.remote = await response.json();
    throw error;
  }
  const failure = (err) =>
    err.name === 'QuotaExceededError'
      ? 'Device storage is full. Export your progress before leaving.'
      : err.status
        ? err.message
        : 'Couldn’t reach the server. Practice is still saved on this device.';
  function switchTo(next) {
    if (next) localStorage.setItem(localKey, JSON.stringify(next));
    else localStorage.removeItem(localKey);
    leaving = true;
    clearTimeout(timer);
    sessionStorage.removeItem('sleight-school-daily');
    sessionStorage.removeItem('sleight-school-skill-focus');
    location.reload();
  }
  function queue() {
    clearTimeout(timer);
    timer = setTimeout(sync, 550);
  }
  // Only save against the revision we read. Never overwrite concurrent work.
  function sync() {
    if (!device || leaving || remote || expired) return;
    if (syncing) return syncing;
    if (!navigator.onLine) {
      if (device.dirty) warn('Saved on this device. Sync will resume when you reconnect.');
      return;
    }
    clearTimeout(timer);
    syncing = (async () => {
      const { id, version, data, dirty } = device;
      const sent = JSON.stringify(data);
      try {
        const result = await request(dirty ? 'save' : 'read', { id, version, data: dirty ? data : undefined });
        if (leaving) return;
        if (dirty) {
          Object.assign(device, result);
          device.dirty = sent !== JSON.stringify(device.data);
          persist();
        } else if (!result.unchanged) {
          if (result.id !== id) {
            expired = true;
            return warn('A different profile is linked to this browser.');
          }
          // At the start of a day load a clean copy automatically, but never
          // interrupt a lesson, active modal or edits on this device.
          if (
            !device.dirty &&
            !document.getElementById('today').hidden &&
            !document.querySelector('.modal-overlay.open')
          )
            return switchTo(result);
          remote = result;
        }
        warn(remote ? 'New practice is available from another device.' : '');
        if (device.dirty && !remote) queue();
      } catch (err) {
        remote = err.remote;
        expired = [401, 403].includes(err.status);
        if (err.status === 401 && !device.dirty) return switchTo(null);
        warn(failure(err));
      } finally {
        syncing = null;
        render();
      }
    })();
    return syncing;
  }
  window.addEventListener('storage', (event) => {
    if ((event.key !== localKey && event.key !== null) || leaving || (!device && !event.newValue)) return;
    const next = JSON.parse(event.newValue);
    if (next?.id !== device?.id || JSON.stringify(next?.data) !== JSON.stringify(device?.data)) {
      leaving = true;
      location.reload();
    } else device = next;
  });
  window.addEventListener('online', sync);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || device?.dirty) sync();
  });
  if (device) {
    window.addEventListener('DOMContentLoaded', sync);
    setInterval(() => {
      if (!document.hidden) sync();
    }, 30000);
  }

  function journal() {
    const history = read(historyKey, []);
    const goal = read(goalKey, 3);
    return {
      history: Array.isArray(history) ? history : [],
      goal: Number.isInteger(goal) && goal >= 1 && goal <= 7 ? goal : 3
    };
  }
  document.addEventListener('school-progress', ({ detail: e }) => {
    const { history } = journal();
    history.unshift({ id: e.id, time: e.progress.last, kind: e.kind, ok: e.ok, source: e.source, step: e.step });
    try {
      storage.setItem(historyKey, JSON.stringify(history.slice(0, 500)));
    } catch {
      warn('Could not store practice history.');
    }
    render();
  });

  function mount(root) {
    document.title = 'Your profile · Sleight School';
    root.innerHTML = `
      <header><div><h1></h1><p></p></div>
        <button class="pf-link" id="pfExport">Export progress ↓</button>
      </header>
      <div class="pf-grid">
        <div>
          <section class="pf-week">
            <div><h2>This week</h2>
            <label>Goal <select aria-label="Weekly practice goal"></select></label></div>
            <strong></strong><ol></ol>
            <a href="#today">Go to today’s practice →</a>
          </section>
          <section class="pf-list"><h2>Practice history</h2><ol></ol>
            <button class="pf-link" hidden>Show more</button>
          </section>
        </div>
        <div>
          <section class="pf-sync"><h2>Device sync</h2>
          <p class="pf-state"></p><p class="pf-message" role="status"></p>
          <div class="pf-controls"></div></section>
          <section class="pf-acts"><h2>Saved routines</h2><div></div>
            <button class="pf-link">Edit in act builder →</button></section>
        </div>
      </div>`;
    const find = (sel) => root.querySelector(sel);
    const el = (tag, text) => {
      const node = document.createElement(tag);
      node.textContent = text;
      return node;
    };
    find('h1').textContent = device?.name || 'Your practice';
    find('#pfExport').onclick = () => document.getElementById('exportProgressBtn').click();
    find('.pf-acts button').onclick = () => document.getElementById('openActBuilderBtn').click();
    const goalSelect = find('.pf-week select');
    for (let i = 1; i <= 7; i++) goalSelect.add(new Option(i + (i === 1 ? ' day' : ' days'), i));
    goalSelect.onchange = () => {
      try {
        storage.setItem(goalKey, goalSelect.value);
      } catch {
        warn('Enable site storage to keep your weekly goal.');
      }
      render();
    };
    let limit = 8,
      busy = false,
      mounted = true;
    const more = find('.pf-list button');
    more.onclick = () => {
      limit += 15;
      render();
    };
    const controls = find('.pf-controls'),
      state = find('.pf-state');
    function paint() {
      const { goal, history } = journal();
      const progress = Object.values(SchoolProgress.snapshot());
      const runs = progress.reduce((a, b) => a + b.cleanRuns, 0);
      const attempts = progress.reduce((a, b) => a + b.attempts, 0);
      find('header p').textContent =
        attempts +
        (attempts === 1 ? ' attempt' : ' attempts') +
        ' · ' +
        runs +
        (runs === 1 ? ' clean performance' : ' clean performances');
      const days = new Set(
        [...history.map((e) => e.time), ...progress.map((p) => p.last)].map((t) => new Date(t).toDateString())
      );
      const today = new Date();
      const monday = new Date(today);
      monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
      goalSelect.value = goal;
      let count = 0;
      const strip = find('.pf-week ol');
      strip.replaceChildren();
      for (let i = 0; i < 7; i++) {
        const date = new Date(monday);
        date.setDate(date.getDate() + i);
        const done = days.has(date.toDateString());
        const li = el('li', date.toLocaleDateString(undefined, { weekday: 'short' }));
        li.append(el('span', done ? '✓' : date.getDate()));
        li.classList.toggle('pf-done', done);
        if (today.toDateString() === date.toDateString()) li.setAttribute('aria-current', 'date');
        if (done) count++;
        strip.append(li);
      }
      find('.pf-week strong').textContent =
        count + ' of ' + goal + (goal === 1 ? ' day' : ' days') + (count >= goal ? ' · Goal reached' : '');
      const list = find('.pf-list ol');
      list.replaceChildren();
      const titles = { rep: 'Real-deck rep', perform: 'Performance', drill: 'Drill', check: 'Check' };
      // Before per-attempt history, we only know a lesson’s most recent practice.
      const entries = [
        ...history,
        ...Object.entries(SchoolProgress.snapshot())
          .filter(([id, p]) => !history.some((e) => e.id === id && e.time === p.last))
          .map(([id, p]) => ({ id, time: p.last }))
      ].sort((a, b) => b.time - a.time);
      for (const e of entries.slice(0, limit)) {
        const item = document.createElement('li');
        const a = el('a', document.getElementById(e.id).querySelector('h3').textContent);
        a.href = School.lessonUrl({ id: e.id, prefix: '#' }, School.modeFor(e.id));
        const title = e.source === 'simulator' ? 'Spectator' : titles[e.kind] || 'Last practice';
        const info =
          title +
          (e.step ? ' · Step ' + e.step : '') +
          ' · ' +
          new Date(e.time).toLocaleString(undefined, {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
          });
        a.append(el('small', info));
        if (e.kind) a.append(el('span', e.ok ? 'Clean' : 'Retry'));
        a.classList.toggle('pf-miss', e.ok === false);
        item.append(a);
        list.append(item);
      }
      if (!entries.length) list.append(el('li', 'Try a drill or a quick check to log your first practice.'));
      more.hidden = entries.length <= limit;
      const acts = find('.pf-acts div');
      acts.replaceChildren();
      for (const act of read('sleight-school-acts', [])) {
        const routine = el('details', '');
        routine.append(el('summary', act.title + ' · ' + act.tricks.length));
        for (const id of act.tricks) {
          const link = el('a', document.getElementById(id).querySelector('h3').textContent);
          link.href = '#perform/' + id;
          routine.append(link);
        }
        if (!act.tricks.length) routine.append(el('p', 'Add lessons in the act builder.'));
        acts.append(routine);
      }
      find('.pf-message').textContent = message;
      if (device) {
        state.textContent = device.dirty
          ? 'Changes waiting to sync.'
          : 'Last synced ' + new Date(device.updated).toLocaleString();
        find('.pf-conflict').hidden = !remote;
        find('#pfReplace').hidden = !device.dirty;
        find('#pfSave').disabled = Boolean(remote || expired || busy);
        find('#pfCode').disabled = Boolean(remote || expired || busy);
      }
    }
    function run(fn) {
      return async (event) => {
        event.preventDefault();
        if (busy) return;
        busy = true;
        controls.setAttribute('aria-busy', 'true');
        try {
          await fn();
        } catch (err) {
          if (!device && err.status === 409) {
            warn('This browser already has a linked profile. Restore it or disconnect first.');
            find('.pf-resume').hidden = false;
          } else warn(failure(err));
        } finally {
          busy = false;
          controls.removeAttribute('aria-busy');
          render();
        }
      };
    }
    if (device) {
      controls.innerHTML = `
        <div class="pf-conflict" hidden>
          <p>Export your device copy first if you want to keep both versions.</p>
          <button class="school-btn" id="pfLoad">Load cloud copy</button>
          <button class="pf-link" id="pfReplace">Replace cloud with this device</button>
        </div>
        <button class="school-btn" id="pfSave">Sync now</button>
        <button class="pf-link" id="pfCode">Link another device</button>
        <div class="pf-pair" role="status" hidden><code></code>
          <p>Open Profile on the other device and enter this code within five minutes. Anyone with the code can access your profile.</p>
        </div>
        <details><summary>Manage profile</summary>
          <p>Keep another linked device for access. There is no email recovery. Each session lasts 90 days. Only use trusted devices. Offline copies remain accessible until those devices reconnect.</p>
          <button class="pf-link" id="pfLogout">Disconnect this device</button>
          <button class="pf-link" id="pfDelete">Delete cloud profile</button>
        </details>`;
      find('#pfSave').onclick = run(async () => {
        await sync();
      });
      find('#pfLoad').onclick = () => {
        if (!device.dirty || confirm('Replace unsynced edits on this device with the cloud copy?'))
          switchTo(remote);
      };
      find('#pfReplace').onclick = run(async () => {
        if (!confirm('Replace the newer cloud version with all practice from this device?')) return;
        device.version = remote.version;
        remote = null;
        persist();
        await sync();
      });
      find('#pfCode').onclick = run(async () => {
        await sync();
        if (remote || device.dirty || expired) return;
        const result = await request('code', { id: device.id });
        if (!mounted) return;
        find('code').textContent = result.code;
        find('.pf-pair').hidden = false;
        setTimeout(() => {
          if (mounted && find('code').textContent === result.code) find('.pf-pair').hidden = true;
        }, 300000);
      });
      find('#pfLogout').onclick = run(async () => {
        await sync();
        if (
          !confirm(
            'Remove the linked copy and return to guest practice? ' +
              (device.dirty ? 'Unsynced edits will be lost. ' : '') +
              'You’ll need another linked device to regain access.'
          )
        )
          return;
        try {
          await request('logout');
        } catch (error) {
          if (
            !confirm(
              'The server did not confirm sign-out. Remove the local copy now? Clear this site’s cookies before sharing this browser.'
            )
          )
            return;
        }
        switchTo(null);
      });
      find('#pfDelete').onclick = run(async () => {
        if (
          !confirm(
            'Permanently delete this cloud profile and revoke access on all devices? Your guest practice will stay here.'
          )
        )
          return;
        await request('delete', { id: device.id });
        switchTo(null);
      });
    } else {
      state.textContent = available
        ? 'Practice is saved on this device.'
        : 'Enable site storage to save practice.';
      if (available && location.protocol !== 'file:')
        request('status')
          .then((result) => {
            if (!mounted || !result.sync) return;
            controls.innerHTML = `
          <div class="pf-resume" hidden>
            <button class="school-btn" id="pfResume">Restore linked profile</button>
            <button class="pf-link" id="pfForget">Disconnect</button>
          </div>
          <p>Creating a profile copies your progress, notes, routines and goals to this server. Guest practice stays separate. Videos, audio and chats stay on your device.</p>
          <form id="pfCreate"><label>Display name<input name="name" required maxlength="36" autocomplete="nickname" placeholder="Your name"></label>
            <button class="school-btn">Create cloud profile</button></form>
          <details><summary>Already have a profile?</summary>
            <form id="pfLink"><label>One-time code<input name="code" required maxlength="24" autocomplete="one-time-code" placeholder="XXXX-XXXX-XXXX"></label>
            <button class="school-btn">Link this device</button></form>
          </details>`;
            find('#pfResume').onclick = run(async () => switchTo(await request('read')));
            find('#pfForget').onclick = run(async () => {
              if (!confirm('Disconnect the existing session? You’ll need another linked device for access.'))
                return;
              await request('logout');
              switchTo(null);
            });
            const create = find('#pfCreate'),
              link = find('#pfLink');
            create.onsubmit = run(async () => {
              const name = create.elements.name.value.trim();
              if (!name) return warn('Choose a display name.');
              const data = Object.fromEntries(keys.map((k) => [k, read(k, null)]).filter(([, v]) => v !== null));
              switchTo(await request('create', { name, data }));
            });
            link.onsubmit = run(async () => switchTo(await request('link', { code: link.elements.code.value })));
          })
          .catch(() => {
            state.textContent =
              'Practice is saved on this device. Cloud sync requires a connected Sleight School server.';
          });
    }
    render = paint;
    paint();
    if (device) sync();
    return () => {
      mounted = false;
      render = () => {};
      root.replaceChildren();
    };
  }
  window.Profiles = { storage, journal, mount };
})();
