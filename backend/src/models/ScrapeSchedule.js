import mongoose from 'mongoose';

const ScrapeScheduleSchema = new mongoose.Schema(
  {
    id: { type: Number, unique: true, index: true },
    query: { type: String, required: true, trim: true },
    location: { type: String, required: true, trim: true },
    region: { type: String, default: 'India' },
    limit: { type: Number, default: 30 },
    cadence: { type: String, enum: ['daily', 'weekly'], default: 'weekly' },
    auto_launch_campaign: { type: Boolean, default: false },
    campaign_channels: { type: [String], default: ['whatsapp', 'email'] },
    campaign_mode: { type: String, enum: ['live', 'sandbox'], default: 'live' },
    enable_drip: { type: Boolean, default: true },
    active: { type: Boolean, default: true, index: true },
    next_run_at: { type: String, required: true, index: true },
    last_run_at: { type: String, default: '' },
    last_inserted_count: { type: Number, default: 0 },
    created_by: { type: String, default: '' },
    created_at: { type: String, default: () => new Date().toISOString() },
  },
  { collection: 'scrape_schedules', versionKey: false }
);

export const ScrapeSchedule =
  mongoose.models.ScrapeSchedule || mongoose.model('ScrapeSchedule', ScrapeScheduleSchema);
