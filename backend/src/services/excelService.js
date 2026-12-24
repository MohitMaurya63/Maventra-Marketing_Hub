import * as XLSX from 'xlsx';
import { Lead } from '../models/Lead.js';
import { nextSeqId } from '../models/Counter.js';
import { normalizePhone, computeFlags, escapeRegex } from '../utils/phoneAndFlags.js';

export function generateLeadsExcelBuffer(leads = []) {
  const rows = leads.map((l, idx) => ({
    'Sr No': idx + 1,
    'Lead ID': l.id,
    'Business Name': l.business_name || '',
    'Contact Person': l.contact_name || '',
    'Category': l.category || '',
    'Region': l.region || '',
    'City / Area': l.city || '',
    'Phone / WhatsApp': l.phone || '',
    'Email ID': l.email || '',
    'Data Readiness':
      l.has_phone && l.has_email
        ? 'READY (Phone + Email)'
        : l.has_phone
        ? 'PARTIAL (Missing Email)'
        : l.has_email
        ? 'PARTIAL (Missing Phone)'
        : 'INCOMPLETE (Manual Update Needed)',
    'Hot Engaged': l.is_hot || l.click_count > 0 ? 'YES (HOT)' : 'NO',
    'Website': l.website || '',
    'Instagram': l.instagram_handle || '',
    'Facebook': l.facebook_page || '',
    'Address': l.address || '',
    'Google Maps Link': l.google_maps_url || '',
    'Lead Status': l.status || 'new',
    'Source': l.source || '',
    'Notes': l.notes || '',
  }));

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);

  ws['!cols'] = [
    { wch: 7 },
    { wch: 9 },
    { wch: 30 },
    { wch: 20 },
    { wch: 18 },
    { wch: 10 },
    { wch: 20 },
    { wch: 18 },
    { wch: 28 },
    { wch: 28 },
    { wch: 14 },
    { wch: 26 },
    { wch: 18 },
    { wch: 22 },
    { wch: 36 },
    { wch: 32 },
    { wch: 12 },
    { wch: 20 },
    { wch: 34 },
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Leads Sheet');

  const withPhone = leads.filter((l) => l.has_phone).length;
  const withEmail = leads.filter((l) => l.has_email).length;
  const complete = leads.filter((l) => l.has_phone && l.has_email).length;
  const campaignReady = leads.filter((l) => l.has_phone || l.has_email).length;

  const summaryRows = [
    { Metric: 'Total Leads in Sheet', Count: leads.length },
    { Metric: 'Campaign Ready (Phone OR Email)', Count: campaignReady },
    { Metric: '100% Complete (Phone AND Email)', Count: complete },
    { Metric: 'Has Phone / WhatsApp Number', Count: withPhone },
    { Metric: 'Missing Phone Number (Manual Update)', Count: leads.length - withPhone },
    { Metric: 'Has Email ID', Count: withEmail },
    { Metric: 'Missing Email ID (Manual Update)', Count: leads.length - withEmail },
  ];
  const summaryWs = XLSX.utils.json_to_sheet(summaryRows);
  summaryWs['!cols'] = [{ wch: 38 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, summaryWs, 'Readiness Audit');

  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

export async function importLeadsFromExcelBuffer(buffer, defaultRegion = 'India') {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) throw new Error('Uploaded Excel/CSV file contains no sheets');

  const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: '' });
  let inserted = 0;
  let updated = 0;

  for (const row of rawRows) {
    const pick = (...keys) => {
      for (const k of keys) {
        const matchKey = Object.keys(row).find((rk) => rk.trim().toLowerCase() === k.toLowerCase());
        if (matchKey && String(row[matchKey]).trim() !== '') return String(row[matchKey]).trim();
      }
      return '';
    };

    const leadId = Number(pick('Lead ID', 'ID', 'id')) || 0;
    const businessName = pick('Business Name', 'Business', 'Company', 'Company Name', 'Name', 'Gym Name', 'Title');
    if (!businessName) continue;

    const regionRaw = pick('Region', 'Country');
    const region = /uae|dubai|abu dhabi|sharjah|emirates/i.test(regionRaw)
      ? 'UAE'
      : /india|in/i.test(regionRaw)
      ? 'India'
      : defaultRegion;

    const contactName = pick('Contact Person', 'Contact Name', 'Owner', 'Manager');
    const category = pick('Category', 'Industry', 'Type') || 'General';
    const city = pick('City / Area', 'City', 'Area', 'Location');
    const address = pick('Address', 'Full Address');
    const rawPhone = pick('Phone / WhatsApp', 'Phone', 'Mobile', 'WhatsApp', 'Contact Number', 'Phone Number');
    const cleanPhone = normalizePhone(rawPhone, region);
    const email = pick('Email ID', 'Email', 'E-mail', 'Mail').toLowerCase();
    const website = pick('Website', 'URL', 'Web');
    const instagram = pick('Instagram', 'IG', 'Instagram Handle');
    const facebook = pick('Facebook', 'FB', 'Facebook Page');
    const notes = pick('Notes', 'Remarks', 'Comment');
    const { hasPhone, hasEmail } = computeFlags(cleanPhone, email);
    const status = hasPhone && hasEmail ? 'verified' : pick('Lead Status', 'Status') || 'new';

    const existing =
      (leadId ? await Lead.findOne({ id: leadId }) : null) ||
      (await Lead.findOne({
        business_name: { $regex: `^${escapeRegex(businessName)}$`, $options: 'i' },
        region: { $regex: `^${escapeRegex(region)}$`, $options: 'i' },
      }));

    if (existing) {
      const mergedPhone = cleanPhone || existing.phone;
      const mergedEmail = email || existing.email;
      const flags = computeFlags(mergedPhone, mergedEmail);
      existing.business_name = businessName;
      existing.contact_name = contactName || existing.contact_name;
      existing.category = category || existing.category;
      existing.region = region;
      existing.city = city || existing.city;
      existing.address = address || existing.address;
      existing.phone = mergedPhone;
      existing.whatsapp = mergedPhone;
      existing.email = mergedEmail;
      existing.website = website || existing.website;
      existing.instagram_handle = instagram || existing.instagram_handle;
      existing.facebook_page = facebook || existing.facebook_page;
      existing.status = flags.hasPhone && flags.hasEmail && existing.status === 'new' ? 'verified' : status;
      existing.notes = notes || existing.notes;
      existing.has_phone = flags.hasPhone;
      existing.has_email = flags.hasEmail;
      existing.updated_at = new Date().toISOString();
      await existing.save();
      updated++;
    } else {
      const seqId = await nextSeqId('leads');
      await Lead.create({
        id: seqId,
        business_name: businessName,
        contact_name: contactName,
        category,
        region,
        city,
        address,
        phone: cleanPhone,
        whatsapp: cleanPhone,
        email,
        website,
        instagram_handle: instagram,
        facebook_page: facebook,
        source: 'Excel Import',
        status,
        notes: notes || 'Imported via Excel sheet',
        has_phone: hasPhone,
        has_email: hasEmail,
      });
      inserted++;
    }
  }

  return { totalRows: rawRows.length, inserted, updated };
}
