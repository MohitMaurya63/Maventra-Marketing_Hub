import 'dotenv/config';
import mongoose from 'mongoose';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ChannelConfig } from '../models/ChannelConfig.js';
import { Market } from '../models/Market.js';
import { Template } from '../models/Template.js';
import { nextSeqId } from '../models/Counter.js';
import { seedDefaultUsers } from '../services/authService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, '..', '..', 'data');
export const UPLOADS_DIR = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : path.join(DATA_DIR === path.join(__dirname, '..', '..', 'data') ? path.join(__dirname, '..', '..') : DATA_DIR, 'uploads');
export const WA_AUTH_DIR = path.join(DATA_DIR, 'wa_auth_session');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const MONGODB_URI =
  process.env.MONGODB_URI ||
  'mongodb+srv://jtsadmin:JtsMongo2026@cluster0.ssy95ds.mongodb.net/jts_marketing_hub?retryWrites=true&w=majority&appName=Cluster0';

export const JWT_SECRET = process.env.JWT_SECRET || 'jts_growth_os_enterprise_secret_2026';

export async function ensureDefaultChannels() {
  const defaultChannels = [
    {
      channel: 'whatsapp',
      enabled: true,
      mode: 'sandbox',
      config: {
        transport: 'qr_bridge',
        phoneNumberId: '',
        businessAccountId: '',
        accessToken: '',
      },
    },
    {
      channel: 'email',
      enabled: true,
      mode: 'sandbox',
      config: {
        smtpHost: 'smtp.gmail.com',
        smtpPort: 587,
        smtpUser: '',
        smtpPass: '',
        fromName: 'Maventra Technologies Growth Team',
        fromEmail: 'growth@maventratechnologies.com',
      },
    },
    {
      channel: 'facebook',
      enabled: true,
      mode: 'sandbox',
      config: {
        pageName: 'Maventra Technologies Official',
        pageId: '',
        pageAccessToken: '',
        verifyToken: 'jts_meta_verify_2026',
        commentKeywords: 'DEMO, PRICE, INFO, INTERESTED, GYM, ERP',
        autoReplyTemplate:
          'Hi {{name}}! Thanks for reaching out to Maventra Technologies. Our team has sent full details & free demo booking link to your inbox!',
      },
    },
    {
      channel: 'instagram',
      enabled: true,
      mode: 'sandbox',
      config: {
        igHandle: '@maventra.tech',
        igBusinessId: '',
        accessToken: '',
        commentKeywords: 'DEMO, PRICE, DETAILS, LINK',
        autoReplyTemplate:
          'Hey {{name}} 👋! Just DM’d you our Maventra Technologies walkthrough & special offer link!',
      },
    },
    {
      channel: 'telegram',
      enabled: true,
      mode: 'live',
      config: {
        botUsername: '@jts_marketing_bot',
        botToken: process.env.TELEGRAM_BOT_TOKEN || '',
        defaultChatId: '',
      },
    },
    {
      channel: 'workspace',
      enabled: true,
      mode: 'live',
      config: {
        companyName: 'Maventra Technologies',
        defaultCtaUrl: 'https://maventratechnologies.com/book-demo',
        jtsMeetBaseUrl: 'https://meet.jtsmiddleeast.com',
        productsCsv:
          'Custom Website Development, Custom Software & ERP, Omnichannel CRM & Automation, Mobile App Development',
        quickRepliesCsv:
          'Thanks for replying! Can we schedule a 10-min live demo tomorrow?|Sharing Maventra Technologies service deck & pricing details now.|Confirmed! Our Maventra Technologies specialist will connect at the scheduled time.',
      },
    },
    {
      channel: 'ai_scraper',
      enabled: true,
      mode: 'live',
      config: {
        geminiApiKey: process.env.GEMINI_API_KEY || '',
        googlePlacesApiKey: '',
        serperApiKey: process.env.SERPER_API_KEY || '',
        crawlWebsitesForEmails: true,
      },
    },
  ];

  for (const ch of defaultChannels) {
    await ChannelConfig.updateOne({ channel: ch.channel }, { $setOnInsert: ch }, { upsert: true });
  }

  if (process.env.GEMINI_API_KEY) {
    await ChannelConfig.updateOne(
      {
        channel: 'ai_scraper',
        $or: [
          { 'config.geminiApiKey': { $exists: false } },
          { 'config.geminiApiKey': '' },
        ],
      },
      {
        $set: {
          'config.geminiApiKey': process.env.GEMINI_API_KEY,
          updated_at: new Date().toISOString(),
        },
      }
    );
  }
  if (process.env.SERPER_API_KEY) {
    await ChannelConfig.updateOne(
      {
        channel: 'ai_scraper',
        $or: [
          { 'config.serperApiKey': { $exists: false } },
          { 'config.serperApiKey': '' },
        ],
      },
      {
        $set: {
          'config.serperApiKey': process.env.SERPER_API_KEY,
          updated_at: new Date().toISOString(),
        },
      }
    );
  }
  if (process.env.TELEGRAM_BOT_TOKEN) {
    await ChannelConfig.updateOne(
      {
        channel: 'telegram',
        $or: [
          { 'config.botToken': { $exists: false } },
          { 'config.botToken': '' },
        ],
      },
      {
        $set: {
          'config.botToken': process.env.TELEGRAM_BOT_TOKEN,
          updated_at: new Date().toISOString(),
        },
      }
    );
  }

  await ChannelConfig.updateOne(
    {
      channel: 'workspace',
      $or: [
        { 'config.jtsMeetBaseUrl': { $exists: false } },
        { 'config.jtsMeetBaseUrl': '' },
        { 'config.jtsMeetBaseUrl': 'https://meet.jts-global.com' },
      ],
    },
    {
      $set: {
        'config.jtsMeetBaseUrl': 'https://meet.jtsmiddleeast.com',
        updated_at: new Date().toISOString(),
      },
    }
  );
}

