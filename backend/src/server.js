import fs from 'node:fs';
import mongoose from 'mongoose';
import app from './app.js';
import { connectMongoDB, WA_AUTH_DIR } from './config/database.js';
import { startWhatsAppQrSession, resumeSavedWhatsAppSessions } from './services/whatsappQrService.js';
import { startBackgroundScheduler } from './services/schedulerAndDripService.js';

const PORT = process.env.PORT || 5080;

async function bootstrap() {
  await connectMongoDB();

  // Auto-resume saved WhatsApp QR multi-device sessions (primary + rotation pool)
  resumeSavedWhatsAppSessions().catch(() => {});

  // Start Priority 5 & 6 Background Cron (IST/UAE Scheduled Campaigns + Day-3/Day-7 Drip)
  const publicBaseUrl = (
    process.env.PUBLIC_BASE_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    `http://localhost:${PORT}`
  ).replace(/\/+$/, '');
  startBackgroundScheduler(publicBaseUrl);

  app.listen(PORT, () => {
    console.log(
      `🚀 JTS GrowthOS Enterprise v3.0 (MongoDB: ${mongoose.connection.name}) running on http://localhost:${PORT}`
    );
  });
}

bootstrap().catch((err) => {
  console.error('❌ Failed to bootstrap JTS GrowthOS server:', err);
  process.exit(1);
});
