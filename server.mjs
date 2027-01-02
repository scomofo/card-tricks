// Optional same-origin sync server. The static client still runs on GitHub Pages.
import { createServer } from 'node:http';
import { randomBytes, createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, createReadStream, statSync } from 'node:fs';
import { extname, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm'
};
function asset(req, res, path) {
  const file = path === '/' ? 'index.html' : path.slice(1);
  const type = types[extname(file)];
  if (
    !['GET', 'HEAD'].includes(req.method) ||
    !type ||
    !/^(?:index\.html|manifest\.json|[a-z0-9-]+\.(?:js|css)|(?:assets|boards)\/(?:[\w-]+\/)*[\w-]+\.[\w]+)$/.test(
      file
    )
  )
    return res.writeHead(404).end();
  const src = resolve(root, file);
  const stat = statSync(src, { throwIfNoEntry: false });
  if (!stat?.isFile()) return res.writeHead(404).end();
  const size = stat.size;
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', file.startsWith('boards/') ? 'public, max-age=86400' : 'no-cache');
  res.setHeader('Accept-Ranges', 'bytes');
  const range = req.headers.range;
  let start = 0,
    end = size - 1;
  if (range) {
    const parts = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (parts) {
      start = parts[1] ? Number(parts[1]) : Math.max(0, size - Number(parts[2]));
      if (parts[1] && parts[2]) end = Math.min(end, Number(parts[2]));
    }
    if (!parts || start > end) return res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
    res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
    res.statusCode = 206;
  }
  res.setHeader('Content-Length', end - start + 1);
  if (req.method === 'HEAD' || !size) return res.end();
  createReadStream(src, { start, end })
    .on('error', () => res.destroy())
    .pipe(res);
}

const lesson = (id) => typeof id === 'string' && /^t[1-9]\d{0,2}$/.test(id) && Number(id.slice(1)) <= 250;
const object = (value) => value && typeof value === 'object' && !Array.isArray(value);
const list = (v, test) => Array.isArray(v) && v.every(test);
const count = (n) => Number.isSafeInteger(n) && n >= 0;
const kind = (k) => ['check', 'drill', 'rep', 'perform'].includes(k);
const map = (v, keys, values) => object(v) && Object.entries(v).every(([k, item]) => keys(k) && values(item));
const milestone = (k) => /^phase[1-4]-[a-z-]+$/.test(k);
const timestamp = (t) => count(t) && t <= 8640000000000000;
function practice(p) {
  if (!object(p)) return false;
  for (const k of ['last', 'due']) if (k in p && !timestamp(p[k])) return false;
  for (const k of [
    'checks',
    'correctChecks',
    'drills',
    'correctDrills',
    'reps',
    'cleanReps',
    'runs',
    'cleanRuns',
    'reviews',
    'streak'
  ])
    if (k in p && !count(p[k])) return false;
  return (
    !('gaps' in p) ||
    list(
      p.gaps,
      (g) =>
        object(g) &&
        kind(g.kind) &&
        (!('step' in g) || (count(g.step) && g.step <= 100)) &&
        (!('detail' in g) || typeof g.detail === 'string') &&
        (!('state' in g) || list(g.state, (n) => count(n) && n <= 100))
    )
  );
}
const schema = {
  'sleight-school-learned': (v) => list(v, lesson),
  'sleight-school-bookmarks': (v) => list(v, lesson),
  'sleight-school-notes': (v) => map(v, lesson, (s) => typeof s === 'string'),
  'sleight-school-acts': (v) =>
    list(
      v,
      (a) =>
        object(a) &&
        typeof a.id === 'string' &&
        /^[\w-]+$/.test(a.id) &&
        typeof a.title === 'string' &&
        list(a.tricks, lesson)
    ),
  scomofo_card_tricks_progress: (v) =>
    object(v) &&
    Object.entries(v).every(([k, n]) =>
      k === 'counts' ? map(n, milestone, count) : milestone(k) && typeof n === 'boolean'
    ),
  'sleight-school-practice-v1': (v) => map(v, lesson, practice),
  'sleight-school-history': (v) =>
    list(
      v,
      (e) =>
        object(e) &&
        lesson(e.id) &&
        kind(e.kind) &&
        typeof e.ok === 'boolean' &&
        timestamp(e.time) &&
        (!('step' in e) || (count(e.step) && e.step <= 100))
    ),
  'sleight-school-goal': (v) => count(v) && v >= 1 && v <= 7
};
function valid(data) {
  return (
    map(
      data,
      (k) => Object.hasOwn(schema, k),
      () => true
    ) && Object.entries(data).every(([k, v]) => schema[k](v))
  );
}
const digest = (token) => createHash('sha256').update(token).digest('hex');
const lifetime = 90 * 86400;
const limit = 1024 * 1024;

