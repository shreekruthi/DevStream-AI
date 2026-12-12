# DevStream AI

**A real-time collaborative code IDE with an asynchronous AI reviewer and a sandboxed execution engine.**

Multiple developers edit the same file simultaneously (conflict-free), request
an AI "senior engineer" review that runs in the background and streams findings
back live, and execute their code safely inside isolated Docker containers —
all in one workspace, all over a single authenticated WebSocket.

<p align="center">
  <img src="docs/architecture.svg" alt="DevStream AI architecture" width="820">
</p>


---

## Why this project exists

Standard CRUD apps don't exercise the skills a backend/systems interview probes.
DevStream AI was built to demonstrate the hard parts on purpose:

- **Async work that must not block the server** — AI review and code execution
  each take seconds, so they're pushed onto a **Redis/BullMQ queue** and handled
  by **separate worker processes**; results return over WebSockets. The slow jobs run outside the web server process.
- **Real-time collaboration** — a **CRDT** (Yjs) merges concurrent edits with no
  central lock and no lost keystrokes.
- **Running untrusted code safely** — a locked-down **Docker sandbox** (no
  network, capped memory/CPU/PIDs, read-only FS, non-root, hard timeout).

## Features

- 🔐 JWT auth; workspaces with role-based membership (owner / editor / viewer)
- 👥 Live multi-user editing (Monaco + Yjs) with presence and debounced persistence
- 🤖 Async AI code review — flags correctness, performance, security & style issues
- ▶️ Sandboxed code execution (JavaScript & Python) with real isolation
- 🔌 One authenticated Socket.io connection carries sync, presence, and results

## Tech stack

| Layer | Tech |
|-------|------|
| Frontend | React, Vite, Monaco Editor, Yjs, Socket.io-client |
| Backend | Node.js, Express, Socket.io, Mongoose |
| Async | Redis, BullMQ (queues + pub/sub result bridge) |
| Data | MongoDB |
| Execution | Docker (per-run throwaway containers) |
| AI | LLM API with graceful mock-mode fallback |

## Architecture in one paragraph

The React client talks to an Express + Socket.io server over REST and one
authenticated WebSocket. When a user requests an **AI review** or a **code run**,
the server does *not* do the slow work inline — it writes a `queued` record,
drops a job on a **Redis** queue, and responds in milliseconds. A **separate
worker process** consumes the job (calls the LLM, or runs the code in a Docker
sandbox), writes the result to **MongoDB**, and publishes an event on a Redis
pub/sub channel. The server subscribes to that channel and relays the result to
the requesting user's socket room, so the UI updates live. Real-time editing
uses **Yjs**: edits are compact binary CRDT updates that the server applies to
an authoritative in-memory document and rebroadcasts, then flushes to MongoDB on
a debounce. This same pub/sub pattern is how you'd scale Socket.io horizontally.

## Repository layout

```
devstream-ai/
├── server/           # Express + Socket.io API, workers, sandbox
│   └── src/
│       ├── config/         # env, db, redis
│       ├── models/         # User, Workspace, File, Review, Execution
│       ├── controllers/    # auth, workspace, file, review, exec
│       ├── sockets/        # auth, rooms, presence, Yjs doc sync, result bridge
│       ├── services/       # queues, AI service, sandbox service, events
│       └── workers/        # reviewWorker.js, execWorker.js  (separate processes)
├── client/           # React + Vite SPA
│   └── src/
│       ├── pages/          # Login, Workspaces, Editor
│       ├── components/     # CollaborativeEditor, ReviewPanel, RunPanel
│       └── hooks/          # useSocket, SocketIOProvider (Yjs<->socket bridge)
└── docs/architecture.svg
```

## Running locally

**Prerequisites:** Node 22 LTS, Docker Desktop, and either local MongoDB or a free
MongoDB Atlas cluster.

```bash
# 1. Redis (via Docker)
docker run -d --name devstream-redis -p 6379:6379 redis:7

# 2. Backend
cd server
npm install
cp .env.example .env        # then set MONGO_URI + JWT_SECRET
npm run dev                 # web server        (terminal A)
npm run worker              # AI review worker   (terminal B)
npm run exec-worker         # code exec worker   (terminal C)

# 3. Frontend
cd ../client
npm install
npm run dev                 # http://localhost:5173  (terminal D)
```

Open http://localhost:5173, register, create a workspace, add a file, and try
**Review** and **▶ Run**. Open the same workspace in a second window to watch
live collaboration.

Leaving `AI_API_KEY` blank runs the reviewer in **mock mode** (heuristic scan) so
you can develop the full pipeline without an API key. Set it to use a real LLM.

## Deployment

- **Frontend → Vercel** (`client/vercel.json` included). Set `VITE_API_URL` to
  your API origin.
- **Backend + workers + Redis → Render** (`render.yaml` blueprint included).
- **Database → MongoDB Atlas.**

Note: cloud runtimes typically don't expose a Docker daemon, so the exec worker
falls back to mock mode in the cloud — real sandboxed execution is best shown in
the local demo / screen recording. Collaboration and AI review work fully online.

## Security notes (the sandbox)

Each code run spins up a throwaway container with: `--network none`,
`--memory 128m`, `--cpus 0.5`, `--pids-limit 64`, `--read-only` root FS with a
small tmpfs, `--user nobody`, `--cap-drop ALL`, `--security-opt
no-new-privileges`, and a host-side timeout that kills infinite loops. Every run
is destroyed afterward (`--rm`). Containers share the host kernel, so a
hardened multi-tenant deployment would add gVisor or Firecracker microVMs.

## What I'd build next

- Remote cursors/selection highlighting (Yjs awareness is already wired for it)
- RAG over team style guides so reviews check house rules
- An append-only Yjs update log for crash-proof persistence
- Email-based invitations with pending state (current invite adds existing users)

---

_Built as a systems-focused portfolio project. See `PHASE1`–`PHASE5` READMEs for
the phased build notes and per-layer interview talking points._
## Automated checks

Run `npm test` in `server/` for dependency-free unit tests. Run `npm ci && npm run build` in `client/` to verify the frontend build. The collaboration and sandbox scripts require their respective local services and are separate from the unit tests.

## Error and execution-output regression coverage

The backend unit suite verifies synchronous exceptions and rejected promises both
reach Express error middleware. Execution output is capped while each stream is
read: stdout and stderr each retain at most 64 KiB plus a truncation marker,
instead of buffering all output until the container exits. This bounds retained
output in the worker; it does not replace container resource limits.

Run `cd server && npm test`. These unit tests require no database, Redis, Docker
or API keys. CI also builds the frontend on Node 20 and 22; real Docker execution
and live collaboration still require the services described above.
