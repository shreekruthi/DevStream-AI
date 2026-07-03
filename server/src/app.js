import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import authRoutes from './routes/authRoutes.js';
import workspaceRoutes from './routes/workspaceRoutes.js';
import { notFound, errorHandler } from './middleware/error.js';

/**
 * Builds the Express app. Kept separate from index.js (which owns the
 * HTTP server + sockets + DB connection) so the app can be imported and
 * tested in isolation.
 */
export function createApp() {
  const app = express();

  app.use(cors({ origin: env.clientOrigin, credentials: true }));
  app.use(express.json({ limit: '2mb' }));

  // Health check — handy for uptime monitors and deploy platforms.
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));

  app.use('/api/auth', authRoutes);
  app.use('/api/workspaces', workspaceRoutes);

  // 404 + centralised error handler must come last.
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
