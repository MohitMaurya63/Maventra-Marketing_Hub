import mongoose from 'mongoose';

const TemplateSchema = new mongoose.Schema(
  {
    id: { type: Number, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, default: 'General' },
    subject: { type: String, default: '' },
    body: { type: String, required: true },
    cta_url: { type: String, default: '' },
    created_by: { type: String, default: '' },
    created_at: { type: String, default: () => new Date().toISOString() },
  },
  { collection: 'templates', versionKey: false }
);

export const Template = mongoose.models.Template || mongoose.model('Template', TemplateSchema);
