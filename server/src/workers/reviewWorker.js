import { Worker } from 'bullmq';
import { redisConnection } from '../config/redis.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { REVIEW_QUEUE_NAME } from '../services/reviewQueue.js';
import { runReview } from '../services/aiService.js';
import { publishReviewEvent } from '../services/reviewEvents.js';
import { Review } from '../models/Review.js';
import { logger } from '../utils/logger.js';

/**
 * ============================================================
 *  THE BACKGROUND WORKER  —  run with:  npm run worker
 * ============================================================
 * This is a standalone process. It connects to the same Redis and Mongo as
 * the web server, but runs independently. That separation is the entire
 * point of the architecture:
 *
 *   - A review can take 10-30s. Here, that time is spent in THIS process,
 *     never on the web server's event loop.
 *   - The web server stays fully responsive to HTTP + WebSocket traffic.
 *   - You can run MANY workers (just start more copies) to process reviews
 *     in parallel — horizontal scaling with zero code changes.
 *
 * Lifecycle of one job:
 *   1. mark the Review "processing" + notify the user
 *   2. run the AI review (real or mock)
 *   3. save findings + mark "completed" (or "failed" on error)
 *   4. publish an event so the server pushes the result to the user's socket
 */

async function processJob(job) {
  const { reviewId, workspaceId, fileId, userId, code, language } = job.data;
  const startedAt = Date.now();

  logger.info(`Processing review ${reviewId} (attempt ${job.attemptsMade + 1})`);

  // 1. Mark processing and tell the user it started.
  await Review.findByIdAndUpdate(reviewId, { status: 'processing' });
  await publishReviewEvent({
    type: 'review:processing',
    userId,
    workspaceId,
    fileId,
    reviewId,
  });

  // 2. The slow part. This is what we deliberately kept off the web server.
  const { summary, findings } = await runReview({ code, language });

  const durationMs = Date.now() - startedAt;

  // 3. Persist the result.
  const review = await Review.findByIdAndUpdate(
    reviewId,
    { status: 'completed', summary, findings, durationMs },
    { new: true }
  ).lean();

  // 4. Push the completed review to the requesting user.
  await publishReviewEvent({
    type: 'review:completed',
    userId,
    workspaceId,
    fileId,
    reviewId,
    review,
  });

  logger.info(`Review ${reviewId} completed in ${durationMs}ms (${findings.length} findings)`);
  return { reviewId, findings: findings.length };
}

async function main() {
  // The worker needs its own DB connection (separate process).
  await connectDB();

  const worker = new Worker(REVIEW_QUEUE_NAME, processJob, {
    connection: redisConnection,
    concurrency: 3, // process up to 3 reviews at once in this worker
  });

  worker.on('completed', (job) => {
    logger.debug(`Job ${job.id} completed`);
  });

  // If all retry attempts are exhausted, mark the review failed and notify.
  worker.on('failed', async (job, err) => {
    logger.error(`Job ${job?.id} failed: ${err.message}`);
    if (job && job.attemptsMade >= (job.opts.attempts || 1)) {
      try {
        await Review.findByIdAndUpdate(job.data.reviewId, {
          status: 'failed',
          error: err.message,
        });
        await publishReviewEvent({
          type: 'review:failed',
          userId: job.data.userId,
          workspaceId: job.data.workspaceId,
          fileId: job.data.fileId,
          reviewId: job.data.reviewId,
          error: err.message,
        });
      } catch (e) {
        logger.error('Failed to record review failure:', e.message);
      }
    }
  });

  logger.info('Review worker started, waiting for jobs...');

  const shutdown = async (signal) => {
    logger.info(`${signal} received, closing worker...`);
    await worker.close();
    await disconnectDB();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.error('Worker fatal error:', err.message);
  process.exit(1);
});
