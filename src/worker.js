const MAX_STORED_ENTRIES = 100;
const TOP_LIMIT = 15;
const MAX_BODY_BYTES = 16 * 1024;

const SEED_ENTRIES = [
  ['seed-1', 'ギャラクシー王', 26500, 48, 36, 'SS', '2026-12-01T10:00:00.000Z'],
  ['seed-2', '蒼き流星', 21400, 41, 30, 'S', '2026-12-02T11:30:00.000Z'],
  ['seed-3', '音速ファルコン', 17800, 34, 25, 'S', '2026-12-03T14:20:00.000Z'],
  ['seed-4', '銀河エース', 14200, 29, 21, 'A', '2026-12-04T16:10:00.000Z'],
  ['seed-5', 'スターハンター', 11300, 24, 16, 'A', '2026-12-05T17:45:00.000Z'],
  ['seed-6', 'コメット騎士', 8600, 18, 12, 'B', '2026-12-06T12:00:00.000Z'],
  ['seed-7', 'キラメキ隊長', 5900, 13, 8, 'B', '2026-12-07T09:15:00.000Z'],
  ['seed-8', 'ルーキー星人', 3200, 7, 4, 'C', '2026-12-08T15:00:00.000Z'],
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

function mapRow(row) {
  return {
    id: row.id,
    name: row.name,
    score: Number(row.score),
    maxCombo: Number(row.max_combo),
    defeated: Number(row.defeated),
    rankGrade: row.rank_grade,
    createdAt: row.created_at,
  };
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function isMissingTableError(err) {
  return /no such table/i.test(String(err && err.message ? err.message : err));
}

async function ensureSchema(db) {
  const statements = [
    db.prepare(
      `CREATE TABLE IF NOT EXISTS rankings (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        score INTEGER NOT NULL,
        max_combo INTEGER NOT NULL DEFAULT 0,
        defeated INTEGER NOT NULL DEFAULT 0,
        rank_grade TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`
    ),
    db.prepare(
      'CREATE INDEX IF NOT EXISTS idx_rankings_score ON rankings(score DESC, max_combo DESC, created_at ASC)'
    ),
    ...SEED_ENTRIES.map((row) =>
      db
        .prepare(
          'INSERT OR IGNORE INTO rankings (id, name, score, max_combo, defeated, rank_grade, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(...row)
    ),
  ];
  await db.batch(statements);
}

async function queryTopRankings(db) {
  const result = await db
    .prepare(
      'SELECT id, name, score, max_combo, defeated, rank_grade, created_at FROM rankings ORDER BY score DESC, max_combo DESC, created_at ASC LIMIT ?'
    )
    .bind(TOP_LIMIT)
    .all();
  return (result.results || []).map(mapRow);
}

async function saveRanking(db, entry) {
  const results = await db.batch([
    db
      .prepare(
        'INSERT INTO rankings (id, name, score, max_combo, defeated, rank_grade, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .bind(
        entry.id,
        entry.name,
        entry.score,
        entry.maxCombo,
        entry.defeated,
        entry.rankGrade,
        entry.createdAt
      ),
    db
      .prepare(
        'DELETE FROM rankings WHERE id NOT IN (SELECT id FROM rankings ORDER BY score DESC, max_combo DESC, created_at ASC LIMIT ?)'
      )
      .bind(MAX_STORED_ENTRIES),
    db
      .prepare(
        'SELECT COUNT(*) AS better FROM rankings WHERE score > ? OR (score = ? AND max_combo > ?) OR (score = ? AND max_combo = ? AND created_at < ?)'
      )
      .bind(entry.score, entry.score, entry.maxCombo, entry.score, entry.maxCombo, entry.createdAt),
    db
      .prepare(
        'SELECT id, name, score, max_combo, defeated, rank_grade, created_at FROM rankings ORDER BY score DESC, max_combo DESC, created_at ASC LIMIT ?'
      )
      .bind(TOP_LIMIT),
  ]);

  const betterCount = Number(results[2]?.results?.[0]?.better ?? 0);
  const rankings = (results[3]?.results || []).map(mapRow);
  return { rank: betterCount + 1, rankings };
}

async function readJsonBody(request) {
  const contentLength = Number(request.headers.get('Content-Length') || '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    throw new Error('PAYLOAD_TOO_LARGE');
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
    throw new Error('PAYLOAD_TOO_LARGE');
  }
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new Error('INVALID_JSON');
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method;

    if (pathname === '/api/rankings') {
      if (!env.DB) {
        return jsonResponse({ ok: false, error: 'D1データベース (DB) が未設定です' }, 503);
      }

      if (method === 'GET') {
        try {
          const rankings = await queryTopRankings(env.DB);
          return jsonResponse({ ok: true, rankings });
        } catch (err) {
          if (isMissingTableError(err)) {
            await ensureSchema(env.DB);
            const rankings = await queryTopRankings(env.DB);
            return jsonResponse({ ok: true, rankings });
          }
          console.error(
            JSON.stringify({
              event: 'rankings_api_error',
              method,
              pathname,
              error: String(err && err.message ? err.message : err),
            })
          );
          return jsonResponse({ ok: false, error: 'ランキングの取得に失敗しました' }, 500);
        }
      }

      if (method === 'POST') {
        let body;
        try {
          body = await readJsonBody(request);
        } catch (err) {
          if (err && err.message === 'PAYLOAD_TOO_LARGE') {
            return jsonResponse({ ok: false, error: 'データが大きすぎます' }, 413);
          }
          return jsonResponse({ ok: false, error: 'JSONの形式が正しくありません' }, 400);
        }

        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          return jsonResponse({ ok: false, error: 'データが正しくありません' }, 400);
        }

        const score = clampInt(body.score, 0, 999999);
        const entry = {
          id: crypto.randomUUID(),
          name: sanitizeName(body.name),
          score,
          maxCombo: clampInt(body.maxCombo, 0, 9999),
          defeated: clampInt(body.defeated, 0, 9999),
          rankGrade: computeRankGrade(score),
          createdAt: new Date().toISOString(),
        };

        try {
          const { rank, rankings } = await saveRanking(env.DB, entry);
          return jsonResponse({ ok: true, rank, entry, rankings }, 201);
        } catch (err) {
          if (isMissingTableError(err)) {
            await ensureSchema(env.DB);
            const { rank, rankings } = await saveRanking(env.DB, entry);
            return jsonResponse({ ok: true, rank, entry, rankings }, 201);
          }
          console.error(
            JSON.stringify({
              event: 'rankings_api_error',
              method,
              pathname,
              error: String(err && err.message ? err.message : err),
            })
          );
          return jsonResponse({ ok: false, error: 'ランキングの保存に失敗しました' }, 500);
        }
      }

      return jsonResponse({ ok: false, error: 'Method Not Allowed' }, 405);
    }

    if (env.ASSETS) {
      const assetRes = await env.ASSETS.fetch(request);
      if (pathname === '/favicon.ico' && assetRes.status === 404) {
        return new Response(null, { status: 204 });
      }
      return assetRes;
    }

    if (pathname === '/favicon.ico') {
      return new Response(null, { status: 204 });
    }

    return new Response('Not Found', { status: 404 });
  },
};
