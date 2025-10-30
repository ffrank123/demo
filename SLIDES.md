## Slide 1 — Objetivo y funcionalidades

- Objetivo: Chat en tiempo real + Panel de control + Automatizaciones
- Funciones clave:
  - Chat (Socket.IO) con JWT, salas y persistencia
  - Panel con métricas (Postgres)
  - Caché con Redis y adapter para escalar
  - n8n + SendGrid para resumen automático

## Slide 2 — Arquitectura

- Nginx (80)
  - `/` → Chat (WebSocket upgrade)
  - `/dashboard` → Dashboard
- Chat: Node/Express + Socket.IO, Redis (caché/adapter), Postgres
- Dashboard: Node/Express + Chart.js, `/api/stats` con JWT
- Postgres: `users`, `messages`
- Redis: caché historia y Pub/Sub adapter
- n8n: flujo SendGrid

## Slide 3 — Demo y operación

- Arranque:
  - `docker compose up -d --build`
  - opcional: `docker compose up -d --scale chat=2`
- Uso:
  - `http://localhost/` (genera JWT y conecta)
  - `http://localhost/dashboard/` (stats con token)
  - `http://localhost:5678` (n8n → execute)
- Métricas vistas: mensajes/día, usuarios, top salas
- Preguntas
