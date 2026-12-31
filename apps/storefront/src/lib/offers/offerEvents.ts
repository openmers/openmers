import { OFFER_EVENTS, type OfferEvent } from "@openmers/contract/offers"

/** Browser side: counts a look, a click or a close; a failure is of no interest. */
export function sendOfferEvent(id: string, event: OfferEvent): void {
  // what the admin sees in its preview is not counted
  if (window.top !== window) return
  const body = JSON.stringify({ id, event })
  void fetch("/offer-event", { method: "POST", body, keepalive: true }).catch(() => undefined)
}

/** What the browser told, checked. */
export function offerEventFrom(body: unknown): { id: string; event: OfferEvent } | null {
  const { id, event } = (body ?? {}) as Record<string, unknown>
  if (typeof id !== "string" || !/^off_\w{1,60}$/.test(id)) return null
  return OFFER_EVENTS.includes(event as OfferEvent) ? { id, event: event as OfferEvent } : null
}
