import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import User from '../models/User.js';
import { requireAuth, signToken } from '../middleware/auth.js';

const router = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 });
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.post('/register', limiter, async (req, res, next) => {
  try {
    const { name = '', email = '', password = '' } = req.body;
    if (!name.trim()) return res.status(400).json({ message: 'Add your name.', field: 'name' });
    if (!EMAIL.test(email)) return res.status(400).json({ message: 'Enter a valid email.', field: 'email' });
    if (password.length < 8) return res.status(400).json({ message: 'Use at least 8 characters.', field: 'password' });
    if (await User.exists({ email: email.toLowerCase() }))
      return res.status(409).json({ message: 'An account with this email already exists. Log in instead.', field: 'email' });

    const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 10) });
    res.status(201).json({ token: signToken(user._id), user: user.toPublic() });
  } catch (e) { next(e); }
});

router.post('/login', limiter, async (req, res, next) => {
  try {
    const { email = '', password = '' } = req.body;
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user || !(await bcrypt.compare(password, user.passwordHash)))
      return res.status(401).json({ message: 'Email or password is incorrect.' });
    res.json({ token: signToken(user._id), user: user.toPublic() });
  } catch (e) { next(e); }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) return res.status(401).json({ message: 'Log in to continue.' });
    res.json({ user: user.toPublic() });
  } catch (e) { next(e); }
});

export default router;
