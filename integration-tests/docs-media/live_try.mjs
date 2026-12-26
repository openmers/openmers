import { chromium } from "playwright-core"

const b = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch())
const c = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: "tr-TR" })
const p = await c.newPage()
p.on(
  "console",
  (m) => ["error", "warning"].includes(m.type()) && console.log("C", m.text().slice(0, 300)),
)
p.on("pageerror", (e) => console.log("E", e.message))
let worker
p.on("response", async (r) => {
  if (r.url().includes("app.worker")) worker = [r.status(), r.headers()["content-security-policy"]]
})
const base = "https://shop.openmers.com"
await p.goto(base)
const links = await p
  .locator('a[href*="/urun"], a[href*="/products/"]')
  .evaluateAll((a) => [...new Set(a.map((x) => x.href))])
console.log(links.length)
for (const l of links.slice(0, 6)) {
  await p.goto(l)
  const add = p.getByRole("button", { name: "Sepete ekle" }).first()
  if (await add.isEnabled({ timeout: 1500 }).catch(() => false)) {
    await add.click()
    await p.waitForTimeout(2500)
    break
  }
}
for (let i = 0; i < 5; i++) {
  const t = Date.now()
  const r = await c.request.get(base + "/sepet")
  const h = await r.text()
  console.log(
    "sepet",
    r.status(),
    Date.now() - t,
    "ms, button in html:",
    /Sepeti payla[^<]*<\/button/.test(h),
    "iframe:",
    h.includes("<iframe"),
  )
}
await p.goto(base + "/sepet", { waitUntil: "commit" })
const t = Date.now()
await p.getByRole("button", { name: /payla/i }).waitFor()
const seen = Date.now() - t
await p
  .getByRole("button", { name: /Ödeme|Checkout/i })
  .or(p.getByRole("link", { name: /Ödeme/ }))
  .first()
  .waitFor()
console.log("button seen", seen, "ms after first byte, checkout", Date.now() - t)
await p.waitForTimeout(1500)
console.log(
  "iframes",
  await p.locator("iframe").count(),
  "workers",
  p.workers().map((w) => w.url()),
  worker,
  "alive",
  await p.locator("[data-app]").count(),
)
if (p.workers()[0])
  console.log(
    await p.workers()[0].evaluate(async () => [
      typeof fetch,
      typeof indexedDB,
      await import("https://example.com/a.js").then(
        () => "open",
        () => "shut",
      ),
    ]),
  )
await p.screenshot({ path: "/tmp/om/live-cart.png" })
await b.close()
