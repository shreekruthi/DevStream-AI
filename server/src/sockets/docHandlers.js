import {
  getOrCreateDoc,
  getRoom,
  encodeStateAsUpdate,
  applyUpdate,
  addSubscriber,
  removeSubscriber,
} from './docManager.js';
import { File } from '../models/File.js';
import { Workspace } from '../models/Workspace.js';
import { logger } from '../utils/logger.js';

/**
 * Registers all document-collaboration socket events on a connected socket.
 * Called from sockets/index.js for each connection.
 *
 * Per-file room `doc:<fileId>` so updates only reach clients editing THAT
 * file. Message contract:
 *   client -> doc:join      { fileId }              -> ack, then doc:sync
 *   client -> doc:update    { fileId, update }      -> server rebroadcasts
 *   client -> doc:awareness { fileId, state }       -> cursor/selection relay
 *   client -> doc:leave     { fileId }
 *   server -> doc:sync      { fileId, update }       -> full initial state
 *   server -> doc:update    { fileId, update }       -> incremental change
 *   server -> doc:awareness { fileId, userId, state }
 *   server -> doc:presence  { fileId, userId, joined }
 */

function docRoom(fileId) {
  return `doc:${fileId}`;
}

async function canAccessFile(userId, fileId) {
  const file = await File.findById(fileId).select('workspace').lean();
  if (!file) return false;
  const ws = await Workspace.findById(file.workspace).select('members').lean();
  if (!ws) return false;
  return ws.members.some((m) => m.user.toString() === userId.toString());
}

export function registerDocHandlers(io, socket) {
  const user = socket.data.user;
  // Track which docs this socket has open, for disconnect cleanup.
  socket.data.openDocs = new Set();

  socket.on('doc:join', async ({ fileId }, ack) => {
    try {
      if (!(await canAccessFile(user.id, fileId))) {
        return ack?.({ ok: false, error: 'Access denied' });
      }

      const room = await getOrCreateDoc(fileId);
      addSubscriber(room, socket.id, fileId);
      socket.join(docRoom(fileId));
      socket.data.openDocs.add(fileId);

      // Send the joining client the entire current state in one shot.
      socket.emit('doc:sync', { fileId, update: encodeStateAsUpdate(room) });

      // Notify others a collaborator opened this file.
      socket.to(docRoom(fileId)).emit('doc:presence', {
        fileId,
        userId: user.id,
        email: user.email,
        joined: true,
      });

      logger.debug(`User ${user.id} joined doc ${fileId}`);
      return ack?.({ ok: true });
    } catch (e) {
      logger.error('doc:join failed:', e.message);
      return ack?.({ ok: false, error: 'Server error' });
    }
  });

  // Incoming edit: apply to authoritative server doc, fan out to others.
  // We don't echo to the sender — their local Yjs already applied it, which
  // is what makes typing feel instant (optimistic local update).
  socket.on('doc:update', ({ fileId, update }) => {
    if (!socket.rooms.has(docRoom(fileId))) return;
    const room = getRoom(fileId);
    if (!room) return;
    try {
      const bytes = update instanceof Uint8Array ? update : new Uint8Array(update);
      applyUpdate(room, bytes);
      socket.to(docRoom(fileId)).emit('doc:update', { fileId, update: bytes });
    } catch (e) {
      logger.error('doc:update failed:', e.message);
    }
  });

  // Awareness = ephemeral cursor/selection state. Never persisted, just relayed.
  socket.on('doc:awareness', ({ fileId, state }) => {
    if (!socket.rooms.has(docRoom(fileId))) return;
    socket.to(docRoom(fileId)).emit('doc:awareness', {
      fileId,
      userId: user.id,
      email: user.email,
      state,
    });
  });

  socket.on('doc:leave', async ({ fileId }) => {
    await leaveDoc(socket, fileId);
  });

  socket.on('disconnect', async () => {
    for (const fileId of Array.from(socket.data.openDocs)) {
      await leaveDoc(socket, fileId, { silent: true });
    }
  });
}

async function leaveDoc(socket, fileId, { silent = false } = {}) {
  try {
    const room = getRoom(fileId);
    if (room) {
      await removeSubscriber(room, socket.id, fileId);
    }
    socket.leave(docRoom(fileId));
    socket.data.openDocs?.delete(fileId);
    if (!silent) {
      socket.to(docRoom(fileId)).emit('doc:presence', {
        fileId,
        userId: socket.data.user.id,
        joined: false,
      });
    }
  } catch (e) {
    logger.error('leaveDoc failed:', e.message);
  }
}
