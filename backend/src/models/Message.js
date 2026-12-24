import mongoose from 'mongoose';

const MessageSchema = new mongoose.Schema(
  {
    id: { type: Number, unique: true, index: true },
    lead_id: { type: Number, required: true, index: true },
    business_name: { type: String, default: '' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    channel: { type: String, default: 'whatsapp', index: true },
    direction: { type: String, enum: ['inbound', 'outbound'], required: true },
    body: { type: String, required: true },
    sender_name: { type: String, default: '' },
    created_at: { type: String, default: () => new Date().toISOString(), index: true },
  },
  { collection: 'messages', versionKey: false }
);

export const Message = mongoose.models.Message || mongoose.model('Message', MessageSchema);
