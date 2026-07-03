# DevStream AI — Phase 1: Backend Skeleton

This phase gives you a **runnable, testable backend**: authentication, the
`Users → Workspaces → Files` data model, REST APIs, and an authenticated
Socket.io layer with workspace rooms and presence. Everything after (the AI
pipeline, real-time collab, the sandbox) plugs into this foundation.

## What's in this phase

```
server/
├── package.json
├── .env.example
└── src/
    ├── index.js              # entry: DB + HTTP + sockets + graceful shutdown
    ├── app.js                # Express app assembly
    ├── config/
    │   ├── env.js            # validated env vars (fails fast if missing)
    │   └── db.js             # MongoDB connection
    ├── models/
    │   ├── User.js           # bcrypt password hashing, safe JSON
    │   ├── Workspace.js      # owner + members[], role-based access
    │   ├── File.js           # belongs to a workspace, indexed
    │   └── Review.js         # AI review records (used in Phase 2)
    ├── middleware/
    │   ├── auth.js           # JWT Bearer auth for REST
    │   ├── validate.js       # Zod body validation
    │   └── error.js          # central error handling + 404
    ├── controllers/          # auth, workspace, file logic
    ├── routes/               # REST route wiring
    ├── sockets/
    │   ├── index.js          # connection, rooms, presence
    │   ├── socketAuth.js     # JWT auth at the handshake
    │   └── rooms.js          # room-name conventions
    └── utils/                # jwt, http helpers, logger
```

## Prerequisites — install these on your machine

You need three things running locally. On Windows, WSL2 (Ubuntu) is the
smoothest path; on macOS use Homebrew.

### 1. Node.js 18+ (you likely have this)
Check: `node --version`

### 2. MongoDB
**Option A — local install (macOS):**
```bash
brew tap mongodb/brew
brew install mongodb-community
brew services start mongodb-community
```
**Option B — local install (Ubuntu/WSL2):** follow MongoDB's official apt
instructions, then `sudo systemctl start mongod`.

**Option C — no install, use the cloud (recommended, easiest):**
Create a free cluster at MongoDB Atlas, get the connection string, and put it
in `.env` as `MONGO_URI`. This also doubles as your deployment DB later.

### 3. Redis — NOT needed for Phase 1
You'll install it in Phase 2. Ignore the Redis vars for now.

## Setup steps

```bash
cd server
npm install
cp .env.example .env
```

Now edit `.env` and set at minimum:
- `MONGO_URI` — your local or Atlas connection string
- `JWT_SECRET` — any long random string (e.g. run
  `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`)

## Run it

```bash
npm run dev      # starts the server with auto-reload on http://localhost:4000
```

You should see:
```
[...] [INFO] MongoDB connected
[...] [INFO] Socket.io initialised
[...] [INFO] Server listening on http://localhost:4000
```

## Verify it works (copy-paste these)

```bash
# health check
curl http://localhost:4000/health

# register a user (save the token from the response)
curl -X POST http://localhost:4000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Ana","email":"ana@example.com","password":"supersecret1"}'

# log in
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"ana@example.com","password":"supersecret1"}'

# create a workspace (replace TOKEN)
curl -X POST http://localhost:4000/api/workspaces \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer TOKEN" \
  -d '{"name":"My First Workspace"}'

# list your workspaces
curl http://localhost:4000/api/workspaces \
  -H "Authorization: Bearer TOKEN"

# create a file in the workspace (replace WORKSPACE_ID and TOKEN)
curl -X POST http://localhost:4000/api/workspaces/WORKSPACE_ID/files \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer TOKEN" \
  -d '{"name":"index.js","language":"javascript","content":"console.log(1)"}'
```

## API reference (Phase 1)

| Method | Route | Auth | Purpose |
|--------|-------|------|---------|
| GET  | `/health` | no | health check |
| POST | `/api/auth/register` | no | create account, returns `{user, token}` |
| POST | `/api/auth/login` | no | log in, returns `{user, token}` |
| GET  | `/api/auth/me` | yes | current user |
| POST | `/api/workspaces` | yes | create workspace |
| GET  | `/api/workspaces` | yes | list my workspaces |
| GET  | `/api/workspaces/:id` | yes | get one workspace (members populated) |
| POST | `/api/workspaces/:id/members` | yes | owner adds a member by email |
| GET  | `/api/workspaces/:wid/files` | yes | list files |
| POST | `/api/workspaces/:wid/files` | yes | create file |
| GET  | `/api/workspaces/:wid/files/:fid` | yes | get file |
| PUT  | `/api/workspaces/:wid/files/:fid` | yes | update file content |

## Socket.io events (Phase 1)

Connect with the JWT in the handshake:
```js
const socket = io('http://localhost:4000', { auth: { token: '<JWT>' } });
```

| Event (client → server) | Payload | Purpose |
|-------------------------|---------|---------|
| `workspace:join` | `workspaceId`, ack | join a workspace room (access checked) |
| `workspace:leave` | `workspaceId`, ack | leave the room |

| Event (server → client) | Payload | Purpose |
|-------------------------|---------|---------|
| `presence:join` | `{userId, email}` | a collaborator joined |
| `presence:leave` | `{userId}` | a collaborator left |

## Interview talking points for Phase 1

- **Access control in one place.** Every REST handler and the socket join
  both funnel through a membership check, so authorization logic can't drift.
- **Auth at the handshake, not per-message.** Unauthenticated sockets are
  rejected before they consume any room resources.
- **Indexing decisions are deliberate.** `File` is indexed on `workspace`
  (the hot read path), and there's a compound unique index on
  `(workspace, name)`. Be ready to explain why these matter at scale.
- **Fail fast.** Missing env vars and DB-down states throw at boot instead of
  surfacing as confusing runtime errors mid-demo.

## Next: Phase 2

The async AI review pipeline — Redis + BullMQ, a separate worker process,
and pushing results back over the sockets you just built. This is your #1
interview story.
```
