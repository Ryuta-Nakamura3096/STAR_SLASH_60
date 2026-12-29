'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const RANKINGS_FILE = path.join(DATA_DIR, 'rankings.json');

const BASE_PORT = Number(process.env.PORT) || 3000;
const MAX_PORT = 3010;
const MAX_STORED_ENTRIES = 100;
const TOP_LIMIT = 15;
const MAX_BODY_BYTES = 16 * 1024;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const SEED_ENTRIES = [
  { name: 'ギャラクシー王', score: 26500, maxCombo: 48, defeated: 36, createdAt: '2026-12-01T10:00:00.000Z' },
  { name: '蒼き流星', score: 21400, maxCombo: 41, defeated: 30, createdAt: '2026-12-02T11:30:00.000Z' },
  { name: '音速ファルコン', score: 17800, maxCombo: 34, defeated: 25, createdAt: '2026-12-03T14:20:00.000Z' },
  { name: '銀河エース', score: 14200, maxCombo: 29, defeated: 21, createdAt: '2026-12-04T16:10:00.000Z' },
  { name: 'スターハンター', score: 11300, maxCombo: 24, defeated: 16, createdAt: '2026-12-05T17:45:00.000Z' },
  { name: 'コメット騎士', score: 8600, maxCombo: 18, defeated: 12, createdAt: '2026-12-06T12:00:00.000Z' },
  { name: 'キラメキ隊長', score: 5900, maxCombo: 13, defeated: 8, createdAt: '2026-12-07T09:15:00.000Z' },
  { name: 'ルーキー星人', score: 3200, maxCombo: 7, defeated: 4, createdAt: '2026-12-08T15:00:00.000Z' },
];

function computeRankGrade(score) {
  if (score >= 38000) return 'SSS';
  if (score >= 25000) return 'SS';
  if (score >= 16000) return 'S';
  if (score >= 9000) return 'A';
  if (score >= 4000) return 'B';
  return 'C';
}

function sanitizeName(raw) {
  if (typeof raw !== 'string') return 'ななしパイロット';
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned) return 'ななしパイロット';
  return Array.from(cleaned).slice(0, 12).join('');
}

function clampInt(value, min, max) {
  const num = Number(value);
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, Math.floor(num)));
}

function sortEntries(entries) {
  return [...entries].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.maxCombo !== a.maxCombo) return b.maxCombo - a.maxCombo;
    return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  });
}

function normalizeEntry(entry) {
  const score = clampInt(entry && entry.score, 0, 999999);
  const maxCombo = clampInt(entry && entry.maxCombo, 0, 9999);
  const defeated = clampInt(entry && entry.defeated, 0, 9999);
  return {
    id: typeof (entry && entry.id) === 'string' && entry.id ? entry.id : crypto.randomUUID(),
    name: sanitizeName(entry && entry.name),
    score,
    maxCombo,
    defeated,
    rankGrade: computeRankGrade(score),
    createdAt: typeof (entry && entry.createdAt) === 'string' && entry.createdAt
      ? entry.createdAt
      : new Date().toISOString(),
  };
}

function writeRankingsAtomic(entries) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpPath = path.join(DATA_DIR, `rankings.${process.pid}.${Date.now()}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(entries, null, 2), 'utf8');
  fs.renameSync(tmpPath, RANKINGS_FILE);
}

function ensureRankingsFile() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(RANKINGS_FILE)) {
    const seeded = sortEntries(SEED_ENTRIES.map(normalizeEntry));
    writeRankingsAtomic(seeded);
    return seeded;
  }
  try {
    const raw = fs.readFileSync(RANKINGS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error('Invalid rankings format');
    return sortEntries(parsed.map(normalizeEntry)).slice(0, MAX_STORED_ENTRIES);
  } catch {
    const seeded = sortEntries(SEED_ENTRIES.map(normalizeEntry));
    writeRankingsAtomic(seeded);
    return seeded;
  }
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let totalBytes = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, pathname) {
  let relativePath = pathname === '/' ? '/index.html' : pathname;
  try {
    relativePath = decodeURIComponent(relativePath);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  const resolved = path.resolve(PUBLIC_DIR, `.${path.sep}${relativePath}`);
  const publicRootWithSep = PUBLIC_DIR.endsWith(path.sep) ? PUBLIC_DIR : `${PUBLIC_DIR}${path.sep}`;
  if (resolved !== PUBLIC_DIR && !resolved.startsWith(publicRootWithSep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(resolved, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=60',
    });
    const stream = fs.createReadStream(resolved);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      }
      res.end('Internal Server Error');
    });
    stream.pipe(res);
  });
}

async function handleRequest(req, res) {
  const method = req.method || 'GET';
  const url = new URL(req.url || '/', 'http://localhost');
  const pathname = url.pathname;

  if (pathname === '/api/rankings') {
    if (method === 'GET') {
      const rankings = ensureRankingsFile();
      sendJson(res, 200, { ok: true, rankings: rankings.slice(0, TOP_LIMIT) });
      return;
    }

    if (method === 'POST') {
      let body;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        if (err && err.message === 'PAYLOAD_TOO_LARGE') {
          sendJson(res, 413, { ok: false, error: 'データが大きすぎます' });
        } else {
          sendJson(res, 400, { ok: false, error: 'JSONの形式が正しくありません' });
        }
        return;
      }

      if (!body || typeof body !== 'object') {
        sendJson(res, 400, { ok: false, error: 'データが正しくありません' });
        return;
      }

      const entry = normalizeEntry({
        id: crypto.randomUUID(),
        name: body.name,
        score: body.score,
        maxCombo: body.maxCombo,
        defeated: body.defeated,
        createdAt: new Date().toISOString(),
      });

      const current = ensureRankingsFile();
      const sorted = sortEntries([...current, entry]);
      const rankIndex = sorted.findIndex((item) => item.id === entry.id);
      const saved = sorted.slice(0, MAX_STORED_ENTRIES);
      writeRankingsAtomic(saved);

      sendJson(res, 201, {
        ok: true,
        rank: rankIndex >= 0 ? rankIndex + 1 : sorted.length,
        entry,
        rankings: saved.slice(0, TOP_LIMIT),
      });
      return;
    }

    sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
    return;
  }

  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  if (pathname === '/favicon.ico') {
    res.writeHead(204);
    res.end();
    return;
  }

  serveStatic(req, res, pathname);
}

ensureRankingsFile();

function startServer(port) {
  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch((err) => {
      console.error('Server error:', err);
      if (!res.headersSent) {
        sendJson(res, 500, { ok: false, error: 'Internal Server Error' });
      } else {
        res.end();
      }
    });
  });

  server.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE' && port < MAX_PORT) {
      console.warn(`Port ${port} is in use, trying ${port + 1}...`);
      startServer(port + 1);
      return;
    }
    console.error('Failed to start server:', err);
    process.exit(1);
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`Server running at http://localhost:${port}`);
  });
}

startServer(BASE_PORT);
