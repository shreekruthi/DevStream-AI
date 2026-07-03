import * as Y from 'yjs';

/**
 * SocketIOProvider — bridges a Yjs document to the DevStream backend over the
 * existing authenticated Socket.io connection.
 *
 * It speaks the protocol defined by the server's docHandlers.js:
 *   emit  doc:join   { fileId }              -> receive doc:sync with full state
 *   emit  doc:update { fileId, update }      -> send local edits
 *   on    doc:sync    { fileId, update }     -> apply full initial state
 *   on    doc:update  { fileId, update }     -> apply a remote edit
 *
 * We tag locally-applied remote updates with origin 'remote' so we don't echo
 * them straight back to the server (which would loop).
 */
export class SocketIOProvider {
  constructor(socket, fileId, doc) {
    this.socket = socket;
    this.fileId = fileId;
    this.doc = doc;
    this.synced = false;

    this._onLocalUpdate = this._onLocalUpdate.bind(this);
    this._onRemoteSync = this._onRemoteSync.bind(this);
    this._onRemoteUpdate = this._onRemoteUpdate.bind(this);

    // Send local edits (skip ones we applied from the server).
    this.doc.on('update', this._onLocalUpdate);

    socket.on('doc:sync', this._onRemoteSync);
    socket.on('doc:update', this._onRemoteUpdate);

    // Join the document room; the server replies with doc:sync.
    socket.emit('doc:join', { fileId }, (ack) => {
      if (!ack?.ok) console.error('doc:join failed:', ack?.error);
    });
  }

  _onLocalUpdate(update, origin) {
    if (origin === 'remote') return; // don't re-send server-originated updates
    this.socket.emit('doc:update', { fileId: this.fileId, update });
  }

  _onRemoteSync({ fileId, update }) {
    if (fileId !== this.fileId) return;
    Y.applyUpdate(this.doc, new Uint8Array(update), 'remote');
    this.synced = true;
    this.onSync?.();
  }

  _onRemoteUpdate({ fileId, update }) {
    if (fileId !== this.fileId) return;
    Y.applyUpdate(this.doc, new Uint8Array(update), 'remote');
  }

  destroy() {
    this.doc.off('update', this._onLocalUpdate);
    this.socket.off('doc:sync', this._onRemoteSync);
    this.socket.off('doc:update', this._onRemoteUpdate);
    this.socket.emit('doc:leave', { fileId: this.fileId });
  }
}
