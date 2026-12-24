import { ChannelConfig } from '../models/ChannelConfig.js';
import { decryptChannelConfig } from '../utils/cryptoSecrets.js';

export async function sendHotLeadTelegramAlert({ businessName, phone, email, city, reason, meetingUrl = '' }) {
  try {
    const tgDoc = await ChannelConfig.findOne({ channel: 'telegram' }).lean();
    if (!tgDoc || !tgDoc.enabled || tgDoc.mode !== 'live') return false;
    const cfg = decryptChannelConfig(tgDoc.config || {});
    const botToken = cfg.botToken || process.env.TELEGRAM_BOT_TOKEN;
    const chatId = cfg.defaultChatId;
    if (!botToken || !chatId) return false;

    const text = [
      `🔥 *HOT LEAD ALERT — Maventra Technologies*`,
      `• *Business:* ${businessName || 'Prospect'}`,
      city ? `• *Location:* ${city}` : '',
      phone ? `• *Phone:* ${phone}` : '',
      email ? `• *Email:* ${email}` : '',
      meetingUrl ? `• *Video Meet:* ${meetingUrl}` : '',
      `• *Trigger:* ${reason}`,
    ]
      .filter(Boolean)
      .join('\n');

    await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'Markdown' }),
      signal: AbortSignal.timeout(5000),
    });
    return true;
  } catch {
    return false;
  }
}
