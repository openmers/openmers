import { runCountdown } from "./banner"
import { sendOfferEvent } from "./offerEvents"

/**
 * Browser side: counts a form of a sales tool, or its part of the product's form, when it is seen and
 * used, and runs its clock.
 */
export function trackForm(part: HTMLElement): void {
  const { offer = "" } = part.dataset
  const seen = new IntersectionObserver((entries) => {
    if (!entries.some(({ isIntersecting }) => isIntersecting)) return
    seen.disconnect()
    sendOfferEvent(offer, "view")
  })
  seen.observe(part)
  for (const clock of part.querySelectorAll<HTMLElement>("[data-countdown]")) runCountdown(clock)
  const whole = part instanceof HTMLFormElement
  part.closest("form")?.addEventListener("submit", () => {
    if (whole || part.querySelector("input:checked")) sendOfferEvent(offer, "click")
  })
}
