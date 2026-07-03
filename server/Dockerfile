# Backend container for Render / any Docker host.
# Note: the CODE EXECUTION sandbox needs access to a Docker daemon. On
# platforms without Docker-in-Docker, the exec worker automatically falls
# back to mock mode (see sandboxService.js). The web server + review worker
# run fine anywhere.

FROM node:20-alpine

WORKDIR /app

# Install deps first for better layer caching.
COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src

ENV NODE_ENV=production

# Default command runs the web server. The workers are separate services
# (see render.yaml) started with `npm run worker` / `npm run exec-worker`.
CMD ["node", "src/index.js"]
