import mongoose from 'mongoose';

const CampaignLogSchema = new mongoose.Schema(
  {
    id: { type: Number, unique: true, index: true },
    campaign_id: { type: Number, required: true, index: true },
    lead_id: { type: Number, required: true, index: true },
    business_name: { type: String, default: '' },
    city: { type: String, default: '' },
    recipient: { type: String, default: '' },
    channel: { type: String, required: true },
    step_type: { type: String, default: 'initial' }, // 'initial' | 'drip_day3' | 'drip_day7'
    personalized_message: { type: String, default: '' },
    status: { type: String, default: 'queued', index: true },
    provider_response: { type: String, default: '' },
    sent_at: { type: String, default: '' },
    opened_at: { type: String, default: '' },
    clicked_at: { type: String, default: '' },
  },
  { versionKey: false }
);

export const CampaignLog =
  mongoose.models.CampaignLog || mongoose.model('CampaignLog', CampaignLogSchema, 'campaign_logs');
