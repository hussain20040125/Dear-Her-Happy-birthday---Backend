import { Router } from 'express';
import Site from '../models/Site.js';

const router = Router();

// What she sees. Before unlockAt, the letter and photos are NOT sent,
// so nobody can peek at the surprise early through the network tab.
router.get('/:slug', async (req, res, next) => {
  try {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    const site = await Site.findOne({ slug: req.params.slug.toLowerCase(), status: 'published' });
    if (!site) return res.status(404).json({ message: 'This surprise doesn’t exist or isn’t published yet.' });

    const base = {
      herName: site.herName, yourName: site.yourName, unlockAt: site.unlockAt,
      template: site.template, music: site.music,
      song: site.song ? { url: site.song.url, start: site.song.start || 0, end: site.song.end || 0 } : null,
    };
    if (Date.now() < site.unlockAt.getTime()) return res.json({ site: { ...base, locked: true } });

    Site.updateOne({ _id: site._id }, { $inc: { views: 1 } }).catch(() => {});
    res.json({ site: { ...base, locked: false, letter: site.letter, magazine: site.magazine && { pages: site.magazine.pages }, photos: site.photos.map(({ url, caption }) => ({ url, caption })) } });
  } catch (e) { next(e); }
});

export default router;
