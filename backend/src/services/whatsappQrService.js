import fs from 'node:fs';
import path from 'node:path';
import pino from 'pino';
import QRCode from 'qrcode';
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  Browsers,
} from '@whiskeysockets/baileys';
import { Lead } from '../models/Lead.js';
import { Message } from '../models/Message.js';
import { nextSeqId } from '../models/Counter.js';
import { ChannelConfig } from '../models/ChannelConfig.js';
import { DATA_DIR, WA_AUTH_DIR } from '../config/database.js';
import { decryptChannelConfig } from '../utils/cryptoSecrets.js';
import { generateWhatsAppAutoReply } from './aiContentService.js';
import { sendHotLeadTelegramAlert } from './telegramAlertService.js';
import { inboxEvents, qrEvents } from './realtimeEvents.js';

export const WA_SLOTS = ['primary', 'slot_2', 'slot_3'];

const slotSockets = new Map();
const slotStates = new Map();
let roundRobinIndex = 0;

function getAuthDir(slotId = 'primary') {
  if (slotId === 'primary') return WA_AUTH_DIR;
  return path.join(DATA_DIR, `wa_auth_session_${slotId}`);
}

function getSlotState(slotId = 'primary') {
  if (!slotStates.has(slotId)) {
    slotStates.set(slotId, {
      slotId,
      status: 'disconnected',
      qrDataUrl: '',
      connectedPhone: '',
      connectedName: '',
      lastError: '',
      updatedAt: new Date().toISOString(),
    });
  }
  return slotStates.get(slotId);
}

function setSlotState(slotId, patch) {
  const next = { ...getSlotState(slotId), ...patch, slotId, updatedAt: new Date().toISOString() };
  slotStates.set(slotId, next);
  qrEvents.emit('status', getWhatsAppQrStatus(slotId));
  return next;
}

export function getAllWhatsAppSlots() {
  return WA_SLOTS.map((s) => getSlotState(s));
}

export function getWhatsAppQrStatus(slotId = 'primary') {
  const safeSlot = WA_SLOTS.includes(slotId) ? slotId : 'primary';
  const slots = getAllWhatsAppSlots();
  const connectedSlots = slots.filter((s) => s.status === 'connected');
  const active = getSlotState(safeSlot);
  return {
    ...active,
    // Backward compatible top-level status: if primary isn't connected but another slot is, pool is ready
    poolConnectedCount: connectedSlots.length,
    slots,
  };
}

export function hasAnyConnectedWhatsApp() {
  return getAllWhatsAppSlots().some((s) => s.status === 'connected');
}

export async function resumeSavedWhatsAppSessions() {
  for (const slotId of WA_SLOTS) {
    const dir = getAuthDir(slotId);
    if (fs.existsSync(dir) && fs.readdirSync(dir).length > 0) {
      startWhatsAppQrSession(slotId).catch(() => {});
    }
  }
}

