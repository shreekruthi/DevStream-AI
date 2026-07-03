import { Queue } from 'bullmq';
import { redisConnection } from '../config/redis.js';

export const EXEC_QUEUE_NAME = 'code-exec';

/**
 * Execution queue. Same decoupling rationale as the review queue: running
 * code is slow and must not block the web server. It flows through a worker.
 *
 * Note: attempts = 1 (no retry). Unlike an AI call, re-running user code on
 * failure is usually wrong — a failed run is a legitimate result to show the
 * user, not a transient error to retry.
 */
export const execQueue = new Queue(EXEC_QUEUE_NAME, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 1,
    removeOnComplete: 100,
    removeOnFail: 200,
  },
});

export async function enqueueExecution({ executionId, workspaceId, fileId, userId, code, language }) {
  return execQueue.add(
    'exec',
    { executionId, workspaceId, fileId, userId, code, language },
    { jobId: executionId }
  );
}
