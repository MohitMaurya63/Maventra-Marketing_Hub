import { Lead } from '../models/Lead.js';
import { Market } from '../models/Market.js';
import { ScrapeJob } from '../models/ScrapeJob.js';
import { ChannelConfig } from '../models/ChannelConfig.js';
import { nextSeqId } from '../models/Counter.js';
import { normalizePhone, computeFlags, escapeRegex } from '../utils/phoneAndFlags.js';
import { decryptChannelConfig } from '../utils/cryptoSecrets.js';

const USER_AGENT = 'MaventraGrowthOS/2.5';

function detectRegion(location = '', explicitRegion = '') {
  if (explicitRegion && String(explicitRegion).trim()) return String(explicitRegion).trim();
  const loc = location.toLowerCase();
  if (/dubai|abu dhabi|sharjah|ajman|uae|emirates|ras al|fujairah|jumeirah|deira/.test(loc)) {
    return 'UAE';
  }
  if (/india|mumbai|delhi|bengaluru|bangalore|pune|hyderabad|chennai|noida|gurugram|kolkata/.test(loc)) {
    return 'India';
  }
  return location.split(',').pop()?.trim() || 'India';
}

function expandSearchTerms(query = '') {
  const q = query.trim();
  const low = q.toLowerCase();
  if (/gym|fitness/.test(low)) return [q, 'Fitness', 'CrossFit', 'Health Club'];
  if (/salon|spa|beauty/.test(low)) return [q, 'Beauty Salon', 'Spa'];
  if (/clinic|dental|doctor/.test(low)) return [q, 'Medical Center', 'Dental Clinic'];
  if (/restaurant|cafe/.test(low)) return [q, 'Cafe', 'Bistro'];
  return [q];
}

function isValidBusinessName(name = '') {
  const trimmed = String(name || '').trim();
  if (trimmed.length < 4) return false;
  if (/^(gym|gyms|fitness|fitness center|adult fitness equipment|outdoor gym|swimming pool|clinic|salon|shop|park|station)$/i.test(trimmed)) {
    return false;
  }
  return true;
}

async function harvestWebsiteContacts(url) {
  if (!url) return { email: '', phone: '', instagram: '', facebook: '' };
  let target = url.trim();
  if (!/^https?:\/\//i.test(target)) target = `https://${target}`;

  try {
    const res = await fetch(target, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(3500),
      redirect: 'follow',
    });
    if (!res.ok) return { email: '', phone: '', instagram: '', facebook: '' };
    const html = (await res.text()).slice(0, 100000);

    const mailtoMatch = html.match(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i);
    const emailMatches =
      html.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.(?!png|jpg|jpeg|svg|webp|gif|css|js|woff)[a-zA-Z]{2,8}/gi) || [];
    const validEmail =
      (mailtoMatch && mailtoMatch[1]) ||
      emailMatches.find((e) => !/example\.com|sentry|wixpress|cloudflare|schema\.org|domain\.com/i.test(e)) ||
      '';

    const telMatch = html.match(/tel:([+\d\s()-]{8,20})/i);
    const phoneRegexMatch = html.match(/(?:\+971|\+91)[\s-]?\d[\d\s-]{7,12}/);
    const phone = (telMatch && telMatch[1]) || (phoneRegexMatch && phoneRegexMatch[0]) || '';

    const igMatch = html.match(/instagram\.com\/([a-zA-Z0-9_.]{2,30})/i);
    const fbMatch = html.match(/facebook\.com\/([a-zA-Z0-9.]{2,50})/i);

    return {
      email: validEmail.toLowerCase(),
      phone: phone.trim(),
      instagram: igMatch && !['p', 'reel', 'explore', 'share'].includes(igMatch[1]) ? `@${igMatch[1]}` : '',
      facebook: fbMatch && !['sharer', 'share', 'tr'].includes(fbMatch[1]) ? `facebook.com/${fbMatch[1]}` : '',
    };
  } catch {
    return { email: '', phone: '', instagram: '', facebook: '' };
  }
}

async function searchViaSerperMaps(query, location, region, limit, serperApiKey, countryCode = 'in') {
  const res = await fetch('https://google.serper.dev/maps', {
    method: 'POST',
    headers: {
      'X-API-KEY': serperApiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      q: `${query} near ${location}`,
      gl: String(countryCode || 'in').toLowerCase(),
      num: Math.min(limit, 40),
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Serper API HTTP ${res.status}`);
  const data = await res.json();
  return (data.places || []).map((p) => ({
    business_name: p.title || '',
    category: query,
    region,
    city: location,
    address: p.address || location,
    phone: p.phoneNumber || '',
    email: '',
    website: p.website || '',
    rating: p.rating ? `${p.rating} (${p.ratingCount || 0})` : '',
    google_maps_url: p.cid ? `https://www.google.com/maps?cid=${p.cid}` : '',
    source: 'Google Maps (Serper)',
  }));
}

