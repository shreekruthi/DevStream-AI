# Deployment Guide — getting a live URL for your resume

A live link in your resume header is worth a lot. Here's the exact path.
Total cost: free tiers throughout.

## Overview

| Piece | Host | Free? |
|-------|------|-------|
| Frontend (React) | Vercel | yes |
| Backend + workers | Render | yes |
| Redis | Render Key Value | yes |
| Database | MongoDB Atlas | yes |

You already have Atlas from local dev — reuse it.

---

## 1. Push to GitHub

```bash
cd devstream-ai
git init
git add .
git commit -m "DevStream AI"
# create a repo on github.com, then:
git remote add origin https://github.com/<you>/devstream-ai.git
git push -u origin main
```

Your `.gitignore` files already exclude `node_modules` and `.env`, so no
secrets get committed. Double-check `git status` shows no `.env` before pushing.

## 2. Backend on Render (Blueprint)

1. On Render, click **New → Blueprint**, connect your GitHub repo.
2. Render reads `render.yaml` and proposes the web service, both workers, and
   Redis. Approve it.
3. In the environment settings, fill the `sync: false` vars:
   - `MONGO_URI` — your Atlas connection string
   - `JWT_SECRET` — a long random string
   - `AI_API_KEY` — your LLM key (or leave blank for mock mode)
   - `CLIENT_ORIGIN` — you'll set this after step 3 (your Vercel URL)
4. Deploy. Note your API URL, e.g. `https://devstream-api.onrender.com`.

**Atlas access:** in Atlas → Network Access, make sure `0.0.0.0/0` is allowed
(Render's IPs are dynamic). You already did this locally.

## 3. Frontend on Vercel

1. On Vercel, **Add New → Project**, import the same repo.
2. Set the **Root Directory** to `client`.
3. Add an environment variable:
   - `VITE_API_URL` = your Render API URL (from step 2)
4. Deploy. Note your site URL, e.g. `https://devstream-ai.vercel.app`.

## 4. Connect the two

Go back to Render and set `CLIENT_ORIGIN` to your Vercel URL, then redeploy the
web service. This lets CORS and the Socket.io handshake accept your frontend.

## 5. Verify

Open your Vercel URL, register, create a workspace, and test Review + Run.
- Collaboration and AI review: fully working online.
- Code execution: shows mock output in the cloud (no Docker daemon on Render).
  That's expected — demo *real* execution locally with a screen recording.

## Put it on your resume

Header line:
```
DevStream AI — live: devstream-ai.vercel.app · code: github.com/<you>/devstream-ai
```

Pin the GitHub repo on your profile, and add a 60–90s screen recording (Loom or
a GitHub-hosted mp4) showing: two windows editing live, an AI review streaming
in, and the sandbox killing an infinite loop. That video is the single most
persuasive artifact you can attach.
