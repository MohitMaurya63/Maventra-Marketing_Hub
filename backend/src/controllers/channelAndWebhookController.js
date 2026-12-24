import mongoose from 'mongoose';
import nodemailer from 'nodemailer';
import { Lead } from '../models/Lead.js';
import { ScrapeJob } from '../models/ScrapeJob.js';
import { Campaign } from '../models/Campaign.js';
import { CampaignLog } from '../models/CampaignLog.js';
import { ChannelConfig, WebhookEvent } from '../models/ChannelConfig.js';
import { Market } from '../models/Market.js';
import { Message } from '../models/Message.js';
import { AuditLog } from '../models/AuditLog.js';
import { ScrapeSchedule } from '../models/ScrapeSchedule.js';
import { nextSeqId } from '../models/Counter.js';
import { encryptChannelConfig, decryptChannelConfig } from '../utils/cryptoSecrets.js';
import { logAudit } from '../services/auditService.js';
import { sendHotLeadTelegramAlert } from '../services/telegramAlertService.js';
import { inboxEvents, qrEvents } from '../services/realtimeEvents.js';
import { discoverAndSaveLeads } from '../services/leadScraperService.js';
import {
  getWhatsAppQrStatus,
  startWhatsAppQrSession,
  disconnectWhatsAppQrSession,
  sendViaWhatsAppQr,
  hasAnyConnectedWhatsApp,
} from '../services/whatsappQrService.js';
import { handleInboundSocialEvent } from '../services/metaWebhookService.js';
import { campaignEvents } from '../services/campaignQueueService.js';

const TRANSPARENT_GIF = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  'base64'
);

