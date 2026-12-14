import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { User } from '../models/index.js';
import { unauthorized, forbidden } from '../lib/errors.js';

const ACTIVE_THROTTLE_MS = 5 * 60 * 1000;

export function signToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role, inst: String(user.institutionId) }, config.jwtSecret, {
    expiresIn: config.jwtExpires,
  });
}

/** Reads the Bearer token, loads the user, rejects inactive accounts. */
export async function requireAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(unauthorized());
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    return next(unauthorized('Session expired, sign in again'));
  }
  const user = await User.findById(payload.sub).lean();
  if (!user || user.active === false) return next(unauthorized('This account is no longer active'));
  req.user = user;
  req.institutionId = user.institutionId;

  const stale = !user.lastActiveAt || Date.now() - new Date(user.lastActiveAt).getTime() > ACTIVE_THROTTLE_MS;
  if (stale) User.updateOne({ _id: user._id }, { lastActiveAt: new Date() }).catch(() => {});
  next();
}

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden());
    next();
  };
}
