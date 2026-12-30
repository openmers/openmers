// `pnpm docs:media [scene…]`: films the tasks the docs explain, in English and in Turkish, on a small
// demo shop of its own. A task whose screens did not change keeps its files. Needs `ffmpeg`.
// `--all` writes them anyway, `--list` names the scenes; `--look` keeps a picture of the last screen of a scene that failed.
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { type Browser, chromium } from "playwright-core"
import { testWorkerd } from "../../apps/api/src/admin/storeApps/__testing__/codeRunner"
import { createOutside } from "../money/support/outside"
import { newSettings, startNode } from "../money/support/servers"
import { withAppStore } from "./appStore"
import { Camera } from "./camera"
import { type Lang, openDemoShop } from "./demo"
import type { Scene, Stage } from "./scene"
import { scenes } from "./scenes"
import { withSms } from "./smsServer"
import { withTelegram } from "./telegramServer"
import { withWhatsapp } from "./whatsappServer"

const root = join(import.meta.dirname, "../..")
const media = join(root, "apps/docs/docs/media")
const manifest = join(media, "scenes.json")
const LANGS: Lang[] = ["en", "tr"]
const AT_ONCE = 5
const SIZE = { width: 1200, height: 750 }

const all = process.argv.includes("--all")
const names = process.argv.slice(2).filter((arg) => !arg.startsWith("--"))
const wanted = names.length > 0 ? scenes.filter(({ id }) => names.includes(id)) : scenes
if (process.argv.includes("--list") || wanted.length === 0) {
  console.log(scenes.map(({ id }) => id).join("\n"))
  process.exit(names.length > 0 ? 1 : 0)
}

/** New colors or corners change every picture. */
const look = readFileSync(join(root, "packages/tokens/src/tokens.json"), "utf8")
const keys: Record<string, string> = existsSync(manifest)
  ? JSON.parse(readFileSync(manifest, "utf8"))
  : {}
const dir = mkdtempSync(join(tmpdir(), "openmers-docs-"))
const settings = {
  ...newSettings(),
  NODE_OPTIONS: ["clock.mjs", "outsideCalls.mjs"]
    .map((file) => `--import=${new URL(file, import.meta.url).href}`)
    .join(" "),
  OPENMERS_ADMIN_DIR: join(root, "apps/admin/dist"),
  OPENMERS_STOREFRONT_DIR: join(root, "apps/storefront/dist"),
  OPENMERS_BACKUP: "off",
  OPENMERS_WORKERD: testWorkerd,
  OPENMERS_WORKERD_SANDBOX: "none",
}
const at = (name: string) => ({ database: join(dir, `${name}.sqlite`), files: join(dir, name) })

function start(name: string) {
  const { database, files } = at(name)
  return startNode(
    withTelegram(withWhatsapp(withSms(withAppStore(createOutside()))).outside).outside,
    { ...settings, OPENMERS_STORAGE_DIR: files },
    database,
  )
}

async function screen(browser: Browser, lang: Lang) {
  const context = await browser.newContext({
    viewport: SIZE,
    locale: lang === "tr" ? "tr-TR" : "en-GB",
    timezoneId: lang === "tr" ? "Europe/Istanbul" : "Europe/Berlin",
    reducedMotion: "reduce",
  })
  await context.addInitScript((lang) => localStorage.setItem("openmers-lang", lang), lang)
  return context
}

type Cookies = { name: string; value: string }[]

async function film(browser: Browser, scene: Scene, lang: Lang, cookies: Cookies) {
  const name = `${lang}-${scene.id}`
  copyFileSync(at(lang).database, at(name).database)
  cpSync(at(lang).files, at(name).files, { recursive: true })
  const shop = await start(name)
  const context = await screen(browser, lang)
  await context.addCookies(cookies.map((cookie) => ({ ...cookie, url: shop.url })))
  const page = await context.newPage()
  try {
    await page.clock.setFixedTime(new Date("2026-12-14T09:05:00Z"))
    page.setDefaultTimeout(8000)
    const cam = new Camera(page)
    const texts = JSON.parse(readFileSync(join(root, `apps/admin/messages/${lang}.json`), "utf8"))
    const t: Stage["t"] = (key, values = {}) => {
      if (typeof texts[key] !== "string") throw new Error(`the panel has no text "${key}"`)
      return texts[key].replace(/\{(\w+)\}/g, (_: string, name: string) => values[name] ?? "")
    }
    const by =
      (role: "button" | "link"): Stage["button"] =>
      (key, values) =>
        page.getByRole(role, { name: t(key, values), exact: true }).first()
    const entry = (path: string) => page.locator(`nav a[href$="/admin${path}"]:visible`).first()
    await page.goto(`${shop.url}/admin${scene.from ?? "/home"}`)
    await page.locator("nav a").first().waitFor()
    await cam.begin()
    await scene.film({
      page,
      cam,
      lang,
      t,
      say: (en, tr) => (lang === "tr" ? tr : en),
      id: (id) => page.locator(`[id="${id}"]`),
      button: by("button"),
      link: by("link"),
      menu: async (path) => {
        if (path.startsWith("/settings") && (await entry(path).count()) === 0) {
          await cam.click(page.locator('a[href*="/admin/settings"]:visible').first(), 500)
        }
        await cam.click(entry(path))
      },
    })
    const key = cam.key(look)
    const kept = !all && keys[name] === key && existsSync(join(media, lang, `${scene.id}.webp`))
    if (!kept) cam.write(join(media, lang), scene.id)
    keys[name] = key
    console.log(`${kept ? "same   " : "changed"} ${name}`)
  } catch (error) {
    if (process.argv.includes("--look")) {
      await page.screenshot({ path: join(tmpdir(), `docs-media-${name}.png`) })
    }
    throw new Error(`${name}: ${(error as Error).message}`)
  } finally {
    await context.close()
    await shop.stop()
  }
}

// Date fields follow the language of the browser itself, so each language has its own.
const browsers = await Promise.all(
  LANGS.map((lang) =>
    chromium.launch({
      executablePath: process.env.CHROMIUM_PATH,
      args: [`--lang=${lang === "tr" ? "tr" : "en-GB"}`],
      env: { ...process.env, LANGUAGE: lang === "tr" ? "tr" : "en_GB" },
    }),
  ),
)
const failed: string[] = []
try {
  const queue: (() => Promise<void>)[] = []
  await Promise.all(
    LANGS.map(async (lang, i) => {
      const browser = browsers[i] as Browser
      const shop = await start(lang)
      const canvas = await browser.newPage()
      const cookies = await openDemoShop(shop, lang, canvas).finally(() => shop.stop())
      await canvas.close()
      for (const scene of wanted) queue.push(() => film(browser, scene, lang, cookies))
    }),
  )
  const worker = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      await job().catch((error: Error) => failed.push(error.message))
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker))
  const sorted = Object.fromEntries(Object.entries(keys).sort(([a], [b]) => (a < b ? -1 : 1)))
  writeFileSync(manifest, `${JSON.stringify(sorted, null, 2)}\n`)
} finally {
  await Promise.all(browsers.map((browser) => browser.close()))
  rmSync(dir, { recursive: true, force: true })
}
if (failed.length > 0) {
  console.error(failed.join("\n\n"))
  process.exit(1)
}
