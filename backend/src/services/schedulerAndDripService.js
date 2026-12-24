import { Campaign } from '../models/Campaign.js';
import { CampaignLog } from '../models/CampaignLog.js';
import { ChannelConfig } from '../models/ChannelConfig.js';
import { Lead } from '../models/Lead.js';
import { ScrapeSchedule } from '../models/ScrapeSchedule.js';
import { nextSeqId } from '../models/Counter.js';
import { personalizeText, startCampaignQueue } from './campaignQueueService.js';
import { generateCampaignCopy } from './aiContentService.js';
import { discoverAndSaveLeads } from './leadScraperService.js';
import { sendHotLeadTelegramAlert } from './telegramAlertService.js';

const TZ_OFFSETS = {
  'Asia/Dubai': '+04:00', // UAE GST
  'Asia/Kolkata': '+05:30', // India IST
  'Asia/Riyadh': '+03:00', // Saudi Arabia AST
  'Asia/Qatar': '+03:00', // Qatar AST
  'Asia/Kuwait': '+03:00', // Kuwait AST
  'Asia/Muscat': '+04:00', // Oman GST
  'Europe/London': '+00:00', // UK GMT
  'America/New_York': '-05:00', // US EST
  UTC: '+00:00',
};

export function convertLocalScheduleToUtcIso(localDateTimeStr = '', timezone = 'Asia/Kolkata') {
  if (!localDateTimeStr) return '';
  const normalized = localDateTimeStr.length === 16 ? `${localDateTimeStr}:00` : localDateTimeStr;
  if (TZ_OFFSETS[timezone]) {
    const parsed = new Date(`${normalized}${TZ_OFFSETS[timezone]}`);
    return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString();
  }
  try {
    // Resolve dynamic IANA timezone offset using Intl
    const approxUtc = new Date(`${normalized}Z`);
    if (Number.isNaN(approxUtc.getTime())) return '';
    const tzDate = new Date(approxUtc.toLocaleString('en-US', { timeZone: timezone }));
    const offsetMs = tzDate.getTime() - approxUtc.getTime();
    return new Date(approxUtc.getTime() - offsetMs).toISOString();
  } catch {
    const parsed = new Date(`${normalized}+04:00`);
    return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString();
  }
}

export async function enqueueDripFollowupForCampaign(campaignId, stepType = 'drip_day3', baseServerUrl = 'http://localhost:5080') {
  const cid = Number(campaignId);
  const campaign = await Campaign.findOne({ id: cid });
  if (!campaign) throw new Error('Campaign not found');

  const template =
    stepType === 'drip_day7'
      ? campaign.drip_day7_template ||
        `{Hi|Hello} {{contactName}}, following up one last time regarding *{{businessName}}* in {{city}}. Should we keep your complimentary demo slot open this week?`
      : campaign.drip_day3_template ||
        `{Hi|Hello} {{contactName}} 👋, just checking in to see if you had a chance to review our note for *{{businessName}}*? Happy to share a 5-min quick walkthrough!`;

  // Find leads from initial campaign logs who have NOT replied, NOT clicked, and NOT unsubscribed
  const initialLogs = await CampaignLog.find({
    campaign_id: cid,
    step_type: 'initial',
    status: 'sent',
  }).lean();

  const alreadySentStep = new Set(
    (await CampaignLog.find({ campaign_id: cid, step_type: stepType }).select('lead_id channel').lean()).map(
      (x) => `${x.lead_id}:${x.channel}`
    )
  );

  let queuedCount = 0;
  const newLogs = [];

  for (const initLog of initialLogs) {
    const key = `${initLog.lead_id}:${initLog.channel}`;
    if (alreadySentStep.has(key)) continue;

    const lead = await Lead.findOne({ id: initLog.lead_id }).lean();
    if (!lead) continue;
    // Skip leads who already replied, clicked, or unsubscribed!
    if (lead.is_unsubscribed || lead.status === 'replied' || lead.click_count > 0 || lead.is_hot) {
      continue;
    }

    const logSeq = await nextSeqId('campaign_logs');
    newLogs.push({
      id: logSeq,
      campaign_id: cid,
      lead_id: lead.id,
      business_name: lead.business_name,
      city: lead.city || lead.region,
      recipient: initLog.recipient,
      channel: initLog.channel,
      step_type: stepType,
      personalized_message: personalizeText(template, lead, true),
      status: 'queued',
    });

    await Lead.updateOne(
      { id: lead.id },
      { $set: { drip_stage: stepType === 'drip_day7' ? 2 : 1, updated_at: new Date().toISOString() } }
    );
    queuedCount++;
  }

  if (newLogs.length > 0) {
    await CampaignLog.insertMany(newLogs);
    campaign.total_targets = (campaign.total_targets || 0) + newLogs.length;
    campaign.drip_sent_count = (campaign.drip_sent_count || 0) + newLogs.length;
    await campaign.save();
    await startCampaignQueue(cid, baseServerUrl);
  }

  return { queuedCount, stepType };
}

let schedulerInterval = null;

