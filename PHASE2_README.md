# DevStream AI — Phase 2: Asynchronous AI Review Pipeline

This is the **centerpiece** of the project and your strongest interview
story. It adds a Redis-backed job queue, a **separate worker process** that
runs the AI review, and delivery of results back to the user over the
WebSockets from Phase 1 — without ever blocking the web server.

## The architecture (memorise this diagram)

```
  Browser                Web Server (Express + Socket.io)         Redis            Worker Process
     │                              │                              │                     │
     │  POST .../review             │                              │                     │
     ├─────────────────────────────>│                              │                     │
     │                              │ 1. create Review (queued)    │                     │
     │                              │ 2. enqueueReview() ──────────>│  (job on queue)    │
     │   202 { reviewId }           │                              │                     │
     │<─────────────────────────────┤                              │                     │
     │                              │                              │ 3. job pulled ─────>│
     │                              │                              │                     │ 4. runReview()
     │                              │                              │                     │    (10-30s AI call)
     │                              │                              │ 5. publish event <──┤
     │                              │  subscribe (reviewBridge)    │                     │
     │                              │<─────────────────────────────┤                     │
     │  socket: review:completed    │                              │                     │
     │<═════════════════════════════┤ 6. emit to user's room       │                     │
     │  (UI updates live)           │                              │                     │
```

**The one sentence that wins the interview:** "The API never calls the LLM.
It enqueues a job and returns in milliseconds; a separate worker process
does the slow analysis and pushes the result back over WebSockets — so a
30-second AI call can never block the server's event loop or other users."

## New files in this phase

```
src/
├── config/redis.js              # Redis connection (BullMQ-safe settings)
├── services/
│   ├── reviewQueue.js           # BullMQ queue + enqueueReview()
│   ├── reviewPrompt.js          # system prompt + rubric + JSON contract
│   ├── aiService.js             # real LLM call + MOCK mode + JSON parsing
│   └── reviewEvents.js          # worker→server bridge (Redis publisher)
├── controllers/reviewController.js  # request review, get review, history
├── sockets/reviewBridge.js      # server subscriber → emits to user rooms
└── workers/reviewWorker.js      # THE worker process (npm run worker)
```

## Prerequisite: Redis via Docker

You have Docker Desktop — this is the cleanest way. Make sure Docker Desktop
is running, then in any terminal:

```bash
docker run -d --name devstream-redis -p 6379:6379 redis:7
```

That's it. Verify it's up:
```bash
docker exec -it devstream-redis redis-cli ping
# should print: PONG
```

To stop/start later:
```bash
docker stop devstream-redis
docker start devstream-redis
```

Your `.env` already has `REDIS_HOST=127.0.0.1` and `REDIS_PORT=6379`, which
matches this. No `.env` change needed. Leave `AI_API_KEY` blank to run in
**mock mode** (recommended first).

## Running Phase 2 — you now need THREE terminals

All three run from the `server` folder. This three-process setup *is* the
architecture; seeing them as separate windows makes the decoupling obvious.

```bash
# Terminal 1 — Redis (already running via Docker, nothing to do)

# Terminal 2 — the web server
npm run dev

# Terminal 3 — the worker (NEW)
npm run worker
```

Terminal 3 should print:
```
[...] [INFO] MongoDB connected
[...] [INFO] Review worker started, waiting for jobs...
```

## Test it end to end (PowerShell)

Use the token from your Phase 1 login. You need a workspace with a file that
has some content. Full sequence:

