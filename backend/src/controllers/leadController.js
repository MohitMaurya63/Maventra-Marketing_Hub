import { Lead } from '../models/Lead.js';
import { ChannelConfig } from '../models/ChannelConfig.js';
import { nextSeqId } from '../models/Counter.js';
import { normalizePhone, computeFlags, escapeRegex } from '../utils/phoneAndFlags.js';
import { generateLeadsExcelBuffer, importLeadsFromExcelBuffer } from '../services/excelService.js';
import { logAudit } from '../services/auditService.js';

export function buildLeadFilter({ region, category, completeness, status, search }) {
  const andConds = [];

  if (region && region !== 'All') {
    andConds.push({ region });
  }
  if (category && category !== 'All') {
    andConds.push({ category: { $regex: escapeRegex(category), $options: 'i' } });
  }
  if (status && status !== 'All') {
    andConds.push({ status });
  }

  if (completeness === 'hot') {
    andConds.push({ $or: [{ is_hot: 1 }, { click_count: { $gt: 0 } }, { status: 'replied' }] });
  } else if (completeness === 'complete') {
    andConds.push({ has_phone: 1, has_email: 1 });
  } else if (completeness === 'ready') {
    andConds.push({ $or: [{ has_phone: 1 }, { has_email: 1 }], is_unsubscribed: { $ne: 1 } });
  } else if (completeness === 'missing_email') {
    andConds.push({ has_email: 0 });
  } else if (completeness === 'missing_phone') {
    andConds.push({ has_phone: 0 });
  } else if (completeness === 'needs_update') {
    andConds.push({ $or: [{ has_phone: 0 }, { has_email: 0 }] });
  }

  if (search && search.trim()) {
    const rx = { $regex: escapeRegex(search.trim()), $options: 'i' };
    andConds.push({
      $or: [
        { business_name: rx },
        { contact_name: rx },
        { city: rx },
        { phone: rx },
        { email: rx },
        { category: rx },
      ],
    });
  }

  return andConds.length > 0 ? { $and: andConds } : {};
}

export async function queryLeadsHelper(queryParams = {}, user = null) {
  const effectiveParams = { ...queryParams };
  // Enforce region lock if telecaller/manager is assigned to a specific country
  if (user?.assigned_region && user.assigned_region !== 'All') {
    effectiveParams.region = user.assigned_region;
  }
  const filter = buildLeadFilter(effectiveParams);
  return Lead.find(filter).sort({ is_hot: -1, id: -1 }).lean();
}

