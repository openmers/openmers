// Cloudflare serves both sites' files itself, so the policy of the frame that shows the shop's own small
// apps is written into `_headers` here; on Node it is `apps/api/src/platform/node/adminHeaders.ts`.
//   node scripts/app-frame.mjs admin  → headers of the admin files
//   node scripts/app-frame.mjs shop   → the frame's files and headers for the storefront's own address
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { basename, join } from "node:path"
import { pathToFileURL } from "node:url"

const root = join(import.meta.dirname, "..")
const admin = join(root, "apps/admin/dist")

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

/** `inside`: who may show the frame. */
export const frameHeaders = (images, inside) => `/admin/assets/*
  Access-Control-Allow-Origin: *
  Cache-Control: public, max-age=31536000, immutable

/admin/app-frame*
  Cache-Control: public, max-age=600
  Content-Security-Policy: default-src 'none'; style-src 'self'; font-src 'self'; frame-src 'self'${inside}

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
    `base-uri 'none'${inside}`,
  ].join("; ")}
`

/** Every built file the pages in `html` load, now or later: libraries come only when an app asks. */
export function filesOf(html, read) {
  const found = new Set()
  const add = (text) => {
    for (const [name] of text.matchAll(/[\w.-]+\.(?:js|css)\b/g)) {
      if (found.has(name)) continue
      const next = read(name)
      if (next === null) continue
      found.add(name)
      add(next)
    }
  }
  add(html)
  return [...found]
}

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
    const headers = shell + frameHeaders(images, "; frame-ancestors 'self'")
    writeFileSync(join(root, "apps/api/dist/assets/_headers"), headers)
    return
  }
  const client = join(root, "apps/storefront/dist-cloudflare/client")
  // without the admin's own frame: visitors only see the one in the look of the shop
  const pages = ["app-frame-shop.html", "app-view-shop.html"]
  if (!pages.every((page) => existsSync(join(admin, page)))) {
    console.warn("The admin is not built: the storefront will not show the shop's own small apps.")
    return
  }
  const frame = join(client, "admin")
  rmSync(frame, { recursive: true, force: true })
  mkdirSync(join(frame, "assets"), { recursive: true })
  for (const page of pages) cpSync(join(admin, page), join(frame, page))
  const html = pages.map((page) => readFileSync(join(admin, page), "utf8")).join("\n")
  const read = (file) => {
    const path = join(admin, "assets", file)
    return existsSync(path) ? readFileSync(path, "utf8") : null
  }
  for (const file of filesOf(html, read)) {
    cpSync(join(admin, "assets", file), join(frame, "assets", file))
  }
  // The admin may show the storefront, so any page may be around it: the frame itself holds nothing.
  const file = join(client, "_headers")
  const before = existsSync(file) ? readFileSync(file, "utf8").split("/admin/assets/*")[0] : ""
  writeFileSync(file, before + frameHeaders(images, ""))
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main(process.argv[2])
