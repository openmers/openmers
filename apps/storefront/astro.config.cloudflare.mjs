import { fileURLToPath } from "node:url"
import cloudflare from "@astrojs/cloudflare"
import { defineConfig, sessionDrivers } from "astro/config"
import base from "./astro.config.mjs"

// Same storefront for Cloudflare Workers. The Node build stays in `dist` (the API process mounts it).
export default defineConfig({
  ...base,
  outDir: "./dist-cloudflare",
  // Sessions are unused; without a driver the adapter would require a KV namespace.
  session: { driver: sessionDrivers.memory() },
  adapter: cloudflare({
    imageService: "passthrough",
    configPath: process.env.OPENMERS_WRANGLER_CONFIG ?? "./wrangler.jsonc",
  }),
  vite: {
    ...base.vite,
    resolve: {
      alias: [
        {
          find: /^\.\/(?:lib\/)?apiFetch$/,
          replacement: fileURLToPath(new URL("./src/lib/apiFetch.cloudflare.ts", import.meta.url)),
        },
      ],
    },
  },
})
