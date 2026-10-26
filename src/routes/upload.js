import { Router } from 'express';
import multer from 'multer';
import cloudinary from '../config/cloudinary.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, file.mimetype.startsWith('image/')),
});

router.post('/', upload.single('photo'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Choose a JPG or PNG photo under 8 MB.' });
    const result = await new Promise((resolve, reject) => {
      cloudinary.uploader.upload_stream(
        {
          folder: `dearher/${req.userId}`,
          resource_type: 'image',
          transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto', fetch_format: 'auto' }],
        },
        (err, out) => (err ? reject(err) : resolve(out))
      ).end(req.file.buffer);
    });
    res.status(201).json({ url: result.secure_url, publicId: result.public_id });
  } catch (e) { next(e); }
});

const MAX_SONG_MB = 15;
const songUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SONG_MB * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, file.mimetype.startsWith('audio/')),
}).single('song');

// Cloudinary keeps audio under the "video" resource type
router.post('/song', (req, res, next) => {
  songUpload(req, res, async (err) => {
    try {
      if (err?.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ message: `That song is over ${MAX_SONG_MB} MB. Choose a smaller one.` });
      if (err) throw err;
      if (!req.file) return res.status(400).json({ message: `Choose an MP3 or other audio file under ${MAX_SONG_MB} MB.` });
      const result = await new Promise((resolve, reject) => {
        cloudinary.uploader.upload_stream(
          { folder: `dearher/${req.userId}/songs`, resource_type: 'video' },
          (e, out) => (e ? reject(e) : resolve(out))
        ).end(req.file.buffer);
      });
      res.status(201).json({ url: result.secure_url, publicId: result.public_id, name: Buffer.from(req.file.originalname, 'latin1').toString('utf8').replace(/\.[^.]+$/, '').slice(0, 80) });
    } catch (e) { next(e); }
  });
});

router.delete('/', async (req, res, next) => {
  try {
    const { publicId = '', kind } = req.body;
    if (!publicId.startsWith(`dearher/${req.userId}/`)) return res.status(403).json({ message: 'Not your file.' });
    await cloudinary.uploader.destroy(publicId, { resource_type: kind === 'song' ? 'video' : 'image' });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
