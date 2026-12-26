import { readFileSync } from "node:fs"
import node from "@astrojs/node"
import react from "@astrojs/react"
import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "astro/config"

// Server-rendered storefront; no client JavaScript is needed to browse. The API's Node entry mounts
// this handler in the same process (`07-isletme/01-self-host`), so middleware mode is used: the
// standalone adapter would start a second listener on import.
const { baseLocale, locales } = JSON.parse(
  readFileSync(new URL("./project.inlang/settings.json", import.meta.url), "utf8"),
)

export default defineConfig({
  output: "server",
  adapter: node({ mode: "middleware" }),
  server: { port: 4321 },
  // Each shop picks its own languages and default, so `middleware.ts` does the routing.
  i18n: { locales, defaultLocale: baseLocale, routing: "manual" },
  // Behind a proxy Astro's own origin check compares against the wrong URL; middleware.ts does it.
  security: { checkOrigin: false },
  // shadcn/ui components: drawn on the server, in the browser only with a `client:` directive.
  integrations: [react()],
  vite: { plugins: [tailwindcss()] },
})
