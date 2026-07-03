import * as Y from 'yjs';
import { File } from '../models/File.js';
import { logger } from '../utils/logger.js';

/**
 * ============================================================
 *  Yjs DOCUMENT MANAGER  (server-side, in-memory)
 * ============================================================
 * Yjs is a CRDT library. A CRDT (Conflict-free Replicated Data Type) lets
 * many users edit the same document concurrently and guarantees every
 * replica converges to the same state WITHOUT a central lock and WITHOUT
 * losing edits — even if two people type in the same spot at once.
 *
 * The server keeps one authoritative Y.Doc per open file in memory. Clients
 * send binary "updates" (compact diffs); the server applies them to its
 * copy and rebroadcasts to everyone else in the room. Because updates are
 * commutative and idempotent in Yjs, order doesn't matter — that's the
 * whole point, and why this beats naive last-write-wins.
 *
 * Persistence is DEBOUNCED: we flush the current text to MongoDB ~2s after
 * edits stop (and immediately when the room empties), so we get durability
 * without a DB write per keystroke.
 */

const SHARED_TEXT_KEY = 'content'; // the Y.Text field holding the code
const PERSIST_DEBOUNCE_MS = 2000;

// fileId -> { doc, subscribers:Set<socketId>, persistTimer, loaded }
const rooms = new Map();

async function loadInitialContent(fileId) {
  const file = await File.findById(fileId).select('content').lean();
  return file?.content ?? '';
}

/**
 * Get (or lazily create) the in-memory Y.Doc for a file. On first open we
 * seed it with the persisted content from Mongo so collaborators start from
 * the last saved state.
 */
export async function getOrCreateDoc(fileId) {
  let room = rooms.get(fileId);
  if (room) return room;

  const doc = new Y.Doc();
  const initial = await loadInitialContent(fileId);
  if (initial) {
    doc.getText(SHARED_TEXT_KEY).insert(0, initial);
  }

  room = { doc, subscribers: new Set(), persistTimer: null, loaded: true };
  rooms.set(fileId, room);
  logger.debug(`Yjs doc created for file ${fileId} (seeded ${initial.length} chars)`);
  return room;
}

/**
 * Return the full document state as a single binary update, so a newly
 * joined client can sync from zero to current in one message.
 */
export function encodeStateAsUpdate(room) {
  return Y.encodeStateAsUpdate(room.doc);
}

/**
 * Apply an incoming binary update from a client to the server's Y.Doc.
 * Returns true so callers can decide to rebroadcast.
 */
export function applyUpdate(room, update) {
  Y.applyUpdate(room.doc, update);
  schedulePersist(room);
  return true;
}

function schedulePersist(room) {
  if (room.persistTimer) clearTimeout(room.persistTimer);
  room.persistTimer = setTimeout(() => persistRoom(room), PERSIST_DEBOUNCE_MS);
}

async function persistRoom(room, fileId) {
  const id = fileId || room.fileId;
  try {
    const text = room.doc.getText(SHARED_TEXT_KEY).toString();
    await File.findByIdAndUpdate(id, { content: text });
    logger.debug(`Persisted Yjs doc for file ${id} (${text.length} chars)`);
  } catch (e) {
    logger.error(`Failed to persist doc for file ${id}: ${e.message}`);
  }
}

export function addSubscriber(room, socketId, fileId) {
  room.fileId = fileId;
  room.subscribers.add(socketId);
}

/**
 * Remove a subscriber. When the last one leaves, flush immediately and free
 * the in-memory doc so we don't leak memory for files nobody is editing.
 */
export async function removeSubscriber(room, socketId, fileId) {
  room.subscribers.delete(socketId);
  if (room.subscribers.size === 0) {
    if (room.persistTimer) clearTimeout(room.persistTimer);
    await persistRoom(room, fileId);
    rooms.delete(fileId);
    logger.debug(`Yjs doc released for file ${fileId} (room empty)`);
  }
}

// Synchronous lookup for an already-open room (used by the update handler,
// which must stay sync). Returns undefined if the room isn't loaded yet.
export function getRoom(fileId) {
  return rooms.get(fileId);
}

// Exposed for graceful shutdown: flush every open doc.
export async function persistAllDocs() {
  for (const [fileId, room] of rooms.entries()) {
    await persistRoom(room, fileId);
  }
}
