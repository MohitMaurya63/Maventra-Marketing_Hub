import { Lead } from '../models/Lead.js';
import { ChannelConfig, WebhookEvent } from '../models/ChannelConfig.js';
import { nextSeqId } from '../models/Counter.js';
import { normalizePhone, computeFlags } from '../utils/phoneAndFlags.js';
import { getWhatsAppQrStatus, sendViaWhatsAppQr } from './whatsappQrService.js';

export async function handleInboundSocialEvent({
  platform = 'instagram', // 'facebook' | 'instagram'
  eventType = 'comment_dm', // 'leadgen' | 'comment_dm'
  senderName = 'Social Prospect',
  phone = '',
  email = '',
  handle = '',
  city = 'Mumbai',
  region = 'India',
  commentText = 'DEMO',
  commentId = '',
}) {
  const chDoc = await ChannelConfig.findOne({ channel: platform }).lean();
  const cfg = chDoc?.config || {};
  const isLive = chDoc?.mode === 'live';

  const keywords = String(cfg.commentKeywords || 'DEMO, PRICE, INFO, INTERESTED, LINK, YES')
    .split(',')
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);

  const lowerText = String(commentText || '').toLowerCase();
  const keywordMatched =
    eventType === 'leadgen' || keywords.some((kw) => lowerText.includes(kw));

  const cleanPhone = normalizePhone(phone, region);
  const cleanEmail = String(email || '').trim().toLowerCase();
  const { hasPhone, hasEmail } = computeFlags(cleanPhone, cleanEmail);

  // 1. Upsert or create Hot Lead in MongoDB Atlas
  let lead = null;
  if (cleanPhone) lead = await Lead.findOne({ phone: cleanPhone });
  if (!lead && cleanEmail) lead = await Lead.findOne({ email: cleanEmail });

  const sourceLabel =
    platform === 'instagram'
      ? eventType === 'leadgen'
        ? 'Instagram Lead Ad'
        : 'Instagram Comment-to-DM'
      : eventType === 'leadgen'
      ? 'Facebook Lead Ad'
      : 'Facebook Comment-to-DM';

  if (!lead) {
    const seqId = await nextSeqId('leads');
    lead = await Lead.create({
      id: seqId,
      business_name: senderName,
      contact_name: senderName,
      category: 'Social Inbound',
      region,
      city,
      phone: cleanPhone,
      whatsapp: cleanPhone,
      email: cleanEmail,
      instagram_handle: platform === 'instagram' ? handle || `@${senderName.toLowerCase().replace(/\s+/g, '')}` : '',
      facebook_page: platform === 'facebook' ? handle || senderName : '',
      source: sourceLabel,
      status: 'replied',
      is_hot: 1,
      has_phone: hasPhone,
      has_email: hasEmail,
      last_engaged_at: new Date().toISOString(),
      notes: `🔥 ${sourceLabel}: "${commentText}"`,
    });
  } else {
    lead.is_hot = 1;
    lead.status = 'replied';
    lead.last_engaged_at = new Date().toISOString();
    lead.notes = `🔥 ${sourceLabel}: "${commentText}" • ${lead.notes || ''}`.trim();
    await lead.save();
  }

  // 2. Dispatch Comment-to-DM Auto-Reply + Instant WhatsApp Welcome (if QR active & phone provided)
  let autoReplyStatus = 'Keyword not matched (Lead logged without DM)';

  if (keywordMatched) {
    const replyMsg = String(
      cfg.autoReplyTemplate ||
        'Hi {{name}} 👋! Thanks for your interest in Maventra Technologies! Our specialist has sent details to your inbox.'
    ).replace(/\{\{\s*name\s*\}\}/gi, senderName);

    if (isLive && commentId && (cfg.pageAccessToken || cfg.accessToken)) {
      try {
        const token = cfg.pageAccessToken || cfg.accessToken;
        const dmRes = await fetch(`https://graph.facebook.com/v20.0/${commentId}/private_replies`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: replyMsg, access_token: token }),
        });
        autoReplyStatus = dmRes.ok ? 'Live Meta Private DM Sent ✅' : `Meta Graph HTTP ${dmRes.status}`;
      } catch (err) {
        autoReplyStatus = `Meta DM Error: ${err.message}`;
      }
    } else {
      autoReplyStatus = `Auto-DM Queued/Simulated: "${replyMsg.slice(0, 65)}..."`;
    }

    // Bonus: If lead included phone (e.g. FB/IG Lead Ad) and WhatsApp QR is connected, send instant WhatsApp!
    const waQr = getWhatsAppQrStatus();
    if (cleanPhone && waQr.status === 'connected') {
      try {
        await sendViaWhatsAppQr({ toPhone: cleanPhone, text: replyMsg });
        autoReplyStatus += ' + Live WhatsApp Sent ✅';
      } catch {}
    }
  }

  const evtSeq = await nextSeqId('webhook_events');
  const eventDoc = await WebhookEvent.create({
    id: evtSeq,
    platform,
    event_type: eventType,
    sender_name: senderName,
    sender_contact: cleanPhone || cleanEmail || handle || 'Social Profile',
    trigger_text: commentText,
    auto_reply_status: autoReplyStatus,
    lead_id: lead.id,
  });

  return { lead: lead.toObject(), event: eventDoc.toObject() };
}
