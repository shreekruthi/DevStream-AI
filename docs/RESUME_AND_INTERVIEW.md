# Resume Bullets & Interview Prep

## Resume bullets (pick 3–4)

Strong bullets lead with the engineering decision and quantify the effect.
Adjust numbers to what you actually observe when you run it.

- Built a real-time collaborative code IDE (MERN + Socket.io) where multiple
  users edit the same file simultaneously, using **Yjs CRDTs** to merge
  concurrent edits conflict-free with zero lost keystrokes.
- Designed an **asynchronous AI code-review pipeline** with **Redis + BullMQ**
  and dedicated **worker processes**, decoupling 10–30s LLM calls from the
  request path so the server stays responsive under load; results stream back
  to users over WebSockets.
- Engineered a **sandboxed code-execution engine** running untrusted code in
  isolated **Docker** containers (no network, capped memory/CPU/PIDs, read-only
  FS, non-root, hard timeout) — defeating infinite loops, fork bombs, and data
  exfiltration.
- Architected a horizontally-scalable multi-process system (web server + review
  worker + exec worker) coordinated through **Redis pub/sub**, mirroring the
  pattern used to scale Socket.io across instances.
- Implemented JWT auth with workspace-level RBAC enforced consistently across
  REST and WebSocket layers; modeled Users → Workspaces → Files in MongoDB with
  deliberate indexing on hot read paths.

## The 60-second pitch (memorize this)

> "DevStream AI is a collaborative code IDE — think Google Docs for code, with
> an AI reviewer and a safe run button. The interesting engineering is in three
> places. First, editing: I used Yjs CRDTs so two people typing at once never
> lose work, no central lock. Second, the AI review and code execution both take
> several seconds, so instead of blocking the server I push them onto a Redis
> queue and handle them in separate worker processes, then stream the result
> back over WebSockets — the web server's event loop never stalls. Third,
> running untrusted code: each run happens in a throwaway Docker container with
> no network, capped resources, and a hard timeout, so an infinite loop or a
> data-exfiltration attempt just fails safely."

## Questions you WILL get, with answers

**Q: Why a queue instead of just `async/await` the LLM call?**
Even awaited, the work runs on the same event loop and competes for CPU and GC.
A 30-second call would degrade every other request and risk dropping WebSocket
heartbeats. A queue + separate worker isolates the heavy work entirely and lets
me scale workers independently of web servers.

**Q: How does the result get from the worker back to the user?**
The worker and web server are different processes, so the worker can't call
`io.emit` directly. It publishes to a Redis pub/sub channel; the web server
subscribes and relays to the requesting user's socket room. That's the same
mechanism the official socket.io-redis adapter uses to scale across instances.

**Q: What's a CRDT and why use one?**
A Conflict-free Replicated Data Type merges concurrent edits deterministically
with no central coordinator and no lost updates. The alternative, last-write-
wins, silently drops one person's edit. Operational Transform also works but
needs the server to order and transform every op; CRDTs trade a little memory
for much less coordination logic.

**Q: How do you stop malicious code?**
Isolation, not detection. The container has `--network none` (can't exfiltrate),
capped memory/CPU and a PID limit (no fork bombs), a read-only root filesystem,
runs as `nobody` with all capabilities dropped, and a host-side timeout kills
infinite loops. Every container is destroyed after one run.

**Q: What breaks at scale / what would you improve?**
Persistence is debounced, so a crash could lose ~2s of edits — I'd add an
append-only Yjs update log for durability. Containers share the host kernel, so
for hostile multi-tenant workloads I'd move to gVisor or Firecracker microVMs.
And I'd add backpressure/rate-limits on the queues so a burst of reviews can't
starve execution.

**Q: How is authorization handled?**
Every REST handler and the socket `join` both funnel through the same workspace-
membership check, so auth logic can't drift between layers. Sockets authenticate
once at the handshake via JWT, so every later event is already trusted.

## Honesty notes (say these if asked — they build credibility)

- The AI reviewer *flags* issues for the developer; the "mock mode" is a
  heuristic scan I built so the pipeline works without an API key.
- Real Docker execution runs locally; cloud hosts without a Docker daemon fall
  back to mock output — I demo the real sandbox with a screen recording.
- Invitations add existing users by email; a full email-invite flow with pending
  state is a planned enhancement.

Naming limits like these signals engineering maturity — interviewers trust
candidates who know exactly where the edges of their system are.