export function startBackgroundScheduler(baseServerUrl = 'http://localhost:5080') {
  if (schedulerInterval) return;

  schedulerInterval = setInterval(async () => {
    try {
      const nowIso = new Date().toISOString();

      // 1. Trigger Timezone-Scheduled Campaigns (IST / UAE GST) whose UTC time has arrived
      const dueCampaigns = await Campaign.find({
        status: 'scheduled',
        scheduled_at_utc: { $ne: '', $lte: nowIso },
      }).lean();

      for (const camp of dueCampaigns) {
        console.log(`⏰ Launching scheduled campaign #${camp.id} (${camp.name})`);
        await startCampaignQueue(camp.id, baseServerUrl);
      }

      // 2. Automatic Day-3 & Day-7 Drip Check for campaigns with enable_drip = true
      const dripCampaigns = await Campaign.find({
        enable_drip: true,
        status: 'completed',
        started_at: { $ne: '' },
      }).lean();

      const nowMs = Date.now();
      for (const camp of dripCampaigns) {
        const startedMs = new Date(camp.started_at).getTime();
        if (Number.isNaN(startedMs)) continue;
        const daysElapsed = (nowMs - startedMs) / (1000 * 60 * 60 * 24);

        if (daysElapsed >= 7) {
          await enqueueDripFollowupForCampaign(camp.id, 'drip_day7', baseServerUrl);
        } else if (daysElapsed >= 3) {
          await enqueueDripFollowupForCampaign(camp.id, 'drip_day3', baseServerUrl);
        }
      }

      // 3. Auto-Scheduled Lead Discovery (Daily / Weekly Cron Scraper)
      const dueScrapes = await ScrapeSchedule.find({
        active: true,
        next_run_at: { $ne: '', $lte: nowIso },
      });

      for (const sched of dueScrapes) {
        try {
          console.log(`🔍 Running scheduled discovery: "${sched.query}" in ${sched.location}`);
          const res = await discoverAndSaveLeads({
            query: sched.query,
            location: sched.location,
            region: sched.region,
            limit: sched.limit || 30,
          });
          const nextRun = new Date();
          nextRun.setDate(nextRun.getDate() + (sched.cadence === 'daily' ? 1 : 7));
          sched.last_run_at = new Date().toISOString();
          sched.last_inserted_count = res.insertedCount || 0;
          sched.next_run_at = nextRun.toISOString();
          await sched.save();

          if (sched.auto_launch_campaign && Array.isArray(res.leads) && res.leads.length > 0) {
            await launchAutoPilotCampaignForLeads({ leads: res.leads, sched, baseServerUrl });
          }
        } catch (err) {
          console.error('[Scheduled Scrape Error]:', err.message);
        }
      }

      // 4. Follow-Up / Demo Due Reminder via Telegram
      const dueFollowups = await Lead.find({
        next_followup_at: { $nin: [null, ''] },
        followup_reminded: { $ne: true },
        is_unsubscribed: { $ne: 1 },
      }).limit(20);

      for (const lead of dueFollowups) {
        const dueMs = new Date(lead.next_followup_at).getTime();
        if (!Number.isNaN(dueMs) && dueMs <= nowMs) {
          lead.followup_reminded = true;
          await lead.save();
          sendHotLeadTelegramAlert({
            businessName: lead.business_name,
            phone: lead.phone,
            email: lead.email,
            city: lead.city || lead.region,
            meetingUrl: lead.meeting_url || '',
            reason: `⏰ Follow-Up / Demo Due (${lead.deal_stage || 'prospect'})`,
          }).catch(() => {});
        }
      }
    } catch (err) {
      console.error('[Scheduler Tick Error]:', err.message);
    }
  }, 15000);
}

async function launchAutoPilotCampaignForLeads({ leads = [], sched, baseServerUrl }) {
  const wsDoc = await ChannelConfig.findOne({ channel: 'workspace' }).lean();
  const wsCfg = wsDoc?.config || {};
  const brandName = wsCfg.companyName || wsCfg.brandName || 'Maventra Technologies';
  const meetBase = String(wsCfg.jtsMeetBaseUrl || 'https://meet.jtsmiddleeast.com').replace(/\/+$/, '');

  const copy = await generateCampaignCopy({
    product: `${brandName} Website, Software & Automation Suite`,
    category: sched.query,
    region: sched.region || 'India',
    tone: 'professional',
    language: 'english',
  });

  const channels =
    Array.isArray(sched.campaign_channels) && sched.campaign_channels.length > 0
      ? sched.campaign_channels
      : ['whatsapp', 'email'];

  const queueItems = [];
  for (const lead of leads) {
    if (lead.is_unsubscribed) continue;
    const personalized = personalizeText(copy.body, lead, true);
    if (channels.includes('whatsapp') && lead.has_phone && lead.phone) {
      queueItems.push({ lead, channel: 'whatsapp', recipient: lead.phone, personalized });
    }
    if (channels.includes('email') && lead.has_email && lead.email) {
      queueItems.push({ lead, channel: 'email', recipient: lead.email, personalized });
    }
  }

  if (queueItems.length === 0) return null;

  const campaignId = await nextSeqId('campaigns');
  await Campaign.create({
    id: campaignId,
    name: `Auto-Pilot: ${sched.query} (${sched.location})`,
    region: sched.region || 'India',
    target_category: sched.query,
    channels,
    subject: copy.subject,
    message_template: copy.body,
    cta_url: `${meetBase}/join/room-demo`,
    delay_ms: 4000,
    delay_max_ms: 9000,
    use_spintax: true,
    daily_cap: 250,
    mode: sched.campaign_mode === 'sandbox' ? 'sandbox' : 'live',
    status: 'running',
    enable_drip: sched.enable_drip !== false,
    total_targets: queueItems.length,
    created_by: 'Auto-Pilot Cron',
  });

  const logs = [];
  for (const item of queueItems) {
    logs.push({
      id: await nextSeqId('campaign_logs'),
      campaign_id: campaignId,
      lead_id: item.lead.id,
      business_name: item.lead.business_name,
      city: item.lead.city || item.lead.region,
      recipient: item.recipient,
      channel: item.channel,
      step_type: 'initial',
      personalized_message: item.personalized,
      status: 'queued',
    });
  }
  await CampaignLog.insertMany(logs);
  await startCampaignQueue(campaignId, baseServerUrl);
  console.log(`🤖 Auto-Pilot Campaign #${campaignId} launched for ${queueItems.length} targets`);
  return campaignId;
}
