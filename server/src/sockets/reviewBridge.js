import IORedis from 'ioredis';
import { redisConnection } from '../config/redis.js';
import { REVIEW_EVENTS_CHANNEL } from '../services/reviewEvents.js';
import { roomFor } from './rooms.js';
import { logger } from '../utils/logger.js';

/**
 * Runs inside the WEB SERVER process. Subscribes to the Redis channel the
 * worker publishes to, and relays each event to the correct user's socket
 * room (roomFor.user). This is the receiving half of the worker->server
 * bridge.
 *
 * Why target the user's personal room and not the workspace room? The
 * review was requested by one person; the result goes to them. (You could
 * also broadcast to the workspace if you want everyone to see reviews — a
 * one-line change. Good thing to mention as an extension.)
 */
export function initReviewBridge(io) {
  // A subscriber connection must be separate from any publisher/command
  // connection — once a client subscribes, it can't issue normal commands.
  const subscriber = new IORedis(redisConnection);

  subscriber.subscribe(REVIEW_EVENTS_CHANNEL, (err) => {
    if (err) {
      logger.error('Failed to subscribe to review events:', err.message);
      return;
    }
    logger.info('Subscribed to review events channel');
  });

  subscriber.on('message', (channel, message) => {
    if (channel !== REVIEW_EVENTS_CHANNEL) return;
    try {
      const event = JSON.parse(message);
      const { userId, type } = event;
      if (!userId) return;

      // Relay to the requesting user's personal room. socket event name
      // mirrors the lifecycle type (review:processing / completed / failed).
      io.to(roomFor.user(userId)).emit(type, event);
      logger.debug(`Relayed ${type} to user ${userId}`);
    } catch (e) {
      logger.error('Bad review event payload:', e.message);
    }
  });

  return subscriber;
}
