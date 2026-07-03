# DevStream AI — Phase 4: Sandboxed Code Execution Engine

This phase adds the **"Run Code"** capability: users execute their code and
see the output. The hard part isn't running code — it's running *untrusted*
code **safely**. This is the phase that most impresses security- and
systems-minded interviewers, because arbitrary code execution is a real,
dangerous problem and you're solving it the professional way.

## The threat, and the defense

The moment you run user-submitted code, someone can try:
- an **infinite loop** (`while(true){}`) to hang your server,
- a **fork bomb** to exhaust processes/CPU,
- **reading your server's files** or environment (secrets!),
- **network calls** to exfiltrate data or attack other systems.

The defense is **isolation via a throwaway Docker container** with hard
limits on every axis. Each run spins up a fresh container that is destroyed
immediately after. Every flag in `sandboxService.js` is a deliberate
security decision:

| Flag | Defends against |
|------|-----------------|
| `--network none` | data exfiltration, calling out |
| `--memory 128m` / `--memory-swap` | memory exhaustion |
| `--cpus 0.5` | CPU hogging |
| `--pids-limit 64` | fork bombs |
| `--read-only` + `--tmpfs /tmp` | writing to / tampering with the FS |
| `--user nobody` | running as root inside the container |
| `--cap-drop ALL` + `--security-opt no-new-privileges` | privilege escalation |
| `--rm` | state persisting between runs |
| host-side `timeout` (kills container after 8s) | infinite loops |

The code is written to a host temp dir and mounted **read-only** at
`/sandbox`. We never build a custom image or reuse a container — every run
is fresh and disposable.

**Graceful fallback:** if Docker isn't running, the engine uses a **mock**
executor that does NOT run the code (running untrusted code without a
sandbox is exactly what we avoid) — it returns a notice instead. So the
feature demos even without Docker, and degrades safely.

## Architecture — reuses your Phase 2 pattern

Code execution is slow and untrusted, so it flows through the **same async
worker pattern** as AI review: enqueue → separate worker → sandbox → publish
result to the user's socket. New pieces:

```
src/
├── models/Execution.js         # execution records + LANGUAGES config (JS, Python)
├── services/
│   ├── sandboxService.js       # the Docker sandbox (all the security flags)
│   ├── execQueue.js            # BullMQ exec queue
│   └── execEvents.js           # publishes exec events (shares the review channel)
├── controllers/execController.js
└── workers/execWorker.js       # THE exec worker (npm run exec-worker)
```

## Setup

Install the new deps (nothing new beyond what's already there for the
sandbox itself — it uses Node's built-in child_process). Just make sure deps
are installed:
```bash
cd server
npm install
```

**Docker images** — the first real run pulls these automatically, but you
can pre-pull them so your demo isn't waiting:
```bash
docker pull node:20-alpine
docker pull python:3.12-alpine
```

## Running Phase 4 — now FOUR processes

```bash
# Terminal 1: Redis (docker start devstream-redis)
# Terminal 2: npm run dev            (web server)
# Terminal 3: npm run worker         (AI review worker)
# Terminal 4: npm run exec-worker    (code execution worker)  <-- NEW
```

The exec worker prints on startup whether it found Docker:
```
[INFO] Docker detected — real sandboxed execution enabled
[INFO] Execution worker started, waiting for jobs...
```

## Test the isolation (the impressive part)

I've included `sandbox-test.mjs` that calls the sandbox directly and proves
the security properties. **Make sure Docker Desktop is running**, then:

```bash
node sandbox-test.mjs
```

It runs five cases. Expected results:
- **normal javascript / python** → `completed`, exit 0, prints output
- **code that throws** → `failed`, non-zero exit, error in stderr
- **infinite loop `while(true){}`** → `timeout` (killed after ~8s, doesn't
  hang) ← proves loop protection
- **network access** → blocked (`network blocked: ENETUNREACH`) ← proves
  isolation

Seeing the infinite loop get killed and the network call fail **is your
interview demo.** Record your screen doing it.

## Test through the full pipeline (PowerShell)

```powershell
$res = Invoke-RestMethod -Uri http://localhost:4000/api/auth/login -Method Post -ContentType "application/json" -Body '{"email":"ana@example.com","password":"supersecret1"}'
$token = $res.token; $H = @{ Authorization = "Bearer $token" }
$ws = (Invoke-RestMethod -Uri http://localhost:4000/api/workspaces -Headers $H).workspaces[0]._id

# make a runnable file
$body = @{ name="run.js"; language="javascript"; content="console.log('sum', 2+3)" } | ConvertTo-Json
$file = (Invoke-RestMethod -Uri "http://localhost:4000/api/workspaces/$ws/files" -Method Post -ContentType "application/json" -Headers $H -Body $body).file

# request a run — returns instantly
$run = Invoke-RestMethod -Uri "http://localhost:4000/api/workspaces/$ws/files/$($file._id)/run" -Method Post -ContentType "application/json" -Headers $H -Body '{}'
$run

# watch Terminal 4 (exec worker) pick it up, then fetch the result:
Invoke-RestMethod -Uri "http://localhost:4000/api/workspaces/$ws/executions/$($run.executionId)" -Headers $H | ConvertTo-Json -Depth 5
```
You should get `status: completed`, `stdout: "sum 5\n"`, `engine: docker`.

## New API endpoints

| Method | Route | Purpose |
|--------|-------|---------|
| POST | `/api/workspaces/:wid/files/:fid/run` | enqueue a run → `202 {executionId}` |
| GET  | `/api/workspaces/:wid/executions/:eid` | fetch one execution |
| GET  | `/api/workspaces/:wid/files/:fid/executions` | run history |

## New socket events

| Event | When |
|-------|------|
| `exec:running` | worker starts the run |
| `exec:completed` | run finished (any status) |
| `exec:failed` | job-level failure |

## Interview talking points (this phase = security credibility)

- **"How do you stop a `while(true)`?"** Host-side timeout kills the whole
  container after 8s; status comes back as `timeout`. The loop can't hang
  the server because it's in a separate container in a separate worker
  process.
- **"How do you stop data exfiltration?"** `--network none` — the container
  has no network interface at all. Demo it: the network test fails.
- **"Fork bomb?"** `--pids-limit` caps process count; `--memory`/`--cpus`
  cap resources.
- **"Could the code read your secrets?"** No — read-only root FS, runs as
  `nobody`, all capabilities dropped, only the code file is mounted (read
  only), and nothing from the host env is passed in.
- **"Why a separate worker + queue?"** Same reason as AI review: execution is
  slow and must not touch the web server's event loop. Bonus: you can run
  exec workers on dedicated, locked-down machines.
- **Honest limitation to volunteer:** containers share the host kernel, so
  for truly hostile multi-tenant workloads you'd add gVisor or Firecracker
  microVMs. Naming that tradeoff shows maturity.

## Next: Phase 5

The frontend — React + Monaco Editor wired to everything: live collaborative
editing you can SEE, the AI review sidebar, and the Run Code output panel.
This is where the whole project becomes visible and demoable in a browser.
```
