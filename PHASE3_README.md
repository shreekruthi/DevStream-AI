# DevStream AI — Phase 3: Real-Time Collaborative Editing (Yjs / CRDTs)

This phase turns your files into **live shared documents**: multiple people
type in the same file at once, edits merge without conflicts, and the state
is persisted back to MongoDB. This is your "Google Docs for code" layer and
your second-strongest interview story (after the async pipeline).

## The core idea: CRDTs, in one paragraph

A **CRDT (Conflict-free Replicated Data Type)** is a data structure that
lets many replicas be edited independently and *always* merge to the same
result — no central lock, no lost edits, order-independent. Yjs is a
production CRDT library. When Alice inserts at position 0 and Bob inserts at
position 20 at the exact same moment, both edits survive and everyone
converges to identical text. Naive approaches (last-write-wins, or sending
raw strings) would silently drop one person's work. **That difference is the
whole reason CRDTs exist, and the thing to say in an interview.**

## How it's wired here (and why this way)

We run Yjs **over your existing authenticated Socket.io connection** rather
than a separate `y-websocket` server. Why: one authenticated socket carries
presence, review events, AND document sync, and only workspace members can
join a document (we reuse your JWT auth). A standalone y-websocket process
would be unauthenticated on another port — and "how do you stop strangers
connecting to your doc server?" is a question you'd then have no answer to.

Flow:
```
  Alice types ──▶ Yjs makes a compact binary "update" (a diff)
             ──▶ socket.emit('doc:update', {fileId, update})
                        │
   Server: applies update to its authoritative Y.Doc
           rebroadcasts to everyone else in room doc:<fileId>
                        │
  Bob receives 'doc:update' ──▶ Y.applyUpdate ──▶ his editor updates
```
Persistence is **debounced**: the server flushes the doc's text to MongoDB
~2s after edits stop (and immediately when the last editor leaves), so we get
durability without a DB write per keystroke.

## New files this phase

```
src/sockets/
├── docManager.js    # in-memory Y.Doc per file; apply updates; debounced save
└── docHandlers.js   # socket events: doc:join / update / awareness / leave
```
Also updated: `sockets/index.js` (registers doc handlers), `index.js`
(flushes open docs on shutdown), `package.json` (adds `yjs`).

## Setup

Just install the new dependency:
```bash
cd server
npm install        # pulls in yjs
```
No new infrastructure — it rides on the Socket.io server and Redis you
already run. Make sure Redis, `npm run dev`, and `npm run worker` are all up
as in Phase 2.

## Test it — two collaborators, automatically

I've included `collab-test.mjs` that simulates **two users editing the same
file concurrently** and checks they converge + persist.

```bash
# in the server folder, with `npm run dev` running in another terminal:
npm install socket.io-client    # test-only dependency
node collab-test.mjs
```

Expected output (abridged):
```
Created file collab-....js ...
[alice] synced initial state: "// start\n"
[bob]   synced initial state: "// start\n"
-- both typing concurrently --
[alice] final: "ALICE_WAS_HERE // start\n BOB_WAS_HERE"
[bob]   final: "ALICE_WAS_HERE // start\n BOB_WAS_HERE"
Converged (identical): true
Both edits present: true
Persisted content in DB: "ALICE_WAS_HERE // start\n BOB_WAS_HERE"
DB matches live doc: true
```

If you see `Converged: true` and `DB matches live doc: true`, real-time
collaboration + persistence both work end to end.

## Socket events added this phase

| Direction | Event | Payload | Purpose |
|-----------|-------|---------|---------|
| client→server | `doc:join` | `{fileId}` | join a file's live session; get full state |
| client→server | `doc:update` | `{fileId, update}` | send a local edit (binary Yjs update) |
| client→server | `doc:awareness` | `{fileId, state}` | broadcast cursor/selection |
| client→server | `doc:leave` | `{fileId}` | leave the session |
| server→client | `doc:sync` | `{fileId, update}` | full initial document state |
| server→client | `doc:update` | `{fileId, update}` | someone else's edit |
| server→client | `doc:awareness` | `{fileId, userId, state}` | someone else's cursor |
| server→client | `doc:presence` | `{fileId, userId, joined}` | collaborator joined/left |

## Interview talking points

- **Why CRDTs over Operational Transform (OT)?** OT (what Google Docs
  historically used) needs a central server to transform and order every
  operation. CRDTs merge peer-to-peer with no central coordination and are
  simpler to reason about for a small team. Both solve the same problem;
  CRDTs trade a bit more memory for much less coordination logic.
- **Why binary updates, not sending the whole file?** Yjs updates are tiny
  diffs. Sending the full document on every keystroke wouldn't scale and
  would reintroduce race conditions.
- **Why debounced persistence?** A DB write per keystroke would crush Mongo
  and add latency. Debouncing + flush-on-empty gives durability cheaply. Be
  ready to discuss the tradeoff: a crash could lose the last ~2s of edits —
  acceptable here, and fixable with an append-only update log if needed.
- **Authentication:** sync rides the JWT-authenticated socket, and
  `doc:join` re-checks workspace membership — no unauthenticated document
  access.
- **Memory management:** the server frees a doc from memory when its last
  editor leaves, so idle files don't accumulate.
- **Awareness vs document state:** cursors/selections are *ephemeral* — never
  persisted, just relayed. Keeping them out of the CRDT keeps the persisted
  document clean.

## Next: Phase 4

The sandboxed code execution engine — running untrusted user code safely in
an isolated Docker container with a hard timeout and no network access.
```