export async function ensureDefaultMarkets() {
  const count = await Market.countDocuments();
  if (count > 0) return;

  const defaults = [
    { name: 'India', country_code: 'in', dial_code: '+91', timezone: 'Asia/Kolkata', currency: 'INR' },
  ];

  for (const m of defaults) {
    const id = await nextSeqId('markets');
    await Market.create({ id, ...m, created_at: new Date().toISOString() });
  }
}

export async function ensureDefaultTemplates() {
  const count = await Template.countDocuments();
  if (count > 0) return;

  const starter = [
    {
      name: 'Gym & Fitness Growth Suite',
      category: 'Gym & Fitness',
      subject: 'Helping {{businessName}} automate renewals & WhatsApp retention in {{city}}',
      body: `{Hello|Hi|Greetings} {{contactName}},\n\nGreetings from *Maventra Technologies*! While reviewing top {{category}} venues in *{{city}}*, *{{businessName}}* stood out.\n\nWe help gyms scale faster with *Custom Software & Automation*:\n• Automated WhatsApp membership renewal alerts\n• Complete CRM, Website & Member App\n• GST ready invoicing\n\nReply *"DEMO"* or click below to book a 10-minute walkthrough!`,
      cta_url: 'https://maventratechnologies.com/book-demo',
    },
    {
      name: 'Clinics & Salons VIP Retention',
      category: 'Clinic & Salon',
      subject: '2x repeat bookings for {{businessName}} ({{city}})',
      body: `{Hi|Hello} {{contactName}},\n\nLooking to reduce no-shows and boost repeat bookings at *{{businessName}}* in {{city}}?\n\nWith *Maventra Technologies* you get automated WhatsApp appointment reminders, website booking & instant billing.\n\nReply *"DEMO"* for a complimentary 14-day trial!`,
      cta_url: 'https://maventratechnologies.com/book-demo',
    },
  ];

  for (const t of starter) {
    const id = await nextSeqId('templates');
    await Template.create({ id, ...t, created_by: 'System', created_at: new Date().toISOString() });
  }
}

export async function connectMongoDB() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 12000 });
  await ensureDefaultChannels();
  await ensureDefaultMarkets();
  await ensureDefaultTemplates();
  await seedDefaultUsers();
  console.log(`✅ MongoDB Atlas Connected — Database: "${mongoose.connection.name}"`);
  return mongoose.connection;
}