```powershell
# (re)login to get a fresh token
$res = Invoke-RestMethod -Uri http://localhost:4000/api/auth/login -Method Post -ContentType "application/json" -Body '{"email":"ana@example.com","password":"supersecret1"}'
$token = $res.token
$H = @{ Authorization = "Bearer $token" }

# get your workspace id
$ws = (Invoke-RestMethod -Uri http://localhost:4000/api/workspaces -Headers $H).workspaces[0]._id

# create a file with deliberately smelly code
$body = @{ name="bad.js"; language="javascript"; content="const apiKey = `"sk-secret123`";`nfor(let i=0;i<n;i++)`n  for(let j=0;j<n;j++)`nif(a==b) console.log(x);" } | ConvertTo-Json
$file = (Invoke-RestMethod -Uri "http://localhost:4000/api/workspaces/$ws/files" -Method Post -ContentType "application/json" -Headers $H -Body $body).file

# REQUEST A REVIEW — returns instantly with a reviewId
$rev = Invoke-RestMethod -Uri "http://localhost:4000/api/workspaces/$ws/files/$($file._id)/review" -Method Post -Headers $H
$rev   # status: queued

# watch Terminal 3 — the worker picks up the job and logs completion

# a moment later, fetch the completed review
Invoke-RestMethod -Uri "http://localhost:4000/api/workspaces/$ws/reviews/$($rev.reviewId)" -Headers $H | ConvertTo-Json -Depth 5
```

You should see the review come back with `status: completed` and a
`findings` array flagging the hardcoded secret, the nested loop, etc. And in
Terminal 3 you'll see the worker log the job — **proof the work happened in
a separate process.**

## Seeing the live socket event (optional but impressive for demos)

The REST `GET` above is a poll fallback. The real magic is the live
`review:completed` socket push. A tiny test client:

```js
// save as socket-test.mjs in server/, run: node socket-test.mjs <TOKEN>
import { io } from 'socket.io-client'; // npm i socket.io-client
const socket = io('http://localhost:4000', { auth: { token: process.argv[2] } });
socket.on('connect', () => console.log('connected'));
socket.on('review:processing', (e) => console.log('PROCESSING', e.reviewId));
socket.on('review:completed', (e) => console.log('COMPLETED', e.review.summary));
```
Keep it running, trigger a review via the POST above, and watch the events
arrive live.

## New API endpoints

| Method | Route | Purpose |
|--------|-------|---------|
| POST | `/api/workspaces/:wid/files/:fid/review` | enqueue a review → `202 {reviewId}` |
| GET  | `/api/workspaces/:wid/reviews/:reviewId` | fetch one review (poll fallback) |
| GET  | `/api/workspaces/:wid/files/:fid/reviews` | review history for a file |

## New socket events (server → client)

| Event | When | Payload |
|-------|------|---------|
| `review:processing` | worker starts the job | `{reviewId, fileId, ...}` |
| `review:completed` | review done | `{reviewId, review, ...}` |
| `review:failed` | all retries exhausted | `{reviewId, error, ...}` |

## Switching from mock to REAL AI (when you're ready)

1. Get an Anthropic API key.
2. In `.env` set `AI_API_KEY=sk-ant-...` (and optionally `AI_MODEL`).
3. Restart the worker (`npm run worker`). That's the only change — the
   controller, queue, sockets, and bridge are all identical. The clean seam
   in `aiService.js` is what makes this a one-line switch.

## Interview talking points (this phase carries the whole project)

- **Why a queue at all?** Blocking the Node event loop on a 30s LLM call
  would stall every other request and drop WebSocket heartbeats. The queue
  moves that work off the request path.
- **Why a separate process, not just async/await?** `await` still runs on
  the same event loop and competes for CPU/GC. A separate worker process
  isolates the heavy work entirely and lets you scale workers independently
  of web servers.
- **How do results get back across processes?** Redis pub/sub bridge: the
  worker publishes, the server subscribes and emits to the user's socket
  room. Same pattern as the official socket.io-redis adapter — mention that.
- **Reliability:** jobs retry 3× with exponential backoff; only after all
  attempts fail does the review go to `failed` and notify the user.
- **Scaling:** `concurrency: 3` per worker, and you can launch N workers.
  Throughput scales horizontally with no code changes.
- **Idempotency:** `jobId = reviewId` means a duplicate enqueue can't create
  two jobs for the same review.

## Next: Phase 3

Real-time collaborative editing with Yjs — multiple users typing in the same
file simultaneously, synced conflict-free over WebSockets.
```
