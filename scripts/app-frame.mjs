// Cloudflare serves both sites' files itself, so the policies that shut in the shop's own small apps are written
// into `_headers` here; on Node they are in `apps/api/src/platform/node/adminHeaders.ts`.
//   node scripts/app-frame.mjs admin  → the frame their pages are shown in
//   node scripts/app-frame.mjs shop   → the worker their views run in
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { basename, join } from "node:path"
import { pathToFileURL } from "node:url"

const root = join(import.meta.dirname, "..")

/** Origins the shop's images may come from, as written in the wrangler configs. */
export const imageOrigins = (configs) => [
  ...new Set(
    configs.flatMap((text) =>
      [
        ...text.matchAll(
          /"OPENMERS_(?:MEDIA_URL|PUBLIC_URL|ADMIN_ORIGIN|API_ORIGIN)":\s*"(https?:\/\/[^"/]+)/g,
        ),
      ].map((match) => match[1]),
    ),
  ),
]

export const workerHeaders = `/_astro/app.worker*
  Content-Security-Policy: default-src 'none'; script-src 'self'
`

export const frameHeaders = (images) => `/admin/assets/*
  Access-Control-Allow-Origin: *
  Cache-Control: public, max-age=31536000, immutable

/admin/app-frame*
  Cache-Control: public, max-age=600
  Content-Security-Policy: default-src 'none'; style-src 'self'; font-src 'self'; frame-src 'self'; frame-ancestors 'self'

/admin/app-view*
  Cache-Control: public, max-age=600
  Content-Security-Policy: ${[
    "sandbox allow-scripts allow-forms",
    "default-src 'none'",
    "script-src 'self' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    ["img-src 'self' data: blob:", ...images].join(" "),
    "font-src 'self' data:",
    "form-action 'none'",
    "base-uri 'none'",
    "frame-ancestors 'self'",
  ].join("; ")}
`

function main(target) {
  const name = basename(process.env.OPENMERS_WRANGLER_CONFIG ?? "wrangler.jsonc")
  const configs = ["apps/api", "apps/storefront"]
    .map((app) => join(root, app, name))
    .filter((file) => existsSync(file))
    .map((file) => readFileSync(file, "utf8"))
  const images = imageOrigins(configs)
  if (target === "admin") {
    const shell = `/*
  X-Frame-Options: SAMEORIGIN
  Content-Security-Policy: frame-ancestors 'self'
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin

`
    const headers = shell + frameHeaders(images)
    writeFileSync(join(root, "apps/api/dist/assets/_headers"), headers)
    return
  }
  const file = join(root, "apps/storefront/dist-cloudflare/client/_headers")
  const before = existsSync(file) ? readFileSync(file, "utf8").split("/_astro/app.worker*")[0] : ""
  writeFileSync(file, before + workerHeaders)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main(process.argv[2])
