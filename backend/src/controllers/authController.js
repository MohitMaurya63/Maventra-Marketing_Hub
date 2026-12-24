import { User } from '../models/User.js';
import { nextSeqId } from '../models/Counter.js';
import { hashPassword, signAuthToken } from '../services/authService.js';

export async function login(req, res) {
  try {
    const { email = '', password = '' } = req.body || {};
    const cleanEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });

    if (!user || !user.active) {
      return res.status(401).json({ error: 'Invalid email or account disabled' });
    }
    if (user.password_hash !== hashPassword(password)) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    user.last_login_at = new Date().toISOString();
    await user.save();

    const token = signAuthToken(user);
    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        assigned_region: user.assigned_region,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function getMe(req, res) {
  const user = await User.findOne({ id: req.user.id }).select('-password_hash').lean();
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user });
}

export async function listUsers(_req, res) {
  const users = await User.find().select('-password_hash').sort({ id: 1 }).lean();
  res.json(users);
}

export async function createUser(req, res) {
  try {
    const { name, email, password, role = 'telecaller', assigned_region = 'All' } = req.body || {};
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    const exists = await User.findOne({ email: cleanEmail }).lean();
    if (exists) return res.status(400).json({ error: 'Email already exists' });

    const seq = await nextSeqId('users');
    const created = await User.create({
      id: seq,
      name: name.trim(),
      email: cleanEmail,
      password_hash: hashPassword(password),
      role,
      assigned_region,
      active: true,
    });

    const obj = created.toObject();
    delete obj.password_hash;
    res.status(201).json(obj);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function updateUser(req, res) {
  try {
    const uid = Number(req.params.id);
    const user = await User.findOne({ id: uid });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const isSuperAdmin = user.id === 1 || user.email === 'admin@jts.com';
    if (isSuperAdmin) {
      if (
        (req.body.role && req.body.role !== 'admin') ||
        (req.body.assigned_region && req.body.assigned_region !== 'All') ||
        req.body.active === false
      ) {
        return res.status(403).json({
          error: 'Super Admin role, global scope, and active status are fixed and cannot be changed',
        });
      }
    }

    if (req.body.name) user.name = req.body.name.trim();
    if (!isSuperAdmin && req.body.role) user.role = req.body.role;
    if (!isSuperAdmin && req.body.assigned_region) user.assigned_region = req.body.assigned_region;
    if (!isSuperAdmin && req.body.active !== undefined) user.active = Boolean(req.body.active);
    if (req.body.password && req.body.password.trim()) {
      user.password_hash = hashPassword(req.body.password.trim());
    }
    await user.save();

    const obj = user.toObject();
    delete obj.password_hash;
    res.json(obj);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function deleteUser(req, res) {
  const uid = Number(req.params.id);
  const target = await User.findOne({ id: uid }).lean();
  if (!target) return res.status(404).json({ error: 'User not found' });

  if (target.id === 1 || target.email === 'admin@jts.com') {
    return res.status(403).json({ error: 'Super Admin account is fixed and cannot be deleted' });
  }
  if (uid === req.user.id) {
    return res.status(400).json({ error: 'You cannot delete your own active account' });
  }
  await User.deleteOne({ id: uid });
  res.json({ deleted: true });
}