export async function startWhatsAppQrSession(slotId = 'primary') {
  const safeSlot = WA_SLOTS.includes(slotId) ? slotId : 'primary';
  const cur = getSlotState(safeSlot);
  const existingSock = slotSockets.get(safeSlot);

  if (
    existingSock &&
    (cur.status === 'connected' || cur.status === 'qr_ready' || cur.status === 'initializing')
  ) {
    return getWhatsAppQrStatus(safeSlot);
  }

  const authDir = getAuthDir(safeSlot);
  fs.mkdirSync(authDir, { recursive: true });
  setSlotState(safeSlot, { status: 'initializing', qrDataUrl: '', lastError: '' });

  try {
    const { state, saveCreds } = await useMultiFileAuthState(authDir);
    let version = [2, 3000, 1015901307];
    try {
      const latest = await fetchLatestBaileysVersion();
      if (latest?.version) version = latest.version;
    } catch {}

    const sock = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: 'silent' }),
      printQRInTerminal: false,
      browser: Browsers.windows('Chrome'),
      syncFullHistory: false,
      markOnlineOnConnect: false,
    });
    slotSockets.set(safeSlot, sock);

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          const dataUrl = await QRCode.toDataURL(qr, { margin: 2, width: 280 });
          setSlotState(safeSlot, { status: 'qr_ready', qrDataUrl: dataUrl, lastError: '' });
        } catch (err) {
          setSlotState(safeSlot, { lastError: err.message });
        }
      }

      if (connection === 'open') {
        const rawId = sock?.user?.id || '';
        const phoneNum = rawId.split(':')[0].split('@')[0];
        setSlotState(safeSlot, {
          status: 'connected',
          qrDataUrl: '',
          connectedPhone: phoneNum ? `+${phoneNum}` : 'Linked Device',
          connectedName: sock?.user?.name || `WhatsApp (${safeSlot})`,
          lastError: '',
        });

        await ChannelConfig.updateOne(
          { channel: 'whatsapp' },
          { $set: { mode: 'live', updated_at: new Date().toISOString() } }
        ).catch(() => {});
      }

      if (connection === 'close') {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const loggedOut = statusCode === DisconnectReason.loggedOut;
        const restartRequired = statusCode === DisconnectReason.restartRequired || statusCode === 515;
        slotSockets.delete(safeSlot);

        if (loggedOut) {
          try {
            fs.rmSync(authDir, { recursive: true, force: true });
          } catch {}
          setSlotState(safeSlot, {
            status: 'disconnected',
            qrDataUrl: '',
            connectedPhone: '',
            connectedName: '',
            lastError: 'Device logged out from phone',
          });
        } else if (restartRequired || getSlotState(safeSlot).status === 'connected') {
          setSlotState(safeSlot, {
            status: 'initializing',
            qrDataUrl: '',
            lastError: restartRequired ? 'Completing WhatsApp handshake...' : 'Reconnecting session...',
          });
          setTimeout(() => startWhatsAppQrSession(safeSlot).catch(() => {}), 800);
        } else {
          setSlotState(safeSlot, {
            status: 'disconnected',
            qrDataUrl: '',
            lastError: lastDisconnect?.error?.message || 'QR session timed out. Click Generate QR to retry.',
          });
        }
      }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;
      for (const m of messages || []) {
        if (m.key?.fromMe) continue;
        const remoteJid = m.key?.remoteJid || '';
        if (!remoteJid.endsWith('@s.whatsapp.net')) continue;

        const digits = remoteJid.split('@')[0];
        const textBody = (
          m.message?.conversation ||
          m.message?.extendedTextMessage?.text ||
          m.message?.imageMessage?.caption ||
          ''
        ).trim();

        if (!textBody || !digits) continue;

        try {
          const tail = digits.slice(-9);
          const lead = await Lead.findOne({ phone: { $regex: `${tail}$` } });
          if (!lead) continue;

          const msgId = await nextSeqId('messages');
          await Message.create({
            id: msgId,
            lead_id: lead.id,
            business_name: lead.business_name,
            phone: lead.phone,
            email: lead.email,
            channel: 'whatsapp',
            direction: 'inbound',
            body: textBody,
            sender_name: lead.contact_name || lead.business_name,
            created_at: new Date().toISOString(),
          });

          if (/^(stop|unsubscribe|optout|remove|block)$/i.test(textBody)) {
            lead.is_unsubscribed = 1;
            lead.is_hot = 0;
            lead.status = 'unsubscribed';
            lead.notes = `Auto Opt-Out via WhatsApp reply: "${textBody}"`;
            lead.updated_at = new Date().toISOString();
            await lead.save();

            await sock
              .sendMessage(remoteJid, {
                text: 'You have been unsubscribed from updates. Thank you!',
              })
              .catch(() => {});
          } else {
            lead.is_hot = 1;
            lead.status = 'replied';
            lead.last_engaged_at = new Date().toISOString();
            lead.notes = `🔥 Inbound WhatsApp Reply: "${textBody.slice(0, 120)}"`;
            lead.updated_at = new Date().toISOString();
            await lead.save();

            sendHotLeadTelegramAlert({
              businessName: lead.business_name,
              phone: lead.phone,
              email: lead.email,
              city: lead.city || lead.region,
              meetingUrl: lead.meeting_url || '',
              reason: `WhatsApp Reply: "${textBody.slice(0, 90)}"`,
            }).catch(() => {});

            // Optional AI Auto-Reply Bot (with 12h per-lead cooldown to prevent loops)
            try {
              const waCfgDoc = await ChannelConfig.findOne({ channel: 'whatsapp' }).lean();
              const waCfg = decryptChannelConfig(waCfgDoc?.config || {});
              if (waCfg.aiAutoReplyEnabled) {
                const cooldownSince = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();
                const recentAiReply = await Message.findOne({
                  lead_id: lead.id,
                  direction: 'outbound',
                  sender_name: 'AI Auto-Reply',
                  created_at: { $gte: cooldownSince },
                }).lean();

                if (!recentAiReply) {
                  const wsDoc = await ChannelConfig.findOne({ channel: 'workspace' }).lean();
                  const wsCfg = wsDoc?.config || {};
                  const brandName = wsCfg.companyName || wsCfg.brandName || 'Maventra Technologies';
                  const meetBase = String(wsCfg.jtsMeetBaseUrl || 'https://meet.jtsmiddleeast.com').replace(/\/+$/, '');
                  if (!lead.meeting_url) {
                    const slug = String(lead.business_name || 'client')
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-|-$/g, '')
                      .slice(0, 20);
                    lead.meeting_url = `${meetBase}/join/room-${slug || 'demo'}-${lead.id}`;
                    await lead.save().catch(() => {});
                  }

                  const aiReply = await generateWhatsAppAutoReply({
                    lead,
                    incomingText: textBody,
                    customOffer: waCfg.aiAutoReplyOffer || '',
                    brandName,
                    meetingUrl: lead.meeting_url,
                  });

                  await new Promise((r) => setTimeout(r, 2200));
                  await sock.sendMessage(remoteJid, { text: aiReply });
                  await Message.create({
                    id: await nextSeqId('messages'),
                    lead_id: lead.id,
                    business_name: lead.business_name,
                    phone: lead.phone,
                    email: lead.email,
                    channel: 'whatsapp',
                    direction: 'outbound',
                    body: aiReply,
                    sender_name: 'AI Auto-Reply',
                    created_at: new Date().toISOString(),
                  });
                  inboxEvents.emit('update', { leadId: lead.id, type: 'outbound_whatsapp' });
                }
              }
            } catch (aiErr) {
              console.warn('[WA AI Auto-Reply]:', aiErr.message);
            }
          }
          inboxEvents.emit('update', { leadId: lead.id, type: 'inbound_whatsapp' });
        } catch {}
      }
    });

    return getWhatsAppQrStatus(safeSlot);
  } catch (err) {
    slotSockets.delete(safeSlot);
    setSlotState(safeSlot, {
      status: 'disconnected',
      lastError: err.message || 'Failed to initialize WhatsApp socket',
    });
    return getWhatsAppQrStatus(safeSlot);
  }
}

