import nodemailer from 'nodemailer';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { Lead } from '../models/Lead.js';
import { Message } from '../models/Message.js';
import { nextSeqId } from '../models/Counter.js';
import { Campaign } from '../models/Campaign.js';
import { CampaignLog } from '../models/CampaignLog.js';
import { ChannelConfig } from '../models/ChannelConfig.js';
import { UPLOADS_DIR } from '../config/database.js';
import { decryptChannelConfig } from '../utils/cryptoSecrets.js';
import { hasAnyConnectedWhatsApp, sendViaWhatsAppQr } from './whatsappQrService.js';
import { inboxEvents } from './realtimeEvents.js';

export const campaignEvents = new EventEmitter();
campaignEvents.setMaxListeners(100);

const activeRunners = new Map();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function resolveSpintax(text = '', enableAutoSpintax = true) {
  let resolved = String(text).replace(/\{([^{}|]+(?:\|[^{}|]+)+)\}/g, (_match, group) => {
    const choices = group.split('|');
    return choices[Math.floor(Math.random() * choices.length)];
  });

  if (enableAutoSpintax) {
    const greetings = ['Hello', 'Hi', 'Greetings'];
    const closings = ['Warm regards', 'Best regards', 'Cheers'];
    resolved = resolved.replace(/^(Hello|Hi|Greetings)\b/i, () => {
      return greetings[Math.floor(Math.random() * greetings.length)];
    });
    resolved = resolved.replace(/\b(Warm regards|Best regards)\b/i, () => {
      return closings[Math.floor(Math.random() * closings.length)];
    });
  }

  return resolved;
}

export function personalizeText(template = '', lead = {}, useSpintax = true) {
  const base = String(template)
    .replace(/\{\{\s*businessName\s*\}\}/gi, lead.business_name || 'Partner')
    .replace(/\{\{\s*contactName\s*\}\}/gi, lead.contact_name || `${lead.business_name || 'Team'} Team`)
    .replace(/\{\{\s*city\s*\}\}/gi, lead.city || lead.region || 'your area')
    .replace(/\{\{\s*category\s*\}\}/gi, lead.category || 'business')
    .replace(/\{\{\s*region\s*\}\}/gi, lead.region || '');

  return resolveSpintax(base, useSpintax);
}

async function getChannelConfig(channelName) {
  const row = await ChannelConfig.findOne({ channel: channelName }).lean();
  if (!row) return { enabled: true, mode: 'sandbox', config: {} };
  return {
    enabled: Boolean(row.enabled),
    mode: row.mode || 'sandbox',
    config: decryptChannelConfig(row.config || {}),
  };
}

function computeRandomHumanDelay(minMs = 2000, maxMs = 5000) {
  const low = Math.max(400, Number(minMs) || 1500);
  const high = Math.max(low, Number(maxMs) || low);
  return Math.floor(low + Math.random() * (high - low + 1));
}

