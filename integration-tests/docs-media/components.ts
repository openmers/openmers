// `pnpm docs:components [name…]`: takes a picture of each component's example for the docs. Needs `ffmpeg`.
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { chromium } from "playwright-core"
import { createServer } from "vite"

const repo = join(import.meta.dirname, "../..")
const out = join(repo, "apps/docs/public/components")
const names = process.argv.slice(2)
const jobs = ["ui", "shop-ui"].flatMap((kit) =>
  readdirSync(join(repo, "packages", kit, "playground/docs"))
    .map((file) => ({ kit, name: file.replace(".tsx", "") }))
    .filter(({ name }) => names.length === 0 || names.includes(name)),
)
/** Windows that cover the page need the room of one. */
const LARGE = new Set(["drawer", "focus-modal", "prompt", "resizable", "rich-text-editor"])
/** These stand at the edge of the window. */
const FLOATS = new Set(["command-bar", "drawer", "focus-modal", "prompt", "toast"])

mkdirSync(out, { recursive: true })
const work = mkdtempSync(join(tmpdir(), "openmers-components-"))
const server = await createServer({
  root: join(import.meta.dirname, "components"),
  configFile: false,
  logLevel: "error",
  plugins: [tailwindcss(), react()],
  server: { port: 0, fs: { allow: [repo] } },
})
await server.listen()
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
const failed: string[] = []

async function take({ kit, name }: { kit: string; name: string }) {
  const large = LARGE.has(name)
  const page = await browser.newPage({
    viewport: large ? { width: 1000, height: 640 } : { width: 720, height: 360 },
    deviceScaleFactor: 2,
    locale: "en-GB",
    reducedMotion: "reduce",
  })
  page.on("pageerror", (error) => failed.push(`${kit}/${name}: ${error.message}`))
  try {
    await page.goto(`${server.resolvedUrls?.local[0]}?${kit}/${name}`)
    await page.locator("#example").waitFor({ state: "attached", timeout: 30_000 })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(700)
    const png = join(work, `${kit}-${name}.png`)
    // Things that float beside their button count as well.
    const height = await page.evaluate(() => {
      const all = [...document.querySelectorAll("#example *, [data-radix-popper-content-wrapper]")]
      const boxes = all.map((one) => one.getBoundingClientRect()).filter((box) => box.height > 0)
      const middle = innerHeight / 2
      const reach = boxes.map((box) => Math.max(middle - box.top, box.bottom - middle))
      return Math.min(innerHeight, 2 * (Math.max(...reach) + 32))
    })
    const { width, height: full } = page.viewportSize() ?? { width: 720, height: 360 }
    const clip = { x: 0, y: (full - height) / 2, width, height }
    await page.screenshot(FLOATS.has(name) ? { path: png } : { path: png, clip })
    const webp = join(out, `${kit}-${name}.webp`)
    execFileSync("ffmpeg", ["-y", "-v", "error", "-i", png, "-c:v", "libwebp", "-q:v", "82", webp])
  } catch (error) {
    failed.push(`${kit}/${name}: ${(error as Error).message}`)
  } finally {
    await page.close()
  }
}

try {
  const worker = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) await take(job)
  }
  await Promise.all(Array.from({ length: 4 }, worker))
} finally {
  await browser.close()
  await server.close()
  rmSync(work, { recursive: true, force: true })
}
if (failed.length > 0) {
  console.error(failed.join("\n"))
  process.exit(1)
}
