import { runCountdown } from "./banner"
import { sendOfferEvent } from "./offerEvents"

/** Browser side: counts a form of a sales tool when it is seen and sent, and runs its clock. */
export function trackForm(form: HTMLFormElement): void {
  const { offer = "" } = form.dataset
  const seen = new IntersectionObserver((entries) => {
    if (!entries.some(({ isIntersecting }) => isIntersecting)) return
    seen.disconnect()
    sendOfferEvent(offer, "view")
  })
  seen.observe(form)
  for (const clock of form.querySelectorAll<HTMLElement>("[data-countdown]")) runCountdown(clock)
  form.addEventListener("submit", () => sendOfferEvent(offer, "click"))
}
