import crypto from 'node:crypto';
import { User } from '../models/User.js';
import { nextSeqId } from '../models/Counter.js';

const SECRET = process.env.JWT_SECRET || 'jts_growth_os_enterprise_secret_2026';

export function hashPassword(plainText) {
  const salt = 'jts_salt_v2';
  return crypto.scryptSync(String(plainText), salt, 32).toString('hex');
}

export function signAuthToken(user) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      assigned_region: user.assigned_region || 'All',
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days
    })
  ).toString('base64url');

  const signature = crypto
    .createHmac('sha256', SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');

  return `${header}.${payload}.${signature}`;
}

export function verifyAuthToken(token) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return null;
    const [header, payload, signature] = parts;
    const expected = crypto
      .createHmac('sha256', SECRET)
      .update(`${header}.${payload}`)
      .digest('base64url');

    if (signature !== expected) return null;
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!decoded.exp || decoded.exp < Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}

export async function seedDefaultUsers() {
  const defaults = [
    {
      name: 'Super Admin',
      email: 'admin@jts.com',
      plain: 'Admin@123',
      role: 'admin',
      assigned_region: 'All',
    },
    {
      name: 'Growth Manager',
      email: 'manager@jts.com',
      plain: 'Manager@123',
      role: 'manager',
      assigned_region: 'All',
    },
    {
      name: 'Lead Telecaller Desk',
      email: 'caller@jts.com',
      plain: 'Caller@123',
      role: 'telecaller',
      assigned_region: 'All',
    },
  ];

  for (const u of defaults) {
    const exists = await User.findOne({ email: u.email }).lean();
    if (!exists) {
      const seq = await nextSeqId('users');
      await User.create({
        id: seq,
        name: u.name,
        email: u.email,
        password_hash: hashPassword(u.plain),
        role: u.role,
        assigned_region: u.assigned_region,
        active: true,
      });
    }
  }
}
