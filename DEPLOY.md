# Maventra Marketing Hub — Production Deployment Guide

## Option A: Deploy on Render.com (Recommended)

`render.yaml` is included at the repository root for 1-click **Blueprint** or **Manual Web Service** deployment.

### 1. Blueprint Deploy (Fastest)
1. Push this repository to GitHub/GitLab.
2. In Render Dashboard, click **New + → Blueprint** and select your repo.
3. Fill in the prompted environment variables:
   - `MONGODB_URI`: Your MongoDB Atlas connection string (`jts_marketing_hub` database)
   - `GEMINI_API_KEY`: Google AI Studio key (`gemini-2.5-flash`)
   - `SERPER_API_KEY`: Serper.dev Google Maps API key
   - `TELEGRAM_BOT_TOKEN`: Telegram bot token (`@jts_marketing_bot`)
   - `PUBLIC_BASE_URL`: Optional (Render automatically provides `RENDER_EXTERNAL_URL` as fallback)

### 2. Manual Web Service Settings (If not using Blueprint)
- **Root Directory**: *(leave blank / repo root)*
- **Runtime**: `Node`
- **Build Command**:
  ```bash
  npm install --prefix frontend && npm run build --prefix frontend && npm install --prefix backend
  ```
- **Start Command**:
  ```bash
  npm start --prefix backend
  ```
- **Health Check Path**: `/api/health`

### 3. WhatsApp QR Session Persistence on Render
- **Free Plan**: Render's filesystem resets on redeploy/sleep, so you simply re-scan WhatsApp QR in **Channels & Webhooks** after a redeploy (all Leads, Campaigns, Users, Messages, and Templates stay safe in MongoDB Atlas).
- **Starter Plan (Persistent Disk)**: Mount a Render Disk at `/var/data` and set env var `DATA_DIR=/var/data` so WhatsApp QR sessions (`wa_auth_session`) and uploaded flyers (`uploads`) persist across restarts.

> **Note on `JWT_SECRET`**: Saved channel secrets in MongoDB are encrypted using `JWT_SECRET`. If you connect to an existing database with a new `JWT_SECRET`, re-enter & Save your SMTP / API keys once in **Channels & Webhooks**.

---

## Option B: Deploy on VPS / PM2

### 1. Build Frontend
```bash
cd frontend
npm install
npm run build
```
The Express backend (`backend/src/app.js`) automatically serves `frontend/dist` when present.

### 2. Configure Environment (`backend/.env`)
Set `PORT=5080`, `MONGODB_URI`, `JWT_SECRET`, `PUBLIC_BASE_URL`, `GEMINI_API_KEY`, `SERPER_API_KEY`, `TELEGRAM_BOT_TOKEN`.

### 3. Start with PM2
```bash
cd backend
npm install --production
cd ..
pm2 start ecosystem.config.cjs
pm2 save
```

## Post-Deploy Go-Live Steps (in UI)
1. Sign in as Super Admin (`admin@jts.com`) and immediately update default staff/admin passwords in **Team & Roles (RBAC)**.
2. Open **Channels & Webhooks** to:
   - Scan **WhatsApp QR** with your Business WhatsApp.
   - Verify **SMTP** & **AI Auto-Reply** settings.
   - Configure **Meta Page Access Token** if using live FB/IG Lead Ads & Comment-to-DM webhooks.
