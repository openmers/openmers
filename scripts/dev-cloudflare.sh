#!/bin/sh
# Runs both Workers (API + admin, storefront) in the local Workers runtime with one shared local D1.
# First: `pnpm build:cloudflare`. Secrets are created in apps/api/.dev.vars on the first run.
# API and admin: http://localhost:8787, storefront: http://localhost:8788
set -e
cd "$(dirname "$0")/.."
state=.wrangler/local
vars=apps/api/.dev.vars
if [ ! -f "$vars" ]; then
  (umask 077 && for name in OPENMERS_AUTH_SECRET OPENMERS_KEK; do
    echo "$name=$(node -p 'crypto.randomBytes(32).toString("base64url")')"
  done > "$vars")
fi
pnpm exec wrangler d1 migrations apply DB --local -c apps/api/wrangler.jsonc --persist-to "$state"
exec pnpm exec wrangler dev -c apps/storefront/dist-cloudflare/server/wrangler.json \
  -c apps/api/wrangler.jsonc --persist-to "$state" --port 8788
