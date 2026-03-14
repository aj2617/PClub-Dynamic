import { createReadStream, existsSync } from 'node:fs';
import { promises as fs } from 'node:fs';
import { createServer } from 'node:http';
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.join(__dirname, 'dist');
const indexPath = path.join(distDir, 'index.html');
const port = Number(process.env.PORT || 3000);
const dbPath = process.env.SQLITE_DB_PATH || path.join(__dirname, 'data', 'club.db');
const defaultAdminPassword = process.env.ADMIN_PASSWORD || 'JSTU_ADMIN';

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

const API_PROXY_TARGETS = [
  { prefix: '/api/cf/', targetOrigin: 'https://codeforces.com', targetPrefix: '/api/' },
  { prefix: '/api/vjudge/', targetOrigin: 'https://vjudge.net', targetPrefix: '/' }
];

const SESSION_COOKIE = 'jstu_admin_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const sessions = new Map();

const dbDirectory = path.dirname(dbPath);
await fs.mkdir(dbDirectory, { recursive: true });

const db = new DatabaseSync(dbPath);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS members (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    studentId TEXT DEFAULT '',
    cfHandle TEXT NOT NULL,
    vjudgeHandle TEXT NOT NULL,
    rating INTEGER NOT NULL DEFAULT 800,
    maxRating INTEGER NOT NULL DEFAULT 800,
    rank TEXT NOT NULL DEFAULT 'Newbie',
    avatar TEXT NOT NULL DEFAULT '',
    totalSolved INTEGER NOT NULL DEFAULT 0,
    solvedThisWeek INTEGER NOT NULL DEFAULT 0,
    department TEXT NOT NULL DEFAULT '',
    session TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS pending_members (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    studentId TEXT DEFAULT '',
    cfHandle TEXT NOT NULL,
    vjudgeHandle TEXT NOT NULL,
    rating INTEGER NOT NULL DEFAULT 800,
    maxRating INTEGER NOT NULL DEFAULT 800,
    rank TEXT NOT NULL DEFAULT 'Newbie',
    avatar TEXT NOT NULL DEFAULT '',
    totalSolved INTEGER NOT NULL DEFAULT 0,
    solvedThisWeek INTEGER NOT NULL DEFAULT 0,
    department TEXT NOT NULL DEFAULT '',
    session TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS upcoming_contests (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    startTime TEXT NOT NULL,
    vjudgeLink TEXT NOT NULL,
    createdBy TEXT NOT NULL DEFAULT '',
    durationMinutes INTEGER NOT NULL DEFAULT 120
  );

  CREATE TABLE IF NOT EXISTS pending_upcoming_contests (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    startTime TEXT NOT NULL,
    vjudgeLink TEXT NOT NULL,
    createdBy TEXT NOT NULL DEFAULT '',
    durationMinutes INTEGER NOT NULL DEFAULT 120
  );

  CREATE TABLE IF NOT EXISTS achievements (
    id TEXT PRIMARY KEY,
    teamName TEXT NOT NULL,
    members TEXT NOT NULL,
    contest TEXT NOT NULL,
    platform TEXT NOT NULL,
    position TEXT NOT NULL,
    topPercent REAL,
    totalParticipants INTEGER,
    year INTEGER NOT NULL,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    contestLink TEXT NOT NULL,
    isActive INTEGER NOT NULL DEFAULT 1,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

const hashPassword = (password) => {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
};

const verifyPassword = (password, storedHash) => {
  const [salt, hash] = String(storedHash || '').split(':');
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = scryptSync(password, salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
};

const getSettingStmt = db.prepare('SELECT value FROM settings WHERE key = ?');
const upsertSettingStmt = db.prepare(`
  INSERT INTO settings (key, value)
  VALUES (?, ?)
  ON CONFLICT(key) DO UPDATE SET value = excluded.value
`);

const ensureSetting = (key, value) => {
  const existing = getSettingStmt.get(key);
  if (!existing) {
    upsertSettingStmt.run(key, value);
  }
};

ensureSetting('announcement_enabled', 'false');
ensureSetting('announcement_message', '');
ensureSetting('admin_password_hash', hashPassword(defaultAdminPassword));

if (process.env.ADMIN_PASSWORD) {
  upsertSettingStmt.run('admin_password_hash', hashPassword(defaultAdminPassword));
}

const memberColumns = [
  'id',
  'name',
  'studentId',
  'cfHandle',
  'vjudgeHandle',
  'rating',
  'maxRating',
  'rank',
  'avatar',
  'totalSolved',
  'solvedThisWeek',
  'department',
  'session'
];

const contestColumns = ['id', 'title', 'startTime', 'vjudgeLink', 'createdBy', 'durationMinutes'];
const achievementColumns = ['id', 'teamName', 'members', 'contest', 'platform', 'position', 'topPercent', 'totalParticipants', 'year', 'createdAt'];
const eventColumns = ['id', 'title', 'content', 'contestLink', 'isActive', 'createdAt', 'updatedAt'];

const allMembersStmt = db.prepare('SELECT * FROM members');
const allPendingMembersStmt = db.prepare('SELECT * FROM pending_members');
const allContestsStmt = db.prepare('SELECT * FROM upcoming_contests');
const allPendingContestsStmt = db.prepare('SELECT * FROM pending_upcoming_contests');
const allAchievementsStmt = db.prepare('SELECT * FROM achievements');
const allEventsStmt = db.prepare('SELECT * FROM events');
const announcementStmt = db.prepare(`SELECT key, value FROM settings WHERE key IN ('announcement_enabled', 'announcement_message')`);

const upsertMemberStmt = db.prepare(`
  INSERT INTO members (${memberColumns.join(', ')})
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    name = excluded.name,
    studentId = excluded.studentId,
    cfHandle = excluded.cfHandle,
    vjudgeHandle = excluded.vjudgeHandle,
    rating = excluded.rating,
    maxRating = excluded.maxRating,
    rank = excluded.rank,
    avatar = excluded.avatar,
    totalSolved = excluded.totalSolved,
    solvedThisWeek = excluded.solvedThisWeek,
    department = excluded.department,
    session = excluded.session
`);

const insertPendingMemberStmt = db.prepare(`
  INSERT INTO pending_members (${memberColumns.join(', ')})
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const deletePendingMemberStmt = db.prepare('DELETE FROM pending_members WHERE id = ?');
const deleteMemberStmt = db.prepare('DELETE FROM members WHERE id = ?');

const insertContestStmt = db.prepare(`
  INSERT INTO upcoming_contests (${contestColumns.join(', ')})
  VALUES (?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    title = excluded.title,
    startTime = excluded.startTime,
    vjudgeLink = excluded.vjudgeLink,
    createdBy = excluded.createdBy,
    durationMinutes = excluded.durationMinutes
`);

const insertPendingContestStmt = db.prepare(`
  INSERT INTO pending_upcoming_contests (${contestColumns.join(', ')})
  VALUES (?, ?, ?, ?, ?, ?)
`);

const deleteContestStmt = db.prepare('DELETE FROM upcoming_contests WHERE id = ?');
const deletePendingContestStmt = db.prepare('DELETE FROM pending_upcoming_contests WHERE id = ?');

const upsertAchievementStmt = db.prepare(`
  INSERT INTO achievements (${achievementColumns.join(', ')})
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    teamName = excluded.teamName,
    members = excluded.members,
    contest = excluded.contest,
    platform = excluded.platform,
    position = excluded.position,
    topPercent = excluded.topPercent,
    totalParticipants = excluded.totalParticipants,
    year = excluded.year,
    createdAt = excluded.createdAt
`);

const deleteAchievementStmt = db.prepare('DELETE FROM achievements WHERE id = ?');

const upsertEventStmt = db.prepare(`
  INSERT INTO events (${eventColumns.join(', ')})
  VALUES (?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    title = excluded.title,
    content = excluded.content,
    contestLink = excluded.contestLink,
    isActive = excluded.isActive,
    createdAt = excluded.createdAt,
    updatedAt = excluded.updatedAt
`);

const deleteEventStmt = db.prepare('DELETE FROM events WHERE id = ?');
const pendingMemberByIdStmt = db.prepare('SELECT * FROM pending_members WHERE id = ?');
const pendingContestByIdStmt = db.prepare('SELECT * FROM pending_upcoming_contests WHERE id = ?');

const sendJson = (res, statusCode, payload, extraHeaders = {}) => {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders
  });
  res.end(body);
};

const sendNoContent = (res, extraHeaders = {}) => {
  res.writeHead(204, extraHeaders);
  res.end();
};

const safeJoin = (rootDir, requestPath) => {
  const normalized = path.normalize(requestPath).replace(/^(\.\.[/\\])+/, '');
  const resolved = path.resolve(rootDir, `.${normalized}`);
  return resolved.startsWith(rootDir) ? resolved : null;
};

const getContentType = (filePath) => MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';

const serveFile = async (res, filePath) => {
  try {
    const stat = await fs.stat(filePath);
    res.writeHead(200, {
      'Content-Type': getContentType(filePath),
      'Content-Length': stat.size
    });
    createReadStream(filePath).pipe(res);
  } catch {
    sendJson(res, 404, { error: 'Not found' });
  }
};

const readRequestBuffer = async (req) => {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
};

const readJsonBody = async (req) => {
  const body = await readRequestBuffer(req);
  if (!body.length) return {};
  return JSON.parse(body.toString('utf-8'));
};

const proxyApiRequest = async (req, res, match) => {
  try {
    const incomingUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const targetUrl = new URL(
      `${match.targetPrefix}${incomingUrl.pathname.slice(match.prefix.length)}${incomingUrl.search}`,
      match.targetOrigin
    );

    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (!value) continue;
      if (['host', 'connection', 'content-length'].includes(key.toLowerCase())) continue;
      if (Array.isArray(value)) {
        for (const item of value) headers.append(key, item);
      } else {
        headers.set(key, value);
      }
    }

    const method = (req.method || 'GET').toUpperCase();
    const body = ['GET', 'HEAD'].includes(method) ? undefined : await readRequestBuffer(req);
    const upstream = await fetch(targetUrl, {
      method,
      headers,
      body: body?.length ? body : undefined,
      redirect: 'follow'
    });

    const responseBody = Buffer.from(await upstream.arrayBuffer());
    const responseHeaders = {};
    for (const [key, value] of upstream.headers.entries()) {
      if (['connection', 'content-encoding', 'transfer-encoding'].includes(key.toLowerCase())) continue;
      responseHeaders[key] = value;
    }
    responseHeaders['Content-Length'] = String(responseBody.length);
    res.writeHead(upstream.status, responseHeaders);
    res.end(responseBody);
  } catch (error) {
    console.error('Proxy request failed:', error);
    sendJson(res, 502, { error: 'Upstream proxy request failed' });
  }
};

const parseCookies = (cookieHeader) => {
  const cookies = {};
  for (const part of String(cookieHeader || '').split(';')) {
    const [rawKey, ...rawValue] = part.trim().split('=');
    if (!rawKey) continue;
    cookies[rawKey] = decodeURIComponent(rawValue.join('='));
  }
  return cookies;
};

const createSession = () => {
  const token = randomUUID();
  sessions.set(token, Date.now() + SESSION_TTL_MS);
  return token;
};

const revokeSession = (token) => {
  if (token) sessions.delete(token);
};

const isAuthenticated = (req) => {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (!token) return false;
  const expiresAt = sessions.get(token);
  if (!expiresAt || expiresAt < Date.now()) {
    sessions.delete(token);
    return false;
  }
  return true;
};

const requireAuth = (req, res) => {
  if (isAuthenticated(req)) return true;
  sendJson(res, 401, { error: 'Admin authentication required.' });
  return false;
};

const memberParams = (member) => ([
  String(member.id || randomUUID()),
  String(member.name || '').trim(),
  String(member.studentId || '').trim(),
  String(member.cfHandle || '').trim(),
  String(member.vjudgeHandle || '').trim(),
  Number(member.rating || 800),
  Number(member.maxRating || 800),
  String(member.rank || 'Newbie').trim(),
  String(member.avatar || '').trim(),
  Number(member.totalSolved || 0),
  Number(member.solvedThisWeek || 0),
  String(member.department || '').trim(),
  String(member.session || '').trim()
]);

const contestParams = (contest) => ([
  String(contest.id || randomUUID()),
  String(contest.title || '').trim(),
  String(contest.startTime || '').trim(),
  String(contest.vjudgeLink || '').trim(),
  String(contest.createdBy || '').trim(),
  Number(contest.durationMinutes || 120)
]);

const achievementParams = (achievement) => ([
  String(achievement.id || randomUUID()),
  String(achievement.teamName || '').trim(),
  String(achievement.members || '').trim(),
  String(achievement.contest || '').trim(),
  String(achievement.platform || 'ICPC').trim(),
  String(achievement.position || '').trim(),
  achievement.topPercent === undefined || achievement.topPercent === null ? null : Number(achievement.topPercent),
  achievement.totalParticipants === undefined || achievement.totalParticipants === null ? null : Number(achievement.totalParticipants),
  Number(achievement.year || new Date().getFullYear()),
  String(achievement.createdAt || new Date().toISOString())
]);

const eventParams = (event) => ([
  String(event.id || randomUUID()),
  String(event.title || '').trim(),
  String(event.content || '').trim(),
  String(event.contestLink || '').trim(),
  event.isActive ? 1 : 0,
  String(event.createdAt || new Date().toISOString()),
  String(event.updatedAt || new Date().toISOString())
]);

const mapEvent = (event) => ({
  ...event,
  isActive: Boolean(event.isActive)
});

const getSnapshot = (adminAuthenticated) => {
  const settings = announcementStmt.all();
  return {
    adminAuthenticated,
    members: allMembersStmt.all(),
    pendingMembers: adminAuthenticated ? allPendingMembersStmt.all() : [],
    upcomingContests: allContestsStmt.all(),
    pendingUpcomingContests: adminAuthenticated ? allPendingContestsStmt.all() : [],
    achievements: allAchievementsStmt.all(),
    events: allEventsStmt.all().map(mapEvent),
    announcement: {
      enabled: settings.find((row) => row.key === 'announcement_enabled')?.value === 'true',
      message: settings.find((row) => row.key === 'announcement_message')?.value || ''
    }
  };
};

const approveMember = (id) => {
  const pending = pendingMemberByIdStmt.get(id);
  if (!pending) return false;
  db.exec('BEGIN IMMEDIATE');
  try {
    upsertMemberStmt.run(...memberParams(pending));
    deletePendingMemberStmt.run(id);
    db.exec('COMMIT');
    return true;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
};

const approveContest = (id) => {
  const pending = pendingContestByIdStmt.get(id);
  if (!pending) return false;
  db.exec('BEGIN IMMEDIATE');
  try {
    insertContestStmt.run(...contestParams(pending));
    deletePendingContestStmt.run(id);
    db.exec('COMMIT');
    return true;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
};

const notFound = (res) => sendJson(res, 404, { error: 'Not found' });

const handleApiRequest = async (req, res, url) => {
  const method = (req.method || 'GET').toUpperCase();
  const adminAuthed = isAuthenticated(req);

  if (method === 'GET' && url.pathname === '/api/data') {
    sendJson(res, 200, getSnapshot(adminAuthed));
    return;
  }

  if (method === 'POST' && url.pathname === '/api/admin/login') {
    const body = await readJsonBody(req);
    const password = String(body.password || '');
    const storedHash = getSettingStmt.get('admin_password_hash')?.value || '';
    if (!password || !verifyPassword(password, storedHash)) {
      sendJson(res, 401, { error: 'Invalid admin password.' });
      return;
    }

    const token = createSession();
    sendJson(
      res,
      200,
      { ok: true },
      {
        'Set-Cookie': `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
      }
    );
    return;
  }

  if (method === 'POST' && url.pathname === '/api/admin/logout') {
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    revokeSession(token);
    sendNoContent(res, {
      'Set-Cookie': `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`
    });
    return;
  }

  if (method === 'POST' && url.pathname === '/api/members/request') {
    const body = await readJsonBody(req);
    insertPendingMemberStmt.run(...memberParams(body));
    sendJson(res, 201, { ok: true });
    return;
  }

  if (method === 'POST' && url.pathname === '/api/contests/request') {
    const body = await readJsonBody(req);
    insertPendingContestStmt.run(...contestParams(body));
    sendJson(res, 201, { ok: true });
    return;
  }

  if (!url.pathname.startsWith('/api/admin/')) {
    notFound(res);
    return;
  }

  if (!requireAuth(req, res)) return;

  if (method === 'POST' && url.pathname === '/api/admin/contests') {
    const body = await readJsonBody(req);
    insertContestStmt.run(...contestParams(body));
    sendJson(res, 200, { ok: true });
    return;
  }

  if (method === 'PUT' && url.pathname === '/api/admin/settings/announcement') {
    const body = await readJsonBody(req);
    upsertSettingStmt.run('announcement_enabled', body.enabled ? 'true' : 'false');
    upsertSettingStmt.run('announcement_message', String(body.message || ''));
    sendJson(res, 200, { ok: true });
    return;
  }

  if (method === 'PUT' && url.pathname === '/api/admin/settings/password') {
    const body = await readJsonBody(req);
    const password = String(body.password || '');
    if (!password.trim()) {
      sendJson(res, 400, { error: 'Password is required.' });
      return;
    }
    upsertSettingStmt.run('admin_password_hash', hashPassword(password.trim()));
    sendJson(res, 200, { ok: true });
    return;
  }

  if (method === 'POST' && url.pathname === '/api/admin/achievements') {
    const body = await readJsonBody(req);
    upsertAchievementStmt.run(...achievementParams(body));
    sendJson(res, 200, { ok: true });
    return;
  }

  if (method === 'POST' && url.pathname === '/api/admin/events') {
    const body = await readJsonBody(req);
    upsertEventStmt.run(...eventParams(body));
    sendJson(res, 200, { ok: true });
    return;
  }

  let match = url.pathname.match(/^\/api\/admin\/members\/([^/]+)\/approve$/);
  if (method === 'POST' && match) {
    if (!approveMember(decodeURIComponent(match[1]))) {
      notFound(res);
      return;
    }
    sendJson(res, 200, { ok: true });
    return;
  }

  match = url.pathname.match(/^\/api\/admin\/members\/pending\/([^/]+)$/);
  if (method === 'DELETE' && match) {
    deletePendingMemberStmt.run(decodeURIComponent(match[1]));
    sendNoContent(res);
    return;
  }

  match = url.pathname.match(/^\/api\/admin\/members\/([^/]+)$/);
  if (match) {
    const id = decodeURIComponent(match[1]);
    if (method === 'DELETE') {
      deleteMemberStmt.run(id);
      sendNoContent(res);
      return;
    }
    if (method === 'PUT') {
      const body = await readJsonBody(req);
      upsertMemberStmt.run(...memberParams({ ...body, id }));
      sendJson(res, 200, { ok: true });
      return;
    }
  }

  match = url.pathname.match(/^\/api\/admin\/contests\/([^/]+)\/approve$/);
  if (method === 'POST' && match) {
    if (!approveContest(decodeURIComponent(match[1]))) {
      notFound(res);
      return;
    }
    sendJson(res, 200, { ok: true });
    return;
  }

  match = url.pathname.match(/^\/api\/admin\/contests\/pending\/([^/]+)$/);
  if (method === 'DELETE' && match) {
    deletePendingContestStmt.run(decodeURIComponent(match[1]));
    sendNoContent(res);
    return;
  }

  match = url.pathname.match(/^\/api\/admin\/contests\/([^/]+)$/);
  if (method === 'DELETE' && match) {
    deleteContestStmt.run(decodeURIComponent(match[1]));
    sendNoContent(res);
    return;
  }

  match = url.pathname.match(/^\/api\/admin\/achievements\/([^/]+)$/);
  if (method === 'DELETE' && match) {
    deleteAchievementStmt.run(decodeURIComponent(match[1]));
    sendNoContent(res);
    return;
  }

  match = url.pathname.match(/^\/api\/admin\/events\/([^/]+)$/);
  if (method === 'DELETE' && match) {
    deleteEventStmt.run(decodeURIComponent(match[1]));
    sendNoContent(res);
    return;
  }

  notFound(res);
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const proxyMatch = API_PROXY_TARGETS.find((item) => url.pathname.startsWith(item.prefix));

  try {
    if (proxyMatch) {
      await proxyApiRequest(req, res, proxyMatch);
      return;
    }

    if (url.pathname.startsWith('/api/')) {
      await handleApiRequest(req, res, url);
      return;
    }

    if (!existsSync(distDir) || !existsSync(indexPath)) {
      sendJson(res, 500, {
        error: 'Build output is missing. Run "npm run build" before starting the server.'
      });
      return;
    }

    const requestedPath = url.pathname === '/' ? '/index.html' : url.pathname;
    const candidatePath = safeJoin(distDir, requestedPath);

    if (candidatePath && existsSync(candidatePath)) {
      await serveFile(res, candidatePath);
      return;
    }

    await serveFile(res, indexPath);
  } catch (error) {
    console.error('Unhandled server error:', error);
    sendJson(res, 500, { error: 'Internal server error' });
  }
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Railway server listening on port ${port}`);
  console.log(`SQLite database: ${dbPath}`);
});
