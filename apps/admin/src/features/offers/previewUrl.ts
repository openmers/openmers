import { useEffect, useState } from "react"
import { useShopUrl } from "../../lib/useShopUrl"
import { OFFER_LOOKS } from "./kinds"
import type { OfferDraft } from "./useOfferDraft"

/** The value once it has stood still for `ms`. */
function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return settled
}

/** Address of the shop with the sales tool in it, what was typed included; `step` picks one of its steps. */
export function usePreviewUrl({ offer, typed }: OfferDraft): (step?: string) => string {
  const shop = useShopUrl()
  const { kind, publicId, updatedAt } = offer
  const config = useSettled(typed ? JSON.stringify(typed) : "", 500)
  return (step) => {
    const url = new URL(OFFER_LOOKS[kind].previewPath?.(publicId) ?? "/", shop)
    url.searchParams.set("om_pick", "1")
    url.searchParams.set("om_offer", publicId)
    if (step) url.searchParams.set("om_step", step)
    if (config) url.searchParams.set("om_config", config)
    // another address when it was saved, so the frame loads again
    url.searchParams.set("om_at", String(updatedAt))
    return url.href
  }
}
