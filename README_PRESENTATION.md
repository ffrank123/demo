## Demo rápida (5 minutos)

1) Arranque
```bash
docker compose up -d --build
# opcional: escalar chat
docker compose up -d --scale chat=2
```

2) Chat con JWT
- Abre `http://localhost/`
- Ingresa usuario y pulsa “Unirse” → genera token JWT y conecta Socket.IO
- En otra pestaña, repite con otro usuario y envía mensajes en la sala `general`

3) Dashboard protegido
- Abre `http://localhost/dashboard/`
- La UI envía `Authorization: Bearer <token>` del localStorage
- Verifica métricas: “Mensajes por día”, “Usuarios” y “Top salas”

4) Automatización (n8n + SendGrid)
- `http://localhost:5678` → flujo “Weekly Chat Summary (SendGrid HTTP)” → Execute
- Revisa correo de destino (requiere `.env` con `SENDGRID_*`)

## Comandos útiles
```bash
docker compose ps
docker compose logs -f nginx
docker compose restart chat nginx dashboard
```

## Arquitectura (resumen)
- Nginx: reverse proxy `/`→chat y `/dashboard`→dashboard (WS upgrade)
- Chat: Node/Express + Socket.IO; JWT; Redis (caché e adapter); Postgres
- Dashboard: Node/Express; `/api/stats` con JWT; UI Chart.js
- Redis: caché y adapter de Socket.IO
- Postgres: `users`, `messages`
- n8n: flujos (SendGrid)


