import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { config, isProd } from './config.js';
import { authRoutes } from './routes/auth.js';
import { usersRoutes } from './routes/users.js';
import { adminRoutes } from './routes/admin.js';
import { coursesRoutes } from './routes/courses.js';
import { filesRoutes } from './routes/files.js';
import { meRoutes } from './routes/me.js';
import { teacherRoutes } from './routes/teacher.js';
import { leaderboardRoutes } from './routes/leaderboard.js';
import { projectsRoutes } from './routes/projects.js';
import { notFoundHandler, errorHandler } from './middleware/error.js';

/** "https://*.vercel.app" style entries in CLIENT_ORIGIN are allowed as wildcards. */
function originAllowed(origin) {
  if (!origin) return true; // curl, server-to-server, same-origin
  return config.clientOrigins.some((allowed) => {
    if (allowed === '*') return true;
    if (!allowed.includes('*')) return allowed === origin;
    const re = new RegExp('^' + allowed.split('*').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
    return re.test(origin);
  });
}

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: (origin, cb) => cb(null, originAllowed(origin)), credentials: false, maxAge: 600 }));
  app.use(express.json({ limit: '5mb' }));
  if (!isProd) app.use(morgan('dev'));

  app.get('/api/health', (_req, res) => res.json({ ok: true, time: new Date().toISOString() }));
  app.use('/api/auth', authRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/courses', coursesRoutes);
  app.use('/api/files', filesRoutes);
  app.use('/api/me', meRoutes);
  app.use('/api/teacher', teacherRoutes);
  app.use('/api/leaderboard', leaderboardRoutes);
  app.use('/api/projects', projectsRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
