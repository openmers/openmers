import { showTyped } from "./showTyped"

/** What the admin has in its fields: the settings not saved yet, when the rest was, and the step. */
export type Typed = {
  config: object
  at?: number
  step?: string
  /** Settings that may come next, drawn before they are chosen. */
  ahead?: object[]
}

const WAIT_MS = 200
const KEPT = 30

/** Scrolls to the sales tool when it stands down the page, out of sight unless `always`. */
export function showPlace(win: Window, offer: string, always = true): void {
  const box = win.document.querySelector(`main [data-offer="${offer}"]`)?.getBoundingClientRect()
  if (!box || (!always && box.top < win.innerHeight - 80 && box.bottom > 80)) return
  // not scrollIntoView, which would scroll the admin around the frame too
  win.scrollBy(0, box.top + box.height / 2 - win.innerHeight / 2)
}

/**
 * Keeps the previewed sales tool as it is typed: texts and colors at once, the rest as soon as the shop
 * has drawn that part again. `load` asks for the whole page, when the tool does not fit this one.
 */
export function livePreview(win: Window, offer: string, load: () => void) {
  const doc = win.document
  const now = new URLSearchParams(win.location.search)
  let shown = [now.get("om_at"), now.get("om_config") ?? "{}", now.get("om_step")].join()
  let timer: ReturnType<typeof setTimeout> | undefined
  let last = 0

  const drawn = new Map<string, Promise<string | null>>()

  /** The sales tool as the shop draws it with these settings; `null` when it does not fit this page. */
  function ask(place: HTMLElement, { config, at, step }: Typed): Promise<string | null> {
    const url = new URL(place.dataset.offerSlot ?? "", win.location.href)
    url.search = win.location.search
    url.searchParams.set("om_at", String(at))
    url.searchParams.set("om_config", JSON.stringify(config))
    url.searchParams.set("om_product", place.dataset.product ?? "")
    if (step) url.searchParams.set("om_step", step)
    const known = drawn.get(url.href)
    if (known) return known
    if (drawn.size >= KEPT) drawn.clear()
    const html = fetch(url).then(
      (answer) => (answer.ok ? answer.text() : null),
      () => null,
    )
    drawn.set(url.href, html)
    return html
  }

  const slot = () => doc.querySelector<HTMLElement>("[data-offer-slot]")

  async function draw(wanted: string, typed: Typed) {
    const place = slot()
    if (!place) return load()
    const html = await ask(place, typed)
    // something else was typed meanwhile, and is on its way
    if (shown !== wanted) return
    if (html === null) return load()
    const scrolled = place.querySelector("dialog")?.scrollTop ?? 0
    place.innerHTML = html
    // it was open already, so it does not slide in again
    for (const dialog of place.querySelectorAll("dialog")) dialog.style.animation = "none"
    const { wakeOffers } = await import("./wakeOffers")
    wakeOffers(place)
    const dialog = place.querySelector("dialog")
    if (dialog) dialog.scrollTop = scrolled
    showPlace(win, offer, false)
  }

  return (typed: Typed) => {
    showTyped(doc, offer, typed.config)
    const wanted = [typed.at, JSON.stringify(typed.config), typed.step].join()
    const place = slot()
    if (place) for (const config of typed.ahead ?? []) void ask(place, { ...typed, config })
    if (wanted === shown) return
    shown = wanted
    clearTimeout(timer)
    // a choice is drawn at once, a word once it is typed
    const wait = Date.now() - last < 2 * WAIT_MS ? WAIT_MS : 0
    last = Date.now()
    timer = setTimeout(() => void draw(wanted, typed), wait)
  }
}
