import { runCountdown } from "./banner"
import { sendOfferEvent } from "./offerEvents"

/** Browser side of what is offered after an order: its clock, and the price of the chosen variant. */
export function runAfter(form: HTMLFormElement): void {
  const { offer = "" } = form.dataset
  sendOfferEvent(offer, "view")
  for (const clock of form.querySelectorAll<HTMLElement>("[data-countdown]")) runCountdown(clock)
  form.querySelector("select")?.addEventListener("change", ({ currentTarget }) => {
    const chosen = (currentTarget as HTMLSelectElement).selectedOptions[0]
    const price = form.querySelector("[data-after-price]")
    const was = form.querySelector("[data-after-was]")
    if (price) price.textContent = chosen?.dataset.price ?? ""
    if (was) was.textContent = chosen?.dataset.was ?? ""
  })
  // the admin looks at it: nothing there may be sent
  if (new URLSearchParams(location.search).has("om_pick")) {
    form.addEventListener("submit", (event) => event.preventDefault())
  }
}
