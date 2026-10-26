import { Router } from 'express';
import crypto from 'crypto';
import Site, { TEMPLATES, MUSIC, MAX_PHOTOS } from '../models/Site.js';
import cloudinary from '../config/cloudinary.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const SLUG = /^[a-z0-9-]{3,40}$/;
const randomSlug = () => 'surprise-' + crypto.randomBytes(3).toString('hex');

const httpsOr = (u) => (typeof u === 'string' && u.startsWith('https://') ? u.slice(0, 500) : '');
const cleanPage = (p = {}) => ({
  id: String(p.id || '').slice(0, 20),
  tpl: String(p.tpl || '').slice(0, 30),
  font: String(p.font || '').slice(0, 20),
  photos: (Array.isArray(p.photos) ? p.photos : []).slice(0, 8).map(httpsOr),
  texts: Object.fromEntries(Object.entries(p.texts && typeof p.texts === 'object' ? p.texts : {})
    .filter(([, v]) => typeof v === 'string').slice(0, 20).map(([k, v]) => [k.slice(0, 20), v.slice(0, 600)])),
});

// Cloudinary public id from a delivery URL, for photos uploaded straight into the magazine
const publicIdOf = (url) => (url.match(/\/upload\/(?:v\d+\/)?(dearher\/[^.]+)\.\w+$/) || [])[1];

// Only these fields can be changed by the creator
function clean(body) {
  const out = {};
  if (typeof body.herName === 'string') out.herName = body.herName.slice(0, 30);
  if (typeof body.yourName === 'string') out.yourName = body.yourName.slice(0, 30);
  if (typeof body.letter === 'string') out.letter = body.letter.slice(0, 2000);
  if (body.unlockAt && !isNaN(new Date(body.unlockAt))) out.unlockAt = new Date(body.unlockAt);
  if (TEMPLATES.includes(body.template)) out.template = body.template;
  if (MUSIC.includes(body.music)) out.music = body.music;
  if (body.song === null) out.song = null;
  else if (body.song && typeof body.song.url === 'string' && body.song.url.startsWith('https://'))
    out.song = {
      url: body.song.url, publicId: String(body.song.publicId || ''), name: String(body.song.name || '').slice(0, 80),
      start: Math.max(0, +body.song.start || 0), end: Math.max(0, +body.song.end || 0),
    };
  if (body.magazine === null) out.magazine = null;
  else if (body.magazine && Array.isArray(body.magazine.pages))
    out.magazine = {
      pages: body.magazine.pages.slice(0, 30).map(cleanPage),
      library: (Array.isArray(body.magazine.library) ? body.magazine.library : []).slice(0, 60).map(httpsOr).filter(Boolean),
    };
  if (typeof body.slug === 'string') out.slug = body.slug.toLowerCase().trim();
  if (Array.isArray(body.photos))
    out.photos = body.photos.slice(0, MAX_PHOTOS)
      .filter((p) => p && typeof p.url === 'string' && p.url.startsWith('https://'))
      .map((p) => ({ url: p.url, publicId: String(p.publicId || ''), caption: String(p.caption || '').slice(0, 28) }));
  return out;
}

async function ownSite(req, res) {
  const site = await Site.findOne({ _id: req.params.id, owner: req.userId });
  if (!site) res.status(404).json({ message: 'This surprise doesn’t exist.' });
  return site;
}

router.get('/', async (req, res, next) => {
  try {
    const sites = await Site.find({ owner: req.userId }).sort({ updatedAt: -1 })
      .select('slug herName unlockAt status template updatedAt views');
    res.json({ sites });
  } catch (e) { next(e); }
});

router.post('/', async (req, res, next) => {
  try {
    const data = clean(req.body);
    delete data.slug;
    const fallback = new Date(); fallback.setDate(fallback.getDate() + 3); fallback.setHours(0, 0, 0, 0);
    const site = await Site.create({ unlockAt: fallback, ...data, owner: req.userId, slug: randomSlug() });
    res.status(201).json({ site });
  } catch (e) { next(e); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const site = await ownSite(req, res);
    if (site) res.json({ site });
  } catch (e) { next(e); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const site = await ownSite(req, res);
    if (!site) return;
    const data = clean(req.body);
    if (data.slug !== undefined && data.slug !== site.slug) {
      if (!SLUG.test(data.slug))
        return res.status(400).json({ message: 'Use 3–40 lowercase letters, numbers or dashes.', field: 'slug' });
      if (await Site.exists({ slug: data.slug, _id: { $ne: site._id } }))
        return res.status(409).json({ message: 'This link is taken. Try another.', field: 'slug' });
    }
    Object.assign(site, data);
    await site.save();
    res.json({ site });
  } catch (e) { next(e); }
});

router.post('/:id/publish', async (req, res, next) => {
  try {
    const site = await ownSite(req, res);
    if (!site) return;
    if (!site.herName.trim()) return res.status(400).json({ message: 'Add her name so the surprise can greet her.', field: 'herName' });
    if (!site.letter.trim()) return res.status(400).json({ message: 'Write a few lines before you publish.', field: 'letter' });
    site.status = 'published';
    site.publishedAt = site.publishedAt || new Date();
    await site.save();
    const base = process.env.PUBLIC_BASE_URL || req.get('origin') || (process.env.CLIENT_URL || '').split(',')[0];
    res.json({ site, link: `${base.replace(/\/$/, '')}/for/${site.slug}` });
  } catch (e) { next(e); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const site = await ownSite(req, res);
    if (!site) return;
    const magIds = [...(site.magazine?.pages || []).flatMap((p) => p.photos || []), ...(site.magazine?.library || [])].map(publicIdOf);
    const ids = [...new Set([...site.photos.map((p) => p.publicId), ...magIds])].filter(Boolean);
    if (ids.length) cloudinary.api.delete_resources(ids).catch(() => {});
    if (site.song?.publicId) cloudinary.uploader.destroy(site.song.publicId, { resource_type: 'video' }).catch(() => {});
    await site.deleteOne();
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
