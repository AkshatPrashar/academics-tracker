import 'dotenv/config';

const env = process.env;

export const config = {
  port: Number(env.PORT) || 4000,
  nodeEnv: env.NODE_ENV || 'development',
  mongoUri: env.MONGO_URI || '',
  jwtSecret: env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpires: env.JWT_EXPIRES || '7d',
  clientOrigins: (env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  maxUploadBytes: 10 * 1024 * 1024,
  maxProjectUploadBytes: 25 * 1024 * 1024,
};

export const isProd = config.nodeEnv === 'production';

if (isProd && config.jwtSecret === 'dev-only-secret-change-me') {
  console.warn('[config] JWT_SECRET is not set. Set a long random value in production.');
}
