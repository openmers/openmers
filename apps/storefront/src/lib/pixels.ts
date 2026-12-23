import type { CustomerEvents, Pixel } from "@openmers/contract"
import { type BrowserEvent, googleEvent, metaEvent, sharedUrl } from "./pixelEvents"
import type { ShopEvent } from "./shopEvents"

// Runs in the browser: waits for the visitor's consent, then starts the pixels and tells them what
// happens. Nothing is loaded from another company before that.

type Send = (event: BrowserEvent) => void
type Tagged = { dataLayer?: unknown[]; fbq?: (...args: unknown[]) => void; _fbq?: unknown }
const page = () => window as unknown as Tagged

function loadScript(src: string) {
  const script = document.createElement("script")
  script.async = true
  script.src = src
  document.head.append(script)
}

function google(tag: string): Send {
  const { url } = sharedUrl(location.href)
  const target = page()
  target.dataLayer ??= []
  const layer = target.dataLayer
  // gtag reads the arguments object itself, not an array
  const gtag: (...args: unknown[]) => void = function () {
    // biome-ignore lint/complexity/noArguments: the tag only accepts an arguments object
    layer.push(arguments)
  }
  gtag("js", new Date())
  gtag("config", tag, { page_location: url, page_referrer: referrer() })
  loadScript(`https://www.googletagmanager.com/gtag/js?id=${tag}`)
  return (event) => {
    const call = googleEvent(event)
    if (call) gtag("event", call[0], { ...call[1], send_to: tag })
  }
}

/** Where the visitor came from; a page of this shop is told without its query. */
function referrer(): string {
  if (!document.referrer.startsWith(location.origin)) return document.referrer
  return sharedUrl(document.referrer).url
}

function meta(tag: string): Send {
  const { url, hidden } = sharedUrl(location.href)
  if (hidden) {
    // the pixel's own script reads the address bar, so a page with a secret in it reports by picture
    return (event) => {
      const call = metaEvent(event)
      if (!call) return
      const query = new URLSearchParams({ id: tag, ev: call[0], dl: url, noscript: "1" })
      for (const [key, value] of Object.entries(call[1])) {
        query.set(`cd[${key}]`, Array.isArray(value) ? JSON.stringify(value) : String(value))
      }
      new Image().src = `https://www.facebook.com/tr?${query}`
    }
  }
  const target = page()
  if (!target.fbq) {
    const queue: unknown[] = []
    const fbq = Object.assign(
      (...args: unknown[]) => {
        const { callMethod } = fbq as { callMethod?: (...given: unknown[]) => void }
        if (callMethod) callMethod.apply(fbq, args)
        else queue.push(args)
      },
      { queue, loaded: true, version: "2.0", push: (...args: unknown[]) => fbq(...args) },
    )
    target.fbq = fbq
    target._fbq = fbq
    loadScript("https://connect.facebook.net/en_US/fbevents.js")
  }
  target.fbq("init", tag)
  return (event) => {
    const call = metaEvent(event)
    if (call) target.fbq?.("trackSingle", tag, call[0], call[1])
  }
}

/** The shop's own code, in a frame without the shop's cookies, storage or page. */
function custom(code: string): Send {
  const listen = `const subs=[],past=[];const wants=(n,e)=>n==="all_events"||n===e.name;
    window.analytics={subscribe(n,f){subs.push([n,f]);past.filter((e)=>wants(n,e)).forEach(f)}};
    addEventListener("message",({data})=>{past.push(data);
    subs.filter(([n])=>wants(n,data)).forEach(([,f])=>f(data))})`
  const frame = document.createElement("iframe")
  frame.setAttribute("sandbox", "allow-scripts")
  frame.referrerPolicy = "no-referrer"
  frame.hidden = true
  frame.title = "pixel"
  const own = code.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--")
  frame.srcdoc = `<base href="${location.origin}/"><script>${listen}</script><script>${own}</script>`
  const waiting: BrowserEvent[] = []
  let ready = false
  const post = (event: BrowserEvent) =>
    frame.contentWindow?.postMessage(
      { ...event, timestamp: Date.now(), url: sharedUrl(location.href).url },
      "*",
    )
  frame.addEventListener("load", () => {
    ready = true
    waiting.splice(0).forEach(post)
  })
  document.body.append(frame)
  return (event) => (ready ? post(event) : void waiting.push(event))
}

