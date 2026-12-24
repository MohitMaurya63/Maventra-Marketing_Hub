import mongoose from 'mongoose';

const ChannelConfigSchema = new mongoose.Schema(
  {
    channel: { type: String, unique: true, required: true },
    enabled: { type: Boolean, default: true },
    mode: { type: String, default: 'sandbox' },
    config: { type: mongoose.Schema.Types.Mixed, default: {} },
    updated_at: { type: String, default: () => new Date().toISOString() },
  },
  { versionKey: false }
);

export const ChannelConfig =
  mongoose.models.ChannelConfig || mongoose.model('ChannelConfig', ChannelConfigSchema, 'channel_configs');

const WebhookEventSchema = new mongoose.Schema(
  {
    id: { type: Number, unique: true, index: true },
    platform: { type: String, default: 'facebook' }, // 'facebook' | 'instagram'
    event_type: { type: String, default: 'leadgen' }, // 'leadgen' | 'comment_dm'
    sender_name: { type: String, default: '' },
    sender_contact: { type: String, default: '' },
    trigger_text: { type: String, default: '' },
    auto_reply_status: { type: String, default: '' },
    lead_id: { type: Number, default: 0 },
    created_at: { type: String, default: () => new Date().toISOString() },
  },
  { versionKey: false }
);

export const WebhookEvent =
  mongoose.models.WebhookEvent || mongoose.model('WebhookEvent', WebhookEventSchema, 'webhook_events');
