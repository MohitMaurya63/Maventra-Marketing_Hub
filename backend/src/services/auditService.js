import { AuditLog } from '../models/AuditLog.js';
import { nextSeqId } from '../models/Counter.js';

export async function logAudit({ user, action, target = '', details = '' }) {
  try {
    const id = await nextSeqId('audit_logs');
    await AuditLog.create({
      id,
      actor_name: user?.name || 'System',
      actor_email: user?.email || '',
      actor_role: user?.role || '',
      action,
      target,
      details,
      created_at: new Date().toISOString(),
    });
  } catch {
    // Non-blocking audit logging
  }
}
