import IORedis from 'ioredis';
import { redisConnection } from '../config/redis.js';

/**
 * The worker and the web server are SEPARATE processes. The worker computes
 * the review, but the Socket.io server (which holds the live WebSocket
 * connections) lives in the other process. So the worker can't call
 * io.emit() directly.
 *
 * The bridge is Redis pub/sub:
 *   worker  --publishes-->  Redis channel  --the server subscribes-->  emits to socket
 *
 * This is a clean, standard pattern and a great thing to explain in an
 * interview: it's exactly how you'd scale Socket.io across multiple server
 * instances too (the official socket.io-redis adapter uses the same idea).
 */

export const REVIEW_EVENTS_CHANNEL = 'review-events';

let publisher = null;

export function getPublisher() {
  if (!publisher) {
    publisher = new IORedis(redisConnection);
  }
  return publisher;
}

/**
 * Publish a review lifecycle event. The server-side subscriber (see
 * sockets/reviewBridge.js) relays it to the right user's socket room.
 */
export async function publishReviewEvent(event) {
  const pub = getPublisher();
  await pub.publish(REVIEW_EVENTS_CHANNEL, JSON.stringify(event));
}
