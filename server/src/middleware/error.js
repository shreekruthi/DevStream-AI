import { logger } from '../utils/logger.js';

// 404 for unmatched routes.
export function notFound(_req, res) {
  res.status(404).json({ error: 'Not found' });
}

// Central error handler. Express recognises it by its four arguments.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  const status = err.status || 500;

  if (status >= 500) {
    logger.error(err.stack || err.message);
  }

  // Handle duplicate-key errors from Mongo cleanly (e.g. email taken).
  if (err.code === 11000) {
    return res.status(409).json({ error: 'Resource already exists' });
  }

  res.status(status).json({
    error: status >= 500 ? 'Internal server error' : err.message,
  });
}
