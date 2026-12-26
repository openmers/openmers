import { join } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"
import { shopUiParts, uiParts } from "./uiParts.ts"

// Static SPA: one HTML shell, no SSR. In dev, `/rpc` is proxied to the API so session cookies stay same-origin.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, "OPENMERS_")
  return {
    root: import.meta.dirname,
    // The self-host Node entry serves the SPA under `/admin`; assets and the router share this base.
    base: "/admin/",
    define: {
      __UI_PARTS__: JSON.stringify(uiParts()),
      __SHOP_UI_PARTS__: JSON.stringify(shopUiParts()),
    },
    plugins: [tanstackRouter({ target: "react", autoCodeSplitting: true }), tailwindcss(), react()],
    build: {
      rolldownOptions: {
        // the frames show the pages of the shop's own small apps, `-shop` those that visitors see
        input: [
          "index.html",
          "app-frame.html",
          "app-view.html",
          "app-frame-shop.html",
          "app-view-shop.html",
        ].map((file) => join(import.meta.dirname, file)),
      },
    },
    server: {
      // the app frame has no origin and loads its scripts as "null"
      cors: { origin: [/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/, "null"] },
      proxy: {
        "/rpc": { target: env.OPENMERS_API_ORIGIN ?? "http://localhost:3000", changeOrigin: true },
        "/storage": env.OPENMERS_API_ORIGIN ?? "http://localhost:3000",
      },
    },
  }
})
