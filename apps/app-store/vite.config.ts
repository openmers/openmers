import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// Two builds: the stylesheet with its fonts, and the Worker that writes the pages.
export default defineConfig(({ isSsrBuild }) => ({
  root: import.meta.dirname,
  plugins: [tailwindcss(), react()],
  publicDir: isSsrBuild ? false : "public",
  ssr: {
    target: "webworker",
    noExternal: true,
    resolve: { conditions: ["workerd", "worker", "browser", "module", "import"] },
  },
  build: {
    outDir: "dist/client",
    emptyOutDir: true,
    rolldownOptions: isSsrBuild
      ? { output: { codeSplitting: false } }
      : { input: "src/style.css", output: { assetFileNames: "assets/[name][extname]" } },
  },
}))
