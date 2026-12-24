import mongoose from 'mongoose';

const LeadSchema = new mongoose.Schema(
  {
    id: { type: Number, unique: true, index: true },
    business_name: { type: String, required: true, trim: true },
    contact_name: { type: String, default: '' },
    category: { type: String, default: 'General', index: true },
    region: { type: String, default: 'India', index: true },
    city: { type: String, default: '' },
    address: { type: String, default: '' },
    phone: { type: String, default: '' },
    whatsapp: { type: String, default: '' },
    email: { type: String, default: '' },
    website: { type: String, default: '' },
    instagram_handle: { type: String, default: '' },
    facebook_page: { type: String, default: '' },
    google_maps_url: { type: String, default: '' },
    rating: { type: String, default: '' },
    source: { type: String, default: 'Google Search' },
    status: { type: String, default: 'new', index: true },
    tags: { type: String, default: '' },
    notes: { type: String, default: '' },
    has_phone: { type: Number, default: 0, index: true },
    has_email: { type: Number, default: 0, index: true },
    is_hot: { type: Number, default: 0, index: true },
    open_count: { type: Number, default: 0 },
    click_count: { type: Number, default: 0 },
    drip_stage: { type: Number, default: 0 }, // 0=Initial, 1=Day3 Sent, 2=Day7 Sent
    last_contacted_at: { type: String, default: '' },
    last_engaged_at: { type: String, default: '' },
    is_unsubscribed: { type: Number, default: 0 },
    deal_stage: { type: String, default: 'prospect', index: true },
    next_followup_at: { type: String, default: '' },
    meeting_url: { type: String, default: '' },
    followup_reminded: { type: Boolean, default: false },
    updated_by: { type: String, default: '' },
    created_at: { type: String, default: () => new Date().toISOString() },
    updated_at: { type: String, default: () => new Date().toISOString() },
  },
  { versionKey: false }
);

export const Lead = mongoose.models.Lead || mongoose.model('Lead', LeadSchema, 'leads');
