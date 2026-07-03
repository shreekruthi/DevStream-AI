import { getPublisher } from './reviewEvents.js';

/**
 * Execution lifecycle events reuse the same Redis pub/sub bridge as reviews
 * (single channel, event carries a `type`). This keeps one relay path in the
 * server rather than two — less to reason about.
 */
export const EXEC_EVENTS_CHANNEL = 'review-events'; // shared channel

export async function publishExecEvent(event) {
  const pub = getPublisher();
  await pub.publish(EXEC_EVENTS_CHANNEL, JSON.stringify(event));
}
