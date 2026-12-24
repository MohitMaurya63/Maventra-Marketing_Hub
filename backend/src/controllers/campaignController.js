import { Campaign } from '../models/Campaign.js';
import { CampaignLog } from '../models/CampaignLog.js';
import { Lead } from '../models/Lead.js';
import { Template } from '../models/Template.js';
import { nextSeqId } from '../models/Counter.js';
import { queryLeadsHelper } from './leadController.js';
import { generateCampaignCopy } from '../services/aiContentService.js';
import {
  campaignEvents,
  personalizeText,
  startCampaignQueue,
  pauseCampaignQueue,
} from '../services/campaignQueueService.js';
import {
  convertLocalScheduleToUtcIso,
  enqueueDripFollowupForCampaign,
} from '../services/schedulerAndDripService.js';

function getPublicBaseUrl(req) {
  return (
    process.env.PUBLIC_BASE_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    `${req.protocol}://${req.get('host')}`
  ).replace(/\/+$/, '');
}

export async function listCampaigns(_req, res) {
  const list = await Campaign.find().sort({ id: -1 }).lean();
  res.json(list);
}

export async function getCampaignDetail(req, res) {
  const cid = Number(req.params.id);
  const campaign = await Campaign.findOne({ id: cid }).lean();
  if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
  const logs = await CampaignLog.find({ campaign_id: cid }).sort({ id: 1 }).lean();
  res.json({ ...campaign, logs });
}

