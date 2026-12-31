import { livePreview, showPlace } from "./offers/livePreview"

const HIGHLIGHT_CLASSES = ["outline", "outline-2", "outline-offset-2", "outline-primary"]

function escapeId(id: string): string {
  const css = globalThis.CSS
  return css && typeof css.escape === "function"
    ? css.escape(id)
    : id.replace(/[^a-zA-Z0-9_-]/g, "\\$&")
}

/** The named part of a sales tool the element is in, such as the button of a banner. */
function offerSelector(element: Element): string | null {
  const offer = element.closest("[data-offer]:not([data-offer-part])")?.getAttribute("data-offer")
  if (!offer) return null
  const part = element.closest("[data-offer-part]")?.getAttribute("data-offer-part")
  return `[data-offer="${offer}"]${part ? ` [data-offer-part="${part}"]` : ""}`
}

/** Stable CSS selector: the element's own id, else a tag + nth-child chain up to four levels. */
export function buildSelector(element: Element): string {
  const offer = offerSelector(element)
  if (offer) return offer
  if (element.id) return `#${escapeId(element.id)}`
  const parts: string[] = []
  let current: Element | null = element
  for (let depth = 0; current && depth < 4; depth++) {
    const tag = current.tagName.toLowerCase()
    const parent: Element | null = current.parentElement
    if (!parent) {
      parts.unshift(tag)
      break
    }
    const index = Array.prototype.indexOf.call(parent.children, current) + 1
    parts.unshift(`${tag}:nth-child(${index})`)
    current = parent
  }
  return parts.join(" > ")
}

/** Trimmed element text without control characters, capped at 80 characters. */
export function pickText(element: Element): string {
  let clean = ""
  for (const ch of element.textContent ?? "") {
    const code = ch.charCodeAt(0)
    clean += code < 32 || code === 127 ? " " : ch
  }
  return clean.replace(/\s+/g, " ").trim().slice(0, 80)
}

function adminOriginFor(win: Window): string | null {
  try {
    // Readable only when the admin is open on the shop's own address.
    return win.parent.location.origin
  } catch {
    // The admin has an address of its own.
  }
  const meta = win.document.querySelector('meta[name="openmers-admin-origin"]')
  const content = meta?.getAttribute("content")
  if (content) {
    try {
      return new URL(content).origin
    } catch {
      // Fall through to the referrer origin.
    }
  }
  try {
    return win.document.referrer ? new URL(win.document.referrer).origin : null
  } catch {
    return null
  }
}

/** Loads the click-to-point picker only inside the admin's preview iframe. */
export function installPicker(win: Window = window) {
  if (win.parent === win) return
  const doc = win.document
  let active = false
  let hovered: Element | null = null

  function highlight(element: Element | null) {
    if (hovered === element) return
    for (const name of HIGHLIGHT_CLASSES) hovered?.classList.remove(name)
    hovered = element
    for (const name of HIGHLIGHT_CLASSES) hovered?.classList.add(name)
  }

  function onOver(event: Event) {
    const target = event.target
    if (target instanceof Element) highlight(target)
  }

  function onClick(event: MouseEvent) {
    if (!active) return
    const target = event.target
    const element =
      target instanceof Element ? target : target instanceof Node ? target.parentElement : null
    if (!element) return
    event.preventDefault()
    event.stopPropagation()
    event.stopImmediatePropagation()
    const selector = buildSelector(element)
    const text = pickText(element)
    const path = win.location.pathname
    stop()
    const targetOrigin = adminOriginFor(win)
    if (targetOrigin) {
      win.parent.postMessage({ type: "openmers:pick", selector, text, path }, targetOrigin)
    }
  }

  function start() {
    if (active) return
    active = true
    doc.addEventListener("mouseover", onOver, true)
    doc.addEventListener("click", onClick, true)
  }

  function stop() {
    if (active) {
      active = false
      doc.removeEventListener("mouseover", onOver, true)
      doc.removeEventListener("click", onClick, true)
    }
    highlight(null)
  }

  // the sales tool being looked at may stand far down the page
  const offer = new URLSearchParams(win.location.search).get("om_offer")
  if (offer) showPlace(win, escapeId(offer))
  const show = offer
    ? livePreview(win, escapeId(offer), () => {
        const admin = adminOriginFor(win)
        if (admin) win.parent.postMessage({ type: "openmers:offer:load" }, admin)
      })
    : null

  win.addEventListener("message", (event: MessageEvent) => {
    if (event.source !== win.parent) return
    const expectedOrigin = adminOriginFor(win)
    if (expectedOrigin && event.origin !== expectedOrigin) return
    const data = event.data as {
      type?: unknown
      config?: object
      at?: number
      step?: string
    } | null
    if (!data || typeof data !== "object") return
    if (data.type === "openmers:pick:start") start()
    else if (data.type === "openmers:pick:stop") stop()
    else if (data.type === "openmers:offer" && data.config) {
      show?.({ config: data.config, at: data.at, step: data.step })
    }
  })
}