export async function getLeads(req, res) {
  try {
    const effectiveParams = { ...req.query };
    if (req.user?.assigned_region && req.user.assigned_region !== 'All') {
      effectiveParams.region = req.user.assigned_region;
    }
    const filter = buildLeadFilter(effectiveParams);

    if (req.query.page !== undefined) {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 15));
      const skip = (page - 1) * limit;

      const [total, leads] = await Promise.all([
        Lead.countDocuments(filter),
        Lead.find(filter).sort({ is_hot: -1, id: -1 }).skip(skip).limit(limit).lean(),
      ]);

      return res.json({
        count: total,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        leads,
      });
    }

    const leads = await Lead.find(filter).sort({ is_hot: -1, id: -1 }).lean();
    res.json({ count: leads.length, total: leads.length, page: 1, limit: leads.length || 15, totalPages: 1, leads });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function createLead(req, res) {
  try {
    const {
      business_name,
      contact_name = '',
      category = 'Gym & Fitness',
      region = 'India',
      city = '',
      address = '',
      phone = '',
      email = '',
      website = '',
      instagram_handle = '',
      facebook_page = '',
      notes = '',
    } = req.body || {};

    if (!business_name || !String(business_name).trim()) {
      return res.status(400).json({ error: 'Business name is required' });
    }

    const cleanPhone = normalizePhone(phone, region);
    const cleanEmail = String(email || '').trim().toLowerCase();
    const { hasPhone, hasEmail } = computeFlags(cleanPhone, cleanEmail);
    const status = hasPhone && hasEmail ? 'verified' : 'new';
    const seqId = await nextSeqId('leads');

    const created = await Lead.create({
      id: seqId,
      business_name: business_name.trim(),
      contact_name: contact_name.trim(),
      category: category.trim(),
      region,
      city: city.trim(),
      address: address.trim(),
      phone: cleanPhone,
      whatsapp: cleanPhone,
      email: cleanEmail,
      website: website.trim(),
      instagram_handle: instagram_handle.trim(),
      facebook_page: facebook_page.trim(),
      source: 'Manual Entry',
      status,
      notes: notes.trim(),
      has_phone: hasPhone,
      has_email: hasEmail,
      updated_by: req.user?.name || '',
    });

    res.status(201).json(created.toObject());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function updateLead(req, res) {
  try {
    const id = Number(req.params.id);
    const existing = await Lead.findOne({ id });
    if (!existing) return res.status(404).json({ error: 'Lead not found' });

    const nextRegion = req.body.region ?? existing.region;
    const cleanPhone =
      req.body.phone !== undefined ? normalizePhone(req.body.phone, nextRegion) : existing.phone;
    const cleanEmail =
      req.body.email !== undefined ? String(req.body.email || '').trim().toLowerCase() : existing.email;
    const { hasPhone, hasEmail } = computeFlags(cleanPhone, cleanEmail);

    let nextStatus = req.body.status ?? existing.status;
    if (hasPhone && hasEmail && nextStatus === 'new') {
      nextStatus = 'verified';
    }

    existing.business_name = req.body.business_name ?? existing.business_name;
    existing.contact_name = req.body.contact_name ?? existing.contact_name;
    existing.category = req.body.category ?? existing.category;
    existing.region = nextRegion;
    existing.city = req.body.city ?? existing.city;
    existing.address = req.body.address ?? existing.address;
    existing.phone = cleanPhone;
    existing.whatsapp = cleanPhone;
    existing.email = cleanEmail;
    existing.website = req.body.website ?? existing.website;
    existing.instagram_handle = req.body.instagram_handle ?? existing.instagram_handle;
    existing.facebook_page = req.body.facebook_page ?? existing.facebook_page;
    existing.status = nextStatus;
    existing.notes = req.body.notes ?? existing.notes;
    if (req.body.deal_stage !== undefined) existing.deal_stage = req.body.deal_stage;
    if (req.body.meeting_url !== undefined) existing.meeting_url = String(req.body.meeting_url || '').trim();
    if (existing.deal_stage === 'demo_booked' && !existing.meeting_url) {
      const ws = await ChannelConfig.findOne({ channel: 'workspace' }).lean();
      const meetBase = String(ws?.config?.jtsMeetBaseUrl || 'https://meet.jtsmiddleeast.com').replace(/\/+$/, '');
      const slug = String(existing.business_name || 'demo')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 24);
      existing.meeting_url = `${meetBase}/join/room-${slug || 'demo'}-${existing.id}`;
    }
    if (req.body.next_followup_at !== undefined) {
      existing.next_followup_at = req.body.next_followup_at;
      existing.followup_reminded = false;
    }
    if (req.body.is_unsubscribed !== undefined) {
      existing.is_unsubscribed = req.body.is_unsubscribed ? 1 : 0;
    }
    if (req.body.is_hot !== undefined) existing.is_hot = req.body.is_hot ? 1 : 0;
    existing.has_phone = hasPhone;
    existing.has_email = hasEmail;
    existing.updated_by = req.user?.name || existing.updated_by;
    existing.updated_at = new Date().toISOString();

    await existing.save();
    res.json(existing.toObject());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function deleteLead(req, res) {
  const id = Number(req.params.id);
  await Lead.deleteOne({ id });
  await logAudit({ user: req.user, action: 'LEAD_DELETED', target: `Lead #${id}` });
  res.json({ deleted: true });
}

export async function bulkDeleteLeads(req, res) {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Boolean) : [];
  const result = await Lead.deleteMany({ id: { $in: ids } });
  await logAudit({
    user: req.user,
    action: 'LEADS_BULK_DELETED',
    target: `${result.deletedCount || 0} leads`,
  });
  res.json({ deletedCount: result.deletedCount || 0 });
}

export async function purgeDemoLeads(_req, res) {
  const result = await Lead.deleteMany({ email: { $regex: /-demo\./i } });
  res.json({ deletedCount: result.deletedCount || 0 });
}

export async function exportExcel(req, res) {
  try {
    const leads = await queryLeadsHelper(req.query, req.user);
    const buffer = generateLeadsExcelBuffer(leads);
    const fileTag = (req.query.region && req.query.region !== 'All' ? req.query.region : 'India-UAE').toLowerCase();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="JTS_Leads_${fileTag}_${Date.now()}.xlsx"`);
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function importExcel(req, res) {
  try {
    if (!req.file) return res.status(400).json({ error: 'Please select an Excel (.xlsx) or CSV file' });
    const result = await importLeadsFromExcelBuffer(req.file.buffer, req.body?.region || 'India');
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Excel import failed' });
  }
}