async function dispatchSingleItem({ campaign, logItem, baseServerUrl }) {
  const chState = await getChannelConfig(logItem.channel);

  const isLiveWhatsAppQr =
    logItem.channel === 'whatsapp' && campaign.mode === 'live' && hasAnyConnectedWhatsApp();
  const useLive = isLiveWhatsAppQr || (campaign.mode === 'live' && chState.mode === 'live');

  const trackedCtaUrl = campaign.cta_url ? `${baseServerUrl}/api/track/click/${logItem.id}` : '';
  const openPixelUrl = `${baseServerUrl}/api/track/open/${logItem.id}.gif`;
  const unsubscribeUrl = `${baseServerUrl}/api/track/unsubscribe/${logItem.lead_id}`;

  const fullImageUrl = campaign.image_url
    ? campaign.image_url.startsWith('http')
      ? campaign.image_url
      : `${baseServerUrl}${campaign.image_url}`
    : '';

  const localImagePath =
    campaign.image_url && campaign.image_url.startsWith('/uploads/')
      ? path.join(UPLOADS_DIR, path.basename(campaign.image_url))
      : '';

  if (!useLive) {
    await sleep(300);
    return {
      ok: true,
      response: `[DEMO QUEUE OK] ${logItem.channel.toUpperCase()} (${logItem.step_type || 'initial'}) → ${logItem.recipient}`,
    };
  }

  if (logItem.channel === 'whatsapp') {
    const finalWaText = `${logItem.personalized_message}${trackedCtaUrl ? `\n\n🔗 ${trackedCtaUrl}` : ''}\n\n_Reply STOP to opt out._`;

    if (hasAnyConnectedWhatsApp()) {
      const qrRes = await sendViaWhatsAppQr({
        toPhone: logItem.recipient,
        text: finalWaText,
        localImagePath: logItem.step_type === 'initial' ? localImagePath : '',
      });
      await Message.create({
        id: await nextSeqId('messages'),
        lead_id: logItem.lead_id,
        business_name: logItem.business_name,
        phone: logItem.recipient,
        channel: 'whatsapp',
        direction: 'outbound',
        body: finalWaText,
        sender_name: `WhatsApp (${qrRes.fromPhone || qrRes.fromSlot})`,
      }).catch(() => {});
      inboxEvents.emit('update', { leadId: logItem.lead_id, type: 'outbound_whatsapp' });
      return {
        ok: true,
        response: `WhatsApp QR (${qrRes.fromPhone || qrRes.fromSlot}) Sent [${qrRes.messageId}]`,
      };
    }

    const { phoneNumberId, accessToken } = chState.config;
    if (!phoneNumberId || !accessToken) {
      throw new Error('Connect WhatsApp QR Code OR enter Meta Cloud API credentials in Channel Settings');
    }
    const cleanTo = logItem.recipient.replace(/[^\d]/g, '');
    const payload =
      fullImageUrl && logItem.step_type === 'initial'
        ? {
            messaging_product: 'whatsapp',
            to: cleanTo,
            type: 'image',
            image: { link: fullImageUrl, caption: finalWaText },
          }
        : {
            messaging_product: 'whatsapp',
            to: cleanTo,
            type: 'text',
            text: { preview_url: true, body: finalWaText },
          };

    const res = await fetch(`https://graph.facebook.com/v20.0/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || `WhatsApp Cloud HTTP ${res.status}`);
    return { ok: true, response: `Meta Cloud ID: ${data.messages?.[0]?.id || 'sent'}` };
  }

  if (logItem.channel === 'email') {
    const { smtpHost, smtpPort, smtpUser, smtpPass, fromName, fromEmail } = chState.config;
    if (!smtpHost || !smtpUser || !smtpPass) {
      throw new Error('SMTP credentials missing in Channel Settings');
    }
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: Number(smtpPort) || 587,
      secure: Number(smtpPort) === 465,
      auth: { user: smtpUser, pass: smtpPass },
    });

    const htmlBody = `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; line-height: 1.6;">
        ${
          fullImageUrl && logItem.step_type === 'initial'
            ? `<div style="margin-bottom: 16px;"><img src="${fullImageUrl}" alt="Campaign Flyer" style="max-width: 100%; border-radius: 10px; border: 1px solid #e2e8f0;" /></div>`
            : ''
        }
        <div style="white-space: pre-line; font-size: 14px;">${logItem.personalized_message}</div>
        ${
          trackedCtaUrl
            ? `<div style="margin-top: 20px;"><a href="${trackedCtaUrl}" style="display:inline-block; background:#4f46e5; color:#ffffff; text-decoration:none; padding:10px 20px; border-radius:6px; font-weight:600; font-size:13px;">Book Free Live Demo →</a></div>`
            : ''
        }
        <img src="${openPixelUrl}" width="1" height="1" alt="" style="display:none;" />
        <div style="margin-top: 24px; padding-top: 12px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b;">
          Don't want to receive these updates? <a href="${unsubscribeUrl}" style="color: #64748b;">Unsubscribe</a>
        </div>
      </div>
    `;

    const info = await transporter.sendMail({
      from: `"${fromName || 'Maventra Technologies'}" <${fromEmail || smtpUser}>`,
      to: logItem.recipient,
      subject: personalizeText(
        campaign.subject || campaign.name,
        { business_name: logItem.business_name, city: logItem.city },
        Boolean(campaign.use_spintax)
      ),
      text: `${logItem.personalized_message}${trackedCtaUrl ? `\n\n${trackedCtaUrl}` : ''}`,
      html: htmlBody,
    });
    return { ok: true, response: `SMTP Sent (${info.messageId})` };
  }

  if (logItem.channel === 'telegram') {
    const botToken = chState.config.botToken || process.env.TELEGRAM_BOT_TOKEN;
    const chatId =
      logItem.recipient && !logItem.recipient.startsWith('tg:')
        ? logItem.recipient
        : chState.config.defaultChatId;
    if (!botToken || !chatId) {
      throw new Error('Configure Telegram Bot Token & Target Channel/Chat ID in Tab 4 (Channels)');
    }
    const finalText = `${logItem.personalized_message}${trackedCtaUrl ? `\n\n🔗 ${trackedCtaUrl}` : ''}`;
    const endpoint = fullImageUrl && logItem.step_type === 'initial' ? 'sendPhoto' : 'sendMessage';
    const tgPayload =
      endpoint === 'sendPhoto'
        ? { chat_id: chatId, photo: fullImageUrl, caption: finalText }
        : { chat_id: chatId, text: finalText };
    const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(tgPayload),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.description || `Telegram HTTP ${res.status}`);
    return { ok: true, response: `Telegram Msg #${data.result?.message_id || 'sent'} → ${chatId}` };
  }

  if (logItem.channel === 'facebook') {
    const { pageId, pageAccessToken } = chState.config;
    if (!pageId || !pageAccessToken) {
      throw new Error('Facebook Page ID / Token missing in Channel Settings');
    }
    const endpoint = fullImageUrl
      ? `https://graph.facebook.com/v20.0/${pageId}/photos`
      : `https://graph.facebook.com/v20.0/${pageId}/feed`;
    const body = fullImageUrl
      ? { url: fullImageUrl, caption: logItem.personalized_message, access_token: pageAccessToken }
      : { message: logItem.personalized_message, access_token: pageAccessToken };

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || `Facebook HTTP ${res.status}`);
    return { ok: true, response: `FB Graph ID: ${data.id}` };
  }

  if (logItem.channel === 'instagram') {
    const { igBusinessId, accessToken } = chState.config;
    if (!igBusinessId || !accessToken) {
      throw new Error('Instagram Business ID / Token missing in Channel Settings');
    }
    if (!fullImageUrl) throw new Error('Instagram publishing requires a campaign image URL');

    const createRes = await fetch(`https://graph.facebook.com/v20.0/${igBusinessId}/media`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image_url: fullImageUrl,
        caption: logItem.personalized_message,
        access_token: accessToken,
      }),
    });
    const createData = await createRes.json();
    if (!createRes.ok) throw new Error(createData.error?.message || 'IG container failed');

    const pubRes = await fetch(`https://graph.facebook.com/v20.0/${igBusinessId}/media_publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ creation_id: createData.id, access_token: accessToken }),
    });
    const pubData = await pubRes.json();
    if (!pubRes.ok) throw new Error(pubData.error?.message || 'IG publish failed');
    return { ok: true, response: `IG Media ID: ${pubData.id}` };
  }

  return { ok: true, response: 'Dispatched' };
}

export async function startCampaignQueue(campaignId, baseServerUrl = 'http://localhost:5080') {
  const cid = Number(campaignId);
  if (activeRunners.get(cid)) return { started: true, message: 'Queue already running' };

  const campaign = await Campaign.findOne({ id: cid });
  if (!campaign) throw new Error('Campaign not found');

  campaign.status = 'running';
  if (!campaign.started_at) campaign.started_at = new Date().toISOString();
  await campaign.save();

  activeRunners.set(cid, { paused: false });

  (async () => {
    try {
      let sentThisRun = 0;
      while (true) {
        const runner = activeRunners.get(cid);
        if (!runner || runner.paused) break;

        const freshCampaign = await Campaign.findOne({ id: cid }).lean();
        if (!freshCampaign || freshCampaign.status !== 'running') break;

        const cap = Number(freshCampaign.daily_cap) || 250;
        if (sentThisRun >= cap) {
          await Campaign.updateOne({ id: cid }, { $set: { status: 'paused' } });
          campaignEvents.emit(`campaign:${cid}`, {
            type: 'paused',
            reason: `Daily Anti-Ban Warmup Cap (${cap}) reached`,
          });
          break;
        }

        const nextItem = await CampaignLog.findOne({ campaign_id: cid, status: 'queued' })
          .sort({ id: 1 })
          .lean();

        if (!nextItem) {
          const finalSnap = await Campaign.findOneAndUpdate(
            { id: cid },
            { $set: { status: 'completed', completed_at: new Date().toISOString() } },
            { new: true }
          ).lean();
          campaignEvents.emit(`campaign:${cid}`, { type: 'completed', campaign: finalSnap });
          break;
        }

        const leadRow = await Lead.findOne({ id: nextItem.lead_id }).select('is_unsubscribed status').lean();
        if (leadRow?.is_unsubscribed) {
          await CampaignLog.updateOne(
            { id: nextItem.id },
            {
              $set: {
                status: 'failed',
                provider_response: 'Skipped (Unsubscribed / DND)',
                sent_at: new Date().toISOString(),
              },
            }
          );
          continue;
        }

        await CampaignLog.updateOne({ id: nextItem.id }, { $set: { status: 'sending' } });
        campaignEvents.emit(`campaign:${cid}`, {
          type: 'sending',
          log: { ...nextItem, status: 'sending' },
        });

        try {
          const res = await dispatchSingleItem({
            campaign: freshCampaign,
            logItem: nextItem,
            baseServerUrl,
          });

          const nowIso = new Date().toISOString();
          await CampaignLog.updateOne(
            { id: nextItem.id },
            {
              $set: {
                status: 'sent',
                provider_response: res.response,
                sent_at: nowIso,
              },
            }
          );

          await Campaign.updateOne({ id: cid }, { $inc: { sent_count: 1 } });
          await Lead.updateOne(
            { id: nextItem.lead_id },
            {
              $set: {
                status:
                  leadRow?.status === 'new' || leadRow?.status === 'verified'
                    ? 'contacted'
                    : leadRow?.status || 'contacted',
                last_contacted_at: nowIso,
                updated_at: nowIso,
              },
            }
          );
          sentThisRun++;
        } catch (err) {
          await CampaignLog.updateOne(
            { id: nextItem.id },
            {
              $set: {
                status: 'failed',
                provider_response: err.message || 'Dispatch error',
                sent_at: new Date().toISOString(),
              },
            }
          );
          await Campaign.updateOne({ id: cid }, { $inc: { failed_count: 1 } });
        }

        const nextDelayMs = computeRandomHumanDelay(freshCampaign.delay_ms, freshCampaign.delay_max_ms);
        const [updatedLog, updatedCampaign] = await Promise.all([
          CampaignLog.findOne({ id: nextItem.id }).lean(),
          Campaign.findOne({ id: cid }).lean(),
        ]);

        campaignEvents.emit(`campaign:${cid}`, {
          type: 'progress',
          log: updatedLog,
          campaign: updatedCampaign,
          nextDelayMs,
        });

        await sleep(nextDelayMs);
      }
    } finally {
      activeRunners.delete(cid);
    }
  })();

  return { started: true };
}

export async function pauseCampaignQueue(campaignId) {
  const cid = Number(campaignId);
  const runner = activeRunners.get(cid);
  if (runner) runner.paused = true;
  activeRunners.delete(cid);
  const snap = await Campaign.findOneAndUpdate(
    { id: cid },
    { $set: { status: 'paused' } },
    { new: true }
  ).lean();
  campaignEvents.emit(`campaign:${cid}`, { type: 'paused', campaign: snap });
  return snap;
}