export async function getDashboardSummary(req, res) {
  try {
    let region = req.query.region || 'All';
    if (req.user?.assigned_region && req.user.assigned_region !== 'All') {
      region = req.user.assigned_region;
    }
    const matchStage = region !== 'All' ? { region } : {};

    const scrapeMatch = region !== 'All' ? { region } : {};
    const campaignMatch = region !== 'All' ? { $or: [{ region }, { region: 'All' }] } : {};

    const [
      leadAgg,
      regionAgg,
      managedMarkets,
      categoryAgg,
      campAgg,
      categories,
      recentScrapes,
      recentCampaigns,
      channels,
      webhookEventsCount,
    ] =
      await Promise.all([
        Lead.aggregate([
          { $match: matchStage },
          {
            $group: {
              _id: null,
              totalLeads: { $sum: 1 },
              indiaLeads: { $sum: { $cond: [{ $eq: ['$region', 'India'] }, 1, 0] } },
              uaeLeads: { $sum: { $cond: [{ $eq: ['$region', 'UAE'] }, 1, 0] } },
              withPhone: { $sum: { $cond: [{ $eq: ['$has_phone', 1] }, 1, 0] } },
              withEmail: { $sum: { $cond: [{ $eq: ['$has_email', 1] }, 1, 0] } },
              completeBoth: {
                $sum: {
                  $cond: [{ $and: [{ $eq: ['$has_phone', 1] }, { $eq: ['$has_email', 1] }] }, 1, 0],
                },
              },
              campaignReady: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $or: [{ $eq: ['$has_phone', 1] }, { $eq: ['$has_email', 1] }] },
                        { $ne: ['$is_unsubscribed', 1] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              needsManualUpdate: {
                $sum: {
                  $cond: [{ $or: [{ $eq: ['$has_phone', 0] }, { $eq: ['$has_email', 0] }] }, 1, 0],
                },
              },
              hotLeads: {
                $sum: {
                  $cond: [
                    {
                      $or: [
                        { $eq: ['$is_hot', 1] },
                        { $gt: ['$click_count', 0] },
                        { $eq: ['$status', 'replied'] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              demoSeedCount: {
                $sum: {
                  $cond: [{ $regexMatch: { input: { $ifNull: ['$email', ''] }, regex: /-demo\./i } }, 1, 0],
                },
              },
            },
          },
        ]),
        Lead.aggregate([
          { $match: { region: { $nin: [null, ''] } } },
          { $group: { _id: '$region', count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
        ]),
        Market.find().sort({ id: 1 }).lean(),
        Lead.aggregate([
          { $match: matchStage },
          { $group: { _id: { $ifNull: ['$category', 'General'] }, count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
        ]),
        Campaign.aggregate([
          { $match: campaignMatch },
          {
            $group: {
              _id: null,
              totalCampaigns: { $sum: 1 },
              totalMessagesSent: { $sum: '$sent_count' },
              totalOpens: { $sum: '$open_count' },
              totalClicks: { $sum: '$click_count' },
              totalDripSent: { $sum: '$drip_sent_count' },
              scheduledCampaigns: { $sum: { $cond: [{ $eq: ['$status', 'scheduled'] }, 1, 0] } },
              runningCampaigns: { $sum: { $cond: [{ $eq: ['$status', 'running'] }, 1, 0] } },
            },
          },
        ]),
        Lead.distinct('category', { ...matchStage, category: { $ne: '' } }),
        ScrapeJob.find(scrapeMatch).sort({ id: -1 }).limit(6).lean(),
        Campaign.find(campaignMatch).sort({ id: -1 }).limit(5).lean(),
        ChannelConfig.find().lean(),
        WebhookEvent.countDocuments(),
      ]);

    const stats = leadAgg[0] || {};
    const cStats = campAgg[0] || {};

    const countByRegion = new Map(regionAgg.map((r) => [r._id, r.count]));
    const seenMarkets = new Set();
    const mergedRegions = [];

    for (const m of managedMarkets) {
      seenMarkets.add(m.name);
      mergedRegions.push({
        name: m.name,
        count: countByRegion.get(m.name) || 0,
        dial_code: m.dial_code,
        timezone: m.timezone,
        currency: m.currency,
        isManaged: true,
      });
    }

    for (const r of regionAgg) {
      if (!seenMarkets.has(r._id)) {
        mergedRegions.push({
          name: r._id,
          count: r.count,
          dial_code: '',
          timezone: r._id === 'India' ? 'Asia/Kolkata' : 'Asia/Dubai',
          currency: '',
          isManaged: false,
        });
      }
    }

    const emailDoc = channels.find((c) => c.channel === 'email');
    const scraperDoc = channels.find((c) => c.channel === 'ai_scraper');
    const workspaceDoc = channels.find((c) => c.channel === 'workspace');
    const emailCfg = decryptChannelConfig(emailDoc?.config || {});
    const scraperCfg = decryptChannelConfig(scraperDoc?.config || {});
    const waStatus = getWhatsAppQrStatus();

    res.json({
      database: mongoose.connection.name,
      workspace: workspaceDoc?.config || {},
      goLiveChecklist: {
        whatsappConnected: hasAnyConnectedWhatsApp(),
        smtpConfigured: Boolean(emailCfg.smtpUser && emailCfg.smtpPass),
        mapsKeyConfigured: Boolean(scraperCfg.serperApiKey || scraperCfg.googlePlacesApiKey),
        publicUrlConfigured: Boolean(process.env.PUBLIC_BASE_URL || process.env.RENDER_EXTERNAL_URL),
      },
      leads: {
        totalLeads: stats.totalLeads || 0,
        indiaLeads: stats.indiaLeads || 0,
        uaeLeads: stats.uaeLeads || 0,
        withPhone: stats.withPhone || 0,
        withEmail: stats.withEmail || 0,
        completeBoth: stats.completeBoth || 0,
        campaignReady: stats.campaignReady || 0,
        needsManualUpdate: stats.needsManualUpdate || 0,
        hotLeads: stats.hotLeads || 0,
        demoSeedCount: stats.demoSeedCount || 0,
      },
      campaigns: {
        totalCampaigns: cStats.totalCampaigns || 0,
        totalMessagesSent: cStats.totalMessagesSent || 0,
        totalOpens: cStats.totalOpens || 0,
        totalClicks: cStats.totalClicks || 0,
        totalDripSent: cStats.totalDripSent || 0,
        scheduledCampaigns: cStats.scheduledCampaigns || 0,
        runningCampaigns: cStats.runningCampaigns || 0,
      },
      webhookEventsCount,
      whatsappQr: getWhatsAppQrStatus(),
      regions: mergedRegions,
      markets: managedMarkets,
      categoryBreakdown: categoryAgg.map((c) => ({ name: c._id || 'General', count: c.count })),
      categories: categories.sort(),
      recentScrapes,
      recentCampaigns,
      channels:
        req.user?.role === 'admin'
          ? channels
          : channels.map((c) => ({ channel: c.channel, enabled: c.enabled, mode: c.mode })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

const COUNTRY_DEFAULT_TZ = {
  AE: 'Asia/Dubai',
  IN: 'Asia/Kolkata',
  SA: 'Asia/Riyadh',
  QA: 'Asia/Qatar',
  OM: 'Asia/Muscat',
  KW: 'Asia/Kuwait',
  BH: 'Asia/Bahrain',
  GB: 'Europe/London',
  US: 'America/New_York',
  CA: 'America/Toronto',
  SG: 'Asia/Singapore',
  MY: 'Asia/Kuala_Lumpur',
  AU: 'Australia/Sydney',
  DE: 'Europe/Berlin',
  FR: 'Europe/Paris',
  IT: 'Europe/Rome',
  ES: 'Europe/Madrid',
  NL: 'Europe/Amsterdam',
  PK: 'Asia/Karachi',
  BD: 'Asia/Dhaka',
  LK: 'Asia/Colombo',
  NP: 'Asia/Kathmandu',
  EG: 'Africa/Cairo',
  ZA: 'Africa/Johannesburg',
  NG: 'Africa/Lagos',
  KE: 'Africa/Nairobi',
  JP: 'Asia/Tokyo',
  KR: 'Asia/Seoul',
  CN: 'Asia/Shanghai',
  ID: 'Asia/Jakarta',
  TH: 'Asia/Bangkok',
  PH: 'Asia/Manila',
  VN: 'Asia/Ho_Chi_Minh',
  TR: 'Europe/Istanbul',
  BR: 'America/Sao_Paulo',
  MX: 'America/Mexico_City',
};

let worldCatalogCache = { data: null, fetchedAt: 0 };

export async function getWorldMarketsCatalog(_req, res) {
  try {
    const now = Date.now();
    if (worldCatalogCache.data && now - worldCatalogCache.fetchedAt < 24 * 60 * 60 * 1000) {
      return res.json(worldCatalogCache.data);
    }

    let countries = [];
    try {
      const [apiRes, tzRes] = await Promise.all([
        fetch('https://countriesnow.space/api/v0.1/countries/codes', {
          signal: AbortSignal.timeout(7000),
        }),
        fetch('https://raw.githubusercontent.com/moment/moment-timezone/develop/data/meta/latest.json', {
          signal: AbortSignal.timeout(7000),
        }).catch(() => null),
      ]);

      let tzByCountry = {};
      if (tzRes && tzRes.ok) {
        const tzMeta = await tzRes.json();
        tzByCountry = tzMeta?.countries || {};
      }

      if (apiRes.ok) {
        const json = await apiRes.json();
        countries = (json.data || [])
          .filter((c) => c.name && c.dial_code)
          .map((c) => {
            const metaZones = tzByCountry[c.code]?.zones || [];
            const resolvedTz = COUNTRY_DEFAULT_TZ[c.code] || metaZones[0] || 'UTC';
            return {
              name: c.name === 'United Arab Emirates' ? 'UAE' : c.name,
              fullName: c.name,
              code: c.code,
              dial_code: String(c.dial_code).startsWith('+') ? c.dial_code : `+${c.dial_code}`,
              timezone: resolvedTz,
            };
          })
          .sort((a, b) => a.fullName.localeCompare(b.fullName));
      }
    } catch {}

    if (countries.length === 0) {
      countries = [
        { name: 'UAE', fullName: 'United Arab Emirates', code: 'AE', dial_code: '+971', timezone: 'Asia/Dubai' },
        { name: 'India', fullName: 'India', code: 'IN', dial_code: '+91', timezone: 'Asia/Kolkata' },
        { name: 'Saudi Arabia', fullName: 'Saudi Arabia', code: 'SA', dial_code: '+966', timezone: 'Asia/Riyadh' },
        { name: 'Qatar', fullName: 'Qatar', code: 'QA', dial_code: '+974', timezone: 'Asia/Qatar' },
        { name: 'United Kingdom', fullName: 'United Kingdom', code: 'GB', dial_code: '+44', timezone: 'Europe/London' },
        { name: 'United States', fullName: 'United States', code: 'US', dial_code: '+1', timezone: 'America/New_York' },
      ];
    }

    const timezones =
      typeof Intl.supportedValuesOf === 'function'
        ? ['UTC', ...Intl.supportedValuesOf('timeZone')]
        : ['UTC', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Riyadh', 'Europe/London', 'America/New_York'];

    const payload = { countries, timezones };
    worldCatalogCache = { data: payload, fetchedAt: now };
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function listMarkets(_req, res) {
  try {
    const markets = await Market.find().sort({ id: 1 }).lean();
    res.json(markets);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function upsertMarket(req, res) {
  try {
    const rawName = String(req.body?.name || '').trim();
    if (!rawName) {
      return res.status(400).json({ error: 'Market / Country name is required' });
    }
    let dialCode = String(req.body?.dial_code || '+91').trim();
    if (dialCode && !dialCode.startsWith('+')) {
      dialCode = `+${dialCode.replace(/[^\d]/g, '')}`;
    }
    const timezone = String(req.body?.timezone || 'Asia/Kolkata').trim();
    const currency = String(req.body?.currency || 'INR').trim().toUpperCase();
    const countryCode = String(req.body?.country_code || (rawName.toLowerCase() === 'uae' ? 'ae' : 'in'))
      .trim()
      .toLowerCase()
      .slice(0, 2);

    const existing = await Market.findOne({ name: new RegExp(`^${rawName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
    if (existing) {
      existing.name = rawName;
      existing.country_code = countryCode || existing.country_code || 'in';
      existing.dial_code = dialCode || existing.dial_code;
      existing.timezone = timezone || existing.timezone;
      existing.currency = currency || existing.currency;
      await existing.save();
      return res.status(201).json(existing);
    }

    const id = await nextSeqId('markets');
    const created = await Market.create({
      id,
      name: rawName,
      country_code: countryCode || 'in',
      dial_code: dialCode || '+91',
      timezone: timezone || 'Asia/Kolkata',
      currency: currency || 'INR',
      created_at: new Date().toISOString(),
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function deleteMarket(req, res) {
  try {
    const name = decodeURIComponent(String(req.params.name || '')).trim();
    if (!name) return res.status(400).json({ error: 'Market name is required' });
    await Market.deleteOne({ name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
    res.json({ deleted: true, name });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function getDashboardAnalytics(req, res) {
  try {
    let region = req.query.region || 'All';
    if (req.user?.assigned_region && req.user.assigned_region !== 'All') {
      region = req.user.assigned_region;
    }
    const days = Math.min(90, Math.max(7, Number(req.query.days) || 14));
    const startDate = new Date();
    startDate.setUTCHours(0, 0, 0, 0);
    startDate.setUTCDate(startDate.getUTCDate() - (days - 1));
    const startIso = startDate.toISOString();

    const leadMatch = region !== 'All' ? { region } : {};
    let logMatch = {};
    if (region !== 'All') {
      const regionLeadIds = await Lead.distinct('id', { region });
      logMatch = { lead_id: { $in: regionLeadIds } };
    }

    const [
      funnelAgg,
      channelAgg,
      sourceAgg,
      cityAgg,
      enrichmentAgg,
      dailyLeadsAgg,
      dailySentAgg,
      dealStageAgg,
      categoryAgg,
      campaignDocs,
    ] = await Promise.all([
      Lead.aggregate([
        { $match: leadMatch },
        {
          $group: {
            _id: null,
            totalLeads: { $sum: 1 },
            withPhone: { $sum: { $cond: [{ $eq: ['$has_phone', 1] }, 1, 0] } },
            withEmail: { $sum: { $cond: [{ $eq: ['$has_email', 1] }, 1, 0] } },
            completeBoth: {
              $sum: {
                $cond: [{ $and: [{ $eq: ['$has_phone', 1] }, { $eq: ['$has_email', 1] }] }, 1, 0],
              },
            },
            campaignReady: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $or: [{ $eq: ['$has_phone', 1] }, { $eq: ['$has_email', 1] }] },
                      { $ne: ['$is_unsubscribed', 1] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            contacted: {
              $sum: {
                $cond: [
                  {
                    $or: [
                      { $ne: ['$last_contacted_at', ''] },
                      { $in: ['$status', ['contacted', 'engaged', 'replied']] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            engaged: {
              $sum: {
                $cond: [
                  {
                    $or: [
                      { $gt: ['$open_count', 0] },
                      { $gt: ['$click_count', 0] },
                      { $in: ['$status', ['engaged', 'replied']] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            hotLeads: {
              $sum: {
                $cond: [
                  {
                    $or: [
                      { $eq: ['$is_hot', 1] },
                      { $gt: ['$click_count', 0] },
                      { $eq: ['$status', 'replied'] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            replied: { $sum: { $cond: [{ $eq: ['$status', 'replied'] }, 1, 0] } },
            unsubscribed: { $sum: { $cond: [{ $eq: ['$is_unsubscribed', 1] }, 1, 0] } },
          },
        },
      ]),
      CampaignLog.aggregate([
        { $match: logMatch },
        {
          $group: {
            _id: '$channel',
            total: { $sum: 1 },
            sent: { $sum: { $cond: [{ $eq: ['$status', 'sent'] }, 1, 0] } },
            failed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
            queued: { $sum: { $cond: [{ $eq: ['$status', 'queued'] }, 1, 0] } },
            opened: { $sum: { $cond: [{ $ne: ['$opened_at', ''] }, 1, 0] } },
            clicked: { $sum: { $cond: [{ $ne: ['$clicked_at', ''] }, 1, 0] } },
            dripSent: {
              $sum: {
                $cond: [
                  { $and: [{ $ne: ['$step_type', 'initial'] }, { $eq: ['$status', 'sent'] }] },
                  1,
                  0,
                ],
              },
            },
          },
        },
        { $sort: { total: -1 } },
      ]),
      Lead.aggregate([
        { $match: leadMatch },
        {
          $group: {
            _id: { $ifNull: ['$source', 'Direct'] },
            count: { $sum: 1 },
            ready: {
              $sum: {
                $cond: [{ $or: [{ $eq: ['$has_phone', 1] }, { $eq: ['$has_email', 1] }] }, 1, 0],
              },
            },
            hot: {
              $sum: {
                $cond: [{ $or: [{ $eq: ['$is_hot', 1] }, { $eq: ['$status', 'replied'] }] }, 1, 0],
              },
            },
          },
        },
        { $sort: { count: -1 } },
        { $limit: 8 },
      ]),
      Lead.aggregate([
        { $match: { ...leadMatch, city: { $nin: [null, ''] } } },
        {
          $group: {
            _id: { city: '$city', region: '$region' },
            count: { $sum: 1 },
            ready: {
              $sum: {
                $cond: [{ $or: [{ $eq: ['$has_phone', 1] }, { $eq: ['$has_email', 1] }] }, 1, 0],
              },
            },
            hot: {
              $sum: {
                $cond: [{ $or: [{ $eq: ['$is_hot', 1] }, { $eq: ['$status', 'replied'] }] }, 1, 0],
              },
            },
          },
        },
        { $sort: { count: -1 } },
        { $limit: 8 },
      ]),
      Lead.aggregate([
        { $match: { ...leadMatch, updated_by: { $nin: [null, ''] } } },
        {
          $group: {
            _id: '$updated_by',
            updatedCount: { $sum: 1 },
            completeCount: {
              $sum: {
                $cond: [{ $and: [{ $eq: ['$has_phone', 1] }, { $eq: ['$has_email', 1] }] }, 1, 0],
              },
            },
          },
        },
        { $sort: { updatedCount: -1 } },
        { $limit: 6 },
      ]),
      Lead.aggregate([
        { $match: { ...leadMatch, created_at: { $gte: startIso } } },
        {
          $group: {
            _id: { $substrBytes: ['$created_at', 0, 10] },
            count: { $sum: 1 },
          },
        },
      ]),
      CampaignLog.aggregate([
        { $match: { ...logMatch, status: 'sent', sent_at: { $gte: startIso } } },
        {
          $group: {
            _id: { $substrBytes: ['$sent_at', 0, 10] },
            sent: { $sum: 1 },
            clicked: { $sum: { $cond: [{ $ne: ['$clicked_at', ''] }, 1, 0] } },
          },
        },
      ]),
      Lead.aggregate([
        { $match: leadMatch },
        {
          $group: {
            _id: { $ifNull: ['$deal_stage', 'prospect'] },
            count: { $sum: 1 },
          },
        },
      ]),
      Lead.aggregate([
        { $match: leadMatch },
        {
          $group: {
            _id: { $ifNull: ['$category', 'General'] },
            count: { $sum: 1 },
            ready: {
              $sum: {
                $cond: [{ $or: [{ $eq: ['$has_phone', 1] }, { $eq: ['$has_email', 1] }] }, 1, 0],
              },
            },
            hot: {
              $sum: {
                $cond: [
                  {
                    $or: [
                      { $eq: ['$is_hot', 1] },
                      { $gt: ['$click_count', 0] },
                      { $eq: ['$status', 'replied'] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            won: { $sum: { $cond: [{ $eq: ['$deal_stage', 'closed_won'] }, 1, 0] } },
          },
        },
        { $sort: { count: -1 } },
        { $limit: 8 },
      ]),
      Campaign.find(region !== 'All' ? { region } : {})
        .sort({ created_at: -1 })
        .limit(8)
        .lean(),
    ]);

    const f = funnelAgg[0] || {};
    const leadsMap = new Map(dailyLeadsAgg.map((d) => [d._id, d.count]));
    const sentMap = new Map(dailySentAgg.map((d) => [d._id, { sent: d.sent, clicked: d.clicked }]));

    const timeline = [];
    for (let i = 0; i < days; i++) {
      const dt = new Date(startDate);
      dt.setUTCDate(startDate.getUTCDate() + i);
      const key = dt.toISOString().slice(0, 10);
      const sentInfo = sentMap.get(key) || { sent: 0, clicked: 0 };
      timeline.push({
        date: key,
        label: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
        leadsAdded: leadsMap.get(key) || 0,
        messagesSent: sentInfo.sent,
        clicks: sentInfo.clicked,
      });
    }

    const dealMap = new Map(dealStageAgg.map((d) => [d._id || 'prospect', d.count]));
    const demoBooked = dealMap.get('demo_booked') || 0;
    const proposalSent = dealMap.get('proposal_sent') || 0;
    const closedWon = dealMap.get('closed_won') || 0;
    const closedLost = dealMap.get('closed_lost') || 0;
    const closedTotal = closedWon + closedLost;
    const winRate = closedTotal > 0 ? Math.round((closedWon / closedTotal) * 100) : 0;

    res.json({
      region,
      days,
      funnel: {
        totalLeads: f.totalLeads || 0,
        withPhone: f.withPhone || 0,
        withEmail: f.withEmail || 0,
        completeBoth: f.completeBoth || 0,
        campaignReady: f.campaignReady || 0,
        contacted: f.contacted || 0,
        engaged: f.engaged || 0,
        hotLeads: f.hotLeads || 0,
        replied: f.replied || 0,
        unsubscribed: f.unsubscribed || 0,
        demoBooked,
        closedWon,
      },
      deals: {
        prospect: dealMap.get('prospect') || 0,
        demoBooked,
        proposalSent,
        closedWon,
        closedLost,
        winRate,
      },
      categoryPerformance: categoryAgg.map((cat) => ({
        category: cat._id || 'General',
        count: cat.count,
        ready: cat.ready,
        hot: cat.hot,
        won: cat.won,
        hotRate: cat.count ? Math.round((cat.hot / cat.count) * 100) : 0,
      })),
      campaignPerformance: campaignDocs.map((c) => ({
        id: c.id,
        name: c.name,
        status: c.status,
        region: c.region,
        channels: c.channels || [],
        totalTargets: c.total_targets || 0,
        sentCount: c.sent_count || 0,
        failedCount: c.failed_count || 0,
        openCount: c.open_count || 0,
        clickCount: c.click_count || 0,
        dripSentCount: c.drip_sent_count || 0,
        deliveryRate: c.total_targets ? Math.round(((c.sent_count || 0) / c.total_targets) * 100) : 0,
        openRate: c.sent_count ? Math.round(((c.open_count || 0) / c.sent_count) * 100) : 0,
        clickRate: c.sent_count ? Math.round(((c.click_count || 0) / c.sent_count) * 100) : 0,
      })),
      channelPerformance: channelAgg.map((c) => ({
        channel: c._id,
        total: c.total,
        sent: c.sent,
        failed: c.failed,
        queued: c.queued,
        opened: c.opened,
        clicked: c.clicked,
        dripSent: c.dripSent,
        deliveryRate: c.total ? Math.round((c.sent / c.total) * 100) : 0,
        engagementRate: c.sent ? Math.round(((c.opened + c.clicked) / c.sent) * 100) : 0,
      })),
      leadSources: sourceAgg.map((s) => ({
        source: s._id || 'Direct',
        count: s.count,
        ready: s.ready,
        hot: s.hot,
      })),
      topCities: cityAgg.map((c) => ({
        city: c._id.city,
        region: c._id.region,
        count: c.count,
        ready: c.ready,
        hot: c.hot,
      })),
      teamActivity: enrichmentAgg.map((t) => ({
        member: t._id,
        updatedCount: t.updatedCount,
        completeCount: t.completeCount,
      })),
      timeline,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function runDiscovery(req, res) {
  try {
    const { query, location, region, limit = 40, crawlWebsites } = req.body || {};
    if (!query || !location) {
      return res.status(400).json({ error: 'Both business keyword (e.g. Gym) and location are required' });
    }
    const result = await discoverAndSaveLeads({ query, location, region, limit, crawlWebsites });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Lead discovery failed' });
  }
}

export async function getScrapeHistory(req, res) {
  let region = req.query.region || 'All';
  if (req.user?.assigned_region && req.user.assigned_region !== 'All') {
    region = req.user.assigned_region;
  }
  const filter = region !== 'All' ? { region } : {};
  const jobs = await ScrapeJob.find(filter).sort({ id: -1 }).limit(50).lean();
  res.json(jobs);
}

export async function deleteScrapeJob(req, res) {
  await ScrapeJob.deleteOne({ id: Number(req.params.id) });
  res.json({ deleted: true });
}

export async function listChannels(_req, res) {
  const rows = await ChannelConfig.find().lean();
  res.json(rows.map((r) => ({ ...r, config: decryptChannelConfig(r.config || {}) })));
}

export async function updateChannel(req, res) {
  const ch = req.params.channel;
  const existing = await ChannelConfig.findOne({ channel: ch }).lean();
  const prevConfig = decryptChannelConfig(existing?.config || {});
  const enabled = req.body.enabled !== undefined ? Boolean(req.body.enabled) : existing?.enabled ?? true;
  const mode = req.body.mode || existing?.mode || 'sandbox';
  const plainNextConfig = { ...prevConfig, ...(req.body.config || {}) };
  const encryptedConfig = encryptChannelConfig(plainNextConfig);

  await ChannelConfig.updateOne(
    { channel: ch },
    {
      $set: {
        channel: ch,
        enabled,
        mode,
        config: encryptedConfig,
        updated_at: new Date().toISOString(),
      },
    },
    { upsert: true }
  );

  await logAudit({
    user: req.user,
    action: 'CHANNEL_UPDATED',
    target: ch,
    details: `Mode: ${mode}, Enabled: ${enabled}`,
  });

  res.json({ channel: ch, enabled, mode, config: plainNextConfig });
}

export async function testChannelConnection(req, res) {
  try {
    const ch = req.params.channel;
    const doc = await ChannelConfig.findOne({ channel: ch }).lean();
    const cfg = decryptChannelConfig(doc?.config || {});

    if (ch === 'email') {
      if (!cfg.smtpHost || !cfg.smtpUser || !cfg.smtpPass) {
        return res.json({
          ok: true,
          mode: 'sandbox',
          message: 'Demo Queue Ready (Enter SMTP Host, User & App Password for Live SMTP)',
        });
      }
      const transporter = nodemailer.createTransport({
        host: cfg.smtpHost,
        port: Number(cfg.smtpPort) || 587,
        secure: Number(cfg.smtpPort) === 465,
        auth: { user: cfg.smtpUser, pass: cfg.smtpPass },
      });
      await transporter.verify();
      return res.json({ ok: true, mode: 'live', message: `SMTP Verified (${cfg.smtpUser})` });
    }

    if (ch === 'ai_scraper') {
      if (cfg.serperApiKey) {
        return res.json({ ok: true, mode: 'live', message: 'Google Maps (Serper.dev) Key Configured' });
      }
      const probe = await fetch('https://photon.komoot.io/api/?q=Mumbai&limit=1', {
        signal: AbortSignal.timeout(5000),
      });
      return res.json({
        ok: probe.ok,
        mode: 'live',
        message: probe.ok
          ? `Live Maps Discovery Online${cfg.geminiApiKey ? ' + Gemini AI Key Set' : ''}`
          : 'Discovery endpoint unreachable',
      });
    }

    if (ch === 'whatsapp') {
      const qr = getWhatsAppQrStatus();
      if (qr.status === 'connected') {
        return res.json({ ok: true, mode: 'live', message: `WhatsApp QR Connected (${qr.connectedPhone})` });
      }
      if (doc?.mode === 'live' && cfg.phoneNumberId && cfg.accessToken) {
        const gRes = await fetch(
          `https://graph.facebook.com/v20.0/${cfg.phoneNumberId}?access_token=${encodeURIComponent(cfg.accessToken)}`,
          { signal: AbortSignal.timeout(5000) }
        );
        if (!gRes.ok) return res.status(400).json({ error: `Meta WhatsApp HTTP ${gRes.status}` });
        return res.json({ ok: true, mode: 'live', message: 'Meta WhatsApp Cloud API Verified' });
      }
      return res.json({ ok: true, mode: 'sandbox', message: 'Demo Queue Ready (Scan QR or add Meta Cloud Token)' });
    }

    if (ch === 'telegram') {
      const botToken = cfg.botToken || process.env.TELEGRAM_BOT_TOKEN;
      if (!botToken) {
        return res.json({ ok: true, mode: 'sandbox', message: 'Enter Telegram Bot Token from @BotFather' });
      }
      const tgRes = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/getMe`, {
        signal: AbortSignal.timeout(5000),
      });
      const tgData = await tgRes.json();
      if (!tgRes.ok || !tgData.ok) {
        return res.status(400).json({ error: tgData.description || `Telegram HTTP ${tgRes.status}` });
      }
      return res.json({
        ok: true,
        mode: 'live',
        message: `Connected: @${tgData.result.username} (${tgData.result.first_name})`,
      });
    }

    if (ch === 'facebook' || ch === 'instagram') {
      const token = cfg.pageAccessToken || cfg.accessToken;
      if (doc?.mode === 'live' && token) {
        const gRes = await fetch(
          `https://graph.facebook.com/v20.0/me?access_token=${encodeURIComponent(token)}`,
          { signal: AbortSignal.timeout(5000) }
        );
        if (!gRes.ok) return res.status(400).json({ error: `Meta Graph HTTP ${gRes.status}` });
        const gData = await gRes.json();
        return res.json({ ok: true, mode: 'live', message: `Connected: ${gData.name || gData.id}` });
      }
      return res.json({ ok: true, mode: 'sandbox', message: 'Demo Queue & Webhook Simulator Ready' });
    }

    res.json({ ok: true, message: 'Channel configuration valid' });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Connection test failed' });
  }
}

export function waQrStatus(req, res) {
  res.json(getWhatsAppQrStatus(req.query?.slot || 'primary'));
}

export async function waQrStart(req, res) {
  res.json(await startWhatsAppQrSession(req.body?.slot || req.query?.slot || 'primary'));
}

export async function waQrDisconnect(req, res) {
  res.json(await disconnectWhatsAppQrSession(req.body?.slot || req.query?.slot || 'primary'));
}

export function streamWaQrStatus(req, res) {
  const slot = req.query?.slot || 'primary';
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`data: ${JSON.stringify(getWhatsAppQrStatus(slot))}\n\n`);
  const onStatus = (payload) => {
    if (!payload?.slotId || payload.slotId === slot) {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    }
  };
  qrEvents.on('status', onStatus);
  req.on('close', () => qrEvents.off('status', onStatus));
}

// Priority 4: Meta Lead Ads & Comment-to-DM Webhook Verification + Receiver
export async function verifyMetaWebhook(req, res) {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  const fbCfg = await ChannelConfig.findOne({ channel: 'facebook' }).lean();
  const expectedToken = fbCfg?.config?.verifyToken || 'jts_meta_verify_2026';

  if (mode === 'subscribe' && token === expectedToken) {
    return res.status(200).send(challenge);
  }
  return res.status(403).send('Verification token mismatch');
}

export async function receiveMetaWebhook(req, res) {
  try {
    const body = req.body || {};
    const platform = body.object === 'instagram' ? 'instagram' : 'facebook';

    for (const entry of body.entry || []) {
      for (const change of entry.changes || []) {
        const val = change.value || {};
        if (change.field === 'leadgen') {
          await handleInboundSocialEvent({
            platform,
            eventType: 'leadgen',
            senderName: val.full_name || `Meta Lead #${val.leadgen_id || Date.now()}`,
            phone: val.phone_number || '',
            email: val.email || '',
            region: val.country === 'IN' ? 'India' : 'Other',
            city: val.city || 'Mumbai',
            commentText: `Submitted Meta Lead Ad Form (${val.form_id || 'Instant Form'})`,
          });
        } else if (change.field === 'feed' || change.field === 'comments') {
          if (val.message || val.text) {
            await handleInboundSocialEvent({
              platform,
              eventType: 'comment_dm',
              senderName: val.from?.name || val.from?.username || 'Social User',
              handle: val.from?.username ? `@${val.from.username}` : '',
              commentText: val.message || val.text,
              commentId: val.comment_id || val.id || '',
            });
          }
        }
      }
    }
    res.status(200).json({ received: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function simulateSocialWebhook(req, res) {
  try {
    const result = await handleInboundSocialEvent(req.body || {});
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function listWebhookEvents(_req, res) {
  const events = await WebhookEvent.find().sort({ id: -1 }).limit(50).lean();
  res.json(events);
}

export async function deleteWebhookEvent(req, res) {
  await WebhookEvent.deleteOne({ id: Number(req.params.id) });
  res.json({ deleted: true });
}

export async function clearWebhookEvents(_req, res) {
  const result = await WebhookEvent.deleteMany({});
  res.json({ deletedCount: result.deletedCount || 0 });
}

// Priority 5: Open & Click Tracking
export async function trackEmailOpen(req, res) {
  try {
    const logId = Number(req.params.logId);
    const logRow = await CampaignLog.findOne({ id: logId });
    if (logRow && !logRow.opened_at) {
      logRow.opened_at = new Date().toISOString();
      await logRow.save();
      await Promise.all([
        Campaign.updateOne({ id: logRow.campaign_id }, { $inc: { open_count: 1 } }),
        Lead.updateOne(
          { id: logRow.lead_id },
          {
            $inc: { open_count: 1 },
            $set: { last_engaged_at: new Date().toISOString(), updated_at: new Date().toISOString() },
          }
        ),
      ]);
      campaignEvents.emit(`campaign:${logRow.campaign_id}`, { type: 'engagement', logId });
    }
  } catch {}
  res.setHeader('Content-Type', 'image/gif');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.send(TRANSPARENT_GIF);
}

export async function trackCtaClick(req, res) {
  let targetUrl = 'https://maventratechnologies.com';
  try {
    const logId = Number(req.params.logId);
    const logRow = await CampaignLog.findOne({ id: logId });
    if (logRow) {
      const camp = await Campaign.findOne({ id: logRow.campaign_id }).lean();
      if (camp?.cta_url) targetUrl = camp.cta_url;

      if (!logRow.clicked_at) {
        logRow.clicked_at = new Date().toISOString();
        await logRow.save();
        await Campaign.updateOne({ id: logRow.campaign_id }, { $inc: { click_count: 1 } });
      }

      const lead = await Lead.findOne({ id: logRow.lead_id });
      if (lead) {
        lead.is_hot = 1;
        lead.click_count = (lead.click_count || 0) + 1;
        if (lead.status !== 'replied') lead.status = 'engaged';
        lead.last_engaged_at = new Date().toISOString();
        if (!String(lead.notes || '').includes('Clicked CTA')) {
          lead.notes = `🔥 Clicked CTA Link • ${lead.notes || ''}`.trim();
        }
        lead.updated_at = new Date().toISOString();
        await lead.save();

        sendHotLeadTelegramAlert({
          businessName: lead.business_name,
          phone: lead.phone,
          email: lead.email,
          city: lead.city || lead.region,
          reason: `Clicked Campaign CTA Link (${camp?.name || 'Campaign'})`,
        }).catch(() => {});
      }
      campaignEvents.emit(`campaign:${logRow.campaign_id}`, { type: 'engagement', logId });
    }
  } catch {}

  if (req.query.preview === '1') {
    return res.json({ tracked: true, redirectedTo: targetUrl });
  }
  res.redirect(302, targetUrl);
}

export async function unsubscribeLead(req, res) {
  try {
    const leadId = Number(req.params.leadId);
    await Lead.updateOne(
      { id: leadId },
      {
        $set: {
          is_unsubscribed: 1,
          is_hot: 0,
          status: 'unsubscribed',
          notes: 'Unsubscribed via Email One-Click Opt-Out',
          updated_at: new Date().toISOString(),
        },
      }
    );
  } catch {}
  res.status(200).send(`
    <!doctype html>
    <html><head><title>Unsubscribed — Maventra Technologies</title></head>
    <body style="font-family:Segoe UI,Arial,sans-serif;background:#f8fafc;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
      <div style="background:#fff;padding:32px;border-radius:14px;border:1px solid #e2e8f0;max-width:420px;text-align:center;">
        <h2 style="margin:0 0 8px;color:#0f172a;font-size:18px;">You have been unsubscribed</h2>
        <p style="margin:0;color:#64748b;font-size:13px;line-height:1.5;">You will no longer receive outreach emails from JTS Growth Team.</p>
      </div>
    </body></html>
  `);
}

export async function listInboxConversations(req, res) {
  try {
    let region = req.query.region || 'All';
    if (req.user?.assigned_region && req.user.assigned_region !== 'All') {
      region = req.user.assigned_region;
    }
    const leadFilter = region !== 'All' ? { region } : {};

    // Fetch leads that are hot, replied, have messages, or have deal_stage set
    const recentMsgs = await Message.aggregate([
      { $sort: { id: -1 } },
      {
        $group: {
          _id: '$lead_id',
          lastMessage: { $first: '$body' },
          lastDirection: { $first: '$direction' },
          lastChannel: { $first: '$channel' },
          lastAt: { $first: '$created_at' },
          msgCount: { $sum: 1 },
        },
      },
      { $sort: { lastAt: -1 } },
      { $limit: 60 },
    ]);

    const msgMap = new Map(recentMsgs.map((m) => [m._id, m]));
    const msgLeadIds = recentMsgs.map((m) => m._id);

    const leads = await Lead.find({
      ...leadFilter,
      $or: [
        { id: { $in: msgLeadIds } },
        { is_hot: 1 },
        { status: { $in: ['replied', 'engaged'] } },
        { deal_stage: { $nin: ['', 'prospect', null] } },
      ],
    })
      .sort({ is_hot: -1, last_engaged_at: -1, id: -1 })
      .limit(80)
      .lean();

    const conversations = leads.map((l) => {
      const m = msgMap.get(l.id);
      return {
        ...l,
        lastMessage: m?.lastMessage || l.notes || '',
        lastDirection: m?.lastDirection || '',
        lastChannel: m?.lastChannel || 'whatsapp',
        lastAt: m?.lastAt || l.last_engaged_at || l.updated_at,
        msgCount: m?.msgCount || 0,
      };
    });

    res.json(conversations);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function getLeadMessages(req, res) {
  try {
    const leadId = Number(req.params.leadId);
    const messages = await Message.find({ lead_id: leadId }).sort({ id: 1 }).limit(100).lean();
    res.json(messages);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function sendInboxReply(req, res) {
  try {
    const leadId = Number(req.params.leadId);
    const { text, channel = 'whatsapp', subject = 'Follow-up from Maventra Technologies' } = req.body || {};
    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: 'Reply message text is required' });
    }
    const lead = await Lead.findOne({ id: leadId });
    if (!lead) return res.status(404).json({ error: 'Lead not found' });

    const cleanText = String(text).trim();

    if (channel === 'email') {
      if (!lead.email) return res.status(400).json({ error: 'Lead does not have an email address' });
      const emailDoc = await ChannelConfig.findOne({ channel: 'email' }).lean();
      const cfg = decryptChannelConfig(emailDoc?.config || {});
      if (!cfg.smtpHost || !cfg.smtpUser || !cfg.smtpPass) {
        return res.status(400).json({ error: 'Configure SMTP Email in Tab 4 before sending live email replies' });
      }
      const transporter = nodemailer.createTransport({
        host: cfg.smtpHost,
        port: Number(cfg.smtpPort) || 587,
        secure: Number(cfg.smtpPort) === 465,
        auth: { user: cfg.smtpUser, pass: cfg.smtpPass },
      });
      const escapedHtml = cleanText
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" style="color:#4f46e5;font-weight:600;">$1</a>');
      await transporter.sendMail({
        from: `"${cfg.fromName || 'Maventra Technologies'}" <${cfg.fromEmail || cfg.smtpUser}>`,
        to: lead.email,
        subject,
        text: cleanText,
        html: `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#0f172a;white-space:pre-line;line-height:1.6;">${escapedHtml}</div>`,
      });
    } else {
      if (!lead.phone) return res.status(400).json({ error: 'Lead does not have a phone number' });
      await sendViaWhatsAppQr({ toPhone: lead.phone, text: cleanText });
    }

    const msgId = await nextSeqId('messages');
    const saved = await Message.create({
      id: msgId,
      lead_id: lead.id,
      business_name: lead.business_name,
      phone: lead.phone,
      email: lead.email,
      channel,
      direction: 'outbound',
      body: cleanText,
      sender_name: req.user?.name || 'Growth Team',
      created_at: new Date().toISOString(),
    });

    lead.last_contacted_at = new Date().toISOString();
    lead.updated_at = new Date().toISOString();
    await lead.save();

    await logAudit({
      user: req.user,
      action: 'INBOX_REPLY_SENT',
      target: lead.business_name,
      details: `${channel.toUpperCase()} reply`,
    });

    inboxEvents.emit('update', { leadId: lead.id, type: 'inbox_reply' });
    res.status(201).json(saved.toObject());
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to send reply' });
  }
}

export async function listAuditLogs(_req, res) {
  try {
    const logs = await AuditLog.find().sort({ id: -1 }).limit(100).lean();
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export function streamInboxEvents(req, res) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const onUpdate = (payload) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };
  inboxEvents.on('update', onUpdate);
  req.on('close', () => inboxEvents.off('update', onUpdate));
}

export async function listScrapeSchedules(req, res) {
  try {
    let region = req.query.region || 'All';
    if (req.user?.assigned_region && req.user.assigned_region !== 'All') {
      region = req.user.assigned_region;
    }
    const filter = region !== 'All' ? { region } : {};
    const rows = await ScrapeSchedule.find(filter).sort({ id: -1 }).lean();
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function createScrapeSchedule(req, res) {
  try {
    const {
      query,
      location,
      region = 'India',
      limit = 30,
      cadence = 'weekly',
      auto_launch_campaign = false,
      campaign_channels = ['whatsapp', 'email'],
      campaign_mode = 'live',
      enable_drip = true,
    } = req.body || {};
    if (!query || !location) {
      return res.status(400).json({ error: 'Keyword and location are required' });
    }
    const nextRun = new Date();
    nextRun.setDate(nextRun.getDate() + (cadence === 'daily' ? 1 : 7));

    const id = await nextSeqId('scrape_schedules');
    const created = await ScrapeSchedule.create({
      id,
      query: String(query).trim(),
      location: String(location).trim(),
      region: String(region || 'India').trim(),
      limit: Number(limit) || 30,
      cadence: cadence === 'daily' ? 'daily' : 'weekly',
      auto_launch_campaign: Boolean(auto_launch_campaign),
      campaign_channels:
        Array.isArray(campaign_channels) && campaign_channels.length > 0
          ? campaign_channels
          : ['whatsapp', 'email'],
      campaign_mode: campaign_mode === 'sandbox' ? 'sandbox' : 'live',
      enable_drip: enable_drip !== false,
      active: true,
      next_run_at: nextRun.toISOString(),
      created_by: req.user?.name || '',
    });
    await logAudit({
      user: req.user,
      action: 'SCRAPE_SCHEDULE_CREATED',
      target: `${created.query} • ${created.location}`,
      details: `${created.cadence} (${created.region})`,
    });
    res.status(201).json(created.toObject());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function deleteScrapeSchedule(req, res) {
  await ScrapeSchedule.deleteOne({ id: Number(req.params.id) });
  res.json({ deleted: true });
}

export async function bulkDeleteScrapeJobs(req, res) {
  try {
    const { ids = [], clearAll = false, region = 'All' } = req.body || {};
    if (clearAll) {
      const filter = region && region !== 'All' ? { region } : {};
      const result = await ScrapeJob.deleteMany(filter);
      return res.json({ deletedCount: result.deletedCount || 0 });
    }
    const numIds = Array.isArray(ids) ? ids.map(Number).filter(Boolean) : [];
    if (numIds.length === 0) return res.status(400).json({ error: 'Select at least one history row' });
    const result = await ScrapeJob.deleteMany({ id: { $in: numIds } });
    res.json({ deletedCount: result.deletedCount || 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function bulkDeleteScrapeSchedules(req, res) {
  try {
    const { ids = [], clearAll = false, region = 'All' } = req.body || {};
    if (clearAll) {
      const filter = region && region !== 'All' ? { region } : {};
      const result = await ScrapeSchedule.deleteMany(filter);
      return res.json({ deletedCount: result.deletedCount || 0 });
    }
    const numIds = Array.isArray(ids) ? ids.map(Number).filter(Boolean) : [];
    if (numIds.length === 0) return res.status(400).json({ error: 'Select at least one schedule' });
    const result = await ScrapeSchedule.deleteMany({ id: { $in: numIds } });
    res.json({ deletedCount: result.deletedCount || 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function deleteInboxMessage(req, res) {
  try {
    const msgId = Number(req.params.id);
    const msg = await Message.findOne({ id: msgId }).lean();
    if (!msg) return res.status(404).json({ error: 'Message not found' });
    await Message.deleteOne({ id: msgId });
    inboxEvents.emit('update', { leadId: msg.lead_id, type: 'message_deleted' });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function clearLeadInboxMessages(req, res) {
  try {
    const leadId = Number(req.params.leadId);
    const result = await Message.deleteMany({ lead_id: leadId });
    inboxEvents.emit('update', { leadId, type: 'thread_cleared' });
    res.json({ deletedCount: result.deletedCount || 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function getTelecallerPerformanceReport(req, res) {
  try {
    const days = Math.min(90, Math.max(1, Number(req.query.days) || 7));
    const since = new Date();
    if (days === 1) {
      since.setHours(0, 0, 0, 0);
    } else {
      since.setDate(since.getDate() - (days - 1));
    }
    const sinceIso = since.toISOString();

    let region = req.query.region || 'All';
    if (req.user?.assigned_region && req.user.assigned_region !== 'All') {
      region = req.user.assigned_region;
    }
    const match = {
      updated_by: { $nin: [null, ''] },
      updated_at: { $gte: sinceIso },
      ...(region !== 'All' ? { region } : {}),
    };

    const rows = await Lead.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$updated_by',
          totalUpdated: { $sum: 1 },
          phoneFilled: { $sum: { $cond: [{ $eq: ['$has_phone', 1] }, 1, 0] } },
          emailFilled: { $sum: { $cond: [{ $eq: ['$has_email', 1] }, 1, 0] } },
          bothComplete: {
            $sum: { $cond: [{ $and: [{ $eq: ['$has_phone', 1] }, { $eq: ['$has_email', 1] }] }, 1, 0] },
          },
          demosBooked: { $sum: { $cond: [{ $eq: ['$deal_stage', 'demo_booked'] }, 1, 0] } },
          closedWon: { $sum: { $cond: [{ $eq: ['$deal_stage', 'closed_won'] }, 1, 0] } },
        },
      },
      { $sort: { totalUpdated: -1 } },
    ]);

    const report = rows.map((r) => ({
      member: r._id,
      totalUpdated: r.totalUpdated,
      phoneFilled: r.phoneFilled,
      emailFilled: r.emailFilled,
      bothComplete: r.bothComplete,
      demosBooked: r.demosBooked,
      closedWon: r.closedWon,
    }));

    if (req.query.format === 'csv') {
      const header = 'Member,Total Updated,Phone Filled,Email Filled,100% Complete,Demos Booked,Closed Won';
      const csvRows = report.map(
        (r) =>
          `"${r.member.replace(/"/g, '""')}",${r.totalUpdated},${r.phoneFilled},${r.emailFilled},${r.bothComplete},${r.demosBooked},${r.closedWon}`
      );
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="Telecaller_Report_${days}d.csv"`);
      return res.send([header, ...csvRows].join('\n'));
    }

    res.json({ days, region, report });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
