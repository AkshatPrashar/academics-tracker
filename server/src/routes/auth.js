import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { User, publicUser } from '../models/index.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { verifyPassword, hashPassword } from '../lib/password.js';
import { unauthorized, badRequest } from '../lib/errors.js';

export const authRoutes = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Try again in 15 minutes.' },
});

authRoutes.post(
  '/login',
  loginLimiter,
  validate({ body: z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) }) }),
  async (req, res) => {
    const user = await User.findOne({ email: req.body.email });
    const ok = user && user.active && (await verifyPassword(req.body.password, user.passwordHash));
    if (!ok) throw unauthorized('Incorrect email or password');
    user.lastActiveAt = new Date();
    await user.save();
    res.json({ token: signToken(user), user: publicUser(user) });
  }
);

authRoutes.get('/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

authRoutes.post(
  '/change-password',
  requireAuth,
  validate({ body: z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8, 'Use at least 8 characters').max(100) }) }),
  async (req, res) => {
    const user = await User.findById(req.user._id);
    if (!(await verifyPassword(req.body.currentPassword, user.passwordHash))) throw badRequest('Current password is incorrect');
    if (req.body.currentPassword === req.body.newPassword) throw badRequest('Choose a different password');
    user.passwordHash = await hashPassword(req.body.newPassword);
    user.mustChangePassword = false;
    await user.save();
    res.json({ user: publicUser(user), token: signToken(user) });
  }
);
