/**
 * Phase 3 end-to-end test: two simulated collaborators editing one file.
 *
 * Run this AFTER `npm run dev` is up. It logs in, creates a file, then
 * connects TWO socket clients to the same doc and has them type
 * concurrently. You should see both clients converge to identical text.
 *
 * Usage:
 *   npm i yjs socket.io-client   (socket.io-client is a dev-only need here)
 *   node collab-test.mjs
 *
 * Edit EMAIL/PASSWORD below if yours differ.
 */
import { io } from 'socket.io-client';
import * as Y from 'yjs';

const BASE = 'http://localhost:4000';
const EMAIL = 'ana@example.com';
const PASSWORD = 'supersecret1';

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${await res.text()}`);
  return res.json();
}

// A minimal client that mirrors what the real frontend will do with Yjs.
function makeClient(name, token, fileId) {
  const doc = new Y.Doc();
  const socket = io(BASE, { auth: { token } });

  // Send local edits to the server as binary updates.
  doc.on('update', (update, origin) => {
    if (origin === 'remote') return; // don't echo applied remote updates
    socket.emit('doc:update', { fileId, update });
  });

  socket.on('doc:sync', ({ update }) => {
    Y.applyUpdate(doc, new Uint8Array(update), 'remote');
    console.log(`[${name}] synced initial state: ${JSON.stringify(text(doc))}`);
  });

  socket.on('doc:update', ({ update }) => {
    Y.applyUpdate(doc, new Uint8Array(update), 'remote');
  });

  return { name, doc, socket };
}

function text(doc) {
  return doc.getText('content').toString();
}

async function main() {
  const { token } = await api('/api/auth/login', {
    method: 'POST',
    body: { email: EMAIL, password: PASSWORD },
  });

  const { workspaces } = await api('/api/workspaces', { token });
  const ws = workspaces[0]._id;

  // Fresh file for this test.
  const fileName = `collab-${Date.now()}.js`;
  const { file } = await api(`/api/workspaces/${ws}/files`, {
    method: 'POST',
    token,
    body: { name: fileName, language: 'javascript', content: '// start\n' },
  });
  const fileId = file._id;
  console.log('Created file', fileName, fileId);

  const alice = makeClient('alice', token, fileId);
  const bob = makeClient('bob', token, fileId);

  // Join the doc room on both clients.
  await new Promise((r) => alice.socket.emit('doc:join', { fileId }, r));
  await new Promise((r) => bob.socket.emit('doc:join', { fileId }, r));
  await new Promise((r) => setTimeout(r, 500));

  // CONCURRENT edits.
  console.log('\n-- both typing concurrently --');
  alice.doc.getText('content').insert(0, 'ALICE_WAS_HERE ');
  bob.doc.getText('content').insert(bob.doc.getText('content').length, ' BOB_WAS_HERE');

  // Let updates propagate.
  await new Promise((r) => setTimeout(r, 1000));

  const a = text(alice.doc);
  const b = text(bob.doc);
  console.log(`\n[alice] final: ${JSON.stringify(a)}`);
  console.log(`[bob]   final: ${JSON.stringify(b)}`);
  console.log('\nConverged (identical):', a === b);
  console.log('Both edits present:', a.includes('ALICE') && a.includes('BOB'));

  // Confirm persistence: wait for debounce, then read via REST.
  console.log('\nWaiting for debounced persistence to MongoDB...');
  await new Promise((r) => setTimeout(r, 2500));
  const { file: saved } = await api(`/api/workspaces/${ws}/files/${fileId}`, { token });
  console.log('Persisted content in DB:', JSON.stringify(saved.content));
  console.log('DB matches live doc:', saved.content === a);

  alice.socket.close();
  bob.socket.close();
  process.exit(0);
}

main().catch((e) => {
  console.error('TEST FAILED:', e.message);
  process.exit(1);
});
