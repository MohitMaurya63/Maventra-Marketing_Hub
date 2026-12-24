import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { UPLOADS_DIR } from './config/database.js';
import { getWhatsAppQrStatus } from './services/whatsappQrService.js';
import authRoutes from './routes/authRoutes.js';
import leadRoutes from './routes/leadRoutes.js';
import campaignRoutes from './routes/campaignRoutes.js';
import platformRoutes from './routes/platformRoutes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIST = path.join(__dirname, '..', '..', 'frontend', 'dist');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));

// Clean Modular Route Mounting
app.use('/api/auth', authRoutes);
app.use('/api/leads', leadRoutes);
app.use('/api', campaignRoutes);
app.use('/api', platformRoutes);

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'JTS GrowthOS Enterprise API v3.0',
    database: mongoose.connection.name,
    mongoConnected: mongoose.connection.readyState === 1,
    whatsappQr: getWhatsAppQrStatus().status,
    publicBaseUrlConfigured: Boolean(process.env.PUBLIC_BASE_URL || process.env.RENDER_EXTERNAL_URL),
    spaServed: fs.existsSync(FRONTEND_DIST),
    features: [
      'whatsapp_qr_bridge',
      'serper_maps_harvester',
      'anti_ban_spintax_jitter',
      'meta_leadads_comment_dm_webhook',
      'day3_day7_followup_drip',
      'rbac_auth_and_ist_gst_scheduler',
    ],
    time: new Date().toISOString(),
  });
});

// Production Single-Server SPA Hosting (serves built React app when frontend/dist exists)
if (fs.existsSync(FRONTEND_DIST)) {
  app.use(express.static(FRONTEND_DIST));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
    res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
  });
}

export default app;
