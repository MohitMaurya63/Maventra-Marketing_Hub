const REGION_DIAL_CODES = {
  uae: '971',
  india: '91',
  'saudi arabia': '966',
  ksa: '966',
  qatar: '974',
  oman: '968',
  kuwait: '965',
  bahrain: '973',
  uk: '44',
  'united kingdom': '44',
  usa: '1',
  'united states': '1',
};

export function normalizePhone(rawPhone = '', region = 'India', dialCode = '') {
  if (!rawPhone) return '';
  let digits = String(rawPhone).replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) digits = '+' + digits.slice(2);
  if (!digits.startsWith('+')) {
    const clean = digits.replace(/^0+/, '');
    const explicitCode = String(dialCode || '').replace(/[^\d]/g, '');
    const mappedCode = REGION_DIAL_CODES[String(region || '').trim().toLowerCase()] || '91';
    const code = explicitCode || mappedCode;
    if (code === '91') {
      digits = clean.startsWith('91') && clean.length > 10 ? `+${clean}` : `+91${clean}`;
    } else {
      digits = clean.startsWith(code) ? `+${clean}` : `+${code}${clean}`;
    }
  }
  return digits.length >= 9 ? digits : '';
}

export function computeFlags(phone, email) {
  const hasPhone = phone && String(phone).trim().length >= 8 ? 1 : 0;
  const hasEmail = email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim()) ? 1 : 0;
  return { hasPhone, hasEmail };
}

export function escapeRegex(str = '') {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
