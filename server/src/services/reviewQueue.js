import { Queue } from 'bullmq';
import { redisConnection } from '../config/redis.js';

export const REVIEW_QUEUE_NAME = 'code-review';

/**
 * The review queue. The API server ADDS jobs to this queue; the worker
 * process (workers/reviewWorker.js) CONSUMES them. They talk only through
 * Redis — the web server and the worker are otherwise fully decoupled and
 * can even run on different machines.
 *
 * Default job options:
 * - attempts: 3 with exponential backoff — transient LLM/network failures
 *   are retried automatically instead of failing the whole review.
 * - removeOnComplete: keep the last 100 for debugging; removeOnFail: keep
 *   more, since failures are what you actually want to inspect.
 */
export const reviewQueue = new Queue(REVIEW_QUEUE_NAME, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: 100,
    removeOnFail: 500,
  },
});

/**
 * Enqueue a review job. Called from the controller. Returns immediately —
 * this is what lets the HTTP request respond in milliseconds while the
 * actual analysis happens later in the worker.
 */
export async function enqueueReview({ reviewId, workspaceId, fileId, userId, code, language }) {
  return reviewQueue.add(
    'review',
    { reviewId, workspaceId, fileId, userId, code, language },
    { jobId: reviewId } // idempotency: one job per review document
  );
}
