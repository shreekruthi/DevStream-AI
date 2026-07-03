# DevStream AI — Phase 5: The Frontend (React + Monaco + Yjs)

This is where the whole project becomes **visible and demoable in a browser**.
A polished dark IDE where you log in, open a workspace, edit code with live
collaborators, run an AI review that streams findings into a sidebar, and
execute code in the sandbox with output shown in a console.

## What it looks like

A "terminal-blueprint" dark theme: ink-navy ground with a faint blueprint
grid, a warm **amber "signal"** accent reserved for live/running states, and
JetBrains Mono throughout. Three-pane IDE layout: file tree · editor+console
· AI review sidebar.

## The stack (and why)

- **Vite + React** — fast SPA tooling; deploys to Vercel trivially. Chosen
  over Next.js deliberately: this is a client-heavy realtime app with no need
  for server-side rendering, and SSR would only complicate the WebSocket/Yjs
  setup.
- **@monaco-editor/react** — Monaco is the editor that powers VS Code.
- **Yjs + y-monaco** — binds the editor to a CRDT so edits merge live.
- **socket.io-client** — one authenticated socket for everything.

## New structure

```
client/
├── index.html
├── vite.config.js         # proxies /api and /socket.io to :4000 in dev
├── package.json
└── src/
    ├── main.jsx
    ├── App.jsx            # router + protected routes
    ├── styles/global.css  # the design system / tokens
    ├── api/client.js      # typed fetch wrapper
    ├── context/AuthContext.jsx
    ├── hooks/
    │   ├── useSocket.js
    │   └── SocketIOProvider.js   # bridges Yjs <-> your socket protocol
    ├── components/
    │   ├── CollaborativeEditor.jsx  # Monaco bound to Yjs
    │   ├── ReviewPanel.jsx          # AI findings sidebar
    │   └── RunPanel.jsx             # sandbox output console
    └── pages/
        ├── LoginPage.jsx
        ├── WorkspacesPage.jsx
        └── EditorPage.jsx           # assembles everything + socket events
```

## Setup

```bash
cd client
npm install
npm run dev        # http://localhost:5173
```

That's it — no `.env` needed for local dev. Vite's proxy sends `/api` and the
socket to your backend on `:4000`, so make sure the backend is running:

```
Terminal 1: docker start devstream-redis
Terminal 2: (server) npm run dev
Terminal 3: (server) npm run worker
Terminal 4: (server) npm run exec-worker   # for Run to use real Docker
Terminal 5: (client) npm run dev
```

Then open **http://localhost:5173**.

## The full demo flow (this is your interview walkthrough)

1. **Register / sign in** at the polished auth screen.
2. **Create a workspace**, which drops you into the IDE.
3. **Create a file** (`+` in the Files pane), pick JavaScript or Python.
4. **Type some code.** The status bar shows `live · synced`.
5. **See live collaboration:** open the SAME workspace URL in a second browser
   window (or an incognito window signed in as another user you invited).
   Type in one — watch it appear in the other in real time. This is the
   "Google Docs for code" moment.
6. **Click Review.** The sidebar shows "Senior engineer is reviewing… (runs
   in a background worker)", then findings stream in with severity badges.
   The result arrives over the socket — no page refresh.
7. **Click ▶ Run.** The console shows "executing in isolated container…",
   then the real stdout/stderr from the Docker sandbox. Try an infinite loop
   to watch the timeout kick in.

## To see two users collaborating

The simplest demo: sign in, create a workspace, copy its URL
(`/w/<id>`). Open that URL in a second browser or incognito window signed in
as a second account you've added as a member (use the workspace's Add Member
API, or just sign in as the same user in two windows — edits still sync since
the doc room is per-file). Type in one, watch the other update.

## Building for production

```bash
npm run build      # outputs dist/
npm run preview    # serve the build locally to check it
```
For deployment, set `VITE_API_URL` to your deployed backend origin.

## Interview talking points

- **Optimistic local editing:** keystrokes apply to the local Monaco model
  instantly via Yjs, then sync outward — so typing never feels laggy even
  though it's networked.
- **One socket, many concerns:** presence, document sync, review results, and
  run results all ride a single JWT-authenticated Socket.io connection.
- **The result-over-socket pattern:** Review and Run both return `202` +
  an id immediately; the UI then updates when the `*:completed` socket event
  fires. The frontend never blocks or polls.
- **Custom Yjs provider:** rather than the off-the-shelf y-websocket server,
  `SocketIOProvider` speaks your own authenticated protocol — so document
  access respects workspace membership.

## Next: Phase 6

Production polish: a top-level README with the architecture diagram,
environment/deploy configs (Vercel + Render + MongoDB Atlas), and the resume
bullet points. The finish line.
```
