import { runAfter } from "./afterForm"
import { runBanner } from "./banner"
import { runExtras } from "./extrasTotal"
import { runPopups } from "./popup"
import { priceSet } from "./setPrices"
import { trackForm } from "./trackForm"

/** Starts what the scripts of a page started, for sales tools put into it later. */
export function wakeOffers(place: HTMLElement): void {
  const all = <E extends HTMLElement = HTMLElement>(selector: string) =>
    place.querySelectorAll<E>(selector)
  for (const banner of all("[data-banner]")) runBanner(banner)
  for (const form of all<HTMLFormElement>("[data-after]")) runAfter(form)
  for (const list of all("[data-set]")) list.addEventListener("change", () => priceSet(list))
  for (const list of all("[data-extras]")) runExtras(list)
  for (const form of all("[data-offer-form]")) trackForm(form)
  const popups = [...all("[data-popup]")]
  if (popups.length > 0) runPopups(popups)
}
