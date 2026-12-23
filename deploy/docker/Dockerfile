# syntax=docker/dockerfile:1
# Node + Litestream image: `docker build -f deploy/docker/Dockerfile -t openmers .`
FROM node:22-slim AS build
# Build tools for the better-sqlite3 install step; the runtime image does not need them.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ \
 && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile \
 && pnpm --filter @openmers/api-app --filter @openmers/storefront-app --filter @openmers/admin-app build

# The server bundles leave these packages out; the runtime image installs them in the versions the apps
# ask for. better-sqlite3 ships prebuilt binaries for linux; no compiler needed.
FROM node:22-slim AS deps
WORKDIR /deps
COPY apps/api/package.json api.json
COPY apps/storefront/package.json storefront.json
RUN node -e ' \
      const all = { ...require("./storefront.json").dependencies, ...require("./api.json").dependencies }; \
      const kept = ["better-sqlite3", "@hono/node-server", "hono", "undici", "zod", "markdown-it"]; \
      const dependencies = Object.fromEntries(kept.map((name) => [name, all[name]])); \
      require("fs").writeFileSync("package.json", JSON.stringify({ private: true, dependencies }))' \
 && npm install --omit=dev --ignore-scripts --no-audit --no-fund

FROM node:22-slim
COPY --from=litestream/litestream:0.3 /usr/local/bin/litestream /usr/local/bin/litestream
WORKDIR /app
# The ESM bundle needs `"type": "module"`; nothing else is required at runtime.
RUN printf '{"type":"module","private":true}\n' > /app/package.json
COPY --from=deps /deps/node_modules ./node_modules
COPY --from=build /repo/apps/api/dist ./dist
COPY --from=build /repo/apps/storefront/dist ./storefront
COPY --from=build /repo/apps/admin/dist ./admin
COPY --from=build /repo/packages/db/migrations ./migrations
COPY deploy/docker/litestream.yml /etc/litestream.yml
COPY deploy/docker/entrypoint.sh /entrypoint.sh
# Runs the small apps the assistant writes, behind a wall of its own; only in the image docker-compose.apps.yml builds.
ARG APPS=
ARG WORKERD_VERSION=1.20261217.1
RUN if [ -n "$APPS" ]; then \
      apt-get update \
      && apt-get install -y --no-install-recommends bubblewrap \
      && rm -rf /var/lib/apt/lists/* \
      && npm install --prefix /tmp/workerd --no-audit --no-fund "workerd@$WORKERD_VERSION" \
      && mkdir /opt/workerd \
      && cp /tmp/workerd/node_modules/@cloudflare/workerd-linux-*/bin/workerd /opt/workerd/ \
      && rm -rf /tmp/workerd /root/.npm; \
    fi
RUN chmod +x /entrypoint.sh && mkdir -p /data /data/uploads
ENV NODE_ENV=production \
    OPENMERS_DB=/data/openmers.sqlite \
    OPENMERS_MIGRATIONS_DIR=/app/migrations \
    OPENMERS_STORAGE_DIR=/data/uploads \
    OPENMERS_ADMIN_DIR=/app/admin \
    OPENMERS_STOREFRONT_DIR=/app/storefront \
    OPENMERS_API_ORIGIN=http://127.0.0.1:3000 \
    PORT=3000
VOLUME /data
EXPOSE 3000
ENTRYPOINT ["/entrypoint.sh"]
