import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import pkg from 'pg';
const { Pool } = pkg;

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || 'devsecret';
const SERVICE_API_KEY = process.env.DASHBOARD_API_KEY || '';

const pool = new Pool({
  host: process.env.PGHOST || process.env.POSTGRES_HOST || 'postgres',
  port: Number(process.env.PGPORT || 5432),
  user: process.env.PGUSER || 'appuser',
  password: process.env.PGPASSWORD || 'apppassword',
  database: process.env.PGDATABASE || 'appdb'
});

app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  } catch (e) {
    res.status(500).json({ status: 'error', error: String(e) });
  }
});

// JWT protection for API
function requireAuth(req, res, next) {
  try {
    const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const apiKey = req.headers['x-api-key'];
    // Allow either a valid JWT or a pre-shared API key (for n8n/internal calls)
    if (SERVICE_API_KEY && (bearer === SERVICE_API_KEY || apiKey === SERVICE_API_KEY)) {
      return next();
    }
    if (!bearer) return res.status(401).json({ error: 'unauthorized' });
    jwt.verify(bearer, JWT_SECRET);
    next();
  } catch (e) {
    res.status(401).json({ error: 'unauthorized' });
  }
}

app.get('/api/stats', requireAuth, async (_req, res) => {
  try {
    const [{ rows: msgPerDay }, { rows: users }, { rows: activeRooms }] = await Promise.all([
      pool.query(`
        SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS day,
               COUNT(*) AS messages
        FROM messages
        GROUP BY 1
        ORDER BY 1 ASC
      `),
      pool.query(`
        SELECT COUNT(*)::int AS total_users, MIN(created_at) AS first_user_at, MAX(created_at) AS last_user_at
        FROM users
      `),
      pool.query(`
        SELECT room, COUNT(*)::int AS messages
        FROM messages
        GROUP BY room
        ORDER BY messages DESC
        LIMIT 10
      `)
    ]);

    res.json({
      messagesPerDay: msgPerDay,
      users: users[0] || { total_users: 0 },
      topRooms: activeRooms
    });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

app.get('/', (_req, res) => {
  // Minimal UI with Chart.js from CDN
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(`<!doctype html>
  <html>
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>Panel de control</title>
      <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js"></script>
      <style>
        body { font-family: system-ui, sans-serif; margin: 2rem; }
        .grid { display: grid; grid-template-columns: 1fr; gap: 1.5rem; }
        @media (min-width: 900px) { .grid { grid-template-columns: 2fr 1fr; }}
        .card { border: 1px solid #ddd; border-radius: 8px; padding: 1rem; }
        h1 { margin: 0 0 1rem; }
      </style>
    </head>
    <body>
      <h1>Panel de control</h1>
      <div class="grid">
        <div class="card" style="height:320px;">
          <h2>Mensajes por día</h2>
          <canvas id="msgChart" style="height:260px; width:100%"></canvas>
        </div>
        <div class="card">
          <h2>Usuarios</h2>
          <div id="users"></div>
        </div>
        <div class="card" style="grid-column: 1 / -1;">
          <h2>Top salas</h2>
          <ol id="rooms"></ol>
        </div>
      </div>
      <script>
        async function loadStats() {
          const base = (location.pathname.startsWith('/dashboard')) ? '/dashboard' : '';
          const token = localStorage.getItem('token') || '';
          const res = await fetch(base + '/api/stats', { headers: token ? { 'Authorization': 'Bearer ' + token } : {} });
          const data = await res.json();
          const labels = data.messagesPerDay.map(d => d.day);
          const values = data.messagesPerDay.map(d => Number(d.messages));
          const ctx = document.getElementById('msgChart');
          new Chart(ctx, {
            type: 'line',
            data: { labels, datasets: [{ label: 'Mensajes', data: values, borderColor: '#2563eb', tension: 0.25 }] },
            options: { responsive: true, maintainAspectRatio: true, aspectRatio: 2.5, plugins: { legend: { display: true } }, scales: { y: { beginAtZero: true } } }
          });
          document.getElementById('users').textContent = 'Total: ' + (data.users.total_users || 0);
          document.getElementById('rooms').innerHTML = data.topRooms
            .map(function(r){ return '<li><strong>' + r.room + '</strong>: ' + r.messages + '</li>'; })
            .join('');
        }
        loadStats();
      </script>
    </body>
  </html>`);
});

app.listen(PORT, () => {
  console.log(`Dashboard service listening on ${PORT}`);
});


