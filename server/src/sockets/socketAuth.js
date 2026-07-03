import { verifyToken } from '../utils/jwt.js';

/**
 * Socket.io middleware that authenticates the handshake.
 * The client passes its JWT via socket.handshake.auth.token.
 * On success we attach the user to socket.data for later handlers.
 *
 * Interview note: authenticating at the *connection* level (not per
 * message) means every subsequent event is already trusted, and we can
 * reject unauthenticated sockets before they consume any room resources.
 */
export function socketAuth(socket, next) {
  const token = socket.handshake.auth?.token;
  if (!token) {
    return next(new Error('Authentication required'));
  }
  try {
    const payload = verifyToken(token);
    socket.data.user = { id: payload.sub, email: payload.email };
    return next();
  } catch {
    return next(new Error('Invalid or expired token'));
  }
}
