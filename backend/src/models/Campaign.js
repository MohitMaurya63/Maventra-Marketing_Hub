import mongoose from 'mongoose';

const CampaignSchema = new mongoose.Schema(
  {
    id: { type: Number, unique: true, index: true },
    name: { type: String, required: true },
    region: { type: String, default: 'All' },
    target_category: { type: String, default: 'All' },
    channels: { type: [String], default: ['whatsapp', 'email'] },
    subject: { type: String, default: '' },
    message_template: { type: String, required: true },
    image_url: { type: String, default: '' },
    cta_url: { type: String, default: '' },
    delay_ms: { type: Number, default: 2500 },
    delay_max_ms: { type: Number, default: 5500 },
    use_spintax: { type: Number, default: 1 },
    daily_cap: { type: Number, default: 250 },
    mode: { type: String, default: 'sandbox' },
    status: { type: String, default: 'draft', index: true }, // 'draft' | 'scheduled' | 'running' | 'paused' | 'completed'
    // Priority 6: Timezone-Aware Scheduling
    timezone: { type: String, default: 'Asia/Kolkata' },
    scheduled_for_local: { type: String, default: '' },
    scheduled_at_utc: { type: String, default: '', index: true },
    // Priority 5: Automated Day-3 & Day-7 Follow-Up Drip
    enable_drip: { type: Boolean, default: false },
    drip_day3_template: { type: String, default: '' },
    drip_day7_template: { type: String, default: '' },
    drip_sent_count: { type: Number, default: 0 },
    // Counters
    total_targets: { type: Number, default: 0 },
    sent_count: { type: Number, default: 0 },
    failed_count: { type: Number, default: 0 },
    open_count: { type: Number, default: 0 },
    click_count: { type: Number, default: 0 },
    created_by: { type: String, default: '' },
    created_at: { type: String, default: () => new Date().toISOString() },
    started_at: { type: String, default: '' },
    completed_at: { type: String, default: '' },
  },
  { versionKey: false }
);

export const Campaign =
  mongoose.models.Campaign || mongoose.model('Campaign', CampaignSchema, 'campaigns');
