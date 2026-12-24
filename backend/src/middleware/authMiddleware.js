import { verifyAuthToken } from '../services/authService.js';

const loginAttempts = new Map();

export function loginRateLimit(req, res, next) {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxAttempts = 25;

  const entry = loginAttempts.get(ip);
  if (!entry || now - entry.windowStart > windowMs) {
    loginAttempts.set(ip, { count: 1, windowStart: now });
    return next();
  }

  entry.count += 1;
  if (entry.count > maxAttempts) {
    return res.status(429).json({
      error: 'Too many login attempts from this IP. Please wait 15 minutes and try again.',
    });
  }
  next();
}

export function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const queryToken = req.query.token || ''; // Used for browser file downloads & SSE streams
  const rawToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : queryToken;

  if (!rawToken) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  const payload = verifyAuthToken(rawToken);
  if (!payload) {
    return res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
  }

  req.user = payload;
  next();
}

export function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied: '${req.user.role}' role cannot perform this action. Required: ${allowedRoles.join(' or ')}`,
      });
    }
    next();
  };
}