export async function createCampaign(req, res) {
  try {
    const {
      name,
      region = 'All',
      target_category = 'All',
      channels = ['whatsapp', 'email'],
      subject = '',
      message_template = '',
      image_url = '',
      cta_url = '',
      delay_ms = 3000,
      delay_max_ms = 7000,
      use_spintax = true,
      daily_cap = 250,
      mode = 'sandbox',
      // Priority 6: Timezone Scheduler
      scheduleMode = 'now', // 'now' | 'scheduled'
      timezone = 'Asia/Kolkata',
      scheduled_for_local = '',
      // Priority 5: Automated Follow-Up Drip
      enable_drip = false,
      drip_day3_template = '',
      drip_day7_template = '',
      leadIds = null,
    } = req.body || {};

    if (!name || !message_template) {
      return res.status(400).json({ error: 'Campaign name and content message are required' });
    }

    let candidateLeads = [];
    if (Array.isArray(leadIds) && leadIds.length > 0) {
      candidateLeads = await Lead.find({
        id: { $in: leadIds.map(Number) },
        is_unsubscribed: { $ne: 1 },
      }).lean();
    } else {
      candidateLeads = await queryLeadsHelper({ region, category: target_category, completeness: 'ready' });
    }

    const queueItems = [];
    for (const lead of candidateLeads) {
      for (const ch of channels) {
        const personalized = personalizeText(message_template, lead, Boolean(use_spintax));
        if (ch === 'whatsapp' && lead.has_phone) {
          queueItems.push({ lead, channel: 'whatsapp', recipient: lead.phone, personalized });
        } else if (ch === 'email' && lead.has_email) {
          queueItems.push({ lead, channel: 'email', recipient: lead.email, personalized });
        } else if (ch === 'instagram' && (lead.instagram_handle || mode === 'sandbox')) {
          queueItems.push({
            lead,
            channel: 'instagram',
            recipient:
              lead.instagram_handle ||
              `@${lead.business_name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16)}`,
            personalized,
          });
        } else if (ch === 'telegram') {
          queueItems.push({
            lead,
            channel: 'telegram',
            recipient: `tg:${lead.business_name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16)}`,
            personalized,
          });
        } else if (ch === 'facebook' && (lead.facebook_page || mode === 'sandbox')) {
          queueItems.push({
            lead,
            channel: 'facebook',
            recipient:
              lead.facebook_page ||
              `fb.com/${lead.business_name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 18)}`,
            personalized,
          });
        }
      }
    }

    if (queueItems.length === 0) {
      return res.status(400).json({
        error: 'No eligible contacts with valid Phone/Email found for the selected filters.',
      });
    }

    const isScheduled = scheduleMode === 'scheduled' && scheduled_for_local;
    const scheduledUtc = isScheduled ? convertLocalScheduleToUtcIso(scheduled_for_local, timezone) : '';

    const campaignId = await nextSeqId('campaigns');
    const created = await Campaign.create({
      id: campaignId,
      name: name.trim(),
      region,
      target_category,
      channels,
      subject: subject.trim(),
      message_template,
      image_url,
      cta_url: cta_url.trim(),
      delay_ms: Number(delay_ms) || 2000,
      delay_max_ms: Number(delay_max_ms) || 5000,
      use_spintax: use_spintax ? 1 : 0,
      daily_cap: Number(daily_cap) || 250,
      mode,
      status: isScheduled && scheduledUtc ? 'scheduled' : 'draft',
      timezone,
      scheduled_for_local: isScheduled ? scheduled_for_local : '',
      scheduled_at_utc: scheduledUtc,
      enable_drip: Boolean(enable_drip),
      drip_day3_template,
      drip_day7_template,
      total_targets: queueItems.length,
      created_by: req.user?.name || '',
    });

    const logDocs = [];
    for (const q of queueItems) {
      const logSeq = await nextSeqId('campaign_logs');
      logDocs.push({
        id: logSeq,
        campaign_id: campaignId,
        lead_id: q.lead.id,
        business_name: q.lead.business_name,
        city: q.lead.city || q.lead.region,
        recipient: q.recipient,
        channel: q.channel,
        step_type: 'initial',
        personalized_message: q.personalized,
        status: 'queued',
      });
    }
    await CampaignLog.insertMany(logDocs);

    if (!isScheduled) {
      const baseServerUrl = getPublicBaseUrl(req);
      await startCampaignQueue(campaignId, baseServerUrl);
    }

    const freshCreated = await Campaign.findOne({ id: campaignId }).lean();
    res.status(201).json(freshCreated || created.toObject());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function startCampaign(req, res) {
  try {
    const baseServerUrl = getPublicBaseUrl(req);
    await startCampaignQueue(Number(req.params.id), baseServerUrl);
    const camp = await Campaign.findOne({ id: Number(req.params.id) }).lean();
    res.json(camp);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}

export async function pauseCampaign(req, res) {
  const camp = await pauseCampaignQueue(Number(req.params.id));
  res.json(camp);
}

export async function retryFailedCampaign(req, res) {
  const cid = Number(req.params.id);
  const resetInfo = await CampaignLog.updateMany(
    { campaign_id: cid, status: 'failed' },
    { $set: { status: 'queued', provider_response: '' } }
  );
  await Campaign.updateOne({ id: cid }, { $set: { failed_count: 0 } });
  const baseServerUrl = getPublicBaseUrl(req);
  await startCampaignQueue(cid, baseServerUrl);
  const camp = await Campaign.findOne({ id: cid }).lean();
  res.json({ retried: resetInfo.modifiedCount || 0, campaign: camp });
}

export async function triggerDripFollowup(req, res) {
  try {
    const cid = Number(req.params.id);
    const stepType = req.body?.stepType === 'drip_day7' ? 'drip_day7' : 'drip_day3';
    const baseServerUrl = getPublicBaseUrl(req);
    const result = await enqueueDripFollowupForCampaign(cid, stepType, baseServerUrl);
    const camp = await Campaign.findOne({ id: cid }).lean();
    res.json({ ...result, campaign: camp });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}

export async function deleteCampaign(req, res) {
  const cid = Number(req.params.id);
  await pauseCampaignQueue(cid);
  await Promise.all([
    Campaign.deleteOne({ id: cid }),
    CampaignLog.deleteMany({ campaign_id: cid }),
  ]);
  res.json({ deleted: true });
}

export async function bulkDeleteCampaigns(req, res) {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Boolean) : [];
    if (ids.length === 0) {
      return res.status(400).json({ error: 'Select at least one campaign to delete' });
    }
    await Promise.all(ids.map((cid) => pauseCampaignQueue(cid)));
    const [campRes] = await Promise.all([
      Campaign.deleteMany({ id: { $in: ids } }),
      CampaignLog.deleteMany({ campaign_id: { $in: ids } }),
    ]);
    res.json({ deletedCount: campRes.deletedCount || 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export function streamCampaignEvents(req, res) {
  const cid = Number(req.params.id);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const onEvent = (payload) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  campaignEvents.on(`campaign:${cid}`, onEvent);
  req.on('close', () => {
    campaignEvents.off(`campaign:${cid}`, onEvent);
  });
}

export function uploadCreativeImage(req, res) {
  if (!req.file) return res.status(400).json({ error: 'No image file provided' });
  res.json({
    imageUrl: `/uploads/${req.file.filename}`,
    originalName: req.file.originalname,
    size: req.file.size,
  });
}

export async function generateAiCopyHandler(req, res) {
  try {
    const generated = await generateCampaignCopy(req.body || {});
    res.json(generated);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to generate AI copy' });
  }
}

export async function listTemplates(_req, res) {
  const rows = await Template.find().sort({ id: -1 }).lean();
  res.json(rows);
}

export async function createTemplate(req, res) {
  try {
    const name = String(req.body?.name || '').trim();
    const body = String(req.body?.body || '').trim();
    if (!name || !body) {
      return res.status(400).json({ error: 'Template name and message body are required' });
    }
    const id = await nextSeqId('templates');
    const created = await Template.create({
      id,
      name,
      category: String(req.body?.category || 'General').trim(),
      subject: String(req.body?.subject || '').trim(),
      body,
      cta_url: String(req.body?.cta_url || '').trim(),
      created_by: req.user?.name || '',
      created_at: new Date().toISOString(),
    });
    res.status(201).json(created.toObject());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function deleteTemplate(req, res) {
  await Template.deleteOne({ id: Number(req.params.id) });
  res.json({ deleted: true });
}