export async function disconnectWhatsAppQrSession(slotId = 'primary') {
  const safeSlot = WA_SLOTS.includes(slotId) ? slotId : 'primary';
  const sock = slotSockets.get(safeSlot);
  try {
    if (sock) {
      await sock.logout().catch(() => {});
      sock.end?.();
      slotSockets.delete(safeSlot);
    }
    fs.rmSync(getAuthDir(safeSlot), { recursive: true, force: true });
  } catch {}
  setSlotState(safeSlot, {
    status: 'disconnected',
    qrDataUrl: '',
    connectedPhone: '',
    connectedName: '',
    lastError: '',
  });
  return getWhatsAppQrStatus(safeSlot);
}

export async function sendViaWhatsAppQr({ toPhone, text, localImagePath = '', preferredSlot = '' }) {
  const connectedSlots = getAllWhatsAppSlots().filter(
    (s) => s.status === 'connected' && slotSockets.get(s.slotId)
  );
  if (connectedSlots.length === 0) {
    throw new Error('No WhatsApp QR device is connected. Scan QR in Tab 4 first.');
  }

  let chosen = connectedSlots.find((s) => s.slotId === preferredSlot);
  if (!chosen) {
    chosen = connectedSlots[roundRobinIndex % connectedSlots.length];
    roundRobinIndex = (roundRobinIndex + 1) % 100000;
  }
  const sock = slotSockets.get(chosen.slotId);

  const cleanDigits = String(toPhone || '').replace(/[^\d]/g, '');
  if (cleanDigits.length < 8) {
    throw new Error(`Invalid phone number: ${toPhone}`);
  }
  const jid = `${cleanDigits}@s.whatsapp.net`;

  let sent;
  if (localImagePath && fs.existsSync(localImagePath)) {
    const imgBuffer = fs.readFileSync(localImagePath);
    sent = await sock.sendMessage(jid, {
      image: imgBuffer,
      caption: text,
    });
  } else {
    sent = await sock.sendMessage(jid, { text });
  }

  return {
    messageId: sent?.key?.id || 'sent',
    fromSlot: chosen.slotId,
    fromPhone: chosen.connectedPhone,
  };
}
