import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema(
  {
    id: { type: Number, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password_hash: { type: String, required: true },
    role: {
      type: String,
      enum: ['admin', 'manager', 'telecaller'],
      default: 'telecaller',
      index: true,
    },
    assigned_region: { type: String, default: 'All' }, // 'All' | 'India' | 'UAE'
    active: { type: Boolean, default: true },
    last_login_at: { type: String, default: '' },
    created_at: { type: String, default: () => new Date().toISOString() },
  },
  { versionKey: false }
);

export const User = mongoose.models.User || mongoose.model('User', UserSchema, 'users');
