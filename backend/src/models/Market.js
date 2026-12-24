import mongoose from 'mongoose';

const MarketSchema = new mongoose.Schema(
  {
    id: { type: Number, unique: true, index: true },
    name: { type: String, required: true, unique: true, index: true },
    country_code: { type: String, default: 'in' },
    dial_code: { type: String, default: '+91' },
    timezone: { type: String, default: 'Asia/Kolkata' },
    currency: { type: String, default: 'INR' },
    created_at: { type: String, default: () => new Date().toISOString() },
  },
  { collection: 'markets', versionKey: false }
);

export const Market = mongoose.model('Market', MarketSchema);
