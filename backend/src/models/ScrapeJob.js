import mongoose from 'mongoose';

const ScrapeJobSchema = new mongoose.Schema(
  {
    id: { type: Number, unique: true, index: true },
    query: { type: String, required: true },
    location: { type: String, required: true },
    region: { type: String, required: true },
    engine: { type: String, default: 'Live Maps + Website Harvester' },
    total_found: { type: Number, default: 0 },
    inserted_count: { type: Number, default: 0 },
    with_phone: { type: Number, default: 0 },
    with_email: { type: Number, default: 0 },
    status: { type: String, default: 'completed' },
    created_at: { type: String, default: () => new Date().toISOString() },
  },
  { versionKey: false }
);

export const ScrapeJob =
  mongoose.models.ScrapeJob || mongoose.model('ScrapeJob', ScrapeJobSchema, 'scrape_jobs');
