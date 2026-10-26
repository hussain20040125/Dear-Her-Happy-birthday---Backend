import mongoose from 'mongoose';

export const TEMPLATES = ['midnight', 'blush'];
export const MUSIC = ['box', 'piano', 'custom', 'none'];
export const MAX_PHOTOS = 10;

const photoSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, default: '' },
    caption: { type: String, default: '', maxlength: 28 },
  },
  { _id: false }
);

const songSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, default: '' },
    name: { type: String, default: '', maxlength: 80 },
    // the part of the song she hears, in seconds; end 0 = to the end
    start: { type: Number, default: 0, min: 0 },
    end: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const siteSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    slug: { type: String, required: true, unique: true, lowercase: true, match: /^[a-z0-9-]{3,40}$/ },
    herName: { type: String, default: '', trim: true, maxlength: 30 },
    yourName: { type: String, default: '', trim: true, maxlength: 30 },
    unlockAt: { type: Date, required: true },
    letter: { type: String, default: '', maxlength: 2000 },
    photos: {
      type: [photoSchema],
      validate: [(v) => v.length <= MAX_PHOTOS, `Up to ${MAX_PHOTOS} photos`],
    },
    template: { type: String, enum: TEMPLATES, default: 'midnight' },
    music: { type: String, enum: MUSIC, default: 'box' },
    song: { type: songSchema, default: null },
    // { pages: [{ id, tpl, font, photos: [url], texts: { key: text } }], library: [url] }; null = ready-made issue
    magazine: { type: mongoose.Schema.Types.Mixed, default: null },
    status: { type: String, enum: ['draft', 'published'], default: 'draft' },
    publishedAt: Date,
    views: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export default mongoose.model('Site', siteSchema);