async function searchViaGooglePlaces(query, location, region, limit, googleApiKey) {
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': googleApiKey,
      'X-Goog-FieldMask':
        'places.displayName,places.formattedAddress,places.internationalPhoneNumber,places.websiteUri,places.rating,places.googleMapsUri',
    },
    body: JSON.stringify({
      textQuery: `${query} in ${location}`,
      maxResultCount: Math.min(limit, 20),
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Google Places HTTP ${res.status}`);
  const data = await res.json();
  return (data.places || []).map((p) => ({
    business_name: p.displayName?.text || '',
    category: query,
    region,
    city: location,
    address: p.formattedAddress || location,
    phone: p.internationalPhoneNumber || '',
    email: '',
    website: p.websiteUri || '',
    rating: p.rating ? String(p.rating) : '',
    google_maps_url: p.googleMapsUri || '',
    source: 'Google Places API',
  }));
}

async function enrichOsmTagsBatch(items) {
  const nodeIds = items.filter((i) => i.osmType === 'N' && i.osmId).map((i) => i.osmId).slice(0, 60);
  const wayIds = items.filter((i) => i.osmType === 'W' && i.osmId).map((i) => i.osmId).slice(0, 60);
  const tagMap = new Map();

  const tasks = [];
  if (nodeIds.length > 0) {
    tasks.push(
      fetch(`https://api.openstreetmap.org/api/0.6/nodes.json?nodes=${nodeIds.join(',')}`, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(6000),
      })
        .then((r) => (r.ok ? r.json() : { elements: [] }))
        .then((d) => {
          for (const el of d.elements || []) tagMap.set(`N:${el.id}`, el.tags || {});
        })
        .catch(() => {})
    );
  }

  if (wayIds.length > 0) {
    tasks.push(
      fetch(`https://api.openstreetmap.org/api/0.6/ways.json?ways=${wayIds.join(',')}`, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(6000),
      })
        .then((r) => (r.ok ? r.json() : { elements: [] }))
        .then((d) => {
          for (const el of d.elements || []) tagMap.set(`W:${el.id}`, el.tags || {});
        })
        .catch(() => {})
    );
  }

  await Promise.allSettled(tasks);
  return tagMap;
}

async function searchViaPhotonAndOsm(query, location, region, limit) {
  let lat = null;
  let lon = null;
  const cleanCity = location.replace(/,?\s*(UAE|India)$/i, '').trim();

  try {
    const geoRes = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(location)}&limit=1`,
      { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(5000) }
    );
    if (geoRes.ok) {
      const geoData = await geoRes.json();
      const coords = geoData.features?.[0]?.geometry?.coordinates;
      if (coords) {
        lon = coords[0];
        lat = coords[1];
      }
    }
  } catch {}

  const terms = expandSearchTerms(query);
  const candidateFeatures = [];

  await Promise.allSettled(
    terms.map(async (term) => {
      const qStr = `${term} ${cleanCity}`;
      const biasParams = lat && lon ? `&lat=${lat}&lon=${lon}` : '';
      const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(qStr)}${biasParams}&limit=50`;
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(6500),
      });
      if (res.ok) {
        const data = await res.json();
        candidateFeatures.push(...(data.features || []));
      }
    })
  );

  const expectedCountryRegex = region === 'UAE' ? /emirates|uae|الإمارات/i : /india|भारत/i;
  const seenNames = new Set();
  const parsedItems = [];

  for (const feat of candidateFeatures) {
    const p = feat.properties || {};
    const bName = (p.name || '').trim();
    if (!isValidBusinessName(bName)) continue;
    if (p.country && !expectedCountryRegex.test(p.country)) continue;
    if (seenNames.has(bName.toLowerCase())) continue;
    seenNames.add(bName.toLowerCase());

    const addrParts = [p.housenumber, p.street, p.district || p.locality, p.city || cleanCity, p.state]
      .filter(Boolean)
      .join(', ');

    parsedItems.push({
      osmType: p.osm_type,
      osmId: p.osm_id,
      business_name: bName,
      contact_name: '',
      category: query,
      region,
      city: p.district || p.city || cleanCity.split(',')[0],
      address: addrParts || `${bName}, ${location}`,
      phone: '',
      email: '',
      website: '',
      instagram_handle: '',
      facebook_page: '',
      google_maps_url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${bName} ${location}`)}`,
      source: 'Live Maps & Web Discovery',
    });

    if (parsedItems.length >= limit) break;
  }

  const tagMap = await enrichOsmTagsBatch(parsedItems);
  for (const item of parsedItems) {
    const tags = tagMap.get(`${item.osmType}:${item.osmId}`) || {};
    item.phone = tags.phone || tags['contact:phone'] || tags['contact:mobile'] || tags['contact:whatsapp'] || '';
    item.email = tags.email || tags['contact:email'] || '';
    item.website = tags.website || tags['contact:website'] || tags.url || '';
    item.instagram_handle = tags['contact:instagram'] || '';
    item.facebook_page = tags['contact:facebook'] || '';
    item.contact_name = tags.operator || '';
  }

  parsedItems.sort((a, b) => {
    const score = (x) => (x.phone ? 4 : 0) + (x.email ? 4 : 0) + (x.website ? 2 : 0);
    return score(b) - score(a);
  });

  return parsedItems.slice(0, limit);
}

