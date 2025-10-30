## Chat en tiempo real con panel de control y automatizaciones

Plataforma en contenedores con servicios de chat (Node/Express + Socket.IO), panel (Express + Chart.js), Redis (caché), PostgreSQL (persistencia), Nginx (proxy) y n8n (automatizaciones).

### Servicios
- chat: Socket.IO, API de salud y persistencia en PostgreSQL; caché en Redis
- dashboard: endpoints de estadísticas y UI simple en `/` con Chart.js
- nginx: reverse proxy en puerto 80 → `/` a chat y `/dashboard` a dashboard
- postgres: base de datos con `appdb` y `n8ndb`
- redis: caché
- n8n: automatizaciones, puerto 5678

### Arranque local
```bash
docker compose up --build
```
- Nginx: `http://localhost/`
- Dashboard: `http://localhost/dashboard/`
- n8n: `http://localhost:5678/`

### Conexiones
- App: PostgreSQL `appdb` (`appuser`/`apppassword`), Redis `redis:6379`
- n8n: PostgreSQL `n8ndb` (`n8nuser`/`n8npassword`)

### Flujo n8n de ejemplo
Archivo `n8n/workflows/sample_weekly_summary.json`: Cron semanal → HTTP GET `http://dashboard:4000/api/stats` → Email Send. Configura SMTP en n8n.

### Publicar en Docker Hub
PowerShell:
```powershell
docker login
./scripts/build_and_push.ps1 -DockerHubUser "<tu-usuario>" -ImagePrefix "realtime-demo" -Tag "v0.1.0"
```
Bash:
```bash
docker login
bash scripts/build_and_push.sh <tu-usuario> realtime-demo v0.1.0
```

### Despliegue en AWS EC2 (resumen)
1) Crear EC2 con puerto 80 abierto. 2) Instalar Docker y compose plugin. 3) Copiar este repo. 4) `docker compose up -d`. Acceso: `/`, `/dashboard/`, y `:5678` para n8n.


