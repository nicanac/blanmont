# syntax=docker/dockerfile:1
# Next.js (output: "standalone") -> node server on :3000, health at /api/health.
# Dokploy builds this file; Traefik routes port 3000.
# Public build-time vars (NEXT_PUBLIC_*) are passed via Docker buildArgs; runtime secrets
# (FIREBASE_SERVICE_ACCOUNT_KEY, VAPID_PRIVATE_KEY, CRON_SECRET, ...) are injected by Dokploy env.
# Each release bumps "version" in package.json, which used to invalidate the npm ci layer (and store a new copy of
# node_modules) on every deploy. This stage drops it, so npm ci reruns only when the dependencies change.
FROM node:24-bookworm-slim AS manifest
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN node -e "const fs=require('fs');for(const f of ['package.json','package-lock.json']){const j=JSON.parse(fs.readFileSync(f,'utf8'));delete j.version;if(j.packages&&j.packages[''])delete j.packages[''].version;fs.writeFileSync(f,JSON.stringify(j,null,2))}"

FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY --from=manifest /app/ ./
RUN npm ci --no-audit --no-fund

FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
    NODE_OPTIONS=--max-old-space-size=5120

ARG NEXT_PUBLIC_SITE_URL=https://blanmont.nicode.eu
ARG NEXT_PUBLIC_PWA_ENABLED=1
ARG NEXT_PUBLIC_FEEDBACK_ENABLED
ARG NEXT_PUBLIC_VAPID_PUBLIC_KEY
ARG NEXT_PUBLIC_FIREBASE_API_KEY
ARG NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
ARG NEXT_PUBLIC_FIREBASE_DATABASE_URL
ARG NEXT_PUBLIC_FIREBASE_PROJECT_ID
ARG NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
ARG NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
ARG NEXT_PUBLIC_FIREBASE_APP_ID
ARG NEXT_PUBLIC_SENTRY_DSN
ARG BUILD_COMMIT_SHA
ARG SOURCE_COMMIT

ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_PWA_ENABLED=$NEXT_PUBLIC_PWA_ENABLED \
    NEXT_PUBLIC_FEEDBACK_ENABLED=$NEXT_PUBLIC_FEEDBACK_ENABLED \
    NEXT_PUBLIC_VAPID_PUBLIC_KEY=$NEXT_PUBLIC_VAPID_PUBLIC_KEY \
    NEXT_PUBLIC_FIREBASE_API_KEY=$NEXT_PUBLIC_FIREBASE_API_KEY \
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=$NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN \
    NEXT_PUBLIC_FIREBASE_DATABASE_URL=$NEXT_PUBLIC_FIREBASE_DATABASE_URL \
    NEXT_PUBLIC_FIREBASE_PROJECT_ID=$NEXT_PUBLIC_FIREBASE_PROJECT_ID \
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=$NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET \
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=$NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID \
    NEXT_PUBLIC_FIREBASE_APP_ID=$NEXT_PUBLIC_FIREBASE_APP_ID \
    NEXT_PUBLIC_SENTRY_DSN=$NEXT_PUBLIC_SENTRY_DSN \
    BUILD_COMMIT_SHA=$BUILD_COMMIT_SHA \
    SOURCE_COMMIT=$SOURCE_COMMIT

COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Mount FIREBASE_SERVICE_ACCOUNT_KEY_B64 via BuildKit secret when building on Dokploy so ISR
# pages prerender with real club data without baking credentials into any image layer.
# NEXT_SERVER_ACTIONS_ENCRYPTION_KEY (same mechanism) pins the salt of every Server Action id.
# Without it each build draws a new random key (this image starts with an empty .next/cache), so
# every deploy renames every action and a tab opened before it fails with "Server Action ... was
# not found on the server" (docs/pwa.md). Generate once: openssl rand -base64 32
RUN --mount=type=secret,id=FIREBASE_SERVICE_ACCOUNT_KEY_B64,required=false \
    --mount=type=secret,id=NEXT_SERVER_ACTIONS_ENCRYPTION_KEY,required=false \
  if [ -f /run/secrets/FIREBASE_SERVICE_ACCOUNT_KEY_B64 ]; then \
    export FIREBASE_SERVICE_ACCOUNT_KEY_B64="$(cat /run/secrets/FIREBASE_SERVICE_ACCOUNT_KEY_B64)"; \
  fi && \
  if [ -f /run/secrets/NEXT_SERVER_ACTIONS_ENCRYPTION_KEY ]; then \
    export NEXT_SERVER_ACTIONS_ENCRYPTION_KEY="$(cat /run/secrets/NEXT_SERVER_ACTIONS_ENCRYPTION_KEY)"; \
  fi && npm run build

FROM node:24-bookworm-slim AS run
WORKDIR /app
ARG BUILD_COMMIT_SHA
ARG SOURCE_COMMIT
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    BUILD_COMMIT_SHA=$BUILD_COMMIT_SHA \
    SOURCE_COMMIT=$SOURCE_COMMIT

COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "server.js"]
