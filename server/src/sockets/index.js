import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { socketAuth } from './socketAuth.js';
import { roomFor } from './rooms.js';
import { initReviewBridge } from './reviewBridge.js';
import { registerDocHandlers } from './docHandlers.js';
import { Workspace } from '../models/Workspace.js';

// Holds the io instance so other modules (e.g. the review worker's result
// emitter) can push events without importing the whole server.
let io = null;

export function getIO() {
  if (!io) throw new Error('Socket.io not initialised');
  return io;
}

/**
 * Verify the socket's user is a member of the workspace before letting
 * them join its room. Never trust the client-supplied workspaceId alone.
 */
async function userCanAccessWorkspace(userId, workspaceId) {
  const ws = await Workspace.findById(workspaceId).select('members').lean();
  if (!ws) return false;
  return ws.members.some((m) => m.user.toString() === userId.toString());
}

export function initSockets(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: env.clientOrigin, credentials: true },
  });

  // Authenticate every connection at the handshake.
  io.use(socketAuth);

  // Bridge: relay async review results from the worker to user sockets.
  initReviewBridge(io);

  io.on('connection', (socket) => {
    const user = socket.data.user;
    logger.info(`Socket connected: ${socket.id} (user ${user.id})`);

    // Join a personal room so we can target this user directly later.
    socket.join(roomFor.user(user.id));

    // Register real-time document collaboration handlers (Phase 3).
    registerDocHandlers(io, socket);

    // Client asks to join a workspace room.
    socket.on('workspace:join', async (workspaceId, ack) => {
      try {
        const allowed = await userCanAccessWorkspace(user.id, workspaceId);
        if (!allowed) {
          return ack?.({ ok: false, error: 'Access denied' });
        }
        socket.join(roomFor.workspace(workspaceId));
        socket.data.workspaceId = workspaceId;

        // Tell others in the room that a collaborator arrived (presence).
        socket.to(roomFor.workspace(workspaceId)).emit('presence:join', {
          userId: user.id,
          email: user.email,
        });

        logger.debug(`User ${user.id} joined workspace ${workspaceId}`);
        return ack?.({ ok: true });
      } catch (err) {
        logger.error('workspace:join failed', err.message);
        return ack?.({ ok: false, error: 'Server error' });
      }
    });

    socket.on('workspace:leave', (workspaceId, ack) => {
      socket.leave(roomFor.workspace(workspaceId));
      socket.to(roomFor.workspace(workspaceId)).emit('presence:leave', {
        userId: user.id,
      });
      ack?.({ ok: true });
    });

    socket.on('disconnect', (reason) => {
      const wsId = socket.data.workspaceId;
      if (wsId) {
        socket.to(roomFor.workspace(wsId)).emit('presence:leave', {
          userId: user.id,
        });
      }
      logger.info(`Socket disconnected: ${socket.id} (${reason})`);
    });
  });

  logger.info('Socket.io initialised');
  return io;
}
