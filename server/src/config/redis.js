import IORedis from 'ioredis';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

/**
 * Shared Redis connection settings for BullMQ.
 *
 * BullMQ requires `maxRetriesPerRequest: null` on its connections — this
 * disables ioredis's per-command retry limit so blocking commands (which
 * BullMQ uses to wait for jobs) don't get killed. Getting this wrong is
 * the #1 cause of "my worker silently stops picking up jobs".
 */
export const redisConnection = {
  host: env.redis.host,
  port: env.redis.port,
  maxRetriesPerRequest: null,
};

/**
 * A standalone client, handy for health checks or non-queue Redis use.
 * BullMQ creates its own connections from the config above; it does not
 * reuse this one.
 */
export function createRedisClient() {
  const client = new IORedis(redisConnection);
  client.on('connect', () => logger.info('Redis connected'));
  client.on('error', (err) => logger.error('Redis error:', err.message));
  return client;
}
