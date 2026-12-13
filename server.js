const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PORT = Number(process.env.PORT || 3000);
const DATA_FILE = path.join(__dirname, 'work', 'data.json');
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATABASE_URL = process.env.DATABASE_URL;
let pool;
let dbReady;
fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, JSON.stringify({ rooms: {} }, null, 2));
async function getPool() {
  if (!pool) {
    const { Pool } = require('pg');
    pool = new Pool({ connectionString: DATABASE_URL, ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false }, max: 5 });
    dbReady = pool.query('CREATE TABLE IF NOT EXISTS pod_rooms (code text PRIMARY KEY, data jsonb NOT NULL)');
  }
  await dbReady;
  return pool;
}
async function readDb() {
  if (!DATABASE_URL) return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  const p = await getPool();
  const result = await p.query('SELECT code, data FROM pod_rooms');
  return { rooms: Object.fromEntries(result.rows.map(row => [row.code, row.data])) };
}
async function writeDb(db) {
  if (!DATABASE_URL) return fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
  const p = await getPool();
  for (const [roomCode, room] of Object.entries(db.rooms)) {
    await p.query('INSERT INTO pod_rooms(code, data) VALUES($1, $2) ON CONFLICT(code) DO UPDATE SET data = EXCLUDED.data', [roomCode, room]);
  }
}
const code = () => crypto.randomBytes(4).toString('hex').toUpperCase();
const send = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
const readBody = req => new Promise((resolve, reject) => { let data=''; req.on('data', c => data += c); req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch(e) { reject(e); } }); });
const clean = v => typeof v === 'string' ? v.trim().slice(0, 120) : '';

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/')) {
      const db = await readDb();
      if (req.method === 'POST' && url.pathname === '/api/rooms') {
        const body = await readBody(req), roomCode = code();
        db.rooms[roomCode] = { code: roomCode, name: clean(body.name) || 'Friday cEDH pod', players: [], games: [], createdAt: new Date().toISOString() };
        await writeDb(db); return send(res, 201, db.rooms[roomCode]);
      }
      const match = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]+)(?:\/(players|games))?$/i);
      if (!match) return send(res, 404, { error: 'Route not found' });
      const room = db.rooms[match[1].toUpperCase()];
      if (!room) return send(res, 404, { error: 'Pod not found. Check the code and try again.' });
      if (req.method === 'GET' && !match[2]) return send(res, 200, room);
      if (req.method === 'PUT' && match[2] === 'players') {
        const body = await readBody(req);
        if (!Array.isArray(body.players) || body.players.length > 8) return send(res, 400, { error: 'Players must be a list of up to eight people.' });
        room.players = body.players.map((p, i) => ({ id: clean(p.id) || crypto.randomUUID(), name: clean(p.name) || `Player ${i+1}`, deck: clean(p.deck), profile: { mulligan: clean(p.profile?.mulligan), notes: clean(p.profile?.notes) } }));
        await writeDb(db); return send(res, 200, room);
      }
      if (req.method === 'POST' && match[2] === 'games') {
        const body = await readBody(req);
        const game = { id: crypto.randomUUID(), playedAt: new Date().toISOString(), players: Array.isArray(body.players) ? body.players.slice(0, 8).map((p, i) => ({ playerId: clean(p.playerId), name: clean(p.name) || `Player ${i+1}`, deck: clean(p.deck), seat: i+1, mulligans: Math.max(0, Math.min(7, Number(p.mulligans) || 0)) })) : [], winnerId: clean(body.winnerId), turns: Math.max(0, Number(body.turns) || 0), winType: clean(body.winType), notes: clean(body.notes) };
        if (game.players.length < 2) return send(res, 400, { error: 'Add at least two players to record a game.' });
        room.games.unshift(game); await writeDb(db); return send(res, 201, game);
      }
      return send(res, 405, { error: 'Method not allowed' });
    }
    const file = url.pathname === '/' ? 'index.html' : path.basename(url.pathname);
    const full = path.join(PUBLIC_DIR, file);
    if (!full.startsWith(PUBLIC_DIR) || !fs.existsSync(full)) { res.writeHead(404); return res.end('Not found'); }
    const type = full.endsWith('.css') ? 'text/css' : full.endsWith('.js') ? 'text/javascript' : 'text/html';
    res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` }); fs.createReadStream(full).pipe(res);
  } catch (e) { send(res, 400, { error: e.message || 'Invalid request' }); }
});
server.listen(PORT, '0.0.0.0', () => console.log(`cEDH Pod Tracker running on port ${PORT}${DATABASE_URL ? ' with PostgreSQL' : ' with local JSON storage'}`));
