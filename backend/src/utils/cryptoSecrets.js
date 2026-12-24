import crypto from 'node:crypto';
import { JWT_SECRET } from '../config/database.js';

const ENC_PREFIX = 'enc:v1:';
const SENSITIVE_KEYS = new Set([
  'smtpPass',
  'accessToken',
  'pageAccessToken',
  'botToken',
  'serperApiKey',
  'geminiApiKey',
  'googlePlacesApiKey',
]);

function getKey() {
  return crypto.createHash('sha256').update(String(JWT_SECRET || 'jts_secret')).digest();
}

export function encryptSecret(plainText = '') {
  const val = String(plainText || '');
  if (!val || val.startsWith(ENC_PREFIX)) return val;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(val, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(cipherText = '') {
  const val = String(cipherText || '');
  if (!val || !val.startsWith(ENC_PREFIX)) return val;
  try {
    const [, , ivHex, tagHex, dataHex] = val.split(':');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

export function encryptChannelConfig(cfg = {}) {
  const out = { ...cfg };
  for (const key of Object.keys(out)) {
    if (SENSITIVE_KEYS.has(key) && out[key]) {
      out[key] = encryptSecret(out[key]);
    }
  }
  return out;
}

export function decryptChannelConfig(cfg = {}) {
  const out = { ...cfg };
  for (const key of Object.keys(out)) {
    if (SENSITIVE_KEYS.has(key) && out[key]) {
      out[key] = decryptSecret(out[key]);
    }
  }
  return out;
}