export async function discoverAndSaveLeads({ query, location, region: rawRegion, limit = 40, crawlWebsites }) {
  const region = detectRegion(location, rawRegion);
  const maxLimit = Math.min(Math.max(Number(limit) || 30, 5), 200);

  const cfgDoc = await ChannelConfig.findOne({ channel: 'ai_scraper' }).lean();
  const cfg = decryptChannelConfig(cfgDoc?.config || {});
  const shouldCrawl = crawlWebsites !== undefined ? Boolean(crawlWebsites) : cfg.crawlWebsitesForEmails !== false;

  let rawLeads = [];
  let usedEngine = 'Live Maps + Website Contact Harvester';

  const marketDoc = await Market.findOne({ name: new RegExp(`^${escapeRegex(region)}$`, 'i') }).lean();
  const countryCode = marketDoc?.country_code || (region === 'UAE' ? 'ae' : 'in');

  if (cfg.serperApiKey && cfg.serperApiKey.trim()) {
    try {
      rawLeads = await searchViaSerperMaps(query, location, region, maxLimit, cfg.serperApiKey.trim(), countryCode);
      usedEngine = 'Google Maps (Serper API)';
    } catch (e) {
      console.warn('Serper fallback:', e.message);
    }
  } else if (cfg.googlePlacesApiKey && cfg.googlePlacesApiKey.trim()) {
    try {
      rawLeads = await searchViaGooglePlaces(query, location, region, maxLimit, cfg.googlePlacesApiKey.trim());
      usedEngine = 'Google Places Official API';
    } catch (e) {
      console.warn('Google Places fallback:', e.message);
    }
  }

  if (rawLeads.length === 0) {
    rawLeads = await searchViaPhotonAndOsm(query, location, region, maxLimit);
  }

  if (shouldCrawl) {
    const candidates = rawLeads.filter((l) => l.website && (!l.email || !l.phone)).slice(0, 12);
    await Promise.allSettled(
      candidates.map(async (lead) => {
        const harvested = await harvestWebsiteContacts(lead.website);
        if (!lead.email && harvested.email) lead.email = harvested.email;
        if (!lead.phone && harvested.phone) lead.phone = harvested.phone;
        if (!lead.instagram_handle && harvested.instagram) lead.instagram_handle = harvested.instagram;
        if (!lead.facebook_page && harvested.facebook) lead.facebook_page = harvested.facebook;
      })
    );
  }

  let insertedCount = 0;
  let withPhone = 0;
  let withEmail = 0;
  const previewLeads = [];

  for (const item of rawLeads) {
    if (!item.business_name) continue;
    const cleanPhone = normalizePhone(item.phone, region);
    const cleanEmail = (item.email || '').trim().toLowerCase();
    const { hasPhone, hasEmail } = computeFlags(cleanPhone, cleanEmail);

    if (hasPhone) withPhone++;
    if (hasEmail) withEmail++;

    const exists = await Lead.findOne({
      business_name: { $regex: `^${escapeRegex(item.business_name.trim())}$`, $options: 'i' },
      region: { $regex: `^${escapeRegex(region)}$`, $options: 'i' },
    }).lean();

    if (exists) {
      previewLeads.push(exists);
      continue;
    }

    const status = hasPhone && hasEmail ? 'verified' : 'new';
    const autoNote =
      hasPhone && hasEmail
        ? 'Complete contact extracted automatically'
        : !hasPhone && !hasEmail
        ? 'Needs manual phone & email update'
        : !hasEmail
        ? 'Phone available • Email pending manual check'
        : 'Email available • Phone pending manual check';

    const seqId = await nextSeqId('leads');
    const created = await Lead.create({
      id: seqId,
      business_name: item.business_name.trim(),
      contact_name: item.contact_name || '',
      category: item.category || query,
      region,
      city: item.city || location,
      address: item.address || location,
      phone: cleanPhone,
      whatsapp: cleanPhone,
      email: cleanEmail,
      website: item.website || '',
      instagram_handle: item.instagram_handle || '',
      facebook_page: item.facebook_page || '',
      google_maps_url: item.google_maps_url || '',
      rating: item.rating || '',
      source: item.source || usedEngine,
      status,
      notes: autoNote,
      has_phone: hasPhone,
      has_email: hasEmail,
    });

    insertedCount++;
    previewLeads.push(created.toObject());
  }

  const jobSeqId = await nextSeqId('scrape_jobs');
  await ScrapeJob.create({
    id: jobSeqId,
    query,
    location,
    region,
    engine: usedEngine,
    total_found: rawLeads.length,
    inserted_count: insertedCount,
    with_phone: withPhone,
    with_email: withEmail,
    status: 'completed',
  });

  return {
    engine: usedEngine,
    region,
    query,
    location,
    totalFound: rawLeads.length,
    insertedCount,
    duplicatesSkipped: rawLeads.length - insertedCount,
    withPhone,
    withEmail,
    missingInfoCount: rawLeads.filter((l) => !l.phone || !l.email).length,
    leads: previewLeads,
  };
}
