import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { globalLeaderboard } from '../lib/leaderboard.js';

export const leaderboardRoutes = Router();
leaderboardRoutes.use(requireAuth);

leaderboardRoutes.get('/', async (req, res) => {
  const board = await globalLeaderboard(req.institutionId, req.user.role === 'student' ? req.user._id : null);
  res.json(board);
});