export function schoolServer(filename = ':memory:', now = Date.now) {
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, data TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1, updated INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS devices (
      hash TEXT PRIMARY KEY, profile TEXT REFERENCES profiles(id) ON DELETE CASCADE, expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS codes (
      hash TEXT PRIMARY KEY, profile TEXT UNIQUE REFERENCES profiles(id) ON DELETE CASCADE, expires INTEGER NOT NULL
    );
  `);
  const limits = new Map();
  function throttled(ip) {
    const minute = Math.floor(now() / 60000);
    if (limits.get(ip)?.minute !== minute) {
      if (limits.size > 5000) for (const [k, v] of limits) if (v.minute !== minute) limits.delete(k);
      limits.set(ip, { minute, n: 0 });
    }
    return ++limits.get(ip).n > 20;
  }
  async function api(req, res, path) {
    const send = (status, body = {}) => res.writeHead(status).end(JSON.stringify(body));
    const h = req.headers;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    // No cross-origin allowances. The custom header forces CORS preflight.
    if (
      req.method !== 'POST' ||
      h['x-sleight-school'] !== '1' ||
      h['content-type'] !== 'application/json' ||
      (h['sec-fetch-site'] && h['sec-fetch-site'] !== 'same-origin')
    )
      return send(403);
    if (path === 'status') return send(200, { sync: true });
    if (['create', 'link', 'code'].includes(path) && throttled(req.socket.remoteAddress)) return send(429);
    let body;
    try {
      const chunks = [];
      let n = 0;
      for await (const chunk of req) {
        if ((n += chunk.length) > limit) return send(413);
        chunks.push(chunk);
      }
      body = JSON.parse(Buffer.concat(chunks).toString());
      if (!object(body)) return send(400);
    } catch {
      return send(400);
    }

    const time = now();
    function cookie(value) {
      const secure = !/^(?:localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(h.host);
      res.setHeader(
        'Set-Cookie',
        'school_device=' +
          value +
          '; Path=/api/; HttpOnly; SameSite=Strict; Max-Age=' +
          (value ? lifetime : 0) +
          (secure ? '; Secure' : '')
      );
    }
    const secret = (h.cookie || '').match(/(?:^|;\s*)school_device=([\da-f]{64})(?:;|$)/)?.[1];
    const hash = digest(secret || '');
    const session = db.prepare('SELECT profile FROM devices WHERE hash=? AND expires>?').get(hash, time);
    function read(id) {
      const row = db.prepare('SELECT * FROM profiles WHERE id=?').get(id);
      return { ...row, data: JSON.parse(row.data) };
    }
    function signIn(id) {
      const token = randomBytes(32).toString('hex');
      db.prepare('DELETE FROM devices WHERE expires<=?').run(time);
      db.prepare('DELETE FROM codes WHERE expires<=?').run(time);
      db.prepare('INSERT INTO devices VALUES (?,?,?)').run(digest(token), id, time + lifetime * 1000);
      cookie(token);
      return send(200, read(id));
    }
    if (path === 'create' || path === 'link') {
      if (session) return send(409);
      if (path === 'create') {
        if (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 36 || !valid(body.data))
          return send(400);
        const id = randomBytes(16).toString('hex');
        db.prepare('INSERT INTO profiles (id,name,data,updated) VALUES (?,?,?,?)').run(
          id,
          body.name.trim(),
          JSON.stringify(body.data),
          time
        );
        return signIn(id);
      }
      if (typeof body.code !== 'string') return send(400);
      const code = body.code.replace(/[\s-]/g, '').toUpperCase();
      const row = db
        .prepare('DELETE FROM codes WHERE hash=? AND expires>? RETURNING profile')
        .get(digest(code), time);
      if (!row) return send(401);
      return signIn(row.profile);
    }
    if (path === 'logout') {
      db.prepare('DELETE FROM devices WHERE hash=?').run(hash);
      cookie('');
      return send(200);
    }
    if (!session) return send(401);
    const id = session.profile;
    if (path === 'read') {
      const row = db.prepare('SELECT version FROM profiles WHERE id=?').get(id);
      return send(200, body.id === id && body.version === row.version ? { unchanged: true } : read(id));
    }
    if (body.id !== id) return send(403);
    if (path === 'code') {
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const code = Array.from(randomBytes(12), (n) => alphabet[n % 32]).join('');
      db.prepare('INSERT OR REPLACE INTO codes VALUES (?,?,?)').run(digest(code), id, time + 300000);
      return send(200, { code: code.match(/.{4}/g).join('-') });
    }
    if (path === 'save') {
      if (!valid(body.data) || !count(body.version)) return send(400);
      const result = db
        .prepare(
          'UPDATE profiles SET data=?,version=version+1,updated=? WHERE id=? AND version=? RETURNING version,updated'
        )
        .get(JSON.stringify(body.data), time, id, body.version);
      return result ? send(200, result) : send(409, read(id));
    }
    if (path === 'delete') {
      db.prepare('DELETE FROM profiles WHERE id=?').run(id);
      cookie('');
      return send(200);
    }
    return send(404);
  }

  const server = createServer(async (req, res) => {
    try {
      const path = new URL(req.url, 'http://localhost').pathname;
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (path.startsWith('/api/')) await api(req, res, path.slice(5));
      else asset(req, res, path);
    } catch {
      if (res.headersSent) res.destroy();
      else res.writeHead(500).end();
    }
  });
  server.on('close', () => db.close());
  return server;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = resolve(process.env.SCHOOL_DATA || resolve(root, '..', '.sleight-school'));
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const hostArg = process.argv.indexOf('--host');
  const host = hostArg > 0 ? process.argv[hostArg + 1] : '127.0.0.1';
  const port = Number(process.env.PORT || 8000);
  schoolServer(resolve(dir, 'profiles.sqlite')).listen(port, host, () =>
    console.log('Sleight School on ' + host + ':' + port)
  );
}