const start = (pixel: Pixel): Send =>
  pixel.kind === "google"
    ? google(pixel.tag)
    : pixel.kind === "meta"
      ? meta(pixel.tag)
      : custom(pixel.code)

const ADDED = "om-added"

/** The product put in the cart is known here but counts on the next page, once the shop took it. */
function watchAddToCart(viewed: ShopEvent | null) {
  document.addEventListener("submit", ({ target }) => {
    if (!(target instanceof HTMLFormElement) || viewed?.name !== "product_viewed") return
    const form = new FormData(target)
    if (form.get("action") !== "add") return
    const { item, currency } = viewed.data
    const quantity = Number(form.get("quantity")) || 1
    const items = [{ ...item, id: String(form.get("variant") ?? item.id), quantity }]
    const data = { currency, total: (item.price ?? 0) * quantity, items }
    sessionStorage.setItem(ADDED, JSON.stringify({ name: "product_added_to_cart", data }))
  })
}

function takeAdded(): BrowserEvent | null {
  const stored = sessionStorage.getItem(ADDED)
  sessionStorage.removeItem(ADDED)
  if (!stored || new URLSearchParams(location.search).has("error")) return null
  return JSON.parse(stored) as BrowserEvent
}

/** A reload of the thank-you page is not a second order, nor a step back a second checkout. */
function firstTime(event: ShopEvent): boolean {
  if (event.name !== "checkout_completed" && event.name !== "checkout_started") return true
  const [store, key, value] =
    event.name === "checkout_completed"
      ? [localStorage, "om-order", event.data.order]
      : [sessionStorage, "om-checkout", event.data.items.map((i) => i.id + i.quantity).join()]
  if (store.getItem(key) === value) return false
  store.setItem(key, value)
  return true
}

const CONSENT = "om_consent"
type Purpose = Pixel["purpose"]

function consent(): Purpose[] | null {
  const value = document.cookie.match(/(?:^|; )om_consent=([^;]*)/)?.[1]
  if (value === undefined) return null
  return value.split(".").filter((x): x is Purpose => x === "analytics" || x === "marketing")
}

function saveConsent(purposes: Purpose[]) {
  const secure = location.protocol === "https:" ? "; secure" : ""
  // six months, then the question comes again
  document.cookie = `${CONSENT}=${purposes.join(".") || "none"}; path=/; max-age=15552000; samesite=lax${secure}`
}

/** Starts what the visitor agreed to and shows the notice while there is no answer. */
export function installPixels({ askConsent, pixels }: CustomerEvents, event: ShopEvent | null) {
  watchAddToCart(event)
  const added = takeAdded()
  const events: BrowserEvent[] = [{ name: "page_viewed", data: {} }]
  if (added) events.push(added)
  if (event && firstTime(event)) events.push(event)
  const running = new Set<string>()
  const run = (allowed: Purpose[]) => {
    for (const pixel of pixels) {
      if (running.has(pixel.id) || !allowed.includes(pixel.purpose)) continue
      running.add(pixel.id)
      try {
        events.forEach(start(pixel))
      } catch (error) {
        console.error("pixel failed", pixel.name, error)
      }
    }
  }
  if (!askConsent) return run(["analytics", "marketing"])

  const notice = document.querySelector<HTMLElement>("[data-consent]")
  const boxes = [...document.querySelectorAll<HTMLInputElement>("[data-consent] input")]
  const answer = (purposes: Purpose[]) => {
    const before = consent()
    saveConsent(purposes)
    if (notice) notice.hidden = true
    // a service that already runs only stops with the page
    if (before?.some((purpose) => !purposes.includes(purpose))) return location.reload()
    run(purposes)
  }
  const chosen = () => boxes.filter((box) => box.checked).map((box) => box.value as Purpose)
  document.querySelector("[data-consent-save]")?.addEventListener("click", () => answer(chosen()))
  document
    .querySelector("[data-consent-all]")
    ?.addEventListener("click", () => answer(["analytics", "marketing"]))
  document.querySelector("[data-consent-none]")?.addEventListener("click", () => answer([]))
  document.querySelector("[data-consent-open]")?.addEventListener("click", () => {
    const given = consent() ?? []
    for (const box of boxes) box.checked = given.includes(box.value as Purpose)
    if (notice) notice.hidden = false
  })
  const given = consent()
  if (given) run(given)
  else if (notice) notice.hidden = false
}
