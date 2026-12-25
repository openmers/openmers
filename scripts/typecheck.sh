#!/bin/sh
# Type check: every workspace package that has a tsconfig.json, four at a time.
# shortcut: storefront .astro files are
# not type-checked (astro check needs TypeScript 5/6), only its .ts sources.
for cfg in packages/*/tsconfig.json packages/modules/*/tsconfig.json apps/api/tsconfig.json apps/admin/tsconfig.json apps/storefront/tsconfig.json apps/app-store/tsconfig.json templates/tsconfig.json integration-tests/*/tsconfig.json; do
  [ -f "$cfg" ] || continue
  dir=$(dirname "$cfg")
  # Empty skeleton package: tsc reports a "no inputs" error.
  [ -n "$(find "$dir" \( -name "*.ts" -o -name "*.tsx" \) -not -path "*/node_modules/*" | head -1)" ] || continue
  echo "$cfg"
done | xargs -P 4 -I{} sh -c 'node_modules/.bin/tsc -p "{}" || { echo "tip hatası: {}"; exit 1; }'
