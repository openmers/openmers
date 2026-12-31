import { clockParts } from "./countdown"
import { sendOfferEvent } from "./offerEvents"

const stored = (key: string): string | null => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const store = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    // a browser that keeps nothing shows it again
  }
}

/** Counts a clock down once a second; `visitor` clocks go on where this browser's first look began. */
export function runCountdown(clock: HTMLElement): void {
  const { offer = "", left = "0", perVisitor } = clock.dataset
  let end = Date.now() + Number(left)
  if (perVisitor !== undefined) {
    const key = `om-offer-until-${offer}`
    const known = Number(stored(key))
    if (known) end = known
    else store(key, String(end))
  }
  const days = clock.querySelector<HTMLElement>("[data-days]")
  const time = clock.querySelector<HTMLElement>("[data-clock]")
  const tick = () => {
    const rest = end - Date.now()
    if (rest <= 0) {
      clearInterval(timer)
      clock.hidden = true
      return
    }
    const parts = clockParts(rest)
    if (days) days.textContent = String(parts.days)
    if (time) time.textContent = parts.clock
  }
  const timer = setInterval(tick, 1000)
  tick()
}

/** Copy, close, countdown and counting of one banner. */
export function runBanner(banner: HTMLElement): void {
  const id = banner.dataset.offer ?? ""
  if (banner.offsetParent !== null || banner.offsetHeight > 0) sendOfferEvent(id, "view")
  for (const clock of banner.querySelectorAll<HTMLElement>("[data-countdown]")) runCountdown(clock)
  banner.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null
    const copy = target?.closest<HTMLElement>("[data-copy]")
    if (copy) {
      void navigator.clipboard?.writeText(copy.dataset.copy ?? "").then(() => {
        copy.dataset.copied = ""
        setTimeout(() => delete copy.dataset.copied, 2000)
      })
    }
    if (target?.closest("[data-close]")) {
      store(`om-offer-closed-${id}`, "1")
      banner.remove()
      sendOfferEvent(id, "close")
    } else if (copy || target?.closest("a")) sendOfferEvent(id, "click")
  })
}
