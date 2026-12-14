import { isProd } from '../config.js';

export function notFoundHandler(_req, res) {
  res.status(404).json({ error: 'Route not found' });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  let status = err.status || 500;
  let message = err.message || 'Something went wrong';

  if (err.name === 'CastError') {
    status = 400;
    message = 'Malformed id';
  } else if (err.code === 11000) {
    status = 409;
    const field = Object.keys(err.keyPattern || {}).find((k) => k !== 'institutionId') || 'value';
    message = `That ${field} already exists`;
  } else if (err.name === 'ValidationError') {
    status = 400;
    message = Object.values(err.errors).map((e) => e.message).join('; ');
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Payload too large';
  } else if (err.code === 'LIMIT_FILE_SIZE') {
    status = 413;
    message = 'File too large (10 MB max)';
  }

  if (status >= 500 && !isProd) console.error(err);
  if (status >= 500 && isProd) message = 'Something went wrong';
  res.status(status).json({ error: message, details: err.details });
}
