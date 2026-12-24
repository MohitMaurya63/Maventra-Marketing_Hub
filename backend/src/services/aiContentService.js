import { ChannelConfig } from '../models/ChannelConfig.js';
import { decryptChannelConfig } from '../utils/cryptoSecrets.js';

export async function generateCampaignCopy({
  product = 'Smart Business Suite',
  category = 'Gym & Fitness',
  region = 'India',
  tone = 'professional',
  language = 'english',
  offer = '',
}) {
  const [cfgDoc, wsDoc] = await Promise.all([
    ChannelConfig.findOne({ channel: 'ai_scraper' }).lean(),
    ChannelConfig.findOne({ channel: 'workspace' }).lean(),
  ]);
  const cfg = decryptChannelConfig(cfgDoc?.config || {});
  const brandName = wsDoc?.config?.companyName || wsDoc?.config?.brandName || 'Maventra Technologies';
  const geminiApiKey = (cfg.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();

  if (geminiApiKey) {
    try {
      const prompt = `You are a high-converting B2B growth marketer for ${brandName} (operating in ${region}).
Write an outreach message for target industry: "${category}" in region: "${region}".
Product/Solution: "${product}".
Special Offer: "${offer || 'Free 14-day live demo & zero-cost setup'}".
Tone: "${tone}". Language style: "${language}" (if hinglish, write natural business Hinglish; otherwise crisp executive English).
Include personalization placeholders {{businessName}} and {{city}} and at least one spintax greeting {Hello|Hi|Greetings}.
Return strict JSON with keys: "subject" (short email subject) and "body" (concise WhatsApp/Email/DM message under 110 words with clear bullet points and CTA).`;

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiApiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' },
          }),
          signal: AbortSignal.timeout(10000),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
          const parsed = JSON.parse(text);
          if (parsed.subject && parsed.body) {
            return { source: 'Gemini AI', subject: parsed.subject, body: parsed.body };
          }
        }
      }
    } catch (err) {
      console.warn('Gemini copy fallback:', err.message);
    }
  }

  const currencyOffer = offer.trim()
    ? offer.trim()
    : '{Free Live Demo|Complimentary Consultation} + Priority Onboarding';

  if (language === 'hinglish') {
    return {
      source: 'Smart AI Copy Engine',
      subject: `{{businessName}} ke liye Smart Growth & Automation Solution — ${brandName}`,
      body: `{Hi|Hello|Greetings} {{contactName}} 👋,\n\nHumne dekha ki *{{businessName}}* ({{city}}) apne area mein kaafi accha kaam kar raha hai!\n\n*${brandName}* lekar aaya hai *${product}* specially ${category} businesses ke liye:\n✅ Automated Billing & WhatsApp Reminders\n✅ Live Dashboard, Website & Lead Follow-up\n✅ Multi-branch Control & Instant Reports\n\n🎁 *Special Offer:* ${currencyOffer}\n\nKya hum kal 10-min ke quick online demo pe connect kar sakte hain? Reply *"DEMO"* aur humari team turant schedule kar degi!\n\n— Team ${brandName}`,
    };
  }

  if (tone === 'urgent') {
    return {
      source: 'Smart AI Copy Engine',
      subject: `Quick question for {{businessName}} ({{city}}) — Priority Partner Slot`,
      body: `{Hello|Hi|Greetings} {{contactName}},\n\nWe are onboarding top ${category} brands across *{{city}}* onto *${product}* by *${brandName}* this week.\n\nWhy leading businesses switch to ${brandName}:\n• 2x faster lead conversion with automated WhatsApp follow-ups\n• Complete billing, website & CRM automation in one hub\n• Go live in under 24 hours with dedicated support\n\n🔥 *Priority Offer:* ${currencyOffer}\n\nReply *"YES"* to lock your 10-minute walkthrough today.\n\n{Best regards|Warm regards},\n${brandName} Growth Team`,
    };
  }

  return {
    source: 'Smart AI Copy Engine',
    subject: `Helping {{businessName}} scale operations & client retention in {{city}}`,
    body: `{Hello|Hi|Greetings} {{contactName}},\n\nGreetings from *${brandName}*! While researching leading ${category} centers in *{{city}}*, *{{businessName}}* stood out.\n\nWe help ${category} businesses streamline growth using *${product}*:\n• Automated WhatsApp & Email retention alerts\n• Smart CRM, renewals, GST billing & real-time analytics\n• Branded website & digital client experience\n\n✨ *Exclusive Offer:* ${currencyOffer}\n\nWould you be open to a brief 10-minute demo this week? Simply reply *"INTERESTED"* to book a slot.\n\n{Warm regards|Best regards},\n*${brandName}*`,
  };
}

export async function generateWhatsAppAutoReply({
  lead = {},
  incomingText = '',
  customOffer = '',
  brandName = 'Maventra Technologies',
  meetingUrl = '',
}) {
  const cfgDoc = await ChannelConfig.findOne({ channel: 'ai_scraper' }).lean();
  const cfg = decryptChannelConfig(cfgDoc?.config || {});
  const geminiApiKey = (cfg.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
  const offerText = customOffer.trim() || 'Website Development, Custom Software/CRM & Automation (Free 15-min Consultation)';
  const biz = lead.business_name || 'your business';
  const city = lead.city || lead.region || 'India';
  const meetLine = meetingUrl ? `\n\n📹 Join our quick live demo room anytime: ${meetingUrl}` : '';

  if (geminiApiKey) {
    try {
      const prompt = `You are a polite, professional B2B sales consultant for "${brandName}" (an IT & software/website company).
A prospect "${biz}" (${lead.category || 'Business'} in ${city}) just replied on WhatsApp:
"${incomingText}"

Our core offering: ${offerText}.
${meetingUrl ? `Our instant live video demo link: ${meetingUrl}` : ''}

Write a warm, concise WhatsApp reply (max 65 words):
- Acknowledge what they asked naturally.
- Mention 1 clear benefit for ${biz}.
- Invite them to a quick 10-minute call or video demo${meetingUrl ? ' and include the exact meeting link' : ''}.
- Do NOT use placeholders like {{name}}. Plain WhatsApp text only.`;

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiApiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
          }),
          signal: AbortSignal.timeout(9000),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const reply = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (reply) return reply;
      }
    } catch (err) {
      console.warn('Gemini WhatsApp auto-reply fallback:', err.message);
    }
  }

  return `Hi ${biz} team! Thanks for replying to *${brandName}*.\n\nWe help ${lead.category || 'businesses'} in ${city} with *${offerText}*.\n\nWould you like a quick 10-minute walkthrough today or tomorrow?${meetLine}`;
}
