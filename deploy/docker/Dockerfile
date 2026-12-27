# syntax=docker/dockerfile:1
# Node + Litestream image: `docker build -f deploy/docker/Dockerfile -t openmers .`
FROM node:26-slim AS build
# Build tools for the better-sqlite3 install step; the runtime image does not need them.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /repo
COPY . .
# Node.js no longer comes with corepack: the same pnpm as everywhere, from npm.
RUN npm install --global "$(node -p 'require("./package.json").packageManager')"
RUN pnpm install --frozen-lockfile \
 && pnpm --filter @openmers/api-app --filter @openmers/storefront-app --filter @openmers/admin-app build \
 && node deploy/docker/runtime-deps.mjs /deps

FROM node:26-slim
COPY --from=litestream/litestream:0.5.21 /usr/local/bin/litestream /usr/local/bin/litestream
WORKDIR /app
# The ESM bundle needs `"type": "module"`; nothing else is required at runtime.
RUN printf '{"type":"module","private":true}\n' > /app/package.json
COPY --from=build /deps/node_modules ./node_modules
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
      && npm install --prefix /tmp/workerd --ignore-scripts --no-audit --no-fund "workerd@$WORKERD_VERSION" \
      && mkdir /opt/workerd \
      && cp /tmp/workerd/node_modules/@cloudflare/workerd-linux-*/bin/workerd /opt/workerd/ \
      && rm -rf /tmp/workerd /root/.npm; \
    fi
# Nothing installs packages in a running shop, and npm brings a hundred of its own.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /opt/yarn-*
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
