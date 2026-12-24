import mongoose from 'mongoose';

const AuditLogSchema = new mongoose.Schema(
  {
    id: { type: Number, unique: true, index: true },
    actor_name: { type: String, default: 'System' },
    actor_email: { type: String, default: '' },
    actor_role: { type: String, default: '' },
    action: { type: String, required: true, index: true },
    target: { type: String, default: '' },
    details: { type: String, default: '' },
    created_at: { type: String, default: () => new Date().toISOString(), index: true },
  },
  { collection: 'audit_logs', versionKey: false }
);

export const AuditLog = mongoose.models.AuditLog || mongoose.model('AuditLog', AuditLogSchema);
