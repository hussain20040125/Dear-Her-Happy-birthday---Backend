import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { connectDB } from './config/db.js';
import authRoutes from './routes/auth.js';
import siteRoutes from './routes/sites.js';
import publicRoutes from './routes/public.js';
import uploadRoutes from './routes/upload.js';

// Fail fast with a clear message instead of a silent exit
const missing = ['MONGO_URI', 'JWT_SECRET', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'].filter((k) => !process.env[k]);
if (missing.length) {
  console.error('Missing environment variables:', missing.join(', '));
  process.exit(1);
}

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

app.use(helmet({ contentSecurityPolicy: false }));
// CLIENT_URL can list several origins, comma-separated (e.g. localhost and the deployed frontend)
const origins = (process.env.CLIENT_URL || '').split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean);
app.use(cors({ origin: origins.length ? origins : true }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan('dev'));

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', authRoutes);
app.use('/api/sites', siteRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/upload', uploadRoutes);

// Serve the built React app from the same server when it's there (not when the API is deployed on its own)
const dist = path.resolve(__dirname, '../../client/dist');
if (process.env.NODE_ENV === 'production' && fs.existsSync(path.join(dist, 'index.html'))) {
  app.use(express.static(dist));
  app.get('/for/*', (req, res, next) => { res.set('X-Robots-Tag', 'noindex, nofollow'); next(); });
  app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err, req, res, next) => {
  console.error(err);
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ message: 'That photo is over 8 MB. Choose a smaller one.' });
  if (err.name === 'ValidationError') return res.status(400).json({ message: Object.values(err.errors)[0]?.message || 'Check the details and try again.' });
  res.status(500).json({ message: 'Something went wrong on our side. Try again in a moment.' });
});

const PORT = process.env.PORT || 5000;
connectDB()
  .then(() => app.listen(PORT, () => console.log(`API running on port ${PORT}`)))
  .catch((e) => { console.error('Could not connect to MongoDB:', e.message); process.exit(1); });
