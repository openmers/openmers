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

/admin/assets/*
  Access-Control-Allow-Origin: *

/admin/app-frame*
  Content-Security-Policy: default-src 'none'; style-src 'self'; frame-src 'self'; frame-ancestors 'self'

/admin/app-view*
  Content-Security-Policy: sandbox allow-scripts allow-forms; default-src 'none'; script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; form-action 'none'; base-uri 'none'; frame-ancestors 'self'
HEADERS
# The storefront has an address of its own here, so it carries the frame for the shop's own small apps too.
frame=apps/storefront/dist-cloudflare/client/admin
rm -rf "$frame"
mkdir -p "$frame/assets"
cp apps/admin/dist/app-frame.html apps/admin/dist/app-view.html "$frame"
cat "$frame"/*.html | grep -o '/admin/assets/[^"]*' | sort -u | while read -r file; do
  cp "apps/admin/dist/${file#/admin/}" "$frame/assets/"
done
# As above, but the admin may show the storefront, so any page may be around it: the frame itself holds nothing.
cat >> "$frame/../_headers" <<'HEADERS'
/admin/assets/*
  Access-Control-Allow-Origin: *

/admin/app-frame*
  Content-Security-Policy: default-src 'none'; style-src 'self'; frame-src 'self'

/admin/app-view*
  Content-Security-Policy: sandbox allow-scripts allow-forms; default-src 'none'; script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; form-action 'none'; base-uri 'none'
HEADERS
