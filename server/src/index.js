import http from 'http';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';
import { initSockets } from './sockets/index.js';
import { persistAllDocs } from './sockets/docManager.js';

async function start() {
  await connectDB();

  const app = createApp();
  const httpServer = http.createServer(app);

  // Attach Socket.io to the same HTTP server so REST and WS share a port.
  initSockets(httpServer);

  httpServer.listen(env.port, () => {
    logger.info(`Server listening on http://localhost:${env.port}`);
    logger.info(`Environment: ${env.nodeEnv}`);
    if (env.ai.isMock) {
      logger.warn('AI running in MOCK mode (no AI_API_KEY set)');
    }
  });

  // Graceful shutdown so in-flight requests finish and connections close.
  const shutdown = async (signal) => {
    logger.info(`${signal} received, shutting down...`);
    httpServer.close(async () => {
      await persistAllDocs(); // flush any open collaborative docs
      await disconnectDB();
      process.exit(0);
    });
    // Force-exit if something hangs.
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  logger.error('Fatal startup error:', err.message);
  process.exit(1);
});
