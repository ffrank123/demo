import express from 'express';
import http from 'http';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import jwt from 'jsonwebtoken';
import { createAdapter } from '@socket.io/redis-adapter';
import { getPgPool } from './pg.js';
import { getRedisClient } from './redis.js';
import bcrypt from 'bcryptjs';

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

const server = http.createServer(app);
const io = new SocketIOServer(server, { cors: { origin: '*'} });

const PORT = process.env.PORT || 3000;
const ROOM_TTL_SECONDS = 60 * 60; // 1h cache
const JWT_SECRET = process.env.JWT_SECRET || 'devsecret';
function requireJwt(req, res, next) {
  try {
    const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!bearer) return res.status(401).json({ error: 'unauthorized' });
    const p = jwt.verify(bearer, JWT_SECRET);
    req.user = p;
    next();
  } catch (e) { res.status(401).json({ error: 'unauthorized' }); }
}

const pgPool = getPgPool();
const redis = await getRedisClient();

// Socket.IO adapter for horizontal scaling
try {
  const pubClient = await getRedisClient();
  const subClient = pubClient.duplicate();
  await subClient.connect();
  io.adapter(createAdapter(pubClient, subClient));
} catch (e) {
  // Best-effort: if adapter fails, continue in single-instance mode
}

// Ensure tables exist (dev/demo convenience)
async function ensureTables() {
  const client = await pgPool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE,
        password_hash TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
      );
      -- Backfill new columns in case table existed from older schema
      ALTER TABLE users ADD COLUMN IF NOT EXISTS email TEXT UNIQUE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
      CREATE TABLE IF NOT EXISTS messages (
        id SERIAL PRIMARY KEY,
        room TEXT NOT NULL,
        username TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS rooms (
        id SERIAL PRIMARY KEY,
        name TEXT UNIQUE NOT NULL,
        is_private BOOLEAN DEFAULT false,
        created_by TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS room_members (
        room TEXT NOT NULL,
        username TEXT NOT NULL,
        role TEXT DEFAULT 'member',
        joined_at TIMESTAMP WITH TIME ZONE DEFAULT now()
      );
    `);
  } finally {
    client.release();
  }
}

await ensureTables();

app.get('/health', async (_req, res) => {
  try {
    await redis.ping();
    await pgPool.query('SELECT 1');
    res.json({ status: 'ok' });
  } catch (err) {
    res.status(500).json({ status: 'error', error: String(err) });
  }
});

// Demo auth: issue JWT for a username (no password, educativo)
app.post('/auth/login', async (req, res) => {
  const { username } = req.body || {};
  if (!username) return res.status(400).json({ error: 'username required' });
  const token = jwt.sign({ username }, JWT_SECRET, { expiresIn: '12h' });
  res.json({ token });
});

// Auth real: registro y login con email/password
app.post('/auth/register', async (req, res) => {
  const { email, password, username } = req.body || {};
  if (!email || !password || !username) return res.status(400).json({ error: 'missing fields' });
  const hash = await bcrypt.hash(password, 10);
  try {
    await pgPool.query('INSERT INTO users(username, email, password_hash) VALUES($1,$2,$3)', [username, email, hash]);
    return res.status(201).json({ ok: true });
  } catch (e) {
    return res.status(400).json({ error: 'user_exists' });
  }
});

app.post('/auth/login/password', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'missing fields' });
  const { rows } = await pgPool.query('SELECT username, password_hash FROM users WHERE email=$1', [email]);
  if (!rows[0]) return res.status(401).json({ error: 'invalid' });
  const ok = await bcrypt.compare(password, rows[0].password_hash || '');
  if (!ok) return res.status(401).json({ error: 'invalid' });
  const token = jwt.sign({ username: rows[0].username }, JWT_SECRET, { expiresIn: '12h' });
  res.json({ token });
});

// Rooms endpoints
app.post('/rooms', requireJwt, async (req, res) => {
  try {
    const { name, is_private } = req.body || {};
    const username = req.user?.username;
    if (!name || !username) return res.status(400).json({ error: 'missing fields' });
    await pgPool.query('INSERT INTO rooms(name, is_private, created_by) VALUES($1,$2,$3) ON CONFLICT(name) DO NOTHING', [name, !!is_private, username]);
    await pgPool.query('INSERT INTO room_members(room, username, role) VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [name, username, 'owner']);
    res.status(201).json({ ok: true });
  } catch (e) { res.status(500).json({ error: 'server' }); }
});

app.get('/rooms', async (req, res) => {
  const q = (req.query.q || '').toString();
  const { rows } = await pgPool.query('SELECT name, is_private, created_by, created_at FROM rooms WHERE name ILIKE $1 ORDER BY created_at DESC LIMIT 20', ['%'+q+'%']);
  res.json(rows);
});

app.post('/rooms/:name/join', requireJwt, async (req, res) => {
  const { name } = req.params; const username = req.user?.username;
  if (!username) return res.status(400).json({ error: 'missing username' });
  await pgPool.query('INSERT INTO room_members(room, username) VALUES($1,$2) ON CONFLICT DO NOTHING', [name, username]);
  res.json({ ok: true });
});

// List rooms of the authenticated user
app.get('/me/rooms', requireJwt, async (req, res) => {
  const username = req.user?.username;
  const { rows } = await pgPool.query('SELECT r.name, r.is_private, r.created_at FROM rooms r JOIN room_members m ON m.room=r.name WHERE m.username=$1 ORDER BY r.created_at DESC LIMIT 100', [username]);
  res.json(rows);
});

// Find user by email (basic directory)
app.get('/users', async (req, res) => {
  const email = (req.query.email || '').toString();
  if (!email) return res.json([]);
  const { rows } = await pgPool.query('SELECT username, email FROM users WHERE email ILIKE $1 LIMIT 5', ['%'+email+'%']);
  res.json(rows);
});

// Start a direct message (DM) room with user by email
app.post('/dm/start', requireJwt, async (req, res) => {
  const me = req.user?.username;
  const { email } = req.body || {};
  if (!email) return res.status(400).json({ error: 'missing email' });
  const u = await pgPool.query('SELECT username FROM users WHERE email=$1', [email]);
  if (!u.rows[0]) return res.status(404).json({ error: 'not_found' });
  const other = u.rows[0].username;
  const room = `dm:${[me, other].sort().join(':')}`;
  await pgPool.query('INSERT INTO rooms(name, is_private, created_by) VALUES($1,true,$2) ON CONFLICT(name) DO NOTHING', [room, me]);
  await pgPool.query('INSERT INTO room_members(room, username) VALUES($1,$2) ON CONFLICT DO NOTHING', [room, me]);
  await pgPool.query('INSERT INTO room_members(room, username) VALUES($1,$2) ON CONFLICT DO NOTHING', [room, other]);
  res.json({ room });
});

// Root will serve UI from public/index.html

// Authenticate sockets via JWT in auth payload or Authorization header
io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token
      || (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) return next(new Error('unauthorized'));
    const payload = jwt.verify(token, JWT_SECRET);
    socket.data.username = payload.username;
    return next();
  } catch (e) {
    return next(new Error('unauthorized'));
  }
});

io.on('connection', (socket) => {
  socket.on('join', async ({ room, username }) => {
    if (!room || !username) return;
    socket.join(room);

    // Save/ensure user
    pgPool.query('INSERT INTO users(username) VALUES($1) ON CONFLICT(username) DO NOTHING', [username]).catch(() => {});

    // Notify room
    socket.to(room).emit('system', { message: `${username} se ha unido` });

    // Load recent history from Redis first; fallback to DB
    const cacheKey = `room:${room}:history`;
    let history = [];
    try {
      const cached = await redis.get(cacheKey);
      if (cached) {
        history = JSON.parse(cached);
      } else {
        const { rows } = await pgPool.query('SELECT username, content, created_at FROM messages WHERE room=$1 ORDER BY id DESC LIMIT 50', [room]);
        history = rows.reverse();
        await redis.set(cacheKey, JSON.stringify(history), { EX: ROOM_TTL_SECONDS });
      }
    } catch {}
    socket.emit('history', history);
  });

  socket.on('leave', async ({ room }) => {
    if (!room) return;
    try {
      socket.leave(room);
    } catch {}
  });

  socket.on('message', async ({ room, username, content }) => {
    if (!room || !username || !content) return;
    const msg = { room, username, content };
    io.to(room).emit('message', { username, content, created_at: new Date().toISOString() });

    // Persist and update cache (best-effort)
    try {
      await pgPool.query('INSERT INTO messages(room, username, content) VALUES($1,$2,$3)', [room, username, content]);
      const cacheKey = `room:${room}:history`;
      const cached = await redis.get(cacheKey);
      let history = [];
      if (cached) history = JSON.parse(cached);
      history.push({ username, content, created_at: new Date().toISOString() });
      if (history.length > 50) history = history.slice(history.length - 50);
      await redis.set(cacheKey, JSON.stringify(history), { EX: ROOM_TTL_SECONDS });
    } catch {}
  });
});

server.listen(PORT, () => {
  console.log(`Chat service listening on ${PORT}`);
});


