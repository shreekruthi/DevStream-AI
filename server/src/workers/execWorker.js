import { Worker } from 'bullmq';
import { redisConnection } from '../config/redis.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { EXEC_QUEUE_NAME } from '../services/execQueue.js';
import { executeCode, isDockerAvailable } from '../services/sandboxService.js';
import { publishExecEvent } from '../services/execEvents.js';
import { Execution } from '../models/Execution.js';
import { logger } from '../utils/logger.js';

/**
 * ============================================================
 *  EXECUTION WORKER  —  run with:  npm run exec-worker
 * ============================================================
 * Same architecture as the review worker: a separate process that pulls
 * jobs off Redis, runs the (untrusted) code inside a Docker sandbox, and
 * publishes the result back to the user's socket. Running this as its own
 * process means a runaway program can never affect the web server.
 *
 * You can run this on the SAME machine as the review worker or a different
 * one — they're independent.
 */

async function processJob(job) {
  const { executionId, workspaceId, fileId, userId, code, language } = job.data;
  const started = Date.now();

  logger.info(`Executing ${executionId} (${language})`);

  await Execution.findByIdAndUpdate(executionId, { status: 'running' });
  await publishExecEvent({
    type: 'exec:running',
    userId,
    workspaceId,
    fileId,
    executionId,
  });

  const result = await executeCode({ code, language });

  const execution = await Execution.findByIdAndUpdate(
    executionId,
    {
      status: result.status,
      stdout: result.stdout,
      stderr: result.stderr,
      exitCode: result.exitCode,
      durationMs: result.durationMs,
      timedOut: result.timedOut,
      engine: result.engine,
    },
    { new: true }
  ).lean();

  await publishExecEvent({
    type: 'exec:completed',
    userId,
    workspaceId,
    fileId,
    executionId,
    execution,
  });

  logger.info(
    `Execution ${executionId} ${result.status} in ${result.durationMs}ms via ${result.engine}` +
      (result.timedOut ? ' (TIMED OUT)' : '')
  );
  return { executionId, status: result.status };
}

async function main() {
  await connectDB();

  const docker = await isDockerAvailable();
  if (docker) {
    logger.info('Docker detected — real sandboxed execution enabled');
  } else {
    logger.warn('Docker NOT detected — executions will use MOCK mode');
  }

  const worker = new Worker(EXEC_QUEUE_NAME, processJob, {
    connection: redisConnection,
    concurrency: 2, // fewer than reviews — each run consumes real CPU/RAM
  });

  worker.on('failed', async (job, err) => {
    logger.error(`Exec job ${job?.id} failed: ${err.message}`);
    if (job) {
      try {
        await Execution.findByIdAndUpdate(job.data.executionId, {
          status: 'failed',
          error: err.message,
        });
        await publishExecEvent({
          type: 'exec:failed',
          userId: job.data.userId,
          workspaceId: job.data.workspaceId,
          fileId: job.data.fileId,
          executionId: job.data.executionId,
          error: err.message,
        });
      } catch (e) {
        logger.error('Failed to record exec failure:', e.message);
      }
    }
  });

  logger.info('Execution worker started, waiting for jobs...');

  const shutdown = async (signal) => {
    logger.info(`${signal} received, closing exec worker...`);
    await worker.close();
    await disconnectDB();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.error('Exec worker fatal error:', err.message);
  process.exit(1);
});
