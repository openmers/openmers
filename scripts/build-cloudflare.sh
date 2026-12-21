#!/bin/sh
# Builds everything the Cloudflare target deploys: the API Worker with the admin SPA as its static
# assets, and the storefront Worker. OPENMERS_WRANGLER_CONFIG selects another storefront config.
set -e
cd "$(dirname "$0")/.."
pnpm --filter @openmers/admin-app build
pnpm --filter @openmers/api-app build:worker
pnpm --filter @openmers/storefront-app build:cloudflare
assets=apps/api/dist/assets
rm -rf "$assets"
mkdir -p "$assets"
cp -r apps/admin/dist "$assets/admin"
# SPA fallback file for unknown paths.
cp apps/admin/dist/index.html "$assets/index.html"
echo "/ /admin/ 302" > "$assets/_redirects"
# Same headers as the self-host admin shell (`platform/node/adminHeaders.ts`).
cat > "$assets/_headers" <<'HEADERS'
/*
  X-Frame-Options: SAMEORIGIN
  Content-Security-Policy: frame-ancestors 'self'
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
HEADERS
